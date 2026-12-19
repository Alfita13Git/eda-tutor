"""Tutor personal de EDa. Solo realiza conexiones HTTPS salientes al cuaderno."""
import ctypes, hashlib, json, os, secrets, shutil, subprocess, sys, threading, time
from pathlib import Path
from urllib import request, error
from urllib.parse import urlsplit
from http.client import HTTPSConnection
import socket
from ctypes import wintypes

ROOT=Path(__file__).resolve().parent
DATA=Path(os.environ['LOCALAPPDATA'])/'EDaIndependiente'/'tutor-web'
DATA.mkdir(parents=True,exist_ok=True)
URL='https://eda-cuaderno.eda-independiente.workers.dev/api/pc-relay'
PYTHON=Path(sys.executable).with_name('python.exe')
CONFIG=DATA/'enlace.json'
STATE=DATA/'estado.json'
STOP=DATA/'detener'
os.environ.update(CODEX_HOME=str(DATA/'codex'),EDA_DATA=str(DATA),EDA_PRIVATE_MATERIALS='0',EDA_LINKED='1')
os.environ['PATH']=os.pathsep.join([str(Path(os.environ['LOCALAPPDATA'])/'Programs/OpenAI/Codex/bin'),os.environ.get('PATH','')])
for key in list(os.environ):
    if key.startswith(('OPENAI_', 'AZURE_OPENAI_', 'CODEX_API_', 'CODEX_ACCESS_TOKEN')):del os.environ[key]
HIDDEN=subprocess.CREATE_NO_WINDOW

class Blob(ctypes.Structure):
    _fields_=[('size',wintypes.DWORD),('data',ctypes.c_void_p)]

def protected(data,encrypt):
    buf=ctypes.create_string_buffer(data)
    source=Blob(len(data),ctypes.addressof(buf))
    out=Blob()
    fn=ctypes.windll.crypt32.CryptProtectData if encrypt else ctypes.windll.crypt32.CryptUnprotectData
    if not fn(ctypes.byref(source),None,None,None,None,1,ctypes.byref(out)):raise ctypes.WinError()
    try:return ctypes.string_at(out.data,out.size)
    finally:ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(out.data))

def digest(value):return hashlib.sha256(value.encode()).hexdigest()

def identify():
    p=subprocess.Popen([shutil.which("codex.exe"),'app-server','--listen','stdio://'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,encoding='utf-8',creationflags=subprocess.CREATE_NO_WINDOW)
    timer=threading.Timer(15,p.kill)
    timer.start()
    def send(msg):
        p.stdin.write(json.dumps(msg)+'\n');p.stdin.flush()
    try:
        send(dict(id=1,method='initialize',params={'clientInfo':dict(name='eda_tutor',title='EDa Tutor',version='1.0')}))
        for line in p.stdout:
            m=json.loads(line)
            if m.get('id')==1:
                send(dict(method='initialized'))
                send(dict(id=2,method='account/read',params={'refreshToken':False}))
            if m.get('id')==2:
                account=m.get('result',{}).get('account') or {}
                return account.get('type'),account.get('email','').strip().lower(),account.get('planType')
    finally:
        timer.cancel()
        p.stdin.close()
        try:p.wait(2)
        except subprocess.TimeoutExpired:p.kill();p.wait()
    return None,'',None

def verify(owner):
    kind,email,plan=identify()
    return kind=='chatgpt' and bool(email) and digest('eda-v1:'+email)==owner and plan in ('plus','pro')

def provision(email):
    owner=digest('eda-v1:'+email.strip().lower())
    if not verify(owner):raise ValueError('Revisa la sesión independiente de Codex y la cuenta de destino.')
    if CONFIG.exists():
        saved=json.loads(CONFIG.read_text())
        if saved['owner']!=owner:raise ValueError('Ya hay otra cuenta configurada.')
        token=protected(bytes.fromhex(saved['secret']),False).decode()
    else:
        token=secrets.token_hex(32)
        CONFIG.write_text(json.dumps({'owner':owner,'secret':protected(token.encode(),True).hex()}))
    # La clave solo existe en el PC. Cloudflare valida la huella.
    return {'EDA_PC':owner+':'+digest(token)}

HOST=urlsplit(URL).hostname
EDGE='workers.dev'
alternate_until=0

def tutor_socket(address,timeout,source_address):
    """Solo cambia el destino TCP antes de enviar nada. TLS sigue validando HOST."""
    global alternate_until
    if address!=(HOST,443):
        return socket.create_connection(address,timeout,source_address)
    preferred=alternate_until>time.monotonic()
    routes=(EDGE,HOST) if preferred else (HOST,EDGE)
    for index,name in enumerate(routes):
        try:
            sock=socket.create_connection((name,443),min(3,timeout),source_address)
        except (TimeoutError,ConnectionError,socket.gaierror):
            if index:raise
            continue
        sock.settimeout(timeout)
        if name==HOST:alternate_until=0
        elif not preferred:alternate_until=time.monotonic()+300
        return sock

class TutorConnection(HTTPSConnection):
    def connect(self):
        # Mantener proxy explícito, SNI, comprobación del certificado y cabecera Host.
        if not self._tunnel_host and self.host==HOST and self.port==443:
            self._create_connection=tutor_socket
        super().connect()

class TutorHTTPS(request.HTTPSHandler):
    def https_open(self,req):
        return self.do_open(TutorConnection,req,context=self._context)

class Direct(request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None
opener=request.build_opener(Direct,TutorHTTPS)
def relay(token,action,**fields):
    body=json.dumps(dict(action=action,**fields),ensure_ascii=False).encode()
    req=request.Request(URL,data=body,headers={'User-Agent':'EDa-Tutor-PC/1.0 (Windows; personal study client)','Authorization':'Bearer '+token,'Content-Type':'application/json'})
    with opener.open(req,timeout=12) as res:return json.load(res)

def state(status):
    tmp=STATE.with_suffix('.tmp')
    tmp.write_text(json.dumps(dict(status=status,pid=os.getpid(),updated=int(time.time()))))
    tmp.replace(STATE)

def solve(job,send):
    # Se crea un proceso propio por consulta para poder interrumpir solo esa petición.
    req=job['request']
    obj={k:req[k] for k in ('id','image','query','audio','text','clip') if k in req}
    p=subprocess.Popen([str(PYTHON),'-X','utf8',str(ROOT/'tutor.py'),'serve'],cwd=DATA,
        stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,creationflags=HIDDEN)
    payload=json.dumps(obj).encode()+b'\n'
    started=time.monotonic()
    try:
        while True:
            try:
                raw,_=p.communicate(payload,timeout=4)
                result=json.loads(raw)
                if not isinstance(result.get('answer'),str):raise ValueError()
                return result
            except subprocess.TimeoutExpired:
                payload=None
                if STOP.exists() or send('busy',id=job['id'])['status']!='running':return None
                if time.monotonic()-started>180:raise TimeoutError()
    finally:
        if p.poll() is None:
            subprocess.run(['taskkill.exe','/PID',str(p.pid),'/T','/F'],capture_output=True,creationflags=HIDDEN,timeout=10)
            p.wait(timeout=5)

def main():
    import msvcrt
    lock=open(DATA/'proceso.lock','a+b')
    lock.seek(0)
    try:msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
    except OSError:return
    STOP.unlink(missing_ok=True)
    state('iniciando')
    config=json.loads(CONFIG.read_text())
    token=protected(bytes.fromhex(config['secret']),False).decode()
    send=lambda action,**fields:relay(token,action,**fields)
    deadline=0
    last=''
    try:
        while not STOP.exists():
            delay=5
            try:
                if time.monotonic()>=deadline:
                    if not verify(config['owner']):
                        state('revisar-sesion')
                        send('stop')
                        return
                    deadline=time.monotonic()+300
                job=send('next')
                status=job['status']
                if status=='running':
                    state('corrigiendo')
                    try:result=solve(job,send)
                    except Exception:result={'answer':'No se pudo completar la consulta en el PC. Revisa la conexión y vuelve a intentarlo.','failed':True}
                    if result:
                        for attempt in range(3):
                            try:
                                send('answer',id=job['id'],answer=result['answer'],failed=bool(result.get('failed')))
                                break
                            except OSError:
                                if attempt==2:raise
                                time.sleep(2)
                    delay=0.1
                elif status=='verify':delay=20
                elif status=='paused':delay=10
                if status!=last or time.time()-STATE.stat().st_mtime>25:state(status)
                last=status
            except error.HTTPError as ex:
                last=''
                state('http-'+str(ex.code))
                if ex.code in (401,403):return
                delay=20
            except Exception:
                last=''
                state('sin-conexion')
                delay=15
            time.sleep(delay)
    finally:
        try:send('stop')
        except Exception:pass
        if STOP.exists():state('detenido')
        lock.close()

if __name__=='__main__':
    if sys.argv[1:]==['detener']:STOP.touch()
    elif sys.argv[1:]==['estado']:print(STATE.read_text() if STATE.exists() else 'Sin iniciar')
    else:main()

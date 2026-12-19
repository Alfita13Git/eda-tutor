"""Conversación en una cuenta simulada, sin micrófono real ni consumo de Codex."""
from pathlib import Path
from playwright.sync_api import sync_playwright

dist = Path(__file__).resolve().parents[1] / "dist"

MEDIA = """()=>{
 window.level=0
 window.mics=0
 window.activeTracks=0
 window.readings=[]
 window.stopped=0
 window.deny=false
 window.lag=false
 window.MediaRecorder=class{
  static isTypeSupported(){return true}
  constructor(){this.mimeType='audio/mp4';this.state='inactive'}
  start(){this.state='recording'}
  stop(){this.state='inactive';this.ondataavailable({data:new Blob(['prueba'])});queueMicrotask(()=>this.onstop?.())}
 }
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{async getUserMedia(){
  ++mics
  if(deny)throw new DOMException('Denegado','NotAllowedError')
  if(lag)await new Promise(r=>window.permit=r)
  ++activeTracks
  const track={enabled:true,stop(){--activeTracks}}
  return {active:true,getTracks:()=>[track],getAudioTracks:()=>[track]}
 }}})
 window.AudioContext=class{
  state='running'
  async resume(){}
  async close(){}
  createMediaStreamSource(){return {connect(){}}}
  createAnalyser(){return {getFloatTimeDomainData(a){a.fill(level)}}}
 }
 window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}}
 Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
  getVoices:()=>[{lang:'es-ES',localService:true}],speak(m){readings.push(m);m.onstart()},
  resume(){},pause(){},cancel(){++stopped}
 }})
}"""


def check(engine):
    browser = engine.launch(headless=True)
    page = browser.new_page(viewport=dict(width=820, height=1180), has_touch=True)
    errors, requests, calls, cancelled = [], {}, [], []
    mode = dict(online=True, hold=False)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(6200)

    def serve(route):
        path = route.request.url.split('?')[0].split('/')[-1] or 'index.html'
        if path == 'index.html':
            return route.fulfill(content_type='text/html', body=(dist/path).read_text(encoding='utf8')
                .replace('<html lang="es"', '<html data-hosted="yes" data-account="'+'a'*64+'" lang="es"'))
        if path in ['sync','session','tutor-pc','files','original']:
            return route.fulfill(json={'online':mode['online'],'pcTutor':{'online':mode['online']},
                'tutor':{'linked':True,'label':'Prueba','expires':4102444800000},'rows':[], 'conflicts':[], 'files':[]})
        if path == 'submit':
            body=route.request.post_data_json
            requests[body['key']]=body
            if 'query' in body:
                calls.append(body)
            return route.fulfill(json={'accepted':True})
        if path == 'cancel':
            cancelled.append(route.request.post_data_json['id'])
            return route.fulfill(json={'ok':True})
        if path == 'result':
            key=route.request.url.split('id=')[1]
            job=requests[key]
            if job.get('audio')=='record':
                return route.fulfill(json={'answer':f'Pregunta {len(calls)+1}', 'status':'done'})
            if mode['hold']:
                return route.fulfill(json={'status':'running'})
            return route.fulfill(json={'answer':f'Pista {len(calls)} de la pila', 'status':'done'})
        if '/api/' in route.request.url:
            errors.append(path)
            return route.abort()
        f=dist/path
        if f.is_file() and f.suffix in ('.js','.css','.svg','.png'):
            return route.fulfill(path=f)
        return route.abort()

    def phase(name):
        page.wait_for_function("n=>$('voiceDock')?.dataset.phase===n",arg=name)
        assert page.evaluate("""()=>{
          const d=$('voiceDock'),r=d.getBoundingClientRect()
          return d.scrollWidth<=d.clientWidth+1&&r.bottom<=document.querySelector('.sheetScroll').getBoundingClientRect().top+1
        }"""),name

    def pen(x):
        y=page.locator('.sheetScroll').bounding_box()['y']+100
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+80,y+30,steps=6)
        page.mouse.up()

    page.route('**/*',serve)
    page.goto('https://eda.invalid/')
    page.evaluate(MEDIA)
    page.wait_for_function('readyInk&&connected&&planActive()')
    page.evaluate("""()=>{HTMLElement.prototype.requestFullscreen=()=>Promise.reject(Error('unsupported'))
        launchTask(1);state.draft[1]=$('chatInput').value='Borrador escrito'}""")
    page.tap('#inkScreen')
    page.tap('#inkCall')
    phase('intro')
    assert page.evaluate('mics===0&&readings.length===0')
    page.check('#handsFree')
    page.tap('#callAction')
    phase('listening')
    assert page.evaluate('activeTracks===1')
    pen(100)
    page.wait_for_timeout(310)
    page.evaluate("level=.09")
    page.wait_for_timeout(420)
    page.evaluate("level=0")
    phase('transcribing')
    phase('speaking')
    assert len(calls)==1 and calls[0]['image'].startswith('data:image/png;base64,')
    assert 'Pregunta 1' in calls[0]['query'] and not page.is_visible('#studySide')
    assert page.evaluate('readings.length===1')
    pen(260)
    page.tap('#callAction')
    phase('listening')
    page.evaluate('readings[0].onend()')
    assert page.evaluate('stopped>0&&activeTracks===1')
    page.tap('#callAction')
    phase('speaking')
    assert calls[1]['image']!=calls[0]['image']
    assert 'Pista 1' in calls[1]['query'] and 'Pregunta 2' in calls[1]['query']
    page.wait_for_timeout(500)
    page.evaluate("level=.09")
    phase('listening')
    page.evaluate("level=0")
    assert page.evaluate("state.draft[1]==='Borrador escrito'&&state.history[1].length===2")
    page.tap('#callAction')
    phase('speaking')
    page.evaluate("readings.at(-1).onend()")
    phase('listening')
    page.tap('#callPause')
    phase('paused')
    assert page.evaluate('activeTracks===0')
    page.tap('#callAction')
    phase('listening')
    mode['hold']=True
    page.tap('#callAction')
    phase('waiting')
    page.tap('#callAction')
    page.wait_for_function('!state.pending[1]')
    assert calls[-1]['key'] in cancelled
    phase('listening')
    page.tap('#callAction')
    phase('transcribing')
    page.tap('#callAction')
    phase('listening')
    page.tap('#callEnd')
    assert page.evaluate('activeTracks===0&&readings.length===3')
    page.tap('#inkTutor')
    page.tap('#talkMode')
    mode['online']=False
    page.tap('#callAction')
    phase('paused')
    assert page.evaluate('activeTracks===0')
    mode['online']=True
    page.evaluate('deny=true')
    page.tap('#callAction')
    phase('paused')
    assert 'micrófono' in page.inner_text('#callState')
    page.evaluate('deny=false;lag=true')
    page.tap('#callAction')
    page.wait_for_function('window.permit!==undefined')
    page.tap('#callEnd')
    page.evaluate('permit()')
    assert page.evaluate('activeTracks===0')
    page.evaluate('lag=false')
    page.tap('#talkMode')
    page.tap('#callAction')
    phase('listening')
    page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    assert page.evaluate("activeTracks===0&&!$('voiceDock')")
    assert not errors,errors
    print(engine.name,'· 3 turnos, hoja actualizada, memoria, cortes por toque y voz, cancelación, permisos y silencio OK')
    browser.close()


with sync_playwright() as pw:
    check(pw.chromium)
    check(pw.webkit)

from pathlib import Path
import json, os, shutil, subprocess, sys, time, urllib.request, webbrowser
ROOT = Path(__file__).resolve().parent
URL = 'http://127.0.0.1:18428/'
probe = urllib.request.build_opener(urllib.request.ProxyHandler({}))
def ready():
    try:
        with probe.open(URL+'api/session', timeout=2) as res:
            return json.load(res).get('app') == 'eda-independiente'
    except Exception:
        return False

def main():
    if not ready():
        node=shutil.which('node.exe')
        if not node:
            raise RuntimeError('Instala Node.js 24 o posterior para iniciar EDa.')
        env=os.environ.copy()
        env['PATH']=os.pathsep.join([str(Path(sys.executable).parent),env.get('PATH',''),str(Path(env['LOCALAPPDATA'])/'Programs/OpenAI/Codex/bin')])
        proc=subprocess.Popen([node, str(ROOT/'iniciar.mjs')],cwd=ROOT,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW|subprocess.CREATE_NEW_PROCESS_GROUP)
        for _ in range(60):
            time.sleep(.25)
            if ready(): break
            if proc.poll() is not None: raise RuntimeError('Comprueba que el puerto 18428 esté libre y que Node.js esté actualizado. Prueba «node iniciar.mjs» desde la carpeta de EDa.')
        else: raise RuntimeError('El cuaderno no ha respondido a tiempo. Prueba a abrirlo de nuevo.')
    if '--solo-servidor' not in sys.argv:
        webbrowser.open(URL)
if __name__=='__main__':
    try: main()
    except Exception as exc:
        if '--solo-servidor' in sys.argv: raise
        from tkinter import messagebox
        messagebox.showerror('EDa · Cuaderno local',str(exc))

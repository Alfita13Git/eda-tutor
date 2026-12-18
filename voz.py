import base64,os,subprocess,re,shutil,tempfile,threading,sys
from pathlib import Path
FF=shutil.which('ffmpeg')
PS=r"""
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$sp=New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice=$sp.GetInstalledVoices() | Where-Object {$_.Enabled -and $_.VoiceInfo.Culture.Name -like 'es-*'} | Select-Object -First 1
if(-not $voice){throw 'Sin voz espanola'}
$sp.SelectVoice($voice.VoiceInfo.Name)
$sp.Rate=0
$sp.SetOutputToWaveFile($env:EDA_WAVE_PATH)
$sp.Speak([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine())))
$sp.Dispose()
"""
def proc(cmd,data,env=None,timeout=40):
    r=subprocess.run(cmd,input=data,capture_output=True,env=env,timeout=timeout,creationflags=subprocess.CREATE_NO_WINDOW)
    if r.returncode:raise ValueError('No se pudo procesar el audio en el PC. Prueba con texto o con el dictado del teclado.')
    return r.stdout
def speak(text):
    text=re.sub(r'[*#\x60~|]',' ',text[:1750]).strip()
    if not text:raise ValueError('Escribe una pregunta antes de reproducir.')
    with tempfile.TemporaryDirectory(prefix='EDaVoz') as tmp:
        f=Path(tmp)/'voz.wav'
        proc(['powershell.exe','-NoProfile','-NonInteractive','-Command',PS],base64.b64encode(text.encode())+b'\n',{**os.environ,'EDA_WAVE_PATH':str(f)})
        mp=proc([FF,'-v','error','-i',str(f),'-t','165','-ac','1','-ar','24000','-b:a','40k','-f','mp3','pipe:1'],None)
        if len(mp)<500:raise ValueError('El PC no ha generado audio.')
        return 'data:audio/mpeg;base64,'+base64.b64encode(mp).decode()
model=None
def listen(clip):
    global model
    import numpy as np
    raw=base64.b64decode(clip,validate=True)
    if raw[:4]==b'\x1aE\xdf\xa3':kind='webm'
    elif raw[4:8]==b'ftyp':kind='mov'
    elif raw[:4]==b'OggS':kind='ogg'
    else:raise ValueError('Formato de grabación no compatible. Usa el micrófono del teclado.')
    data=proc([FF,'-v','error','-protocol_whitelist','pipe','-f',kind,'-i','pipe:0','-t','31','-vn','-ac','1','-ar','16000','-f','f32le','pipe:1'],raw,timeout=15)
    audio=np.frombuffer(data,dtype=np.float32).copy()
    if len(audio)<4000 or np.abs(audio).max()<.004:raise ValueError('No se oye la pregunta. Acerca el micrófono y repite.')
    if model is None:
        import whisper,torch
        torch.set_num_threads(min(6,os.cpu_count() or 2))
        model=whisper.load_model(str(Path.home()/'.cache/whisper/small.pt'),device='cpu')
    result=model.transcribe(audio,language='es',fp16=False,temperature=0,beam_size=1,condition_on_previous_text=False)
    text=result['text'].strip()
    if not text:raise ValueError('No he entendido la grabación. Puedes usar el teclado.')
    return text
if __name__=='__main__':
    text='Tengo una duda sobre la cola de prioridad. ¿Cómo sé qué elemento sale primero?'
    audio=base64.b64decode(speak(text).split(',')[1])
    print('MP3',len(audio),flush=True)
    for fmt in ['webm','mp4']:
        clip=proc([FF,'-v','error','-i','pipe:0','-c:a','libopus' if fmt=='webm' else 'aac','-b:a','48k',*(['-movflags','frag_keyframe+empty_moov'] if fmt=='mp4' else []),'-f',fmt,'pipe:1'],audio)
        print(fmt,listen(base64.b64encode(clip)),flush=True)

"""Prueba las consultas con caras no visitadas en Chromium y WebKit, sin enviar los originales."""
import base64
import io
from pathlib import Path
from urllib.parse import urlsplit
from PIL import Image
from playwright.sync_api import sync_playwright

dist = Path(__file__).resolve().parents[1] / 'dist'


def check(engine):
    browser = engine.launch(headless=True)
    page = browser.new_page(viewport=dict(width=820, height=1180), has_touch=True)
    page.set_default_timeout(12000)
    errors, jobs, missing, packets = [], [], set(), []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def serve(route):
        path = urlsplit(route.request.url).path
        file = path.split('/')[-1] or 'index.html'
        if file == 'index.html':
            return route.fulfill(content_type='text/html', body=(dist/file).read_text(encoding='utf8')
                .replace('<html lang="es"', '<html data-hosted="yes" data-account="'+'a'*64+'" lang="es"'))
        if file in ('sync', 'session', 'tutor-pc', 'files'):
            return route.fulfill(json={'online':True,'pcTutor':{'online':True},'rows':[], 'conflicts':[], 'files':[]})
        if file == 'original':
            return route.fulfill(json={} if any(name in route.request.url for name in missing) else {'original':'a'*64})
        if path.startswith('/api/file/'):
            return route.fulfill(path=dist/'material'/file)
        if file == 'submit':
            jobs.append(route.request.post_data_json)
            return route.fulfill(json={'accepted':True})
        if file == 'packet':
            packets.append(route.request.post_data_json)
            return route.fulfill(json={'stored':True})
        if file == 'result':
            return route.fulfill(json={'answer':'Respuesta de prueba','status':'done'})
        if (dist/file).is_file():
            return route.fulfill(path=dist/file)
        return route.abort()

    page.route('**/*',serve)
    page.goto('https://eda.invalid/')
    page.wait_for_function('readyInk&&connected')
    page.evaluate("""()=>{
      state.place={task:118,sheet:1}
      launchTask(118)
      sheets[118].forEach((key,n)=>{
       inkBank['ink.118-'+key]=[{c:['#ff0000','#00ff00','#0000ff'][n],w:28,p:[80,100,10,340,100,10]}]
      })
      $('chatInput').value='¿Qué pone en la última cara?'
      $('talkSend').click()
    }""")
    page.wait_for_function('state.history[118]?.length===1')
    job=jobs[0]
    assert len(job['image'])==3 and sum(map(len,job['image']))<=1200000
    assert 'Lee las 3 caras' in job['query'] and 'visible es la 2' in job['query']
    assert page.evaluate('currentPaper.sheet')==1
    for n,src in enumerate(job['image']):
        pic=Image.open(io.BytesIO(base64.b64decode(src.split(',')[1])))
        w=page.evaluate('n=>originals[sheets[118][n]].w',n)
        pixel=pic.convert('RGB').getpixel((round(150*pic.width/w),round(100*pic.width/w)))
        assert pixel[n]>210 and sum(pixel)-pixel[n]<80, (pixel,n)
        assert pic.width<=2400 and pic.height<=4800 and pic.width>=800
    # Corregir debe funcionar aunque solo haya tinta en una cara distinta de la abierta.
    page.evaluate("""async()=>{
      inkBank[currentPaper.key]=[]
      await ask(118,'Corrige mi intento.')
    }""")
    page.wait_for_function('state.history[118]?.length===2')
    assert len(jobs)==2 and len(jobs[1]['image'])==3
    page.evaluate("""async()=>{await chatBridge(118,'Revisa el ejercicio.')}""")
    assert len(packets[0]['image'])==3 and page.locator('#handoff a[download]').count()==3
    page.evaluate('toolsBox.close()')
    missing.add(page.evaluate('originals[sheets[118][2]].img'))
    page.evaluate("ask(118,'Dame una pista.')")
    assert len(jobs)==2 and 'Falta la cara 3 de 3' in page.evaluate('state.feedback[118]'),page.evaluate('state.feedback[118]')
    missing.clear()
    page.evaluate("modal.close()")
    page.wait_for_function('active===-1')
    page.evaluate("""()=>{state.done[14]=true;launchTask(14)}""")
    sizes=page.evaluate("""async()=>{
      const images=await currentPaper.tutorImages()
      return Promise.all(images.map(async src=>[src.length,(await decodedSheet(src)).naturalWidth]))
    }""")
    assert len(sizes)==6 and sum(n for n,w in sizes)<=1200000 and min(w for n,w in sizes)>=720,sizes
    # Una consulta por ejercicio sin tener que abrir cada pestaña previamente.
    if engine.name=='chromium':
        counts=page.evaluate("""async()=>{
          const stats=[]
          for(const [id,keys] of sheets.entries()){
            if(!keys||keys.length<2)continue
            launchTask(id)
            const images=await currentPaper.tutorImages()
            stats.push([id,keys.length,images.length,images.reduce((sum,img)=>sum+img.length,0)])
          }
          return stats
        }""")
        assert len(counts)>=30 and all(n==actual and size<=1200000 for _,n,actual,size in counts),counts
        print(len(counts),'ejercicios verificados,',sum(n for _,n,_,_ in counts),'caras')
    assert not errors,errors
    print(engine.name,'Pregunta desde cara 2, anotaciones, corrección, paquete manual, cara ausente y simulacro de 6 caras OK',sizes)
    browser.close()


with sync_playwright() as pw:
    for engine in (pw.chromium,pw.webkit):
        check(engine)

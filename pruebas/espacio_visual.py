"""Espacio de estudio, panel del tutor y navegación en Playwright con Chromium y WebKit. Recursos locales."""
from pathlib import Path
from playwright.sync_api import sync_playwright

dist = Path(__file__).resolve().parents[1] / "dist"


def mock(route):
    name = route.request.url.split('?')[0].split('/')[-1] or "index.html"
    if name in ['sync', 'session', 'files']:
        return route.fulfill(json={'local': True, 'rows': [], 'conflicts': [], 'online': False, 'files': []})
    file = dist / 'material' / name if name.endswith('.png') else dist / name
    if file.is_file() and file.suffix in ('.js', '.html', '.css', '.svg', '.png'):
        return route.fulfill(path=file)
    return route.abort()


def check(engine):
    browser = engine.launch(headless=True)
    page = browser.new_page(viewport=dict(width=820, height=1180), has_touch=True)
    page.set_default_timeout(4500)
    page.route('**/*', mock)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('https://eda.invalid/')

    def rect(selector):
        return page.locator(selector).bounding_box()

    def settle():
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")

    def fit():
        settle()
        assert page.evaluate("""()=>{
            const s=document.querySelector('.sheetScroll').getBoundingClientRect()
            const p=$('studySide').getBoundingClientRect()
            const send=$('talkSend').getBoundingClientRect()
            return s.width>300 && s.height>110 && p.height>=300 && p.width>=310 &&
              (s.right<=p.left||s.bottom<=p.top) && p.bottom<=innerHeight+1 &&
              send.height>0 && send.bottom<=innerHeight+1 && modal.scrollTop===0 &&
              $('studySide').scrollWidth<=$('studySide').clientWidth+1
        }"""), (rect('.sheetScroll'),rect('#studySide'),rect('#talkSend'))

    for width,height in [(390,844),(820,1180),(1180,820)]:
        page.set_viewport_size(dict(width=width,height=height))
        for n in [5,0,1,2,3,4]:
            page.evaluate('n=>{tab=n;render()}', n)
            settle()
            assert page.evaluate("document.body.scrollWidth <= innerWidth+1"), (width,n)
            if n==2:
                page.fill('#materialQuery','arboles')
                assert page.locator('.resource:visible').count()==4
            if n==3:
                assert not page.is_visible('#classScreen') and not page.is_visible('#classText')
            if n==4 and width==820:
                assert page.evaluate("""Array.from(document.querySelectorAll('.practiceRow'))
                    .filter(b=>b.getBoundingClientRect().bottom<=innerHeight).length>=8""")
    page.set_viewport_size(dict(width=820,height=1180))
    page.evaluate("launchTask(1);startExercise(1)")
    page.wait_for_function('readyInk')
    assert rect('.sheetScroll')['height']>1000
    page.tap('#deskMenu')
    assert page.is_visible('#downloadInk') and page.is_visible('#anotherExercise')
    page.keyboard.press('Escape')
    assert not page.is_visible('#deskOptions') and page.is_visible('#paper')
    page.tap('#openTutor')
    page.fill('#chatInput','Mi pregunta')
    fit()
    old=rect('#studySide')['height']
    grip=rect('#deskGrip')
    page.mouse.move(400,grip['y']+10)
    page.mouse.down()
    page.mouse.move(400,grip['y']-70,steps=6)
    page.mouse.up()
    fit()
    assert rect('#studySide')['height']>old+60
    page.tap('#hidePanel')
    assert rect('.sheetScroll')['height']>1000
    # La ventana de escritorio nativa de Chromium bloquea el giro por protocolo.
    page.evaluate("()=>{HTMLElement.prototype.requestFullscreen=()=>Promise.reject(Error('unsupported'))}")
    page.tap('#inkScreen')
    page.tap('#pinQuestion')
    page.tap('#inkTutor')
    fit()
    assert page.is_visible('#pinnedQuestion') and page.input_value('#chatInput')=='Mi pregunta'
    page.tap('[data-side-tab="solution"]')
    assert page.is_visible('#getSolution')
    page.tap('[data-side-tab="tutor"]')
    page.set_viewport_size(dict(width=1180,height=820))
    fit()
    old=rect('#studySide')['width']
    page.locator('#deskGrip').press('ArrowLeft')
    assert rect('#studySide')['width']>=old+30
    page.tap('#inkTutor')
    assert not page.is_visible('#studySide') and rect('.sheetScroll')['width']==1180
    page.tap('#inkScreen')
    page.wait_for_function('!currentPaper.view.expanded()')
    page.tap('#openTutor')
    fit()
    assert rect('.sheetScroll')['height']>640
    page.evaluate("player('Prueba')")
    for mode in ('normal','compacto'):
        if mode=='compacto':
            page.tap('#foldMedia')
        fit()
        sheet,side=rect('.sheetScroll'),rect('#studySide')
        assert abs(sheet['y']+sheet['height']-side['y']-side['height'])<2,mode
    page.tap('#endMedia')
    page.evaluate('modal.close()')
    page.wait_for_function('!currentPaper')

    # Un solo editor visible, con borradores independientes de la respuesta enviada.
    sent = []
    def submit(route):
        sent.append(route.request.post_data_json)
        route.fulfill(json={'accepted':True})
    page.route('**/api/submit',submit)
    page.route('**/api/result?*',lambda route:route.fulfill(json={'status':'done','answer':'Revisa el orden.'}))
    page.route('**/api/sync?*',lambda route:route.fulfill(json={'online':True,'rows':[],'conflicts':[]}))
    page.evaluate('connected=true;launchTask(0)')
    assert page.locator('[data-side-tab]').all_inner_texts()==['Tutor','Solución']
    assert not page.locator('#openAttempt').count()
    page.tap('#toggleTrace')
    page.fill('[data-trace="1q"]','7')
    page.fill('#chatInput','Mi salida es 715')
    page.tap('[data-ask="0"]')
    page.wait_for_function("state.history[0]?.length===1")
    assert sent[0]['action']=='Corregir' and 'Mi salida es 715' in sent[0]['query'] and 'q = 7' in sent[0]['query']
    assert page.is_visible('#tutorLog') and not page.is_visible('#traceTable')
    assert page.input_value('#chatInput')==''
    page.fill('#chatInput','¿Y si cambio el orden?')
    page.tap('#editAnswer')
    assert page.is_visible('#attempt') and not page.is_visible('#chatInput')
    assert page.input_value('#attempt')=='Mi salida es 715'
    page.fill('#attempt','Ahora sale 751')
    page.tap('#editAnswer')
    assert page.input_value('#chatInput')=='¿Y si cambio el orden?'
    page.tap('#talkSend')
    page.wait_for_function("state.history[0]?.length===2")
    assert 'Ahora sale 751' in sent[1]['query'] and '¿Y si cambio el orden?' in sent[1]['query']
    assert page.evaluate("state.answers[0]==='Ahora sale 751' && state.trace['1q']==='7'")
    page.tap('#toggleTrace')
    assert page.input_value('[data-trace="1q"]')=='7'
    page.tap('#toggleTrace')
    page.fill('#chatInput','Una idea a medias')
    page.tap('[data-ask="1"]')
    page.wait_for_function("state.history[0]?.length===3")
    assert 'Una idea a medias' in sent[2]['query'] and page.input_value('#chatInput')=='Una idea a medias'
    fit()
    page.evaluate('modal.close()')
    page.wait_for_function('!currentPaper')
    page.evaluate('launchTask(6)')
    page.select_option('#drawingPage','1')
    assert page.evaluate("currentPaper.sheet===1 && document.querySelectorAll('#downloadInk').length===1")
    page.tap('#deskMenu')
    assert page.is_visible('#downloadInk')
    assert not errors, errors
    print(engine.name, '· seis vistas, filtros, separador, giro, tutor a pantalla completa y cambio de hoja OK')
    browser.close()


with sync_playwright() as pw:
    check(pw.chromium)
    check(pw.webkit)

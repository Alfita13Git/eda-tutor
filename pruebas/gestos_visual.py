"""Gestos de pizarra en Playwright con Chromium y WebKit. Recursos locales."""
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


with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    page = browser.new_page(viewport={'width': 820, 'height': 1180}, offline=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(4000)
    page.route('**/*', mock)
    page.goto('https://eda.invalid/')
    page.evaluate("launchTask(0);startExercise(0)")
    page.wait_for_function('readyInk')
    page.evaluate("()=>{HTMLElement.prototype.requestFullscreen=()=>Promise.reject(Error('unsupported'))}")
    page.tap('#pinQuestion')
    page.wait_for_function("currentPaper.view.expanded() && !$('pinnedQuestion').hidden")
    cdp = page.context.new_cdp_session(page)

    def touch(kind, *points):
        contacts = [dict(x=x, y=y, id=n+1, radiusX=5, radiusY=5) for n, (x, y) in enumerate(points)]
        cdp.send('Input.dispatchTouchEvent', dict(type='touch'+kind, touchPoints=contacts))
        page.evaluate("()=>new Promise(requestAnimationFrame)")

    def swipe(start, finish):
        touch('Start', *start)
        touch('Move', *finish)
        touch('End')

    def rect(selector='.pageInk'):
        return page.locator(selector).bounding_box()

    def strokes():
        return page.evaluate("inkBank[currentPaper.key]||[]")

    def pen(kind, x, y):
        cdp.send('Input.dispatchMouseEvent', dict(type='mouse'+kind, x=x, y=y, pointerType='pen',
                  button='left', buttons=0 if kind == 'Released' else 1, force=.6))

    before = rect()
    swipe([(310, 730), (510, 730)], [(210, 730), (610, 730)])
    after = rect()
    assert abs(after['width']/before['width']-2) < .02
    for axis, pos in [('x', 410), ('y', 730)]:
        assert abs(2*(pos-before[axis])-(pos-after[axis])) < 3
    assert page.evaluate('visualViewport.scale') == 1
    assert not strokes()
    for dx, dy in [(115, -123), (-115, 123)]:
        start = rect()
        swipe([(370, 700)], [(370+dx, 700+dy)])
        end = rect()
        assert abs(end['x']-start['x']-dx)<3 and abs(end['y']-start['y']-dy)<3
    upper = rect('#questionClip img')
    lower = rect()
    swipe([(310, 200), (510, 200)], [(260, 200), (560, 200)])
    assert abs(rect('#questionClip img')['width']/upper['width']-1.5) < .02
    assert rect()==lower
    swipe([(430, 200)], [(430, 100)])
    assert rect('#questionClip img')['y'] < upper['y']-90
    assert rect()==lower
    grip = rect('#questionGrip')
    swipe([(400, grip['y']+10)], [(400, grip['y']+88)])
    assert rect('#questionGrip')['y'] > grip['y']+60
    assert not strokes()
    pos = rect()
    pen('Pressed', 300, 770)
    pen('Moved', 370, 790)
    pen('Released', 400, 800)
    assert len(strokes())==1
    assert abs(strokes()[0]['p'][0]-(300-pos['x'])*1460/pos['width'])<2
    assert abs(strokes()[0]['p'][1]-(770-pos['y'])*1460/pos['width'])<2
    page.tap('#finger')
    swipe([(250, 720), (550, 720)], [(325, 720), (475, 720)])
    assert abs(rect()['width']-820)<3
    assert len(strokes())==1
    page.tap('#finger')
    page.tap('#zoom')
    pen('Pressed', 300, 780)
    pen('Moved', 348, 780)
    original = rect()
    swipe([(220, 850)], [(270, 790)])
    assert rect()==original
    swipe([(220, 850), (510, 850)], [(160, 800), (570, 800)])
    assert rect()['width'] > original['width']*1.35
    pen('Moved', 420, 810)
    pen('Released', 490, 870)
    assert len(strokes())==3
    # Tras girar la pantalla se mantiene la misma esquina de la respuesta.
    page.evaluate("()=>new Promise(requestAnimationFrame)")
    old = rect()
    top = rect('.sheetScroll')['y']
    page.set_viewport_size(dict(width=1180, height=820))
    page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    new = rect()
    assert abs((rect('.sheetScroll')['y']-new['y'])/new['width']-(top-old['y'])/old['width']) < .005
    assert abs(new['x']/new['width']-old['x']/old['width']) < .005
    assert page.is_visible('#pinnedQuestion')
    assert not errors, errors
    print('Chromium · zoom, desplazamiento, enunciado, separador, lápiz, palma y giro OK')
    browser.close()

with sync_playwright() as pw:
    browser = pw.webkit.launch(headless=True)
    page = browser.new_page(viewport={'width': 820, 'height': 1180}, has_touch=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(4000)
    page.route('**/*', mock)
    page.goto('https://eda.invalid/')
    page.evaluate("launchTask(0);startExercise(0)")
    page.wait_for_function('readyInk')
    page.evaluate("()=>{HTMLElement.prototype.requestFullscreen=()=>Promise.reject(Error('unsupported'))}")
    page.tap('#pinQuestion')
    page.wait_for_function("currentPaper.view.expanded() && !$('pinnedQuestion').hidden")
    assert page.locator('.instruments').bounding_box()['height'] < 70
    assert page.evaluate("""async()=>{
        const s=document.querySelector('.sheetScroll'), canvas=s.querySelector('canvas')
        const before=canvas.getBoundingClientRect()
        // Los eventos sintéticos no crean capturas de puntero nativas.
        s.setPointerCapture=()=>{}
        const emit=(type,id,x,y)=>canvas.dispatchEvent(new PointerEvent('pointer'+type,{
            pointerId:id,pointerType:'touch',clientX:x,clientY:y,bubbles:true,cancelable:true
        }))
        emit('down',1,300,800)
        emit('down',2,500,800)
        emit('move',1,250,800)
        emit('move',2,550,800)
        await new Promise(requestAnimationFrame)
        emit('up',2,550,800)
        emit('up',1,250,800)
        const r=canvas.getBoundingClientRect()
        return Math.abs(r.width/before.width-1.5)<.01 && Math.abs(1.5*(800-before.y)-(800-r.y))<3
    }""")
    page.tap('#zoom')
    assert abs(page.locator('.pageInk').bounding_box()['width']-820)<2
    assert not errors, errors
    print('WebKit · referencia, pellizco simulado y ajuste OK')
    browser.close()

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
    assert abs(rect()['width']-before['width'])<3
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
    page.close()

    page = browser.new_page(viewport={'width': 820, 'height': 1180}, offline=True, has_touch=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(4000)
    page.route('**/*', mock)
    page.goto('https://eda.invalid/')
    page.evaluate("launchTask(0);startExercise(0)")
    page.wait_for_function('readyInk')
    page.evaluate("()=>{HTMLElement.prototype.requestFullscreen=()=>Promise.reject(Error('unsupported'))}")
    cdp = page.context.new_cdp_session(page)

    def settle():
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    settle()
    sheet=rect('.sheetScroll')
    paper=rect()
    assert abs(paper['x']-sheet['x'])<3
    assert page.evaluate("document.querySelector('.sheetScroll').scrollWidth/document.querySelector('.sheetScroll').clientWidth")>4.99
    y=round(sheet['y']+160)
    def write(x,y):
        pen('Pressed',x,y)
        pen('Moved',x+30,y)
        pen('Released',x+65,y)
    swipe([(220,y)],[(540,y)])
    write(165,y)
    assert strokes()[0]['p'][0]<0
    swipe([(645,y)],[(64,y)])
    write(626,y+35)
    assert strokes()[1]['p'][0]>1460
    page.tap('#select')
    pen('Pressed',650,y+35)
    pen('Released',650,y+35)
    assert page.is_visible('#selectionActions')
    page.tap('#deleteInk')
    assert len(strokes())==1
    page.tap('#undo')
    page.tap('#pen')
    assert len(strokes())==2
    page.tap('#inkScreen')
    settle()
    for _ in range(10):
        page.evaluate("()=>{const s=document.querySelector('.sheetScroll');s.scrollTop=s.scrollHeight}")
        settle()
    assert page.evaluate('currentPaper.area.height')==913+12*1390
    write(350,880)
    assert strokes()[-1]['p'][1]>16000

    assert page.evaluate("""()=>{const c=document.querySelector('.pageInk canvas');return c.width*c.height < 10000000}""")
    page.evaluate("()=>{const s=document.querySelector('.sheetScroll');s.scrollLeft=s.querySelector('.pageInk').offsetWidth;s.scrollTop=0}")
    settle()
    assert page.evaluate("""()=>{
        const c=document.querySelector('.pageInk canvas'),r=c.getBoundingClientRect(),p=document.querySelector('.pageInk').getBoundingClientRect()
        const [x,y]=inkBank[currentPaper.key][0].p
        return c.getContext('2d').getImageData((p.x+(x+20)*p.width/1460-r.x)*c.width/r.width-2,
          (p.y+y*p.width/1460-r.y)*c.height/r.height-2,5,5).data.some(n=>n>0)
    }""")
    # El PNG debe incluir la tinta fuera de la vista, incluso cuando reduce la resolución.
    assert page.evaluate("""async()=>{
        const img=new Image()
        img.src=await currentPaper.snapshot(false)
        await img.decode()
        const c=document.createElement('canvas'), ctx=c.getContext('2d')
        c.width=img.width;c.height=img.height
        ctx.drawImage(img,0,0)
        const lines=inkBank[currentPaper.key]
        const left=lines[0].p[0]-32,right=lines[1].p[6]+32,bottom=lines[2].p[7]+100
        return img.height<=8000 && lines.every(({p})=>{
            const x=(p[3]-left)*c.width/(right-left),y=p[4]*c.height/bottom
            const px=ctx.getImageData(x-4,y-4,9,9).data
            return px.some((v,i)=>i%4===0 && px[i+2]>v+25)
        })
    }""")
    print('Cinco anchos, selección lateral, zona inferior, redibujado y PNG completo OK')
    page.evaluate("modal.close()")
    page.wait_for_function("!currentPaper")
    page.evaluate("launchTask(1)")
    # Un dedo ancho también debe desplazar la hoja, incluso en la zona recién expuesta.
    width_before = rect()['width']
    page.tap('#inkScreen')
    settle()
    assert abs(rect()['width']-width_before)<1
    assert not page.is_visible('#pinnedQuestion')
    assert abs(rect('.blankPaper')['y']-rect('.sheetScroll')['y'])<2
    for w,h in [(820,1180),(1180,820)]:
        page.set_viewport_size(dict(width=w,height=h))
        settle()
        start = rect()
        assert abs(start['width']-width_before)<1
        for kind,x1,y1 in [('Start',410,530),('Move',245,380)]:
            cdp.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=[dict(x=x1,y=y1,radiusX=29,radiusY=29,id=1)]))
        touch('End')
        assert abs(rect()['x']-start['x']+165)<3
        assert abs(rect()['y']-start['y']+150)<3
        count=len(strokes())
        for x,y in [(10,rect('.sheetScroll')['y']+12),(w-10,rect('.sheetScroll')['y']+12),(10,h-12),(w-10,h-12)]:
            pen('Pressed',x,y)
            pen('Moved',x,y+3)
            pen('Released',x,y+6)
        assert len(strokes())==count+4, (w,h,errors)
    page.tap('#inkScreen')
    settle()
    page.tap('#zoom')
    width_before=rect()['width']
    page.tap('#inkScreen')
    settle()
    assert abs(rect()['width']-width_before)<1
    assert not errors,errors
    print('Anchura estable, dedo ancho, esquinas y giro OK')
    assert not errors,errors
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
        const before=canvas.parentElement.getBoundingClientRect()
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
        const r=canvas.parentElement.getBoundingClientRect()
        return Math.abs(r.width/before.width-1.5)<.01 && Math.abs(1.5*(800-before.y)-(800-r.y))<3
    }""")
    page.tap('#zoom')
    assert abs(page.locator('.pageInk').bounding_box()['width']-page.evaluate('currentPaper.view.baseWidth'))<2
    assert not errors, errors
    # Reproducir la pérdida de captura de puntero usando solo la lista táctil de Safari.
    assert page.evaluate("""async()=>{
        const s=document.querySelector('.sheetScroll'), canvas=s.querySelector('canvas')
        const before=s.scrollTop,x=s.scrollLeft
        const send=(type,contacts)=>{
            const ev=new Event(type,{bubbles:true,cancelable:true})
            Object.defineProperty(ev,'touches',{value:contacts.map(([id,x,y])=>({
                target:canvas,identifier:id,clientX:x,clientY:y,radiusX:31,radiusY:31,touchType:'direct'
            }))})
            canvas.dispatchEvent(ev)
        }
        send('touchstart',[[1,360,760]])
        send('touchmove',[[1,265,695]])
        send('touchend',[])
        if(Math.abs(s.scrollTop-before-65)>2||Math.abs(s.scrollLeft-x-95)>2)return false
        const w=canvas.parentElement.getBoundingClientRect().width
        send('touchstart',[[3,150,775],[4,450,775]])
        send('touchmove',[[3,75,775],[4,525,775]])
        send('touchcancel',[])
        await new Promise(requestAnimationFrame)
        return Math.abs(canvas.parentElement.getBoundingClientRect().width/w-1.5)<.01 && !inkBank[currentPaper.key]?.length
    }""")
    print('WebKit · referencia, pellizco simulado y ajuste OK')
    browser.close()

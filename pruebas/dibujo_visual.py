"""Prueba local sin red. Requiere Playwright con Chromium."""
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
    for width, height, native in [(1180, 860, True), (820, 1180, False), (1024, 768, False), (390, 844, False)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, offline=True, has_touch=not native)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(4000)
        page.route('**/*', mock)
        page.goto('https://eda.invalid/')
        page.evaluate("launchTask(0);startExercise(0)")
        page.wait_for_function('readyInk')
        if not native:
            page.evaluate("()=>{HTMLElement.prototype.requestFullscreen=()=>Promise.reject(Error('unsupported'))}")
        original = page.locator('.pageInk').bounding_box()['width']
        page.click('#inkScreen')
        if native:
            page.wait_for_function("document.fullscreenElement===document.querySelector('.bookDesk')")
        page.wait_for_function("currentPaper.view.expanded()")
        assert page.is_visible('#drawingTime') and ':' in page.inner_text('#drawingTime')
        assert page.evaluate("""()=>{
            const b=$('paper'), t=b.querySelector('.instruments'), s=b.querySelector('.sheetScroll')
            return b.offsetWidth===innerWidth && b.offsetHeight===innerHeight &&
              t.scrollWidth<=t.clientWidth+1 && s.clientHeight>innerHeight*.70 &&
              getComputedStyle(b.querySelector('.blankPaper')).backgroundColor==='rgb(255, 255, 255)'
        }"""), width
        assert abs(page.locator('.pageInk').bounding_box()['width'] - original)<1
        assert not page.is_visible('#pinnedQuestion')
        assert page.evaluate("""()=>{
            const s=document.querySelector('.sheetScroll').getBoundingClientRect()
            const r=document.querySelector('.blankPaper').getBoundingClientRect()
            return Math.abs(s.top-r.top)<2 && s.left===0 && s.right===innerWidth && s.bottom===innerHeight
        }""")
        page.click('#pinQuestion')
        page.wait_for_function("$('jumpInk').dataset.up==='true'")
        assert page.is_visible('#pinnedQuestion')
        y = page.locator('.sheetScroll').bounding_box()['y'] + 90
        page.mouse.move(100, y)
        page.mouse.down()
        page.mouse.move(222, y + 16, steps=6)
        page.mouse.up()
        assert page.evaluate('inkBank[currentPaper.key].length') == 1
        page.click('#jumpInk')
        assert not page.is_visible('#pinnedQuestion')
        assert page.evaluate("document.querySelector('.sheetScroll').scrollTop") == 0
        page.click('#jumpInk')
        if native:
            page.click('#inkScreen')
        else:
            page.keyboard.press('Escape')
        page.wait_for_function('modal.open && !currentPaper.view.expanded()')
        assert page.evaluate("inkBank[currentPaper.key].length===1")
        assert page.evaluate("""()=>{
            const b=document.querySelector('.blankPaper').getBoundingClientRect()
            return b.top<innerHeight && b.top>=0
        }"""), width
        page.evaluate('modal.close()')
        page.wait_for_function('!currentPaper')
        page.evaluate('launchTask(6)')
        page.click('#inkScreen')
        page.select_option('#drawingPage', '1')
        assert page.evaluate("currentPaper.sheet===1 && currentPaper.view.expanded()")
        page.click('#inkScreen')
        page.wait_for_function('modal.open && !currentPaper.view.expanded()')
        assert not errors, errors
        print(width, height, 'nativa' if native else 'ventana', 'OK')
        page.close()
    browser.close()

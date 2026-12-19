"""Prueba opcional sin red. Requiere Playwright para Python y Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parents[1] / "dist"
REPLY = r"""\\[ T(4)=9 \quad \checkmark \\] **Peor caso** \\[ T(4)=6\cdot4+6=30 \quad \checkmark \\]
**Caso medio** Calculamos la media directamente:
\\[ \frac{9+15+21+27+30}{5} =\frac{102}{5}=20,4 \\]
Y sustituimos en nuestra función exacta:
\\[ 3\cdot4+9-\frac{3}{4+1} =21-0,6=20,4 \quad \checkmark \\]"""


def serve(route):
    name = route.request.url.split("?")[0].split("/")[-1] or "index.html"
    if name in ("sync", "session", "files"):
        return route.fulfill(json=dict(local=True, rows=[], conflicts=[], online=False, files=[]))
    file = DIST / name
    if file.is_file() and file.suffix in (".js", ".html", ".css", ".svg"):
        return route.fulfill(path=file)
    return route.abort()


def check_panel(page):
    page.wait_for_function("""() => {
        const panel=$('studySide'), log=$('tutorLog'), send=$('talkSend').getBoundingClientRect()
        return log.clientHeight>=100 && log.scrollHeight>5000 &&
            panel.clientHeight===panel.scrollHeight && send.bottom<=innerHeight &&
            send.top>document.querySelector('.studyHeader').getBoundingClientRect().bottom
    }""", timeout=2500)
    assert page.locator("#tutorLog article").count() == 25
    assert page.locator("#tutorLog mfrac").count() == 75
    assert page.evaluate("Array.from(document.querySelectorAll('#feedback .mathBlock')).every(n=>n.scrollWidth<=n.clientWidth+1)")


with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    page = browser.new_page(offline=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", serve)
    page.goto("https://eda.invalid/")
    page.evaluate("""raw=>{
        launchTask(1)
        state.history[1]=Array.from({length:25},(_,i)=>({kind:'tutor',q:'Pregunta '+i,a:raw}))
        feedback(1)
    }""", REPLY)
    for width, height in [(1024, 768), (390, 844), (820, 1040), (1366, 768)]:
        page.set_viewport_size(dict(width=width, height=height))
        page.evaluate("""()=>{
            document.documentElement.classList.toggle('dark',innerWidth<900)
            selectSide('attempt')
            modal.scrollTop=0
            selectSide('tutor')
        }""")
        check_panel(page)
        pos = page.evaluate("()=>{$('tutorLog').scrollTop=232;return [$('tutorLog').scrollTop,modal.scrollTop]}")
        page.evaluate("raw=>{state.history[1].push({q:'Nueva pregunta',a:raw});feedback(1)}", REPLY)
        assert page.evaluate("[$('tutorLog').scrollTop,modal.scrollTop]") == pos
        assert page.locator("#jumpLatest").inner_text().startswith("Nueva")
        page.locator("#jumpLatest").click()
        assert page.locator("#jumpLatest").is_hidden()
        page.evaluate("state.history[1].pop();feedback(1)")
        page.locator("#chatInput").focus()
        for h in (430, height):
            page.set_viewport_size(dict(width=width, height=h))
            page.wait_for_function("short=>$('studySide').dataset.short===String(short)", arg=h==430, timeout=2500)
            check_panel(page)
            page.locator("#moreTutor").click()
            assert page.locator("#doubt").is_visible() and page.locator(".mentorActions").is_visible()
            page.locator("#moreTutor").click()
        print(f"{width} x {height} · historial, fórmulas, escritura y altura reducida OK")
    browser.close()
    assert not errors, errors

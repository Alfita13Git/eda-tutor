"""Pausas con reloj simulado, sin esperas reales, en Chromium y WebKit."""
from pathlib import Path
from playwright.sync_api import sync_playwright

dist = Path(__file__).resolve().parents[1] / 'dist'


def mock(route):
    name = route.request.url.split('?')[0].split('/')[-1] or 'index.html'
    if name in ['sync','session','files']:
        return route.fulfill(json={'local':True,'rows':[],'conflicts':[],'online':False,'files':[]})
    file = dist/'material'/name if name.endswith('.png') else dist/name
    if file.is_file() and file.suffix in ('.js','.css','.html','.svg','.png'):
        return route.fulfill(path=file)
    return route.abort()


def check(engine):
    browser=engine.launch(headless=True)
    page=browser.new_page(viewport=dict(width=820,height=1180),has_touch=True)
    page.set_default_timeout(6000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.route('**/*',mock)
    page.add_init_script('window.now=Date.now(); Date.now=()=>window.now')
    page.goto('https://eda.invalid/')
    page.wait_for_function('readyInk')
    js=page.evaluate
    js("""()=>{
        window.advance=minutes=>{window.now+=minutes*60000;tick()}
        window.fresh=(settings={})=>{
            state.pomodoro={...defaultPomodoro,...settings}
            delete state.sessionTime
            state.timings=[];state.done={}
            setPhase(0,false);tick()
        }
        fresh();launchTask(1)
    }""")
    page.tap('#pomoMini')
    form=page.locator('#pomForm')
    for w,h in [(820,1180),(1024,768),(390,844),(320,640)]:
        page.set_viewport_size(dict(width=w,height=h))
        assert js("toolsBox.scrollWidth<=toolsBox.clientWidth+1"),(w,js('[toolsBox.scrollWidth,toolsBox.clientWidth]'))
    page.set_viewport_size(dict(width=820,height=1180))
    rule=form.locator('select')
    rule.select_option('tasks')
    assert form.locator('[name=longMinutes]').is_hidden()
    assert form.locator('[name=longTasks]').is_visible()
    rule.select_option('time')
    assert form.locator('[name=longTasks]').is_hidden()
    form.locator('[name=longMinutes]').fill('60')
    form.locator('[name=perExercise]').uncheck()
    form.locator('.primary').click()
    assert js("prefs().longMinutes===60&&!prefs().perExercise&&prefs().rule==='time'")
    page.tap('#pomoMini')
    page.tap('#restorePom')
    form.locator('.primary').click()
    # La pausa del ejercicio no suma, ni siquiera si se supera el objetivo original.
    js('startExercise(1);advance(25);toggleExercise(1);advance(40);toggleExercise(1);advance(24)')
    assert js('!longReason(prefs())')
    js('advance(1)')
    assert js("!!state.sessionTime.since&&$('pomoToggle').textContent==='Descansar'")
    page.tap('#finishTask')
    assert js("timer.kind==='Pausa larga'&&!timer.end&&state.timings.at(-1).seconds===3000")
    assert page.locator('#takeRest').is_visible()
    page.tap('#takeRest')
    page.wait_for_function('active===-1')
    assert js("timer.end===Date.now()+900000&&!prefs().finished.length&&!longReason(prefs())")
    js('advance(15)')
    assert js("timer.kind==='Estudio'&&!timer.end")
    # El objetivo predeterminado admite tres ejercicios de media hora.
    js('fresh()')
    for i in [1,2,3]:
        js(f'launchTask({i});startExercise({i});advance(30);finishExercise({i})')
        assert js('prefs().finished.length')==i
        assert js("!!$('takeRest')")== (i==3)
        page.tap('#leaveTask')
        page.wait_for_function('active===-1')
        assert js('prefs().finished.length')==i
    assert js("timer.kind==='Pausa larga'&&!!prefs().ready")
    js('takeLongRest();advance(15);state.done[3]=true;recordDay(3)')
    assert js('prefs().finished.length===0')
    # Los minutos simultáneos de ambos relojes se cuentan una sola vez.
    js("""fresh({rule:'time',perExercise:false,longMinutes:50,minutes:[90,5,20]})
          toggle();startExercise(1);advance(20);recordExercise(1,true)
          startExercise(2);advance(20);toggle();toggleExercise(2);advance(35)""")
    assert js('restMinutes(prefs())===40&&!longReason(prefs())')
    js("toggleExercise(2);advance(10);recordExercise(2,true)")
    assert js("timer.kind==='Pausa larga'&&timer.len===1200&&!timer.end")
    js('takeLongRest();advance(20)')
    # Una pausa iniciada mientras se sigue trabajando congela el ejercicio.
    js("fresh({rule:'time',longMinutes:10});startExercise(1);advance(10);takeLongRest();advance(15)")
    assert js("!state.sessionTime.since&&elapsedExercise(state.sessionTime)===600000&&!longReason(prefs())")
    js("toggleExercise(1);advance(2);recordExercise(1,true)")
    assert js('!longReason(prefs())')
    # El guardado parcial al cambiar de problema no cuenta como entrega.
    js("fresh({rule:'tasks',longTasks:2,autoRest:true});startExercise(1);advance(70);recordExercise(1)")
    assert js("!longReason(prefs())&&prefs().finished.length===0")
    js("state.done[2]=true;recordDay(2);recordDay(2);state.done[3]=true;recordDay(3)")
    assert js("timer.kind==='Pausa larga'&&timer.end>0&&!prefs().finished.length")
    js("fresh({rule:'blocks',rounds:2});toggle();advance(25)")
    assert js("timer.kind==='Pausa corta'")
    js("toggle();advance(5);toggle();advance(25)")
    assert js("timer.kind==='Pausa larga'&&!timer.end")
    js("fresh({rule:'time',longMinutes:45,autoRest:true});toggle();advance(25);advance(5);toggle();advance(20)")
    assert js("timer.kind==='Pausa larga'&&timer.end===Date.now()+900000")
    assert not errors,errors
    print(engine.name,'OK · ajustes, 50 min, 3 ejercicios, simultaneidad, pausas, reinicio, conteo único, modo clásico y automático')
    browser.close()


with sync_playwright() as pw:
    for engine in (pw.chromium,pw.webkit):
        check(engine)

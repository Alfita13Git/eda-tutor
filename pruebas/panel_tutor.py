"""Pruebas aisladas de Windows. No cambian el inicio del usuario ni su tutor."""
from pathlib import Path
import json
import sys
import tempfile
import time
import tkinter as tk
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import panel_tutor as panel


def wait_for(predicate):
    for _ in range(80):
        if predicate():
            return
        time.sleep(.1)
    raise AssertionError('No se produjo el cambio de estado esperado')


with tempfile.TemporaryDirectory(prefix='EDa - prueba á ') as tmp:
    folder = Path(tmp)
    startup = panel.startup
    assert not startup(folder=folder)
    assert startup('on', folder)
    assert startup('on', folder)
    assert len(list(folder.glob('*.lnk'))) == 1
    assert not startup('off', folder)
    assert not startup('off', folder)
    other = folder / 'EDa - Tutor al iniciar.lnk'
    panel.link(other, panel.PANEL, 'on')
    saved = other.read_bytes()
    try:
        startup('off', folder)
    except OSError:
        pass
    else:
        raise AssertionError('Se dejó modificar un acceso de otro destino')
    assert other.read_bytes() == saved
    other.unlink()
    print('Accesos directos · activar, desactivar y preservar otros destinos OK')

    (folder / 'enlace.json').write_text('{}')
    launch = folder / 'Tutor de prueba.pyw'
    launch.write_text("""
import msvcrt, time, json
from pathlib import Path
folder = Path(__file__).parent
with (folder/'proceso.lock').open('w+b') as fh:
    msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
    (folder/'estado.json').write_text(json.dumps({'status':'idle','updated':time.time()}))
    for _ in range(300):
        if (folder/'detener').exists():break
        time.sleep(.1)
""")
    root = tk.Tk()
    root.withdraw()
    running, status, stop = panel.running, panel.status, panel.stop
    try:
        with patch.object(panel,'DATA',folder), patch.object(panel,'LAUNCH',launch), \
             patch.object(panel,'running',lambda *args: running(folder)), \
             patch.object(panel,'status',lambda: status(folder)), \
             patch.object(panel,'stop',lambda: stop(folder)), \
             patch.object(panel,'startup',lambda mode: startup(mode,folder)):
            win = panel.Panel(root)
            root.update()
            assert 'Detenido' in win.status.get()
            win.button.invoke()
            wait_for(lambda: status(folder) == (True,'idle'))
            win.draw()
            assert 'Conectado' in win.status.get()
            assert win.button['text'] == 'Detener tutor'
            win.check.invoke()
            assert startup(folder=folder) and running(folder)
            win.check.invoke()
            assert not startup(folder=folder) and running(folder)
            win.button.invoke()
            wait_for(lambda: not running(folder))
            win.draw()
            assert win.button['text'] == 'Iniciar tutor'
            print('Panel · iniciar y detener un proceso aislado, actualizar estado y cambiar inicio automático OK')
    finally:
        (folder/'detener').touch()
        root.destroy()
        wait_for(lambda: not running(folder))

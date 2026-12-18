"""Panel de control del tutor personal. No abre ni cambia la sesión de Codex."""
import ctypes
import json
import msvcrt
import os
from pathlib import Path
import subprocess
import sys
import time
import tkinter as tk
from tkinter import messagebox, ttk
import webbrowser

BASE = Path(__file__).resolve().parent
DATA = Path(os.environ['LOCALAPPDATA']) / 'EDaIndependiente' / 'tutor-web'
PYTHONW = Path(sys.executable).with_name('pythonw.exe')
LAUNCH = BASE / 'Iniciar tutor EDa.pyw'
PANEL = BASE / 'Tutor EDa.pyw'
ICON = DATA / 'tutor.ico'
WEB = 'https://eda-cuaderno.eda-independiente.workers.dev/'
TITLE = 'Tutor EDa'
BG = '#f4f4fb'
INK = '#21223a'
DIM = '#595c76'
PURPLE = '#5943d0'


def shell_folder(number):
    buf = ctypes.create_unicode_buffer(32768)
    if ctypes.windll.shell32.SHGetFolderPathW(None, number, None, 0, buf):
        raise OSError('Windows no ha devuelto la carpeta solicitada.')
    return Path(buf.value)


def running(folder=DATA):
    """El bloqueo lo mantiene el proceso, aunque se cierre el panel o cambie su PID."""
    lock = folder / 'proceso.lock'
    if not lock.exists():
        return False
    with lock.open('r+b') as handle:
        try:
            msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError as exc:
            if exc.errno in (13, 36):
                return True
            raise
        msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
    return False


def status(folder=DATA):
    try:
        record = json.loads((folder / 'estado.json').read_text())
    except (OSError, ValueError):
        record = {}
    code = record.get('status', '')
    if not running(folder):
        return False, code if code in ('revisar-sesion', 'http-401', 'http-403') else 'detenido'
    if (folder / 'detener').exists():
        return True, 'deteniendo'
    if time.time() - record.get('updated', 0) > 65 and code != 'corrigiendo':
        return True, 'comprobando'
    return True, code or 'iniciando'


def start():
    if running():
        return
    if not (DATA / 'enlace.json').is_file():
        raise OSError('Falta la configuración privada del tutor en este PC.')
    if not LAUNCH.is_file():
        raise OSError('No se encuentra el iniciador del tutor.')
    subprocess.Popen([str(PYTHONW), '-X', 'utf8', str(LAUNCH)], cwd=BASE,
                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                     creationflags=subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP)


def stop(folder=DATA):
    if running(folder):
        (folder / 'detener').touch()


# Solo crea o quita el acceso directo propio del usuario. Mantiene otros accesos intactos.
LINK_SCRIPT = r"""
$ErrorActionPreference = 'Stop'
$path = $env:EDA_LINK_PATH
$target = $env:EDA_LINK_TARGET
$argsText = $env:EDA_LINK_ARGS
$mode = $env:EDA_LINK_MODE
$shell = New-Object -ComObject WScript.Shell
$exists = Test-Path -LiteralPath $path
if ($exists) {
    $old = $shell.CreateShortcut($path)
    if ($old.TargetPath -ne $target -or $old.Arguments -ne $argsText) {
        Write-Output 'conflict'
        exit 0
    }
}
if ($mode -eq 'off' -and $exists) {
    Remove-Item -LiteralPath $path -ErrorAction Stop
} elseif ($mode -eq 'on' -and -not $exists) {
    $link = $shell.CreateShortcut($path)
    $link.TargetPath = $target
    $link.Arguments = $argsText
    $link.Description = $env:EDA_LINK_DESCRIPTION
    $link.WorkingDirectory = $env:EDA_LINK_WORKDIR
    $link.IconLocation = $env:EDA_LINK_ICON
    $link.Save()
}
if (Test-Path -LiteralPath $path) {
    $saved = $shell.CreateShortcut($path)
    if ($saved.TargetPath -ne $target -or $saved.Arguments -ne $argsText) { throw 'Enlace no valido' }
    Write-Output 'on'
} else { Write-Output 'off' }
"""


def link(path, script, mode='check'):
    env = dict(os.environ, EDA_LINK_PATH=str(path), EDA_LINK_TARGET=str(PYTHONW),
               EDA_LINK_ARGS=subprocess.list2cmdline(['-X', 'utf8', str(script)]),
               EDA_LINK_DESCRIPTION='EDa · Tutor personal' if script == PANEL else 'EDa · Iniciar el tutor al entrar en Windows',
               EDA_LINK_WORKDIR=str(BASE), EDA_LINK_ICON=str(ICON)+',0', EDA_LINK_MODE=mode)
    proc = subprocess.run(['powershell.exe', '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', LINK_SCRIPT],
                          env=env, capture_output=True, timeout=12, creationflags=subprocess.CREATE_NO_WINDOW)
    result = proc.stdout.strip()
    if result == b'conflict':
        raise OSError('Ya existe un acceso distinto con ese nombre. Se ha conservado.')
    if proc.returncode or result not in (b'on', b'off') or (mode != 'check' and result.decode() != mode):
        raise OSError('No se pudo verificar el acceso directo de Windows.')
    return result == b'on'


def startup(mode='check', folder=None):
    return link((folder or shell_folder(7)) / 'EDa - Tutor al iniciar.lnk', LAUNCH, mode)


def install():
    from PIL import Image, ImageDraw
    DATA.mkdir(parents=True, exist_ok=True)
    icon = Image.new('RGBA', (256, 256))
    draw = ImageDraw.Draw(icon)
    draw.rounded_rectangle((5, 5, 251, 251), 61, fill=PURPLE)
    for x, y in ((75, 181), (181, 181)):
        draw.line((128, 77, x, y), fill='#d4ceff', width=14)
        draw.ellipse((x-24, y-24, x+24, y+24), fill='white')
    draw.ellipse((97, 44, 159, 106), fill='#88efd6')
    icon.save(ICON, sizes=[(i, i) for i in (16, 24, 32, 48, 64, 128, 256)])
    desktop = shell_folder(16) / 'Tutor EDa.lnk'
    link(desktop, PANEL, 'on')
    return desktop


LABELS = {
    'idle': ('Conectado', 'Listo para recibir ejercicios del iPad o del PC.', '#087657'),
    'corrigiendo': ('Corrigiendo', 'El tutor está preparando una respuesta.', '#5041c4'),
    'paused': ('En pausa', 'Reanúdalo en la web desde Ajustes → Cuenta del tutor.', '#925002'),
    'detenido': ('Detenido', 'El cuaderno sigue disponible en modo manual.', DIM),
    'iniciando': ('Iniciando…', 'Comprobando la sesión del tutor.', PURPLE),
    'deteniendo': ('Deteniendo…', 'Esperando a que se cierre la conexión.', DIM),
    'verify': ('Sin verificar', 'Vincula Google en tu cuenta de EDa.', '#925002'),
    'revisar-sesion': ('Revisa la sesión', 'Comprueba la cuenta de ChatGPT del tutor.', '#a12d40'),
    'sin-conexion': ('Sin conexión', 'El tutor volverá a intentarlo automáticamente.', '#925002'),
    'comprobando': ('Comprobando…', 'A la espera de una señal del PC.', DIM)
}


class Panel:
    def __init__(self, root):
        self.root = root
        root.title(TITLE)
        root.resizable(False, False)
        root.configure(bg=BG)
        if ICON.exists():
            root.iconbitmap(str(ICON))
        self.pending = 0
        self.auto = tk.BooleanVar()
        self.status = tk.StringVar()
        self.detail = tk.StringVar()
        self.hint = tk.StringVar()
        wrap = tk.Frame(root, bg=BG, padx=24, pady=21)
        wrap.pack()
        tk.Label(wrap, text='Tutor EDa', font=('Segoe UI', 19, 'bold'), fg=INK, bg=BG).pack(anchor='w')
        card = tk.Frame(wrap, bg='white', padx=17, pady=15, highlightthickness=1, highlightbackground='#dedfec')
        card.pack(fill='x', pady=(13, 15))
        self.badge = tk.Label(card, textvariable=self.status, font=('Segoe UI', 12, 'bold'), bg='white', anchor='w')
        self.badge.pack(fill='x')
        tk.Label(card, textvariable=self.detail, bg='white', fg=DIM, font=('Segoe UI', 10),
                 width=45, wraplength=350, justify='left', anchor='w').pack(fill='x', pady=(4, 14))
        self.button = tk.Button(card, command=self.toggle, relief='flat', cursor='hand2', bd=0, pady=9,
                                fg='white', activeforeground='white', font=('Segoe UI', 11, 'bold'))
        self.button.pack(fill='x')
        ttk.Style(root).configure('Tutor.TCheckbutton', font=('Segoe UI', 10, 'bold'), background=BG, foreground=INK)
        self.check = ttk.Checkbutton(wrap, text='Iniciar el tutor al entrar en Windows', variable=self.auto,
                                     command=self.change_auto, style='Tutor.TCheckbutton')
        self.check.pack(anchor='w')
        tk.Label(wrap, textvariable=self.hint, bg=BG, fg=DIM, font=('Segoe UI', 9),
                 justify='left', wraplength=380).pack(anchor='w', pady=(4, 15))
        tk.Button(wrap, text='Abrir cuaderno web  ↗', font=('Segoe UI', 10, 'bold'), relief='flat', cursor='hand2',
                  bg='#e6e2fc', fg='#4832ac', pady=6, bd=0, command=lambda: webbrowser.open(WEB)).pack(fill='x')
        tk.Label(wrap, text='Cerrar este panel no detiene el tutor.', font=('Segoe UI', 9), fg=DIM, bg=BG).pack(pady=(11, 0))
        self.change_auto(read_only=True)
        self.refresh()

    def change_auto(self, read_only=False):
        before = not self.auto.get()
        try:
            active = startup('check' if read_only else ('on' if self.auto.get() else 'off'))
            self.auto.set(active)
            self.hint.set('Se iniciará en segundo plano al abrir tu sesión.' if active else 'Inicio manual. Puedes activarlo cuando lo necesites.')
        except (OSError, subprocess.SubprocessError) as err:
            self.auto.set(before if not read_only else False)
            if read_only:
                self.check.state(['disabled'])
            self.hint.set(str(err) if isinstance(err, OSError) else 'Windows no respondió a tiempo.')

    def toggle(self):
        try:
            active, code = status()
            if active:
                if code == 'corrigiendo' and not messagebox.askyesno(TITLE, 'Hay una corrección en curso. ¿Quieres interrumpirla y detener el tutor?', parent=self.root):
                    return
                stop()
            else:
                start()
                self.pending = time.monotonic() + 6
            self.draw()
        except OSError as exc:
            messagebox.showerror(TITLE, str(exc), parent=self.root)

    def draw(self):
        active, code = status()
        if active:
            self.pending = 0
        elif time.monotonic() < self.pending:
            code = 'iniciando'
        name, detail, color = LABELS.get(code, ('Error de conexión', 'Comprueba el enlace del tutor con EDa.', '#a12d40'))
        self.status.set('●  ' + name)
        self.detail.set(detail)
        self.badge.configure(fg=color)
        self.button.configure(text='Detener tutor' if active else 'Iniciar tutor',
                              bg='#a12d40' if active else PURPLE, activebackground='#831c30' if active else '#432cad',
                              state='disabled' if code in ('iniciando', 'deteniendo') else 'normal')

    def refresh(self):
        try:
            self.draw()
        except OSError:
            self.status.set('Estado no disponible')
            self.button.configure(state='disabled')
        self.root.after(1500, self.refresh)


def main():
    ctypes.windll.user32.SetProcessDPIAware()
    root = tk.Tk()
    Panel(root)
    root.mainloop()


if __name__ == '__main__':
    if sys.argv[1:] == ['--instalar']:
        print(install())
    else:
        main()

# EDa · Cuaderno independiente

Haz doble clic en **Abrir EDa independiente.pyw** y entra en [el cuaderno de este PC](http://127.0.0.1:18428/). La aplicación usa un único perfil de estudio local. Para darle nombre, pulsa **Mi perfil → Registrar mi perfil**. Cualquier persona que utilice tu sesión de Windows puede abrirlo. No lo expongas a Internet.

## Qué se conserva

- El cuaderno se guarda en `%LOCALAPPDATA%\EDaIndependiente\cuaderno.sqlite` y los PNG de las entregas se guardan en la misma carpeta. El navegador también mantiene una copia de trabajo. Espera a ver «Guardado en este PC» antes de cerrar.
- **Mi perfil → Descargar copia** exporta datos, trazos, conversaciones y registro. Al importar, se añaden los campos que falten y se conservan los existentes. El registro histórico se puede consultar en el JSON exportado. No se recrean eventos antiguos en el registro local. Los archivos adjuntos independientes y las sesiones de Codex quedan fuera de la copia.
- El primer arranque en esta carpeta recupera la tarea marcada en el último estado observado, si existe el archivo de continuidad y la base está vacía. El progreso personal se guarda fuera del repositorio.
- El [plan original de PC y iPad](https://eda-plan-22dic-k7q6.grainybasket17.chatgpt.site/) conserva su propia base sincronizada. Esta edición local es para el PC. No tiene acceso automático a la base del sitio original.

## Cuenta del tutor

Pulsa **Cuenta del tutor** o **Vincular ChatGPT**. «Usar sesión de Codex» usa el inicio de sesión de Codex CLI en este PC. «Vincular otra cuenta» inicia el acceso oficial en el navegador con un directorio de Codex aparte. Completa tú el acceso y vuelve a la página. El cuaderno no pide contraseñas. «Usar sin IA» desactiva el envío automático de consultas al tutor y conserva las sesiones. Para utilizar ChatGPT a mano puedes copiar la consulta, descargar el PNG y pegar la respuesta.

Al pedir una corrección o pista se usan el contexto de la pregunta, los recortes del ejercicio y la hoja visible. La IA requiere conexión, Codex CLI con acceso de ChatGPT y cuota disponible en la cuenta escogida. No hay rotación automática de cuentas. No distribuyas la carpeta de datos ni el directorio de acceso del tutor. [Acceso oficial de Codex](https://learn.chatgpt.com/docs/auth).

## Desarrollo en Windows

Abre una terminal en esta carpeta. Usa Node.js 24 o posterior y Python 3.12. Arranca con `npm start` o `node iniciar.mjs`. No necesitas una cuenta de Sites ni paquetes de npm para arrancar. La UI se recompila al iniciar. Para actualizar el servidor después de editar, detén solo el proceso de este proyecto y arráncalo de nuevo. El puerto es 18428 y se escucha exclusivamente en 127.0.0.1.

Para que el tutor reciba PNG, Python necesita Pillow. La lectura en voz alta usa la voz española de Windows y FFmpeg. La transcripción de grabaciones usa además numpy, torch, openai-whisper y el modelo guardado en `%USERPROFILE%\.cache\whisper\small.pt`. El material de examen incluido funciona sin la biblioteca. La biblioteca extendida se detecta en la ubicación original, dentro de `EDA Wuolah\Tutoría EDa`. Los vídeos de YouTube requieren Internet.

- `npm test` comprueba en un directorio temporal separado el servidor, registro, persistencia, conflictos, fuentes y selección del tutor. Usa el puerto 18429.
- `npm ci` y `npm run test:ui` prueban la interfaz con dos clientes simulados y un lienzo. La autenticación y los gestos del lápiz se simulan.
- `npm run test:ia` envía la hoja de ensayo de `pruebas/hoja.png` a la sesión de Codex del PC. Consume uso de la cuenta y comprueba la síntesis de voz. `python voz.py` verifica la transcripción local con audio sintético.

La carpeta contiene exámenes y otros materiales de estudio privados. Mantén el código y los archivos en privado.

## Continuar el desarrollo en el mismo PC

Usa esta carpeta con cualquier sesión de Codex. Sigue la rama `main` de [Alfita13Git/eda-tutor](https://github.com/Alfita13Git/eda-tutor). Lee `CONTEXTO.md` y revisa `git status` antes de editar. Las fuentes de la web están en `dist`. El servidor genera `dist/server` al arrancar.

La ampliación de perfil pendiente para el sitio original está en `sites/perfil.patch`. Su base es la revisión `524698ada1d9416c39513f9c9d3ae39f8c496d3b` de Sites. Comprueba el parche con `git apply --check` desde el proyecto original antes de aplicarlo. Para ensayar el sitio compilado desde aquí, ejecuta `node pruebas/interfaz.mjs sitio`. Para probar la ampliación una vez compilada usa `node pruebas/interfaz.mjs perfil "ruta del proyecto con el parche"`.

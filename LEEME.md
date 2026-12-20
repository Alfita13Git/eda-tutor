# EDa · Cuaderno independiente

## PC e iPad

### Tutor privado del PC para la web

#### Qué recibe el tutor

Cada consulta lleva las caras del ejercicio con tus trazos, tu intento, la pregunta y hasta cinco turnos recientes. El cuaderno selecciona además líneas relacionadas de **Mis notas** y de los apuntes de vídeos clasificados como EDa o Estructuras de Datos. Si Drive no responde, puedes seguir preguntando sin esos apuntes de vídeo.

El tutor del PC vinculado y el perfil principal local consultan también los materiales privados de esta instalación. El buscador de `apuntes.py` elige por tema, palabras de la pregunta y, en el simulacro, cara visible. Busca en los subtítulos depurados de las clases, las capturas con índice, las guías, fichas, resúmenes y ejemplos de los temas 01 a 06, la plantilla Java, el cuaderno resuelto y los problemas de clase de Fuentes. En voz utiliza una selección de texto más breve. Prioriza el enunciado actual y la plantilla para las firmas. Los subtítulos pueden contener errores.

Despliega **Material de apoyo** bajo la respuesta o solución para comprobar qué recibió el tutor. Los tiempos de las capturas son aproximados. La lista muestra material aportado, no una garantía de que cada fragmento se haya utilizado. Al escuchar la respuesta no se recitan los títulos.

Los originales y el índice permanecen en el PC. Solo los extractos e imágenes elegidos acompañan a la consulta de Codex. La respuesta y los títulos se sincronizan con tu cuenta. El envío manual y el acceso directo desde el navegador no leen el índice privado. Para aprovecharlo desde el iPad deja encendido el PC con Tutor EDa conectado. El índice se guarda en `referencias-eda.json` dentro del directorio de datos del tutor, fuera de Git. Se reconstruye si cambian los ficheros admitidos, sus tamaños o sus fechas. Para extraer texto y páginas de PDF se requiere PyMuPDF en el Python del tutor.

Abre **Tutor EDa** en el escritorio de Windows. El panel indica si el tutor está conectado, corrigiendo, en pausa o detenido. Su botón principal inicia o detiene el proceso del PC. La casilla **Iniciar el tutor al entrar en Windows** controla el siguiente inicio de sesión del usuario. Activarla o desactivarla no cambia el proceso actual. Cerrar el panel tampoco detiene el tutor. **Abrir cuaderno web** abre la web compartida con el iPad.

Para reinstalar el acceso al escritorio desde este proyecto, ejecuta `python panel_tutor.py --instalar` en Windows con Python, Tk y Pillow. La casilla crea o quita el acceso directo propio del usuario en la carpeta Inicio. No requiere permisos de administrador. Para comprobar el panel sin modificar el inicio real ni el proceso de estudio, ejecuta `python -X utf8 pruebas/panel_tutor.py`.

En Windows abre **Iniciar tutor EDa.pyw** y deja el PC conectado y sin suspender. No hace falta abrir el cuaderno local ni dejar Chrome abierto en el PC. En el iPad o el PC usa [EDa en Cloudflare](https://eda-cuaderno.eda-independiente.workers.dev/) con la cuenta de Google vinculada al cuaderno autorizado. En **Ajustes → Cuenta del tutor · ChatGPT** comprueba que aparezca «Conectado». Abre la hoja y pulsa **Corregir intento**, **Una pista** o **Explícame**. Puedes seguir preguntando, pedir la solución o cancelar. Con el PC apagado puedes usar el envío manual a ChatGPT.

En ejercicios de varias caras, el tutor recibe las imágenes en orden con los trazos de cada una, aunque solo hayas abierto una. La consulta indica qué cara estás viendo. Si falta alguna, abre la indicada y pulsa **Actualizar** o **Buscar enunciado** antes de volver a preguntar. Con **Preparar para ChatGPT** comparte todas las imágenes juntas o guárdalas numeradas y adjúntalas en orden.

**Pausar tutor** cancela la cola y bloquea consultas desde todos los dispositivos del cuaderno. **Reanudar tutor** requiere que el proceso siga abierto. **Detener tutor EDa.pyw** termina el proceso en Windows. Con el inicio automático desmarcado, usa el panel para iniciarlo después de reiniciar Windows. El tutor usa una sesión de Codex separada de la de desarrollo. Requiere una suscripción válida y cuota disponible. Cancelar no devuelve cuota ya utilizada.

Si la conexión TCP a EDa agota el tiempo de espera, el tutor de Windows intenta otra entrada de la red de Cloudflare durante cinco minutos. El nombre HTTPS, la comprobación del certificado y el destino del cuaderno siguen siendo los originales. El cambio se limita al proceso del tutor y respeta los proxies configurados. No modifica el DNS de Windows ni la ruta del navegador. Si el panel indica **Conectado** y la página no abre desde la misma red, prueba otra conexión en el dispositivo donde estudias. `python pruebas/red_tutor.py` comprueba la conmutación, el retorno a la ruta normal y el rechazo de certificados no válidos.

Solo el cuaderno verificado que coincide con la configuración privada del Worker puede usar este PC. La web entrega por HTTPS la petición, el contexto reciente y las caras del ejercicio con tus trazos, o el audio solicitado. El proceso de Windows no abre puertos de entrada. La cola borra el contenido de entrada al recogerlo y los resultados temporales caducan a los cinco minutos. El historial de estudio se guarda aparte. La credencial del enlace está protegida con DPAPI para el usuario de Windows. La sesión de Codex permanece en el PC y se valida sin transferirla a Cloudflare. No se debe compartir la carpeta local del tutor.

### Cuenta del tutor y pizarra

Entra con tu cuenta de EDa y abre **Ajustes → Cuenta del tutor · ChatGPT**. La sesión de Google, Drive y la cuenta del tutor son independientes. Si no está disponible el tutor del PC, usa **Preparar para ChatGPT → Compartir hoja y consulta** en dispositivos compatibles. Si ChatGPT no aparece en el menú o no recibe el texto, guarda el PNG y copia la consulta. Pega la respuesta en la ficha para sincronizarla. Este modo funciona con el PC apagado.

Con la mano activada, desplaza la hoja con los dedos y escribe con el Apple Pencil. Desactiva la mano para dibujar o borrar también con el dedo. La flecha junto al lápiz permite elegir **Solo Apple Pencil** o **Apple Pencil y dedo**. La selección se mantiene al cambiar de ejercicio en la pestaña. Al recargar se vuelve al desplazamiento con los dedos. El ratón sigue la herramienta seleccionada.

### Activación de la integración alojada

La vinculación directa está **desactivada**. La [guía de OpenAI](https://developers.openai.com/siwc/token-sharing-open-source) remite las aplicaciones alojadas al formulario de interés. Para EDa se debe solicitar acceso web con uso del plan, imagen y texto. El retorno exacto es `https://eda-cuaderno.eda-independiente.workers.dev/oauth/chatgpt`. No usar el registro dinámico de la versión local ni claves de la API de pago.

El adaptador es provisional hasta que OpenAI confirme el contrato web. Antes de activar, contrastar las credenciales asignadas, el permiso de inferencia, el método de autenticación, el catálogo, la selección de cuenta y la exclusión de créditos de pago. Solo si se garantiza uso incluido, configurar en el Worker `SIWC_CLIENT_ID`, `SIWC_AUTH` (none o client_secret_post), `SIWC_CLIENT_SECRET` cuando proceda, `SIWC_PLAN_SCOPE` y por último `SIWC_APPROVED=included-only`. Esta última variable es una guarda de despliegue. No impone un límite de gasto en el proveedor. Si las condiciones difieren, mantener apagado y adaptar antes de probar. Nunca guardar secretos en Git ni en el navegador.

Tras la habilitación, **Continuar con ChatGPT** abre el consentimiento. **Cambiar cuenta de ChatGPT** repite el acceso, y solo sustituye el vínculo anterior tras validar la nueva identidad y el permiso. **Desvincular** retira el acceso del cuaderno. Para revocar el permiso en origen, usar los ajustes de ChatGPT. La sesión delegada se usa durante un máximo de una hora y requiere volver a autorizarla al vencer. Las correcciones guardadas siguen en EDa. Cancelar detiene la espera y solicita interrumpir el envío en curso, sin garantizar la devolución de cuota ya consumida.

### Enunciados y música

Las respuestas del tutor se abren en silencio. Pulsa **Escuchar** en la respuesta o **Escuchar solución** en la pestaña Solución. Puedes pausar, continuar, cambiar la velocidad o detener la lectura, incluso mientras se prepara. El contador indica el fragmento actual en respuestas largas. La voz del dispositivo tiene prioridad. Si no está disponible, se puede usar el tutor del PC conectado. Al cambiar de ejercicio se detiene la lectura.

El aviso sonoro del Pomodoro se activa en **Ajustes de Pomodoro**. El vídeo de la fogata está silenciado y el crepitar tiene un control independiente. Añadir música a la cola conserva la selección en silencio hasta que inicies la reproducción.

### Pausa larga por minutos o por ejercicios

En **Ajustes → Pomodoro**, la opción **Minutos o ejercicios** propone una pausa larga de 15 minutos al alcanzar 50 minutos en el mismo ejercicio o terminar 3 ejercicios distintos, lo que ocurra antes. Puedes elegir un solo criterio o seguir con el modo clásico por bloques. Desmarca **Minutos por ejercicio** para acumular el tiempo entre problemas. Las duraciones, los objetivos y el progreso se sincronizan con la cuenta.

Pulsa **Empezar** en el ejercicio para medir el tiempo de resolución. El tiempo del cronómetro y el del Pomodoro se cuentan una sola vez cuando coinciden. Al alcanzar la meta aparece **Descansar** y puedes terminar de escribir. **Finalizar** ya cuenta el intento, aunque después lo marques como hecho. El progreso se reinicia al empezar la pausa larga. Si descansas a mitad de un ejercicio, su cronómetro queda en pausa hasta que pulses **Reanudar**.

La chincheta abre el enunciado arriba y deja la respuesta debajo. Arrastra la separación para dar más espacio a una zona o pulsa la chincheta de nuevo para ocultar el enunciado. En pantalla completa, la flecha hacia abajo también abre esta vista.

En vertical, pulsa **Tutor** para repartir el espacio con la hoja. En horizontal el panel se abre a la derecha. Arrastra la barra de separación con el dedo o usa las flechas del teclado al enfocarla. Un doble clic recupera el reparto inicial. La cruz del panel devuelve el espacio a la hoja y conserva el borrador. En pantalla completa, pulsa el bocadillo de conversación para consultar al tutor. El menú de tres puntos del ejercicio reúne las indicaciones, los controles de refuerzo, música, enunciado y PNG.

En **Tutor** escribe una respuesta o una pregunta en el mismo cuadro. **Corregir** toma el texto como tu respuesta y revisa también la hoja y la traza, si procede. **Preguntar** envía una duda y conserva la respuesta anterior. **Una pista** y **Explícame** tienen en cuenta lo que estés escribiendo sin borrar el borrador. Para editar una respuesta guardada pulsa **Mi respuesta** y después **Listo** para volver al borrador. En el ejercicio de traza pulsa **Traza** para abrir la tabla. **Solución** queda en su propia pestaña.

### Conversar mientras escribes

Pulsa el micrófono de la pizarra o elige **Tutor → Conversar**. Pulsa **Empezar** y permite el micrófono. Cuando veas **Escuchando**, pregunta mientras dibujas. Una pausa de algo más de un segundo envía el turno. También puedes pulsar **Enviar**. Si el navegador no puede medir el sonido, usa ese botón. Cada grabación dura como máximo 29 segundos. Si no se detecta voz, la sesión se pausa.

**Interrumpir** corta la lectura o cancela el turno en curso y vuelve a escuchar. Con auriculares puedes marcar **Interrumpir con la voz** antes de empezar. Di «oye» mientras habla y espera a **Escuchando** para formular la nueva pregunta. El detector usa volumen local, no identifica palabras. Con altavoces puede reaccionar al propio tutor. **Pausa** libera el micrófono hasta que pulses **Reanudar**. **Salir**, cambiar de hoja o dejar la página en segundo plano cierran el modo. **Dictar** mantiene el flujo de revisar el texto antes de enviarlo.

Se necesita el PC encendido y el tutor de EDa activo en la cuenta vinculada. La cola del cuaderno lleva la grabación al PC para transcribir con Whisper. Cada pregunta usa la cuota de Codex de la sesión de ChatGPT y adjunta el contexto y una captura nueva de cada cara del ejercicio. La respuesta se guarda en el chat y la lee el dispositivo o la síntesis del PC. No se configura una clave API ni se usa Realtime. Si no hay conexión, espera o reanuda el modo. La lectura automática solo se aplica a los turnos iniciados en esta sesión de voz.

Pellizca con dos dedos en cualquiera de las zonas para variar su tamaño entre el 70 % y el 400 %. Con la mano activada, un dedo desplaza y el Pencil escribe. Si prefieres dibujar también con el dedo, mueve la hoja con dos dedos. La lupa vuelve a centrar la respuesta después de ampliarla o desplazarla.

Pulsa las cuatro esquinas de la barra para llenar la pantalla con la zona de escritura. Se mantiene la escala de los trazos y el zoom que hayas elegido. Si estás leyendo la pregunta, la vista empieza justo debajo del enunciado. Si ya escribías más abajo, conserva esa altura. La flecha vertical alterna entre el enunciado y la zona blanca. El mismo botón de las esquinas te devuelve al ejercicio. Si el navegador no permite ocultar sus barras, se aprovecha la ventana disponible. El reloj sigue visible si lo has iniciado.

En ambas vistas puedes escribir a lo ancho de cinco hojas. El enunciado está en el centro y hay dos anchos completos en blanco a cada lado. La zona inferior empieza con cuatro bloques y se amplía al acercarte al final hasta doce bloques. La pantalla solo dibuja la zona que estás viendo. El PNG incluye el enunciado y los trazos de toda la superficie, recorta los márgenes vacíos y reduce la resolución de las hojas muy grandes. El límite de datos de tinta por ejercicio sigue vigente.

En la pizarra, toca una línea con la flecha o arrastra un rectángulo. El lazo permite rodear un grupo a mano alzada. Arrastra dentro del marco para moverlo. La barra ofrece duplicar, eliminar y quitar la selección. La goma elimina el trazo completo que tocas y su flecha permite cambiar al borrado parcial. Un barrido se deshace con una sola pulsación. Con la mano activada, los dedos desplazan la hoja y el Pencil usa la herramienta elegida. Las marcas de selección solo aparecen en pantalla.

Pulsa **EDa** para volver al inicio y continuar la última hoja. En [Practicar](https://eda-cuaderno.eda-independiente.workers.dev/?practica=1) hay 153 ejercicios extraídos de los finales disponibles entre 2017 y 2026 y de las hojas de estructuras lineales del curso 2019/20. Los apartados que comparten un grafo o un enunciado pueden aparecer juntos. Las versiones traducidas se cuentan una vez. Puedes buscar por nombre y filtrar por tema, duración, dificultad, año y estado. El tiempo y el nivel son orientativos.

Pulsa **Me cuesta** en el ejercicio o al terminarlo para añadir hasta dos ejercicios similares al plan en días distintos, hasta el 21 de diciembre. Se evitan el enunciado actual y el simulacro sin entregar. **En refuerzo** permite revisar los días y retirar la marca sin borrar tus respuestas. **Otro similar** sirve para practicar al momento. **Música** reúne la cola y la pestaña Fogata. El audio directo abre un reproductor reducido.

Al abrir una hoja se comprueba si hay una imagen guardada. Si falta, la web busca automáticamente el recorte asignado a la cuenta verificada con Google. Los recortes privados se sirven desde el espacio de esa cuenta, nunca desde una ruta pública. Si utilizas contraseña, vincula Google en Ajustes con el mismo correo. El paquete del plan sigue siendo opcional.

Para regenerar localmente los recortes adicionales ejecuta `python preparar-banco.py` desde el proyecto con PyMuPDF y Pillow y las fuentes de la carpeta de exámenes. Se utilizan las coordenadas y etiquetas de `banco.json` y después `ampliar-banco.py` con el ZIP original. Los PNG adicionales quedan fuera de Git y la compilación web utiliza sus huellas verificables en `cloud/banco-hashes.json`. Las claves de las actividades son permanentes. Añade filas al final del catálogo de ampliación para conservar el histórico.

En el PC puedes generar el paquete privado con `node preparar-enunciados.mjs`. Se crea `EDa-enunciados.json` en la carpeta superior al repositorio. Abre [Importar enunciados](https://eda-cuaderno.eda-independiente.workers.dev/?enunciados=1), selecciona el archivo y comprueba el correo antes de confirmar. La copia de progreso por sí sola puede contener referencias sin los archivos. Este paquete repone los recortes ausentes y conserva las imágenes accesibles.

En cada hoja, **Actualizar** vuelve a consultar la cuenta. **Buscar enunciado** permite elegir una foto, buscar entre las imágenes de la biblioteca y abrir un PDF en la página de referencia. Elige **Usar en esta hoja** tras comprobar la vista previa. El selector de PDF abre el documento para consultarlo. Las imágenes guardadas en Drive requieren conservar el vínculo a ese Drive.

En **Ambiente**, la fogata ligera usa el bucle integrado `dist/brasa.mp4`. La chimenea de YouTube sigue en el selector. El vídeo integrado se puede regenerar con `node crear-fogata.mjs` y FFmpeg. **Solo audio** acepta archivos propios y enlaces HTTPS de audio. Los enlaces se guardan en la cola de la cuenta, por lo que conviene utilizar direcciones públicas sin credenciales. YouTube y Spotify mantienen sus reproductores oficiales.

### Acceso y sincronización

Abre [EDa en la web](https://eda-cuaderno.eda-independiente.workers.dev/) y elige **Continuar con Google**. La primera vez se crea el cuaderno con tu perfil de Google. También puedes elegir **Registrarse** para usar correo y contraseña. El registro con contraseña aún carece de recuperación por correo.

Si ya tenías una cuenta web de EDa con contraseña, entra con ella y abre **Ajustes → Cuenta de Google → Vincular cuenta de Google**. Elige la dirección que usas en EDa. Desde entonces podrás entrar con cualquiera de los dos métodos. El acceso a los archivos de Drive se autoriza por separado en **Biblioteca y archivos**.

Entra con la misma cuenta web en ambos dispositivos y espera a ver «Guardado en tu cuenta» antes de cambiar. El progreso, los trazos, enunciados personales, tiempos y correcciones se conservan en el espacio de cada cuenta en Cloudflare. Un cambio puede tardar unos 30 segundos en aparecer en otra ventana abierta. En un equipo compartido usa perfiles de navegador separados, porque hay copias locales de trabajo.

## Llevar el plan del PC al iPad

1. Abre [el cuaderno de este PC](http://127.0.0.1:18428/) con **Abrir EDa independiente.pyw**. La primera cuenta que se registra en este PC recibe el cuaderno anterior, los recortes y el acceso al tutor del PC. Las siguientes empiezan con datos separados.
2. En **Ajustes → Perfil y copias** elige **Enviar plan y recortes al iPad**. Permite la ventana emergente. Inicia sesión en la cuenta web y confirma la dirección de destino en la ventana local y la recepción en la web.
3. Sigue estudiando en la misma web desde el PC y el iPad. El traslado añade campos ausentes y conserva lo que ya hay en la web. Excluye vídeos, sesiones, claves y registro histórico. La base local y el antiguo sitio de Sites se mantienen independientes. Puedes repetir el traslado para incorporar campos nuevos.
4. Si prefieres usar tu propio enunciado, abre un ejercicio y pulsa **Añadir enunciado**. Una foto PNG o JPEG se guarda en tu espacio privado. Usa el lápiz para escribir y el dedo para desplazarte. **Guardar PNG** exporta la hoja.

## Vídeos y otras asignaturas

En **Clases** se elige la asignatura, se reproduce un vídeo y se toman apuntes con marcas de tiempo. En **Biblioteca** se suben archivos. La versión local guarda los archivos en el PC. En la web, tras habilitar OAuth, cada alumno vincula su Drive desde la biblioteca. Los vídeos y apuntes se suben a **Cuaderno de estudio / Asignatura**. El plan de ejercicios sigue siendo el de EDa.

Con Drive vinculado y un navegador compatible, usa **Biblioteca → Actualizar carpetas desde este PC**. Elige una carpeta por asignatura y revisa el número de documentos y el espacio antes de aceptar. Se comprueba al abrir la web y cada cinco minutos mientras esté visible y conserve permiso de lectura. Los cambios se guardan como nuevas copias y consumen espacio adicional. Dejar de copiar o borrar un archivo local conserva las versiones subidas. Al cambiar de Drive hace falta volver a elegir la carpeta. En otros navegadores se puede usar la subida manual.

## Datos locales

- El cuaderno se guarda en `%LOCALAPPDATA%\EDaIndependiente\cuaderno.sqlite` y las imágenes de las entregas se guardan en la misma carpeta. El navegador también mantiene una copia de trabajo. Espera a ver «Guardado en este PC» antes de cerrar.
- **Mi perfil → Descargar copia** exporta datos, trazos, conversaciones y registro. Al importar, se añaden los campos que falten y se conservan los existentes. El registro histórico se puede consultar en el JSON exportado. No se recrean eventos antiguos en el registro local. Los archivos adjuntos independientes y las sesiones de Codex quedan fuera de la copia.
- El primer arranque en esta carpeta recupera la tarea marcada en el último estado observado, si existe el archivo de continuidad y la base está vacía. El progreso personal se guarda fuera del repositorio.
- El [plan original de PC y iPad](https://eda-plan-22dic-k7q6.grainybasket17.chatgpt.site/) conserva su propia base sincronizada. Esta edición local es para el PC. No tiene acceso automático a la base del sitio original.

## Cuenta del tutor

En la web usa **Preparar para ChatGPT** para preparar la consulta y el PNG y pegar la respuesta. En el cuaderno local pulsa **Cuenta del tutor** o **Vincular ChatGPT**. «Usar sesión de Codex» usa el inicio de sesión de Codex CLI en este PC. «Vincular otra cuenta» inicia el acceso oficial en el navegador con un directorio de Codex aparte. Completa tú el acceso y vuelve a la página. El cuaderno no pide la contraseña de ChatGPT. «Usar sin IA» desactiva el envío automático de consultas al tutor y conserva las sesiones. Para utilizar ChatGPT a mano puedes copiar la consulta, descargar el PNG y pegar la respuesta.

Al pedir una corrección o pista se usan el contexto de la pregunta, todas las caras del ejercicio y sus anotaciones. El tutor local requiere conexión, Codex CLI con acceso de ChatGPT y cuota disponible en la cuenta escogida. No hay rotación automática de cuentas. No distribuyas la carpeta de datos ni el directorio de acceso del tutor. [Acceso oficial de Codex](https://learn.chatgpt.com/docs/auth).

## Desarrollo en Windows

Abre una terminal en esta carpeta. Usa Node.js 24 o posterior y Python 3.12. Arranca con `npm start` o `node iniciar.mjs`. No necesitas una cuenta de Sites ni paquetes de npm para arrancar. La UI se recompila al iniciar. Para actualizar el servidor después de editar, detén solo el proceso de este proyecto y arráncalo de nuevo. El puerto es 18428 y se escucha exclusivamente en 127.0.0.1.

Para que el tutor reciba PNG, Python necesita Pillow. La lectura en voz alta usa la voz española de Windows y FFmpeg. La transcripción de grabaciones usa además numpy, torch, openai-whisper y el modelo guardado en `%USERPROFILE%\.cache\whisper\small.pt`. El material de examen incluido funciona sin la biblioteca. La biblioteca extendida se detecta en la ubicación original, dentro de `EDA Wuolah\Tutoría EDa`. Los vídeos de YouTube requieren Internet.

- `npm test` comprueba en un directorio temporal separado el servidor, registro, persistencia, conflictos, fuentes y selección del tutor. Usa el puerto 18429.
- `npm ci` y `npm run test:ui` prueban la interfaz con dos clientes simulados y un lienzo. La autenticación y los gestos del lápiz se simulan.
- `python -X utf8 pruebas/pausas_visual.py` verifica los criterios de pausa, el cómputo de los dos relojes y los ajustes en Chromium y WebKit.
- `python -X utf8 pruebas/referencias.py` comprueba la búsqueda local, la separación de cuentas y la actualización del índice con la biblioteca de EDa disponible y sin consultar a Codex.
- `python -X utf8 pruebas/caras_visual.py` verifica las consultas con varias caras en Chromium y WebKit. Usa los materiales locales y un servidor simulado.
- `python pruebas/espacio_visual.py` verifica las seis vistas, el cambio de tamaño, el tutor al dibujar, el giro y la música en Chromium y WebKit. Requiere Playwright para Python y ambos navegadores. Se complementa con `pruebas/chat_visual.py`, `pruebas/dibujo_visual.py` y `pruebas/gestos_visual.py`.
- `python pruebas/conversacion_visual.py` simula la captura, la voz, el tutor del PC y la red en Chromium y WebKit sin gastar cuota. `python voz.py` prueba la síntesis y la transcripción del PC con audio de ensayo.
- `npm run test:ia` envía la hoja de ensayo de `pruebas/hoja.png` a la sesión de Codex del PC. Consume uso de la cuenta y comprueba la síntesis de voz. `python voz.py` verifica la transcripción local con audio sintético.

La carpeta contiene exámenes y otros materiales de estudio privados. Mantén el código y los archivos en privado.

## Continuar el desarrollo en el mismo PC

Usa esta carpeta con cualquier sesión de Codex. Sigue la rama `main` de [Alfita13Git/eda-tutor](https://github.com/Alfita13Git/eda-tutor). Lee `CONTEXTO.md` y revisa `git status` antes de editar. Las fuentes de la web están en `dist`. El servidor genera `dist/server` al arrancar.

La ampliación de perfil pendiente para el sitio original está en `sites/perfil.patch`. Su base es la revisión `524698ada1d9416c39513f9c9d3ae39f8c496d3b` de Sites. Comprueba el parche con `git apply --check` desde el proyecto original antes de aplicarlo. Para ensayar el sitio compilado desde aquí, ejecuta `node pruebas/interfaz.mjs sitio`. Para probar la ampliación una vez compilada usa `node pruebas/interfaz.mjs perfil "ruta del proyecto con el parche"`.

## Despliegue de Cloudflare

- Tras `npm ci`, usa `npm run test:cloud`. Arranca el Worker en local y comprueba el traslado de las hojas con usuarios de prueba. Google Drive usa respuestas simuladas en esta prueba.
- `npm run deploy` reconstruye el Worker y publica mediante Wrangler en la cuenta autenticada. Comprueba primero `npx wrangler whoami`. El paquete está limitado a las fuentes autorizadas en `cloud/build.mjs`, los hashes de referencia y el esquema de datos. No publiques la carpeta dist completa ni el servidor local.
- El Worker asigna un Durable Object SQLite por cuenta. Las cookies son Secure y HttpOnly. El proceso de Codex solo está disponible en el servidor local.
- Para Drive habilita Google Drive API, configura OAuth externo y un cliente web con retorno exacto `https://eda-cuaderno.eda-independiente.workers.dev/oauth/google`. El permiso es `drive.file`. Con el JSON descargado fuera del repositorio ejecuta `node cloud/configurar-drive.mjs "ruta absoluta del JSON"`. Guarda las dos credenciales en secretos de Cloudflare por entrada estándar. No pegues secretos en el chat ni en Git. En pruebas, añade usuarios de prueba. Comprueba el consentimiento y la reproducción en dos navegadores antes de ofrecer la vinculación a otros alumnos.

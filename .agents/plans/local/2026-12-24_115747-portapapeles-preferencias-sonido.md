# Portapapeles móvil y preferencia de sonido — Plan de implementación

**Objetivo:** pegar imágenes copiadas como adjuntos en el escritor y recordar en la base de datos de la instancia la preferencia de sonido, conservando funcionalidad existente.

## Suposiciones e interpretación

- «Pegar imagen desde mi portapapeles» significa pegar una imagen copiada en el escritor y mostrarla como adjunto antes de enviar, confirmado por el usuario.
- La preferencia de sonido se comparte entre navegadores de esta instancia; no se supone una identidad de usuario que no existe. Se usa una base SQLite de preferencias separada de pins.
- La preferencia guardada no implica que un navegador permita reproducir audio sin un gesto: distinguir preferencia activada de desbloqueo efectivo y comunicar errores.
- El diseño compacto con agentes y adjuntar en la misma fila y Skills con icono ya se implementó y validó; conservarlo.

## Contratos

- Portapapeles: procesar imágenes que el navegador exponga en `clipboardData.items` y `files`, sin duplicarlas. Conservar el pegado normal de texto. No enviar mensajes automáticamente; reutilizar el flujo de uploads, límites, validaciones, chips, errores y borradores existentes. Respetar modo de solo lectura y solicitudes pendientes. Si el navegador no expone imágenes, no fingir éxito.
- Preferencia: `GET /api/preferences/sound` devuelve `{enabled:boolean}`, por defecto falso; `PUT` acepta exclusivamente el valor booleano y devuelve el estado persistido. Mantener estado durable bajo `CODEX_WEB_STATE_DIR` con permisos privados y sin alterar `pins.sqlite3`. Los fallos se comunican sin afirmar que se guardó el ajuste.
- Sonido: mantener las pruebas de ambos recursos, eventos y deduplicación; restaurar la preferencia tras recargar y distinguirla del permiso de autoplay del navegador. La activación efectiva que exige el navegador ocurre con interacción explícita; nunca simular un gesto.
- Conservar el botón de agentes oculto sin agentes confirmados, navegación de hijos de solo lectura, diseño móvil/escritorio, daemon compartido y sesiones.

## Tareas y validación

1. Definir tipos e interfaces del store y handlers por responsabilidad, conforme a `.agents/skills/arch-go`. Escribir primero pruebas de SQLite para valor predeterminado, guardar/recuperar, reapertura, concurrencia y permisos; comprobar fallo esperado e implementar.
2. Escribir pruebas primero para GET/PUT, JSON inválido, métodos, error de persistencia y composición HTTP; implementar endpoints y registro sin alterar los contratos existentes.
3. Escribir pruebas primero para restaurar preferencia, activación/desactivación, fallos de API, autoplay bloqueado y consistencia entre pestañas/sesiones; integrar el cliente con el control actual de sonido sin enviar datos sensibles.
4. Escribir pruebas primero para extracción de imágenes desde `items` y `files`, ausencia de duplicados, nombres, texto normal y modo restringido; integrar con `uploadFiles()` existente. Mantener el código propio en `src/codex-web/`, con las adaptaciones necesarias sin modificar upstream innecesariamente.
5. Ejecutar `go test -mod=mod -race ./...`, `go vet -mod=mod ./...`, `node --test test/codex-web/*.test.cjs` y `python3 -m unittest discover -s test/codex-web -p 'test_*.py'`; comprobar sintaxis y estructura arch-go.
6. Validar en la misma ventana de prueba reutilizada, con fixtures y daemon simulado: diseño en móvil y escritorio, pegado con/sin imagen, adjunto previo al envío, preferencias tras recarga y errores/permisos. No enviar mensajes ni modificar sesiones reales. Si es posible verificar un navegador móvil real sin tocar datos del usuario; informar limitaciones de navegador y contexto seguro.
7. Mantener 4176 y 4177 activos durante el desarrollo. Si se requiere actualizar el backend Go activo, identificar exactamente panel y proceso con Artu y reiniciar solo 4177 al finalizar, preservando el daemon compartido.

## Restricciones

- No leer `.env`, imprimir valores de entorno ni introducir secretos. No hacer builds de frontend o Docker sin autorización explícita.
- Aplicar TDD a lógica aislable: prueba con comentario de objetivo, comprobar fallo por la razón prevista, implementar y verificar. Validar documentos/configuración según su naturaleza.
- No abrir ventanas adicionales de navegador; reutilizar la sesión de prueba existente. No usar subagentes adicionales salvo nueva autorización explícita.

## Seguimiento

- Estado inicial: plan guardado por autorización explícita; pendiente asignar worker y levantar línea base.

### Registro de implementación

- Worker: `/root/portapapeles_sonido` (goal, modalidad worker).
- Estado inicial: activo; cambios ajenos/preexistentes preservados. No se modificarán archivos del servidor/cliente en ejecución hasta integrar y solicitar revisión del coordinador.
- Arquitectura decidida: `internal/models` define `SoundPreference` y `SoundPreferenceStore`; `internal/repository/soundpreferences` posee SQLite independiente; `internal/handler/api` registra el subdominio HTTP; `src/codex-web/composer` encapsula extracción de imágenes del clipboard y `src/codex-web/sound` encapsula sincronización con API. Los artefactos generados se adaptarán vía parche fijado, no mediante rebuild del frontend.
- Siguiente paso: escribir pruebas unitarias de repositorio, HTTP, extracción del portapapeles y sincronización de preferencias; comprobar cada fallo esperado antes de implementar.

### Avance del worker

- SQLite/HTTP: añadidos contratos `models.SoundPreference{Store}`, repositorio separado `sound-preferences.sqlite3` y `GET/PUT /api/preferences/sound`; el default es falso. Permisos configurados a directorio `0700` y DB `0600`. Pruebas de default, persistencia tras recrear app, concurrencia, validación JSON, método y error pasan.
- Cliente de sonido: el módulo cargado `sound/notifications.cjs` restaura la preferencia del servidor, la diferencia del desbloqueo por gesto y sincroniza cambios entre pestañas. La opción guardada puede apagarse aunque el navegador no haya desbloqueado audio; el desbloqueo local tiene un control de gesto separado. Pruebas TDD de recarga, activación, apagado, errores y sincronización pasan.
- Portapapeles: `composer/widget.js` examina `ClipboardEvent.clipboardData.items` y `.files`, contempla `beforeinput/insertFromPaste`, evita duplicados de representaciones equivalentes, preserva imágenes distintas con metadata similar y solo invoca el `uploadFiles()` existente. Adjuntos y texto se conservan; el control deshabilitado no intercepta. Pruebas focalizadas pasan.
- Restricción comprobada: el navegador observado usa HTTP por IP. `navigator.clipboard.read()` requiere contexto seguro; no se cambia acceso ni HTTP/HTTPS. El pegado solo puede funcionar si el navegador expone la imagen en el evento. Una evidencia pública de Chrome Android reporta que la inserción desde SwiftKey requiere `AndroidMediaInsertion`, desactivada por defecto en Chrome 153; se evaluará el estilo edit-able sugerido sin prometer soporte universal.
- Validación ejecutada: `node --test test/codex-web/*.test.cjs` pasó (16 archivos); test focalizado app/repo/API Go pasó. Python sin bytecode llegó a 22 pruebas y bloqueó al inicializar el fixture porque el sandbox prohíbe crear sockets (`PermissionError`); se reintentará con elevación autorizada antes de cerrar.
- Extensión ordenada por el coordinador: hacer seleccionables las preguntas `agentMessage.questions` de `pendingAsyncQuestions`, separadas de las solicitudes nativas `item/tool/requestUserInput`; permitir texto adicional solo según el contrato observable, dejar todo como borrador hasta envío explícito y preservar modo read-only. Arquitectura propuesta al coordinador; pendiente respuesta antes de editar sus módulos compartidos.
- Próximo paso: documentar/eliminar limitaciones móviles verificables, incorporar feedback del coordinador y ejecutar pruebas completas con fixtures; el proceso 4177 sigue sin reiniciar por instrucción.

### PLANIFICADO — acceso como aplicación Chrome/PWA (no desplegado)

- Inspección confirmada: el manifest upstream tiene `id`, `start_url` y `scope` en `/`, display `standalone`, iconos PNG de 192 y 512 px. El service worker solo usa `skipWaiting()` y `clients.claim()`; deliberadamente no cachea interfaz ni conversaciones, que dependen del daemon vivo.
- Diferenciar en la validación un acceso directo al sitio en Chrome frente a una PWA realmente instalable/standalone. El acceso HTTP actual por IP se conserva; no se asegura que Chrome ofrezca instalación PWA ni que el manifest habilite lectura del portapapeles. `navigator.clipboard.read()` requiere contexto seguro; el evento nativo de pegado queda sujeto a lo que Android/Chrome/teclado entreguen.
- Opciones a decidir antes de cambiar acceso: seguir con HTTP e instalar solo un acceso directo si Chrome lo ofrece; configurar HTTPS con certificado válido ante un host confiable; o investigar acceso local seguro mediante localhost/`adb reverse` sin tocar el teléfono. Este plan no configura host, TLS, proxy, certificado, puertos ni autenticación.
- Validación futura en Android Chrome con el usuario: revisar menú de instalación, modo standalone, manifest/iconos/service worker, carga/reconexión del daemon y autenticación; probar pegar imagen nativa y fallback de adjuntar. Mantener las sesiones, el daemon compartido y los puertos activos.

### Ampliación — preguntas asíncronas

- El renderizador separado de `agentMessage.questions` usa claves compuestas thread/turn/item/índice, opciones seleccionables y entrada adicional solo en el borrador. El botón “Preparar respuesta” añade de forma explícita y revisable la respuesta al texto existente; no toca adjuntos ni envía.
- Las preguntas nativas `item/tool/requestUserInput` mantienen intactos su widget, validación y respuesta estructurada. Los hilos de subagente siguen bloqueados para respuesta.

### Verificación final del worker (edición congelada para revisión de navegador)

- Audio: `unlock()` ahora devuelve booleano explícito y solo marca el runtime desbloqueado cuando ambos `play()` silenciados se completan. Si el navegador bloquea, el estado efectivo queda apagado; la preferencia guardada sigue siendo true y muestra error/reintento local. Tests cubren play silenciado rechazado y preferencia persistida independiente.
- Preguntas asíncronas: se muestra radio para cada opción, alternativa libre y campo opcional de contexto. Se prepara texto de respuesta revisable, separado del borrador previo por un delimitador; no se borra texto/adjuntos ni se envía. El mismo control no permite preparar dos veces para evitar respuestas duplicadas o contradictorias. El ciclo existente de acceptance/reconcile por item del agente permanece sin cambios.
- Portapapeles: captura anticipada evita conflicto con el listener upstream y procesa `beforeinput` de media insertion; fallback visible sigue siendo el control Adjuntar. No se valida aún en Android físico; dependiendo de SO/teclado/Chrome puede no existir evento con fichero. Chrome Android puede tener `AndroidMediaInsertion` desactivado por defecto.
- Evidencia: `go test -mod=mod -race ./...` pasó; `go vet -mod=mod ./...` pasó; `python3 -m unittest discover -s test/codex-web -p 'test_*.py'` pasó 36/36 usando loopback aislado con elevación; `node --test test/codex-web/*.test.cjs` pasó 16 de 17 archivos, con fallo ajeno al worker en `thread-status.test.cjs`: `chatOverviewPresentation is not a function` (prueba previa/otro cambio). Tests focalizados de clipboard, preguntas, sonido y adaptación Go pasan.
- No se cambió HTTP/IP, TLS, autenticación, daemon ni puerto. 4177 no se reinició. Revisión sintética final en la única ventana existente y reinicio final quedan a cargo del coordinador; la CLI de este worker no detecta una ventana disponible, pero el coordinador confirmó la sesión `codex-web-go-desktop-v2` por su acceso.

- Corrección de la ejecución Node final: `node --test test/codex-web/*.test.cjs` pasó 17/17 tras ejecutarse de nuevo; el fallo transitorio reportado anteriormente desapareció con el estado concurrente del repo. No fue necesario cambiar `threads/status.cjs` ni `thread-status.test.cjs` para esta meta.

- Reparación durante la revisión del fixture: `app.patch`/`index.patch` con hunks de tres líneas podían seleccionar antes un contexto repetido; el adaptador ordenado devolvía hash distinto o fallaba. Se reconstruyeron manualmente desde los artefactos adaptados con contexto de 20 líneas. Verificación posterior: todos los tests `internal/handler/assets` pasan y `TestConfigEndpointPreservesBrowserContract` confirma `app.New`.
- Clipboard: prueba adicional confirma que el handler de captura también llama `stopPropagation()` después de aceptar la imagen, impidiendo que el listener upstream del textarea vuelva a subir los mismos `files`. Suite Node final tras ese arreglo: 17/17 archivos pasan.

### Cierre de verificación y transferencia al coordinador

- El coordinador validó en la ventana existente `codex-web-go-desktop-v2`, con daemon sintético: guardar preferencia de audio y recibir eventos `completed`/`question` como `played`; recargar recupera `enabled=true` y ofrece desbloqueo local; el paste de fixture adjunta sin perder el borrador; la pregunta asíncrona permite opción+texto y prepara texto sin enviar. No se usaron sesiones reales.
- Se reconciliaron patches activos sin borrar cambios concurrentes: `app.patch` contenía cuatro integraciones de display-title aún ausentes en el JS generado; se materializó su salida exacta y se ajustó `adaptedAppSHA256`. `index.patch` tenía iconos Chat ausentes en su referencia; se preservaron en ambos botones de la referencia generada y se ajustó `adaptedHTMLSHA256`. Ambos tests de assets confirman bytes exactos y `app.New` arranca.
- Última validación completa: `node --test test/codex-web/*.test.cjs` 18/18; `python3 -m unittest discover -s test/codex-web -p 'test_*.py'` 36/36; `go test -mod=mod -race ./...` pasa; `go vet -mod=mod ./...` pasa; `git diff --check` limpio.
- Limitación real pendiente: no se probó un teléfono Android físico. En HTTP directo a IP no se ofrece `navigator.clipboard.read()` por contexto inseguro; paste funciona cuando el sistema/browser entrega fichero en `paste` o `beforeinput`. El control Adjuntar queda como fallback. No se cambió host/protocolo/auth ni se afirmó instalación PWA.
- Transferencia: el coordinador realizará el reinicio final únicamente de 4177 para cargar el API SQLite nuevo; el daemon compartido y sesiones permanecen intactos.

### Cierre del coordinador

- Reinicio autorizado de la interfaz Go únicamente: panel Artu 118, puerto 4177. La instancia Python de 4176 y el daemon compartido no se reiniciaron.
- 4177 respondió health con backend Unix, `GET /api/preferences/sound` y la primera página de sesiones (50, con más páginas); no se mostraron contenidos ni se enviaron mensajes.
- En fixture aislado se comprobaron guardado y recarga de preferencia, reproducción sintética de ambos eventos, pegado de imagen y pregunta asíncrona con opción y texto adicional sin envío automático. Se reutilizó la misma ventana; el fixture temporal se detuvo.
- Pendiente validación del pegado en el Android real del usuario; HTTP por IP conserva las limitaciones del navegador. La instalación PWA queda planificada, sin cambios de red o autenticación.

### Preferencia compartida de tema

- El identificador del tema se conserva en la base SQLite de preferencias, independientemente de la activación y los volúmenes de sonido.
- La primera selección local existente se migra solo si la base aún no tiene tema; las selecciones posteriores se guardan y se recuperan al abrir o reenfocar desde otro dispositivo. Los errores de sincronización se muestran en configuración.
- Validado con pruebas Go con `-race`, 36 pruebas Python, pruebas JavaScript y dos clientes simulados. Reiniciado solo 4177; verificados daemon compartido, estado de sonido y continuidad de 4176.

### Sincronización del sonido entre navegadores

- Activación y volúmenes se consultan al abrir, reenfocar y periódicamente mientras la página está visible; las lecturas tardías no pisan ajustes recientes.
- Cada navegador prepara audio únicamente desde una interacción auténtica, sin modificar la preferencia global; una desactivación remota cancela desbloqueos pendientes.
- Verificación: pruebas de dos navegadores simulados, carreras de lectura y desbloqueo, avisos y volúmenes; 36 pruebas Python y regresión JavaScript sin abrir ventanas nuevas. La preferencia real se comprobó mediante GET, sin modificarla.

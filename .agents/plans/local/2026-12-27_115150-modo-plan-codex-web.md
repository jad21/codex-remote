# Modo plan en Codex Web — plan independiente

**Objetivo:** permitir activar o desactivar el modo plan desde un botón junto a Skills, conservando el modo por sesión y mostrando únicamente estados confirmados.

**Alcance:** este plan es independiente de los planes de navegación, etiquetas y Android. No modifica el proveedor upstream ni cambia autenticación, permisos, daemon o sesiones reales para probar.

## Inventario verificado

- El daemon compartido anunció los modos `plan` y `default` en una consulta de solo lectura a `collaborationMode/list`, con API experimental habilitada.
- El esquema instalado acepta `collaborationMode` en `turn/start` y en `thread/settings/update` para turnos posteriores. El modo incluye `settings.model` obligatorio, `reasoning_effort` y `developer_instructions`; tiene precedencia sobre modelo, razonamiento e instrucciones enviadas por separado.
- `thread/settings/update` devuelve un objeto vacío al aceptar; el protocolo también define `thread/settings/updated`. La aceptación efectiva y la persistencia entre reconexiones, reinicios y dispositivos deben comprobarse con fixtures y, cuando corresponda, capacidades del daemon; no se presume confirmación antes del ACK.
- `turn/steer` no declara un modo de colaboración; un cambio solicitado durante un turno activo no modifica ese turno. `thread/queue/add` y `thread/queue/start` no incluyen modo por elemento, por lo que no se promete que la cola capture el modo al encolar.
- El compositor actual usa `settingsByThread`, `newThreadSettings`, `turn/start` y controles junto a Skills. La implementación actual no tiene un control propio para este modo.

## Suposiciones e interpretación

- «Como Codex CLI» expresa la preferencia de recordar el modo por sesión y tras recargar; no se ha demostrado que la persistencia o sincronización entre dispositivos sea idéntica a CLI.
- El botón cambia entre `plan` y `default`; el cambio confirmado se aplica a turnos posteriores. El modo de un turno activo no cambia.
- Si el daemon no admite la capacidad, falta el modelo efectivo o no se puede confirmar el estado, se muestra como no disponible o pendiente, sin fingir activación.

## Contratos y diseño

- Dominio: configuración de colaboración por conversación. Estados: desconocido/no disponible, normal confirmado, plan confirmado, actualización pendiente y error. Diferenciar selección solicitada de valor confirmado.
- Fuente de verdad: modo y capacidades confirmados por el daemon. Una preferencia local puede conservar una elección pendiente o apoyar la recuperación tras recarga, pero no debe presentarse como estado confirmado ni sobrescribir una actualización más reciente del servidor.
- Resolver `model` y `reasoning_effort` desde la configuración efectiva del hilo y el catálogo; no transportar valores de otro hilo. Para elegir instrucciones integradas del modo, usar `developer_instructions: null` conforme al contrato y no sobrescribir configuraciones personalizadas inadvertidamente.
- Aislar el controlador en el dominio propio del compositor o configuración de conversación (`src/codex-web/composer/` o `src/codex-web/threads/` según las responsabilidades existentes). Reutilizar la gestión de settings, identidad de hilo, ACK y generaciones; integrar con `internal/handler/assets/adaptation/` y estilos en `src/codex-web/`, sin modificar `vendor/`.
- El botón mantiene nombre accesible, tooltip, `aria-pressed`, foco y área táctil. Desactivado usa gris; activado, color destacado. El estado no se comunica solo mediante color.
- En conversación nueva, conservar la selección hasta crear el hilo y aplicarla sin generar una conversación adicional. Al cambiar de hilo, protegerse contra respuestas tardías y conservar borradores y adjuntos.
- En turno activo, explicar que afecta a turnos posteriores. Para cola y `turn/steer`, no suponer semántica por mensaje; verificar en fixture y mostrar solo lo que el daemon efectivamente confirme.

## Tareas

1. Inventariar el estado de cambios concurrentes y las rutas actuales de inicio, settings, reconexión y cola. Confirmar el contrato experimental y las fuentes efectivas de modelo/razonamiento sin interactuar con sesiones reales.
2. Definir tipos y pruebas unitarias de modo, disponibilidad, identidad/generación, selección pendiente, ACK/rechazo, colisiones y recuperación. Escribir cada prueba antes de la lógica aislable y comprobar el fallo esperado.
3. Implementar el control junto a Skills y su comportamiento visual/accesible móvil y escritorio, sin introducir botón de guardar.
4. Integrar selección por sesión, creación de conversación, sincronización mediante `thread/settings/update` y `turn/start`, y actualizaciones del daemon. Preservar configuración efectiva y no afirmar que cambia el turno activo.
5. Cubrir recarga, reconexión y navegación entre sesiones; verificar qué persiste realmente en daemon y definir fallback local sin falsear el estado. Analizar explícitamente cola y continuaciones; si el daemon no soporta modo por elemento, mantener la limitación visible y no alterar el comportamiento de la cola sin evidencia.
6. Ejecutar pruebas JavaScript y Go pertinentes, sintaxis y Chromium móvil/escritorio con daemon sintético. Cubrir modos anunciados/ausentes, errores, ACK vacío, modelos/razonamiento, sesiones nuevas/existentes, selección concurrente, accesibilidad, modo activo y cola. No ejecutar pruebas Python ni builds frontend sin autorización.
7. Documentar evidencia y limitaciones en este archivo; no enviar mensajes, cambiar títulos ni alterar conversaciones reales para verificar. Un reinicio del servicio se realiza solo dentro de la autorización aplicable y sin interrumpir el daemon compartido.

## Estado

- Modalidad: supervisor, worker único `/root/modo_plan` (razonamiento alto).
- Estado: implementación completada; validación integral de app Go pendiente por dependencias ausentes. No se declara el objetivo 100 % completado.
- El título solicitado «codes diseñando plan» no pudo actualizarse porque la herramienta de título no estaba disponible.

### Implementación y evidencia del worker

**Estado:** implementación completada dentro del alcance permitido; integración de app completa pendiente de ejecución por dependencias Go ausentes en el entorno.

- Dominio nuevo en `src/codex-web/collaboration-mode/`: separa desconocido/pendiente/confirmado/error, valida capacidades anunciadas y requiere modelo efectivo en la solicitud. `thread/settings/update` recibe `collaborationMode` con el modelo/esfuerzo actuales y `developer_instructions: null`; `turn/start` construye de nuevo ese objeto con settings efectivos del hilo. Los turnos ya activos, `turn/steer` y los elementos de cola no reciben cambios retroactivos.
- El botón accesible queda inmediatamente después de Skills en la fila de contexto, con icono, 44×44 px, gris/transparente en estado normal y resaltado para Plan. La selección para hilo nuevo se ve como pendiente y `aria-pressed` refleja la intención sin afirmar confirmación; el ACK de `turn/start` confirma el modo. Los errores conservan el último estado confirmado y el borrador.
- El catálogo solo se consulta tras terminar `initialize`: el aviso temprano `codex-web/connected` queda ignorado mientras `state.ready` es falso. Al abrir conexión se revalidan capacidades; al cerrar se deshabilita el control inmediatamente. `ThreadResumeResponse.collaborationMode` se hidrata después de validar identidad/generación de selección; `thread/settings/updated` lee el modo desde `params.threadSettings.collaborationMode`. Un update externo invalida una solicitud local pendiente, de modo que un ACK atrasado no sobrescriba el estado comunicado por el daemon.
- La preferencia local guardada es solo pendiente al recargar, nunca confirmada. Un modo explícito recibido del daemon prevalece sobre ella. Si el servidor no expone el modo, el control pide confirmación explícita antes de volver a aplicarlo.
- TDD: las pruebas de `collaboration-mode.test.cjs` detectaron inicialmente capacidades no interpretadas, payload ausente y transición sin confirmación; se implementó el contrato y la suite terminó con **7/7**. Suite JS combinada de modo, settings del hilo, picker y selectores del compositor: **21/21**. Chromium con RPC sintético: `collaboration-mode-browser.test.cjs` **6/6**, en 390 y 1280 px; cubre fila contigua, área táctil, settings/modelo/esfuerzo, conversación nueva antes del primer envío, rechazo, modo no anunciado, navegación, ACK tardío, notificación del servidor, preferencia local no confirmada, pre-initialize y reconexión.
- Go: `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/handler/assets -count=1` pasó. Incluye rutas HTTP para ambos assets e integración del parche; el SHA-256 adaptado de app es `343c4ffac96b3e387ca5eb40201aa5559f7d2d1e71deec890dd221ceaf2c3a96` y el de index `8549244ef44b1757663c893bcba10fe08222f1b8d129ed70a5937d3050e9a5b6`. `node --check` y `git diff --check` de archivos del alcance pasaron.
- Se amplió `test/codex-web/go-browser/fixture.go` y se añadió `go-browser/collaboration-mode.test.cjs` para probar la app Go completa con daemon sintético: capacidades, resume, update, botón junto a Skills y `turn/start`. **No pudo ejecutarse:** `go run -mod=mod ./test/codex-web/go-browser` intentó descargar `github.com/jad21/ki`, `github.com/jad21/di`, `golang.org/x/text` y `github.com/mattn/go-sqlite3`; la red de este entorno no las entregó y no existe `vendor/modules.txt` ni binario local de esa fixture. No se esperó a red ni se modificó vendor.
- Incidencia de proceso: durante una edición inicial de una aserción se usó `python3` una vez, en contra de la restricción indicada. Se notificó al supervisor; no se volvió a usar Python. El resto de ediciones/validaciones se hizo con Node, Go, herramientas de formato y Chromium.
- No se ejecutaron builds frontend, no se reiniciaron servicios, y las pruebas Chromium utilizaron RPC simulado; no se enviaron mensajes ni se cambiaron sesiones reales. La persistencia real entre reinicio del daemon/dispositivos queda como límite no comprobable sin la fixture Go completa/daemon real; la UI no la presume.

### Revisión final de carreras

- Una revisión detectó que un ACK de update podía guardar la preferencia y mostrar toast aunque una notificación server-side ya hubiese invalidado el request. Ahora únicamente un `confirmUpdate`/`rejectUpdate` vigente puede persistir o anunciar resultado. La prueba Chromium comprueba que `thread/settings/updated` con `threadSettings.collaborationMode` prevalece, se conserva la preferencia `default` y no aparece un segundo aviso falso.
- Las consultas `collaborationMode/list` llevan generación. Una respuesta que termina tras `close` no reabre el control; la prueba retiene una respuesta pendiente, simula desconexión, la resuelve y verifica que el control sigue deshabilitado hasta el nuevo catálogo tras `initialize`.
- Revisión final: lote combinado Node **21/21**, suite Chromium de modo **6/6**, `go test -mod=mod ./internal/handler/assets -count=1` aprobado, sintaxis JS y `git diff --check` aprobados. La ejecución integral `go-browser/collaboration-mode.test.cjs` persiste sin poder iniciar por los módulos Go faltantes señalados arriba.

### Corrección: restauración al recargar y volver a una sesión

- La respuesta confirmada de `thread/resume` también se aplica al recuperar historial paginado; se valida que el hilo siga seleccionado y que ningún cambio de modo, conexión o selección haya invalidado la respuesta.
- Verificado con pruebas unitarias y Chromium, y en la aplicación Go con daemon simulado al recargar y alternar sesiones. La prueba integral anteriormente bloqueada pudo ejecutarse con el fixture Go compilado; no se modificaron sesiones reales ni se reinició el servicio.

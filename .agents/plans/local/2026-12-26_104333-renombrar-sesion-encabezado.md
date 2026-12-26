# Renombrar una sesión desde el encabezado — plan de implementación

**Objetivo:** permitir renombrar una sesión principal con dos toques o doble clic en su título, sin perder el gesto corto para mostrar y actualizar el título completo ni alterar otras sesiones.

**Arquitectura:** ampliar el dominio de títulos de Codex Web y reutilizar el RPC del WebSocket del daemon y la notificación de cambio de nombre existentes. Las conversaciones de subagentes siguen siendo de solo lectura.

## Inventario y viabilidad

- El encabezado `#thread-title` ya es un botón. Su clic alterna la visualización del título completo mediante `src/codex-web/threads/title-widget.js`.
- `src/codex-web/threads/title.cjs` y el widget validan `thread/name/updated`, sincronizan el título seleccionado y mantienen nombres de subagentes y avisos.
- La interfaz ya dispone de la función RPC y el puente WebSocket conserva métodos ajenos a las transformaciones locales.
- Codex CLI instalado informa versión 0.180.0. El protocolo de esa versión declara `thread/name/set`; el contrato usa `threadId` y `name`: https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/app-server-protocol/src/protocol/common.rs
- La operación es técnicamente viable por el contrato y la arquitectura inspeccionados; no se ejecutó contra sesiones reales ni se ha verificado en vivo una escritura.
- Las sesiones de subagentes son de solo lectura. Una conversación nueva sin identificador real todavía no puede renombrarse.

## Suposiciones e interpretación

- Por instrucción posterior del usuario, la edición se abre con dos toques en móvil o doble clic con ratón; no mediante pulsación prolongada, que activa la selección nativa del teléfono.
- Un toque o clic corto conserva la expansión y contracción actuales del título completo.
- No mostrar un botón adicional de renombrado; conservar una alternativa accesible por teclado mediante F2 anunciada en el título.
- El cambio aplica solo a una sesión principal seleccionada, identificada y confirmada como editable; se respetan el daemon compartido, las preferencias y los cambios existentes.

## Contratos y estados del dominio

- Petición: `thread/name/set` con `{threadId, name}` mediante el RPC existente; una sola petición por guardado.
- Nombre válido: cadena no vacía tras recortar espacios exteriores; conservar Unicode y el título completo sin imponer truncamientos arbitrarios.
- Estados: visualización → edición → guardando → confirmado o error; impedir envíos duplicados mientras guarda.
- Éxito: asociar el resultado al identificador original y reutilizar `thread/name/updated` para sincronizar encabezado, lista y título de pestaña.
- Fallo, timeout o desconexión: conservar título anterior y texto escrito; mostrar error y permitir reintento.
- Cambio de sesión durante guardado: no atribuir la respuesta a otra selección ni sobrescribir el título visible de otra sesión.
- Notificación externa mientras se edita: preservar el texto escrito y señalar el conflicto antes de guardar; nunca sobrescribir silenciosamente.
- Estado de edición prohibido: subagente, sesión sin identificador, clasificación pendiente o desconexión; no enviar RPC.

## Tareas

### 1. Contratos y pruebas de dominio

**Archivos:** `src/codex-web/threads/title.cjs` y pruebas bajo `test/codex-web/`.

1. Definir validación, transición de estados y resolución de respuestas obsoletas sin duplicar los contratos de títulos existentes.
2. Escribir primero cada prueba, con comentario de criterio y diagrama compacto, y verificar que falla por la razón esperada antes de implementar.
3. Cubrir Unicode, nombre vacío, cancelación, envío único, fallo, desconexión, selección cambiada, actualización externa y subagentes o clasificación incierta.

### 2. Control del encabezado y RPC

**Archivos:** `src/codex-web/threads/title-widget.js`, `internal/handler/assets/adaptation/app.patch` y pruebas relevantes.

1. Reutilizar la función RPC de la aplicación para invocar `thread/name/set`; preservar el contrato WebSocket/Protobuf y la notificación existente.
2. Gestionar explícitamente el identificador y el título vigentes; actualizar encabezado y lista únicamente para el hilo correspondiente.
3. Manejar error, timeout y desconexión sin descartar el texto; ofrecer reintento o cancelación. Resolver conflictos externos antes de permitir guardar.
4. Mantener conversaciones, borradores, adjuntos, títulos completos, vistas y preferencias existentes.

### 3. Doble toque y accesibilidad

**Archivos:** `src/codex-web/threads/title-widget.js`, `internal/handler/assets/adaptation/index.patch` si hace falta, `src/codex-web/workspaces.css` y pruebas de navegador.

1. Activar la edición con dos toques o doble clic; no activar por pulsación prolongada ni impedir la selección nativa. Evitar activaciones duplicadas y respetar desplazamiento y cancelación de puntero.
2. Mantener el clic corto para expandir y contraer; no interferir con scroll, selección de texto ni controles cercanos.
3. Crear editor con campo etiquetado y botones Guardar y Cancelar, sin anidar botones; Enter guarda, Escape cancela y el foco vuelve al título al cerrar.
4. Permitir F2 desde el título para teclado y tecnologías asistivas sin añadir un botón visible. Comunicar el estado deshabilitado sin depender solo del color.
5. Verificar áreas táctiles, nombres accesibles, foco y ausencia de desbordamiento en móvil y escritorio.

### 4. Validación

1. Ejecutar las pruebas Go y JavaScript relevantes de Codex Web; por instrucción posterior del usuario, evitar crear o ejecutar pruebas Python.
2. Con fixtures y eventos sintéticos, validar toque corto/doble, pulsación larga sin activación, movimiento y cancelación, teclado, guardado correcto, error, cambio de selección, notificación externa y bloqueo para subagentes.
3. Probar móvil y escritorio sin enviar mensajes ni modificar títulos de sesiones reales; preservar borradores y adjuntos y no interrumpir el daemon.
4. No modificar `.gitlab-ci.yml` ni realizar builds frontend sin autorización explícita. Actualizar el seguimiento del proyecto cuando corresponda.

## Criterios de aceptación

- Dos toques o doble clic abren el editor para la sesión principal seleccionada; un toque o clic corto conserva el comportamiento existente y consulta el título actual.
- Guardar envía una sola petición con ID y nombre correctos; cancelar no envía ninguna.
- El título, la lista y la pestaña se sincronizan con datos confirmados del daemon, sin atribuir resultados a otra sesión.
- Los subagentes siguen siendo de solo lectura; no se pierden borradores ni adjuntos.
- La experiencia es usable con tacto, ratón, teclado y lector de pantalla en móvil y escritorio.

## Ampliación: limpiar el escritor tras enviar

- Investigar por qué, en ocasiones, queda un fragmento del mensaje anterior en el área de escritura después de enviarlo.
- Definir el contrato de limpieza sobre la acción y el borrador correctos: limpiar el texto enviado al confirmarse el envío, sin eliminar texto nuevo escrito mientras se procesa, borradores de otras sesiones ni adjuntos no correspondientes. Ante fallo o rechazo, conservar el contenido recuperable y mostrar el error existente.
- Escribir primero pruebas que reproduzcan el fragmento residual y las carreras entre envío, escritura y cambio de sesión; verificar el fallo esperado antes de corregir y después comprobar que pasan.
- Validar en móvil y escritorio con datos y eventos sintéticos, sin enviar mensajes a sesiones reales. Ejecutar las pruebas relevantes del escritor y la suite requerida de Codex Web.

## Ampliación: actualizar el título con un toque o clic

- Un toque o clic corto en el título mantiene la expansión existente y solicita también el nombre actual al daemon mediante la lectura de la sesión, sin enviar mensajes ni cambiar su título.
- Reutilizar el RPC `thread/read` existente y la resolución de títulos por ID; evitar peticiones duplicadas mientras haya una lectura en curso y no iniciar otra consulta al ejecutar un doble toque.
- Aplicar la respuesta solo si pertenece a la misma selección y no desplaza un título más reciente recibido por notificación WebSocket. Si falla o falta un nombre válido, conservar el título anterior y mostrar el error sin sustituirlo por un dato inventado.
- Escribir primero pruebas de clic/toque, nombre cambiado en segundo plano, error, sesión sin ID, cambio de selección, respuestas fuera de orden y notificación concurrente; validar con datos sintéticos en móvil y escritorio sin modificar títulos reales.
- Cuando un evento real confirme la finalización exitosa de `codex_tui/set_thread_title`, actualizar también el encabezado mediante una lectura del daemon del hilo de destino identificable; no inferir el título del texto de salida de la herramienta. Si el destino no puede determinarse con seguridad, no atribuir el cambio a otra sesión. Reutilizar la protección contra selecciones, lecturas obsoletas y notificaciones concurrentes; deduplicar eventos repetidos y cubrir éxito, error, otro hilo y ausencia de destino con datos sintéticos.
- Corrección posterior de interacción: en Android, dos toques abren directamente el editor sin botón adicional. No interferir con la selección nativa por pulsación larga; conservar F2 para teclado.

## Ampliación: modelo y razonamiento en la vista del subagente

- El usuario solicita poder actualizar modelo y razonamiento desde la vista del agente. Esta excepción se limita a esos ajustes: conservar el historial de subagentes en solo lectura, sin permitir enviar mensajes ni instrucciones desde la interfaz.
- Inventario: el protocolo de Codex 0.180.0 declara el método experimental `thread/settings/update` con `threadId`, `model` y `effort` para turnos posteriores; no debe presentarse como un cambio del turno ya iniciado. Fuente: https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/app-server-protocol/src/protocol/v2/thread.rs
- Comprobar con fixtures si el daemon y la conexión de esta aplicación admiten dicho método experimental para un subagente. No asumir que aceptar la petición cambia el modelo o razonamiento efectivo de un turno en curso; informar claramente su alcance y usar únicamente estado confirmado.
- Reutilizar el catálogo y los selectores de modelo/razonamiento existentes, habilitando solo opciones compatibles cuando se haya confirmado la identidad del subagente y la capacidad requerida. No alterar el agente principal, borradores, adjuntos, hilos hermanos ni la sesión activa por accidente.
- Usar el mismo diseño visual y patrón de interacción de los selectores del padre, compartiendo componentes y estilos siempre que sea posible.
- Mostrar también el indicador circular de contexto restante con el mismo diseño del padre y los datos reales del subagente seleccionado; no mezclar datos de ambos hilos y señalar «no disponible» o «último dato recibido» cuando corresponda.
- Por instrucción posterior, en el footer del subagente modelo, razonamiento e indicador circular comparten una sola línea con el mismo diseño del padre, sin desbordamiento. No hay botón Guardar: seleccionar un valor inicia inmediatamente la actualización correspondiente; mostrar resultado solo tras ACK y conservar o restaurar el último estado confirmado ante errores.
- Serializar cambios rápidos y protegerlos frente a respuestas tardías, cambios de subagente y combinaciones modelo/razonamiento incompatibles; no sobrescribir un campo desconocido o distinto que el usuario no modificó. Explicar que el ajuste confirmado aplica a turnos posteriores, no al turno en curso.
- Definir estados de edición, guardado, resultado y error; probar primero selección compatible e incompatible, sesión sin capacidad, guardado, error, desconexión, cambios de selección y ajustes durante un turno activo. Nunca iniciar turnos, reanudar agentes ni enviar mensajes como solución alternativa.
- Si el daemon rechaza el método o no permite modificar el subagente, mostrar «No disponible» con el motivo y documentar el límite; no simular éxito ni interrumpir o reemplazar agentes.
- Validar en móvil/escritorio con daemon simulado y pruebas unitarias, sin cambiar configuraciones de agentes reales durante la verificación. Mantener la configuración `high` de subagentes nuevos separada de los ajustes de un agente existente.

## Ampliación: vista de sesiones agrupada solo por estado

- En la vista «Estados», agrupar las sesiones exclusivamente por su estado real; no crear subgrupos ni encabezados por proyecto dentro de cada estado.
- Mostrar la ruta real del proyecto como información secundaria de tamaño menor en la segunda línea de cada sesión, junto a los demás metadatos. Conservar la ruta completa accesible y no inventar rutas ausentes.
- Mantener intacta la vista «Proyectos», la preferencia del navegador, el orden y las reglas de visibilidad de sesiones activas, seleccionadas, pendientes o con resultados sin leer; las no cargadas solo se pueden agrupar según las reglas existentes.
- Confirmar que la preferencia Estados/Proyectos se guarda y restaura al recargar o volver a abrir la aplicación en el mismo navegador. Ya existe `createThreadGroupingPreference` con `localStorage` y pruebas unitarias; verificar integración real de ambos modos y corregir solo si se detecta una falla, sin inventar sincronización entre dispositivos.
- Definir y probar primero la estructura por estados con sesiones de varios proyectos, rutas largas y ausentes, estados desconocidos, no cargadas y sesiones protegidas. Verificar después la interacción y legibilidad móvil/escritorio con datos sintéticos, sin alterar sesiones reales.

## Ampliación: editar y enviar mensajes en cola

- Añadir a cada mensaje en cola tres controles accesibles: «Editar», «Enviar ahora» y «Cancelar», en móvil y escritorio. Mantener visibles la identidad, el contenido y el estado real informado por el daemon.
- Inventariar los contratos experimentales `thread/queue/update`, `thread/queue/start` y `thread/queue/delete` de la versión activa antes de implementarlos. No suponer que «iniciar» es posible con un turno en curso; si el daemon rechaza o no admite la acción, conservar el mensaje en cola y mostrar el motivo sin simular un envío.
- La edición debe conservar adjuntos y datos no editados, cancelar sin cambios y actualizar únicamente el elemento identificado tras confirmación del daemon; si el elemento cambia o desaparece durante la edición, resolver explícitamente el conflicto sin sobrescribirlo.
- Enviar ahora debe actuar sobre el elemento seleccionado utilizando el contrato confirmado, prevenir doble envío y reflejar el estado devuelto por el daemon; no eliminar previamente el mensaje, no reenviar automáticamente ante timeout y no iniciar operaciones en otra conversación.
- Cancelar elimina únicamente el elemento de cola elegido mediante el contrato confirmado y actualiza la vista tras la respuesta o notificación real; ante error o resultado incierto conservar el estado sin inventar una cancelación. No cancelar toda la cola ni interrumpir un turno activo.
- Sustituir el selector de modo del escritor por un botón sin borde, con solo un icono visible y nombre accesible «Encolar mensaje», separado del botón existente «Enviar». Pulsarlo encola directamente el borrador y sus adjuntos mediante el flujo existente; no debe requerir elegir una opción ni pulsar Enviar adicionalmente.
- El botón de cola conserva las restricciones de sesión principal identificada, conexión y permisos; sin una sesión válida se deshabilita o explica claramente por qué no está disponible. Prevenir dobles acciones y conservar el borrador ante rechazo, timeout o cambio de sesión.
- Por instrucción posterior, los controles de encolar, editar, enviar ahora y cancelar usan iconos reconocibles con nombres accesibles. Las acciones de cada mensaje son visualmente pequeñas, sin borde y se colocan en la misma línea de ese mensaje, conservando una superficie táctil cómoda, sin desbordamiento en móvil ni pérdida del texto completo accesible; el botón de encolar permanece junto al escritor.
- Probar primero con fixtures el éxito, edición, cancelación, errores, reconexión, respuestas tardías y cambio de hilo; conservar borradores y adjuntos de otras sesiones y mantener los subagentes en solo lectura. Verificar móvil, escritorio y teclado sin enviar mensajes reales.

## Seguimiento de ejecución

- Coordinación adicional autorizada por jad21: `/root/cola_mensajes`, con razonamiento alto, se ocupa exclusivamente de editar, enviar, cancelar y encolar con botón directo; `/root/renombrar_sesion` conserva renombrado, borrador, ajustes de subagente y vista de sesiones. La coordinación es secuencial por archivo; el supervisor conserva el registro hasta liberar su edición. Evitar pruebas Python.
- Reserva actual: `/root/cola_mensajes` tiene `app.patch`, `index.patch`, `adapt.go`, `handler.go` y `generated/app.js`, además de `src/codex-web/queue/` y sus pruebas; `/root/renombrar_sesion` tiene `title-widget.js`, `subagents-widget.js`, CSS y sus pruebas. Ningún worker edita archivos reservados al otro sin liberación del supervisor.

- Modalidad: supervisor, con worker único `/root/renombrar_sesion`.
- Estado final: renombrado, limpieza segura del escritor, lectura del título al clic, refresco por finalización de tool, ajustes experimentales para subagentes y vista Estados agrupada sin proyectos implementados. Se conserva la vista Carpetas y su preferencia. No se modificaron ni escribieron sesiones reales.
- Inventario al iniciar: `.agents/RULES.md` y `.agents/MEMORY.md` no existen. El árbol ya contenía cambios en `workspaces.css`, un plan de Android y pruebas de ancho del sidebar/modal; se conservaron sin modificación.
- TDD de dominio: se añadieron primero casos para Unicode, nombre vacío, sesión no editable, ID desactualizado y respuesta obsoleta. Evidencia negativa inicial: `node test/codex-web/thread-title.test.cjs` falló con `normalizeThreadRename is not a function` y `threadRenameResult is not a function`, como se esperaba antes de implementar. Tras añadir los contratos, el mismo comando pasó (9 pruebas, 0 fallos).
- Renombrado: `src/codex-web/threads/title-widget.js` ofrece pulsación de 600 ms que abre directamente el editor (sin botón visible), F2 anunciado por `aria-keyshortcuts`, prevención del menú contextual sobre el título, petición única `thread/name/set`, resolución de conflictos y protección por generación de selección/edición. La confirmación de respuesta vacía `{}` actualiza el encabezado y llama a `refreshThreads()`; las notificaciones previas o posteriores se aceptan. El clic corto conserva expansión y hace `thread/read`, con dedupe y barreras ante selección/notificación nuevas.
- TDD de carreras del renombrado: antes de corregir, fallaron los casos de respuesta vacía, navegación A→B→A, notificación externa durante guardado, contrato de lectura y selección segura del evento `item/completed`. Evidencia final: `node test/codex-web/thread-title-widget.test.cjs` pasó (13/13) y `node test/codex-web/thread-title.test.cjs` (11/11). Se valida destino desde `item.arguments.threadId` explícito (objeto o JSON válido), ID/JSON ambiguo falla cerrado, se inspeccionan errores de `item.error` y de `item.result`, eventos duplicados se deduplican y un destino no seleccionado nunca cambia el encabezado actual.
- Ampliación del escritor: se identificó que `submitPrompt` limpiaba antes del ACK y restauraba por ausencia del borrador, sin una revisión por clave; esto podía confundir texto nuevo, cambios de sesión o composición móvil. `src/codex-web/composer/submission.js` define limpieza confirmada por revisión, recuperación tras fallo y reconciliación de adjuntos por identidad. `app.patch` agrega revisiones por clave, conserva el snapshot hasta ACK, evita limpiar texto nuevo, restaura el mensaje y adjuntos ante fallo, y bloquea Enter durante composición (`isComposing`, `keyCode 229`, `compositionstart/end`). El archivo nuevo se carga desde el index adaptado.
- Alcance de evidencia del escritor: los eventos IME se comprobaron sintéticamente (Enter de composición no envía; Enter normal posterior puede enviar el texto final). El fragmento observado en un teclado Android y el flujo visual en dispositivo no se reprodujeron en navegador porque Chrome/fixture local están bloqueados por el sandbox; por ello el diagnóstico exacto queda como hipótesis respaldada por el flujo y guardas, no como causa observada.
- TDD del escritor: `node test/codex-web/composer-submission.test.cjs` pasó (4/4), con casos de ACK, fallo, texto nuevo, otro hilo, adjuntos recién agregados e IME. `node --check /tmp/remoto-adapted-app.js` pasó tras aplicar sintéticamente los 50 hunks a la versión upstream; `node --check src/codex-web/composer/submission.js` y `git diff --check` también pasaron.
- Integridad de adaptación Go: se actualizaron las huellas SHA-256 de app e index en `internal/handler/assets/adapt.go`; `GOCACHE=/tmp/remoto-renombrar-gocache GOPROXY=off GOSUMDB=off go test -mod=mod ./internal/handler/assets` pasó. El comando Go sin `-mod=mod` falla por inconsistencia preexistente de `vendor/modules.txt`; no se sincronizó vendor.
- Suite Python requerida: con caché temporal y autorización para sockets locales del fixture, `python3 -m unittest discover -s test/codex-web -p 'test_*.py'` pasó (36 pruebas).
- TDD del clic corto y evento de tool: `threadTitleReadResult` y `completedTitleToolTarget` cubren nombre inválido, selección/revisión obsoleta, método/tipo/status/servidor/tool incorrectos, falta de IDs, error y clave estable para dedupe. La prueba de widget de evento completo pasó (destino actual actualizado una sola vez; otro hilo o evento fallido no refresca el encabezado). `onReadError` comunica fallos reales sin inventar título.
- Ajustes de subagente: `src/codex-web/threads/subagent-settings.cjs` valida hijo confirmado, identidad seleccionada, modelo/effort del catálogo y ACK ligado a la misma generación; `subagents-widget.js` añade selects reales del catálogo y llama `thread/settings/update` solo al botón explícito. El texto aclara que se aplica a turnos posteriores, no al activo. Un rechazo queda como «No disponible» con motivo; no se afirma éxito antes del ACK. Valores no confirmados inician en placeholders y exigen elección; al cambiar modelo se conserva esfuerzo previo solo si el nuevo catálogo lo admite. Nunca se toca el hilo principal, ni se inicia turno, ni se envían mensajes. La regla de producto de `AGENTS.md` documenta esta excepción a solo lectura. `node test/codex-web/subagent-settings.test.cjs` pasó (3/3).
- Vista Estados: el grupo visual es solamente el estado; no se invoca agrupación por proyecto dentro del grupo. La ruta completa real (`cwd`) aparece debajo de los metadatos como línea secundaria; ruta ausente se representa «Ruta no disponible» sin inferencias. El control `⋯` de no cargadas se conserva por estado y deja visibles seleccionadas/activas/pendientes/no leídas. La vista Carpetas sigue agrupada por proyecto y usa sus preferencias existentes. `workspacePathPresentation` tuvo fallo TDD inicial por falta de contrato; `node test/codex-web/workspace-metadata.test.cjs` pasó (1/1). Persistencia de ambos modos está en `thread-status.test.cjs` y se confirmó de extremo a extremo en el browser fixture tras recarga.
- Browser: `node --test test/codex-web/thread-title-mobile.test.cjs` pasó (1/1) con Chromium emulado `390×844`, `isMobile`, `hasTouch`; valida long-press directo, menú contextual, F2, clic corto y ausencia de botón visible. El fixture integral `GOPROXY=off GOSUMDB=off GOCACHE=/tmp/remoto-renombrar-gocache node --test test/codex-web/go-browser/full-app.test.cjs` pasó, verificando móvil/escritorio, dos proyectos bajo Estados sin encabezados de proyecto, rutas completas, y persistencia de Estado/Carpetas al recargar. Una primera ejecución expiró por editar el compositor tras recargar con pregunta pendiente; se movió la validación de preferencias al final y el fixture final pasó (15 s). En corrida paralela sin escalamiento Chrome devolvió `SIGTRAP/setsockopt`; el test móvil aislado escalado sí pasó.
- Revisión independiente TDD: el primer test nuevo falló porque se tomaba siempre el `params.threadId`; ahora el destino usa `item.arguments.threadId` explícito (objeto o JSON válido) si existe y falla cerrado para argumentos ambiguos/ID inválido. También se rechazan `item.error`, `result.error`, `result.isError` y `result.success === false`; la clave de dedupe se liga al destino efectivo. El primer test de selección de controles falló porque faltaba `resolveSettingsSelection`; se añadieron placeholders explícitos y se conserva el esfuerzo solo si está soportado por el modelo escogido. La cobertura final del widget pasó 13/13; dominio 11/11; settings 3/3.
- Evidencia Node focal final: `thread-title.test.cjs` 11/11; `thread-title-widget.test.cjs` 13/13; `composer-submission.test.cjs` 4/4; `subagent-settings.test.cjs` 3/3; `workspace-metadata.test.cjs` 1/1; `thread-status.test.cjs` 13/13. JS `--check` y `git diff --check` pasan. `GOCACHE=/tmp/remoto-renombrar-gocache GOPROXY=off GOSUMDB=off go test -mod=mod ./internal/handler/assets` pasa con los hashes app/index actualizados y la ruta nueva `threads/subagent-settings.js`.
- Repetición final solicitada tras destino/selectores: Chromium móvil `thread-title-mobile.test.cjs` volvió a pasar 1/1; fixture integral móvil/escritorio `go-browser/full-app.test.cjs` volvió a pasar en 16 s con estado/carpeta, rutas secundarias y preferencias persistentes.
- La suite Python había pasado 36/36 en una fase anterior a la instrucción posterior del usuario. Desde esa instrucción no se creó ni ejecutó ninguna prueba/comando Python; no se volverá a ejecutar Python. No se ejecutaron builds frontend ni se modificó `.gitlab-ci.yml`.
- Límites restantes: la capacidad `thread/settings/update` es experimental; la app intenta únicamente tras acción explícita y solo el daemon puede confirmar/rechazar su disponibilidad. La validación usa fixtures; no demuestra soporte de un daemon real ni efecto sobre turnos en curso. No se probaron sesiones reales ni se enviaron mensajes. La hipótesis del fragmento residual Android está cubierta sintéticamente (IME/input/ACK), no reproducida con teclado Android físico.
- Siguiente paso: revisión de diff por el supervisor; sin pendientes de implementación identificados dentro del alcance documentado.
- Ajuste posterior solicitado: en Estados se muestra solo el nombre final del proyecto; la ruta completa permanece en el título y nombre accesible. Durante el renombrado, guardar y cancelar son iconos accesibles sin borde; el editor permanece en la misma línea y oculta temporalmente configuración. Pruebas Node focalizadas y Chromium a 320, 390 y 1280 px pasaron; el fixture integral móvil/escritorio también pasó. No se ejecutó Python.
- Ajustes posteriores: Estados muestra proyecto con carpeta padre, amplía la ruta si hay homónimos y añade un color estable calculado a partir de la ruta completa; la ruta sigue disponible accesiblemente. La cola vacía queda oculta y los errores se conservan visibles. El footer del hijo usa una sola fila sin bordes para modelo, razonamiento, subagentes y contexto, con selección inmediata. Validado con pruebas Node, Go de assets y Chromium móvil/escritorio; no se ejecutó Python.

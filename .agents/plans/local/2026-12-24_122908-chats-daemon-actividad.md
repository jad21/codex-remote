# Codex Web Go: chats, valores por defecto y actividad — plan de implementación

**Objetivo:** Extender la aplicación Go de Codex Web con un acceso compacto a chats que resuma su estado, usar el modelo y razonamiento predeterminados del daemon y presentar la actividad de agentes con menos ruido visual.

**Alcance:** Backend Go y personalizaciones propias de la interfaz JavaScript de `src/codex-web/`. La aplicación Python está obsoleta y no debe extenderse; conservar sus referencias y pruebas existentes. No modificar innecesariamente el proveedor, ni alterar cambios existentes, daemon, sesiones, credenciales o procesos ajenos.

## Suposiciones e interpretación

- «Botón de chats» se refiere a los accesos `Chats` que abren las conversaciones desde la vista principal y desde búsqueda. El indicador resume las conversaciones conocidas, no solo la seleccionada.
- «Bloqueados» significa conversaciones que esperan respuesta o aprobación; «en proceso», conversaciones activas; «listos», resultados finalizados y aún no visualizados.
- «Codex daemon» se refiere al app-server compartido. Los valores efectivos de su configuración deben ser los predeterminados de Codex Web; las elecciones explícitas del usuario se conservan.
- «Razonamiento» se refiere únicamente a los resúmenes que el daemon entrega para la interfaz, no a contenido privado o no entregado. Se mostrará el Markdown directamente sin la caja plegable actual.
- Para acciones de colaboración con subagentes, mostrar una línea compacta con la acción y el nombre disponible, sin la caja del contenido del mensaje.

## Contratos y diseño del dominio

### Indicador del acceso a chats

Un único indicador agregado se calcula a partir de los estados reales ya disponibles, antes de aplicar filtros visuales, con esta precedencia determinista:

1. **Bloqueado:** al menos una conversación espera respuesta o aprobación.
2. **En proceso:** ninguna bloqueada y al menos una activa.
3. **Listo para revisar:** ninguna de las anteriores y al menos un resultado terminado sin leer.
4. **Sin indicador:** no existe ninguna de las condiciones anteriores entre los datos conocidos.

Actualizar al cambiar los estados y al marcar un resultado como leído. No deducir actividad o finalización de datos faltantes. El icono y su estado tienen nombre accesible, texto alternativo y foco visible; no dependen solo del color. Mantener los controles existentes para abrir y cerrar, incluyendo búsqueda, móvil, escritorio y navegación por subagentes.

### Modelo y razonamiento

- Origen por defecto: configuración efectiva del daemon consultada mediante `config/read`, considerando cwd y capas cuando sea necesario según el contrato real del app-server. No fijar un modelo ni razonamiento arbitrarios en la aplicación Go.
- Una elección explícita del usuario para la conversación o el nuevo chat prevalece sobre el predeterminado; preservar las preferencias y sesiones existentes.
- Si no se obtiene la configuración, no inventar valores: delegar en el daemon cuando el protocolo lo permita e indicar en la interfaz que el valor no está disponible. Mantener coherencia entre etiqueta, parámetros realmente enviados y modelo/razonamiento efectivos; no aplicar silenciosamente un razonamiento incompatible.
- La consulta de catálogo `model/list` puede suministrar capacidades y valores por defecto del modelo, pero no sustituye una configuración explícita del daemon.

### Actividad y subagentes

- El resumen de razonamiento recibido se presenta directamente con el renderizador Markdown existente, de manera segura, sin la caja plegable. Conservar actualizaciones por streaming, límites existentes, desplazamiento, marcas temporales cuando correspondan y reconciliación con el historial.
- Las acciones de colaboración se presentan como `acción · nombre del subagente`, por ejemplo «Enviando mensaje · Exploradora», sin caja con cuerpo del mensaje. Usar únicamente campos presentes y eventos reales; si falta el nombre, usar una identificación disponible o «Subagente».
- Confirmar los tipos y campos reales antes de mapear acciones. Los eventos desconocidos conservan una presentación genérica segura; no inventar acciones, nombres ni resultados. Respetar la preferencia existente de visibilidad de actividad de herramientas y el carácter de solo lectura de las conversaciones de subagentes.

## Tareas

1. **Documentar la arquitectura.** Actualizar `AGENTS.md`: aplicación Go activa; aplicación Python obsoleta, no extenderla. Conservar referencias y pruebas de paridad útiles. Validar el documento mediante revisión de coherencia con las instrucciones existentes.
2. **Definir el resumen de chats.** Revisar `src/codex-web/threads/status.cjs`, `src/codex-web/agents/transitions.cjs` y el flujo de `internal/handler/assets/adaptation/app.patch`. Definir contratos y escribir primero pruebas en `test/codex-web/thread-status.test.cjs` o un archivo de dominio específico; comprobar el fallo esperado antes de implementar la agregación mínima. Cubrir cada estado, precedencia simultánea, lectura, ausencia de datos y cambios.
3. **Integrar el botón.** Ajustar `internal/handler/assets/adaptation/index.patch`, `internal/handler/assets/adaptation/app.patch` y `src/codex-web/workspaces.css`; reutilizar la infraestructura de estados sin duplicar su fuente. Mantener los dos accesos sincronizados, con icono, indicador, nombre accesible, teclado y diseño adaptable. Comprobar los eventos que disparan el refresco del indicador.
4. **Alinear valores predeterminados.** Revisar `internal/config/config.go`, `internal/app/app.go`, el flujo de `config/read`, `effectiveChatSettings` y los parámetros enviados en `src/codex-web/generated/app.js` y `internal/handler/assets/adaptation/app.patch`. Añadir primero pruebas Go y de interfaz/contrato que fallen por la razón esperada; implementar el cambio en las fuentes mantenidas, sin editar innecesariamente artefactos generados. Cubrir valores del daemon distintos de los antiguos valores fijos, selecciones explícitas, ausencia/error de configuración, cambio de cwd, modelo incompatible y parámetros enviados.
5. **Rediseñar la actividad.** Inspeccionar eventos reales del protocolo y el flujo `renderItem`, `upsertActivity` y renderizador Markdown. Definir responsabilidades de presentación sin mezclar el dominio de estados. Escribir primero pruebas de comportamiento para resumen Markdown, streaming e historial, acciones conocidas, nombre ausente, evento desconocido, ocultación de actividad y ausencia de caja para mensajes a subagentes; comprobar fallos esperados. Implementar las adaptaciones mínimas en el dominio propio y sus puntos de integración, conservando el resto de herramientas.
6. **Validar integración.** Ejecutar pruebas relevantes de cada cambio y las validaciones finales indicadas abajo. Probar con datos o eventos sintéticos la interfaz en escritorio y móvil, sin enviar mensajes, responder preguntas ni modificar títulos de sesiones reales. Preservar borradores, daemon y procesos. Si se necesita inspeccionar o iniciar un proceso `run`, `dev` o `watch`, consultar `artu --help`, identificar panel y proceso exactos y usar Artu; no reiniciar el daemon compartido.

Para toda lógica aislable: definir primero contratos y tipos; escribir cada prueba unitaria antes de implementar, verificar el fallo por la razón esperada, implementar lo mínimo y confirmar que pasa. Cada prueba lleva comentario breve sobre objetivo o criterio y diagrama de flujo compacto. Organizar unidades por dominio/responsabilidad y comentar el código por objetivo, razón o criterio. No crear pruebas unitarias artificiales para documentación o configuración sin lógica.

## Validación final

- `node --test test/codex-web/*.test.cjs`: suite JavaScript aprobada.
- `go test ./...`: suite Go aprobada.
- `python3 -m unittest discover -s test/codex-web -p 'test_*.py'`: pruebas existentes aprobadas; su ejecución no implica extender la aplicación Python.
- Comprobar sintaxis de los JavaScript modificados y el flujo de adaptación de assets; verificar iconos, prioridad, accesibilidad, Markdown, streaming, acciones de subagentes y valores efectivos/solicitados con fixtures en móvil y escritorio.
- Si alguna comprobación requiere acceso o proceso no disponible, registrar la limitación y la evidencia sin inventar resultados. No ejecutar builds de frontend, Docker u otros artefactos sin autorización explícita; Go puede compilarse localmente cuando sea necesario para ejecutar comandos solicitados.

## Riesgos y límites

- El inventario o la configuración del daemon pueden ser parciales: mostrar solo lo confirmado y no presentar ausencia de datos como finalización.
- Las preferencias existentes y los cambios del workspace deben preservarse. No leer `.env` ni exponer valores sensibles.
- No modificar `.gitlab-ci.yml` sin confirmación. No crear clones, copias aisladas ni worktrees. No implementar este plan durante su persistencia.

## Ampliación autorizada: título local de subagente

- Cuando se selecciona o muestra un subagente que no tiene un título legible, usar como título de presentación local el nombre real del subagente que proporciona el daemon.
- Si también falta ese nombre, conservar un fallback claro (`Subagente`) sin inferir ni inventar datos.
- Este cambio es solo de presentación local: no enviar una petición para renombrar la sesión ni cambiar el título remoto.
- Añadir TDD para selección/carga con título ausente, nombre presente, ausencia de ambos y preservación del título existente; verificar que no se emita una acción de renombrado.

## Ampliación autorizada: temas claros y oscuros

- Inspeccionar el selector de tema, preferencias y persistencia existentes antes de cambiar estilos; conservar la elección actual y añadir temas seleccionables claros y oscuros sin dependencias nuevas.
- Incluir una variante oscura basada en Monokai para mejorar el tema negro actual, junto con varias opciones sobrias y visualmente distintas de ambos tipos, con etiquetas accesibles.
- Mantener estados, foco, contraste razonable y colores no exclusivos para comunicar significado; validar legibilidad de la actividad compacta, indicadores, controles y contenido en móvil y escritorio.
- Cubrir con pruebas las reglas aislables de selección, persistencia, restauración, valor inválido y compatibilidad con preferencia existente. Registrar cualquier límite de contraste que no pueda verificarse automáticamente.
- Mantener un directorio dedicado con una plantilla JSON por tema, usando esos JSON validados como única fuente de verdad de las paletas. Integrar su descubrimiento y entrega con las rutas/assets Go existentes; validar esquema, nombres, tokens y colores antes de usarlos y dar fallback explícito a un tema integrado si falta o se invalida un archivo.
- Añadir documentación/template y una plantilla JSON individual por cada tema inicial, incluidos Monokai y alternativas claras/oscuras; evitar copias de paletas en JS/CSS o mecanismos que permitan cargar rutas/recursos arbitrarios.

## Ampliación autorizada: navegación desde actividad de agentes

- En la línea compacta de colaboración, presentar como enlace/botón accesible el nombre real del subagente solo cuando exista un ID receptor y la relación padre/hijo esté confirmada por los datos reales.
- Al activarlo con clic o teclado, reutilizar la navegación existente para abrir esa conversación de solo lectura. Preservar el borrador y adjuntos del principal; no enviar mensajes, instrucciones ni acciones al agente.
- Si falta ID o relación confirmada, mostrar el nombre como texto sin interacción. Probar navegación/read-only, preservación del borrador/adjuntos, ID/parent ausentes y activación por teclado con fixtures, sin sesiones reales.

## Seguimiento de implementación

- Modalidad: supervisor; worker único `/root/codex_web_plan`.
- Estado: implementación integrada; validaciones de código y suites terminadas. La inspección visual en navegador queda bloqueada por Artu no disponible (evidencia abajo).
- Conservación: trabajé sobre la copia original. No modifiqué el daemon ni sesiones reales, no hice build de frontend y no extendí la app Python. Los archivos Go, artefactos generados, fixtures y cambios preexistentes se conservaron.

### Decisiones e implementación

- El botón Chats pasó a icono accesible con punto/estado textual sincronizado entre la vista y búsqueda. La agregación prioriza bloqueado, en proceso y listo; no se deriva un estado ante datos ausentes.
- `config/read` consulta el `cwd` actual. Se retiraron modelo/razonamiento fijos de los defaults Go y la interfaz usa los valores del daemon; el catálogo solo resuelve compatibilidad del esfuerzo y fallback catalogado. Se conserva la precedencia de ajustes explícitos.
- La actividad usa tipos actuales del protocolo app-server (`collabAgentToolCall`, `subAgentActivity` y resúmenes reasoning). Presenta Markdown sin caja de razonamiento y acciones compactas sin prompt. Un nombre solo es navegable cuando el ID y relación padre/hijo están confirmados; la navegación reutilizada mantiene modo solo lectura y preserva compositor.
- El título de subagente es estrictamente local y usa nombre disponible; fallback «Subagente» si falta. No se envía rename.
- El catálogo de temas carga JSON desde `src/codex-web/themes/`, se valida en Go con allowlist exacta de tokens/valores, y expone temas claros/oscuros incluido Monokai. Cliente conserva el modo system, persiste selecciones con la clave existente y aplica únicamente tokens CSS permitidos.
- Los contratos aislables se cubrieron primero con pruebas unitarias red/green, comentarios de objetivo y diagramas compactos. Se sincronizaron los parches pinneados de index/app y sus SHA-256 para incluir los cambios generados.
- La corrección de `SetVolume` del stub de prueba preexistente quedó incorporada en el estado compartido conforme a autorización del supervisor; no se debilitó esa prueba.

### Evidencia de validación

- `node --test test/codex-web/*.test.cjs`: **22 pruebas aprobadas** (incluye estado de chats, actividad, título, settings/model defaults, temas y navegación de subagente).
- `python3 -m unittest discover -s test/codex-web -p 'test_*.py'`: **36 pruebas aprobadas**. Incluye la fixture sintética Go/Python existente; no significa que se extendiera Python.
- `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./...`: **todos los paquetes aprobados**. Se ejecutó fuera del sandbox porque este bloquea listeners TCP/Unix requeridos por tests (el intento dentro del sandbox falló al crear `httptest` listeners, no por aserciones).
- `node --check` sobre `src/codex-web/generated/app.js`, `threads/settings.cjs`, `threads/activity.cjs` y `themes/widget.js`: aprobado.
- La prueba Go `internal/handler/assets` incluida en la suite completa valida la adaptación pinneada; `internal/service/themes` y API pasan junto con el resto de paquetes.
- Navegador/fixture de app: se revisó `test/codex-web/go-browser/fixture.go`, pero no se inició servidor de app ni se alteró daemon. `artu --help` está disponible; `artu --session default pane list` informó que no hay servidor Artu en `/home/jad21/.artuditu/artuditu.sock`. Por la instrucción de usar Artu para procesos `run/dev/watch`, no se inició esa fixture por otra vía. La disposición visual completa de la app móvil/escritorio queda pendiente por esa limitación. La integración de DOM aislada sí se validó en Chromium headless con archivo local efímero, sin servidor, y está registrada abajo.

### Correcciones de revisión del supervisor

- El primer render de colaboración asumía que `upsertToolActivity` retornaba el objeto de entrada, pero su contrato retorna el nodo DOM. Se reemplazó el acceso por `threads/activity-dom.cjs`, que localiza el título real y monta los botones como hermanos de `<summary>`, nunca anidados. Actualizar un evento reusa/reemplaza la lista de targets.
- `test/codex-web/subagent-activity-dom.test.cjs` ejecuta ese mismo helper en Chromium headless con DOM real: prueba clic, foco, cero controles dentro de `summary`, nombre no confirmado como texto, navegación a hijo en solo lectura y conservación del borrador/adjuntos del padre. **Aprobado.** Para Chrome se permitió la ejecución fuera del sandbox solo porque crashpad falla al abrir dentro del sandbox; usa HTML local efímero, sin servidor ni sesiones.
- La revisión encontró que `configDefaults` participaba en la selección/etiqueta del modelo, pero no entraba en el objeto de settings efectivo ni en `turn/start`. `effectiveChatSettings` ahora incorpora defaults daemon para chats nuevos y el generador compartido de parámetros emite modelo/effort no vacíos; settings explícitos ganan. La prueba de `thread-settings.test.cjs` verifica el recorrido `config/read` → defaults resueltos → settings efectivos → parámetros de turno y precedencia explícita. **Aprobado.**
- Se volvieron a generar `app.patch`/`index.patch` y SHA-256 después de la corrección.
- Suite JS tras la corrección: `node --test test/codex-web/*.test.cjs` **117/117 aprobadas**; se ejecutó fuera del sandbox para que Chromium pueda inicializarse. Go assets/themes/API/config: aprobados.
- Cierre final tras las últimas modificaciones: `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./...` **aprobado en todos los paquetes**; `python3 -m unittest discover -s test/codex-web -p 'test_*.py'` **36/36 aprobadas**; JavaScript **117/117 aprobadas**.
- La prueba headless DOM usa el CSS real `workspaces.css` y Chromium con petición de ventana estrecha (`390px`; Chromium en este host limita `innerWidth` a 500px, aún dentro del breakpoint `max-width:600px`) y de escritorio (`1280px`). En ambos verifica enlace visible dentro del viewport, clic, foco, relación padre/hijo, solo lectura y conservación del compositor. Esto valida el componente bajo el breakpoint móvil y escritorio, pero no sustituye inspeccionar visualmente la aplicación completa mediante la fixture servida; ese límite permanece por ausencia de Artu.

### Corrección posterior: historial e icono de chats

- Se reprodujo en Go un fallo de inicialización: el modelo de temas y sonido declaraban `STORAGE_KEY` en el mismo ámbito global. Se aisló el módulo de temas y se agregó prueba red/green que carga ambos scripts en el mismo contexto de navegador.
- La instancia Go servía además una versión anterior con la falla corregida de `summaryTitle`; se actualizó únicamente el panel Artu 118, puerto 4177, conservando sus opciones y sin reiniciar el daemon ni la interfaz Python existente.
- Se corrigió `syncSidebarVisibility`: ya no reemplaza el contenido del botón con texto ni elimina su icono, badge o etiqueta accesible. Prueba red/green reproduce el borrado y valida la conservación del estado.
- Validación en navegador aislado sobre la sesión actual: historial cargado, sin excepciones ni aviso de error; en 390 px se confirmó icono visible y badge accesible «Chats en proceso». No se respondieron preguntas ni enviaron mensajes. No había una tarjeta de pregunta visible en esa sesión de prueba, por lo que no se afirma validación visual de ese caso específico.
- Evidencia: suite Node 120/120; Python 36/36; `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/handler/assets` aprobado; sintaxis JS aprobada. El acceso sandbox por sí solo ocultaba los procesos reales; fuera del sandbox Artu y los puertos 4176/4177 estaban activos.

## Ampliación autorizada: actividad de comandos y ediciones

- Mostrar los comandos con una presentación compacta inspirada en las capturas: acción y comando, punto con el estado real, vista previa de salida y control accesible «Show details» para desplegar el detalle completo disponible. Diferenciar ejecución, éxito, fallo y estado desconocido sin depender exclusivamente del color; conservar límites de salida, streaming y preferencia de visibilidad de herramientas.
- Mostrar las ediciones con archivos y diff disponibles del daemon, distinguiendo visualmente líneas añadidas y eliminadas, con control de detalles y nombres accesibles. No inventar diffs, líneas o conteos ausentes; conservar un fallback claro si solo hay rutas o metadatos.
- Definir contratos según el protocolo real; aplicar TDD con prueba fallida por la razón esperada antes de implementar estados, preview, streaming, detalles y renderizado seguro del diff. Validar interacción móvil/escritorio y accesibilidad con eventos simulados, sin responder preguntas ni enviar mensajes a sesiones reales.

### Seguimiento: actividad compacta de comandos y ediciones

- Implementada vista compacta de comandos con estado accesible, punto de color, primeras dos líneas de salida y detalle desplegable; el streaming conserva el comando y actualiza la salida. Se mantiene la preferencia de visibilidad y el límite previo de contenido.
- Implementadas vistas previas y detalles de archivos con diff real: líneas añadidas y eliminadas diferenciadas, texto seguro y límite explícito; si no hay diff se muestra solo el archivo disponible.
- TDD: las pruebas de dominio y DOM fallaron inicialmente por contratos aún no implementados y pasaron al completarlos. Chromium validó controles y presentación sintética en tamaños móvil y escritorio.
- Validación: 126 pruebas Node y 36 Python aprobadas; `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/handler/assets` aprobado. Se reinició exclusivamente Codex Web Go en Artu panel 118, puerto 4177; `/healthz` y los recursos actualizados respondieron correctamente. El daemon compartido no se reinició.

### Ajuste posterior: comandos largos

- El resumen del comando cerrado muestra como máximo dos líneas; «Show details» conserva el comando completo y su salida dentro del límite de contenido existente. La etiqueta de estado sigue siendo accesible.
- TDD confirmó el fallo inicial y la corrección; Chromium verificó límite, detalle y presentación en tamaños móvil/escritorio. Suite Node 128/128, Python 36/36 y pruebas Go de assets aprobadas. Se actualizó solo el panel Go 118 en el puerto 4177; health HTTP 200, daemon intacto.

- Corrección móvil posterior: la vista previa de salida del comando se limita a dos líneas visuales aun cuando el texto se envuelve; el detalle completo permanece desplegable. Prueba Chromium móvil/escritorio reprodujo el fallo y pasó tras la corrección; Python 36/36. CSS servido sin reiniciar procesos.

- Ajuste posterior de diff: las líneas largas conservan una sola línea y admiten desplazamiento horizontal tanto en vista previa como en detalle, con regiones accesibles por teclado. La prueba Chromium reprodujo previamente el ajuste incorrecto y pasó en móvil/escritorio; 36 pruebas Python aprobadas. Los recursos se sirven actualizados sin reiniciar procesos.

- Ajuste posterior de alertas: los avisos de agentes se anclan debajo del encabezado visible y quedan detrás del menú móvil y su fondo; se actualizan al cambiar tamaño o vista. Chromium reprodujo el fallo y validó encabezado alto y prioridad de capas en móvil/escritorio; 14 pruebas relacionadas y 36 Python aprobadas. Recursos actualizados sin reiniciar procesos.

- Ajuste posterior de comandos: la salida conserva sus líneas y admite scroll horizontal, tanto en la vista previa compacta como en el detalle; mantiene acceso por teclado. Las barras de comandos y diffs son delgadas (6 px donde aplica) y usan colores del tema activo. Chromium reprodujo el problema previo y validó scroll, ancho y colores en móvil/escritorio; Python 36/36. Recursos servidos sin reiniciar procesos.

- Ajuste global: el estilo de scroll delgado usa los colores del tema en todos los contenedores, no solo comandos y diffs. Chromium confirmó estilo global y actualización al cambiar variables del tema en móvil y escritorio; Python 36/36. El CSS se sirve sin reiniciar procesos.

- Modelo en historial: el fragmento consultado no incluía metadato de modelo en sus turnos; la API conserva ese campo si existe. La interfaz oculta la etiqueta cuando no hay modelo válido y la muestra al recibir uno confirmado, sin inferirlo de la configuración actual. Prueba red/green y Chromium móvil/escritorio aprobados; Go assets/API y 36 Python aprobados. Solo se reinició Codex Web Go (panel 118, puerto 4177); daemon intacto.

- URL legible: conversaciones usan `/thread/<id>` con identificador estable; enlaces anteriores `/?thread=<id>` se aceptan y convierten mediante replaceState. La ruta directa sirve el index Go y rechaza rutas adicionales inválidas. TDD verificó contrato y enrutamiento principal; Chromium móvil/escritorio comprobó conversión legacy, recarga directa e historial sin errores. Go assets/app y 36 pruebas Python aprobados. Se actualizó solo Codex Web Go (panel 118, puerto 4177), sin reiniciar daemon.

# Botón para implementar el plan

**Objetivo:** Mostrar un acceso directo que implemente el último plan completo y mantenga actualizada su versión mientras se revisa en modo plan.

## Suposiciones e interpretación

- El botón cambia a modo normal y envía inmediatamente la orden de implementar el plan vigente, según el plan aprobado.
- Las revisiones posteriores sustituyen al plan anterior solo cuando existe una nueva versión completa.
- El acceso aparece solo cuando Codex indica que el plan está listo para implementar; no durante preguntas o planificación incompleta.

## Contrato y tareas

- Detectar el último plan completo del asistente en la conversación actual; ocultar el acceso sin plan y en subagentes de solo lectura.
- Reutilizar la ubicación y el diseño de los accesos directos del menú de opciones.
- Cambiar al modo normal y enviar la instrucción; ante fallos informar y conservar el plan y el borrador.
- Definir pruebas de comportamiento antes de implementar la lógica aislable; comprobar fallos esperados y corregirlos.
- Validar cambios de conversación, actualizaciones del plan, fallos, accesibilidad y vistas móvil/escritorio; ejecutar pruebas Go y JavaScript pertinentes sin Python.
- No reiniciar el servicio ni construir frontend sin autorización explícita.

## Seguimiento

- Estado: implementación completada; validación integral pendiente por un fallo ajeno al cambio en la suite amplia de `internal/handler/api`. Worker `/root/modo_plan`.

## Evidencia de implementación y validación

- `src/codex-web/composer/implement-plan/model.cjs` detecta únicamente un `<proposed_plan>` completo en el último mensaje del asistente; ignora bloques/citas de ejemplo y oculta planes sustituidos por preguntas o contenido incompleto.
- El widget se integra en Codex Web, oculta el acceso en hilos de solo lectura/sin hilo o sin plan listo, cambia a modo normal y solo envía tras ACK. Revalida hilo y plan después del ACK. El DOM del hilo renderizado queda identificado para ocultar el atajo durante cambios de conversación y evitar enviar un plan viejo al hilo nuevo. El envío usa una ruta que conserva texto y adjuntos del borrador ante éxito o error.
- Prueba TDD de modelo: primer resultado con stub falló por los dos casos de disponibilidad esperados; implementado el detector, `node test/codex-web/implement-plan.test.cjs` pasó (2/2).
- Chromium aislado en 390px y 1280px: `node test/codex-web/implement-plan-browser.test.cjs` pasó (5/5); comprobó envío tras confirmación normal, preservación del borrador, preguntas/revisiones durante ACK, modo no confirmado, solo lectura y cambio de hilo con ACK tardío. El nuevo caso TDD de reemplazo por otro plan completo falló primero como se esperaba (envío 1/esperado 0); ahora captura el texto autorizado antes del ACK y exige que coincida tras él.
- Suites Node relacionadas: `collaboration-mode.test.cjs` (7/7), `thread-settings.test.cjs` (3/3), `skill-picker-dom.test.cjs` (2/2) y `composer-selectors.test.cjs` (3/3) pasaron. `node --check` en detector/widget/modo y `git diff --check` pasaron.
- Go: `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/handler/assets -count=1` pasó, incluido el fixture de integración que verifica montaje y serving de los nuevos assets.
- Intenté `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/handler/... -count=1` con permisos de listener local para `httptest`: `internal/handler/assets` y `internal/handler/websocket` pasaron; `internal/handler/api` falló en `TestGitStatusRenameBinaryAndConflict` (esperaba conflicto en `conflict.txt`, observado solo `map[conflict.txt:conflict]` y estados staged/worktree incompletos). No corresponde a los archivos del cambio y queda como limitación de validación integral.
- No se usó Python, no se construyó frontend, no se reinició ningún servicio ni se modificaron sesiones reales.

## Ampliación pendiente: compactar contexto e implementar

**Objetivo:** ofrecer tanto compactación manual del hilo actual como «Compactar e implementar» para un plan formal listo, sin perder el plan autorizado ni el borrador.

### Investigación y distinción con Codex CLI

- El esquema local experimental generado por `codex app-server generate-json-schema` anuncia `thread/compact/start` con `{threadId}`; su respuesta es un objeto vacío y no confirma finalización ni proporciona `turnId`. La disponibilidad efectiva debe comprobarse al ejecutar contra el daemon; el esquema no demuestra compatibilidad con cualquier versión en ejecución.
- El protocolo incluye eventos `turn/started`, `item/completed` con `item.type = contextCompaction` y `turn/completed`, identificados por hilo y turno. La aplicación ya procesa `item/completed` para invalidar el indicador de contexto; conservar esa integración.
- El código oficial de Codex consultado en [plan_implementation.rs](https://github.com/openai/codex/blob/main/codex-rs/tui/src/chatwidget/plan_implementation.rs) ofrece implementar en el mismo hilo o limpiar contexto y abrir un hilo nuevo con el plan. No confundir esa segunda acción con compactar el hilo actual. La propuesta separada de [compactar e implementar](https://github.com/openai/codex/issues/27688) aparece como no planificada en el repositorio consultado.
- La secuencia con `thread/compact/start`, elemento de compactación y final de turno se ejemplifica en [un informe del repositorio oficial](https://github.com/openai/codex/issues/43855); es evidencia de un caso, no una garantía de correlación universal.

### Suposiciones e interpretación

- «Implementar y compactar» significa compactar **antes**, esperar confirmación y continuar en la misma sesión; así lo seleccionó el usuario. No equivale a crear una conversación nueva ni a vaciar su historial.
- «A la derecha de adjuntar una función que diga compactar» significa un control manual **Compactar**, visible en la barra inferior inmediatamente después de Adjuntar, con icono, texto y nombre accesible.

### Contratos y comportamiento

- Un coordinador por hilo controla `idle → iniciando → compactando → completado/error`, reutilizado por la acción manual y por «Compactar e implementar». Permite un único intento a la vez, conserva la identidad del hilo y nunca reintenta ni inicia implementaciones automáticamente tras reconexión o resultado incierto.
- Registrar los observadores antes del RPC y tolerar eventos previos al ACK. Correlacionar `threadId`, un turno iniciado para el intento, `item/completed` de `contextCompaction` y `turn/completed` exitoso del mismo turno; el ACK vacío por sí solo no confirma éxito. Si no es posible distinguir de forma inequívoca un turno concurrente, falla, informa y no inicia implementación.
- Ante rechazo, desconexión, evento perdido, fallo/interrupción de turno, timeout o cambio de sesión/plan, detener el flujo dependiente y conservar texto y adjuntos. No afirmar que la operación fue cancelada cuando el servidor pudiera seguir ejecutándola; reconciliar con estado real antes de permitir otro intento y no duplicar RPC.
- «Compactar» solo inicia la compactación del hilo principal seleccionado y disponible; no inicia un turno de implementación, no altera el modo plan ni envía el borrador. Deshabilitar si no hay hilo, hay desconexión, actividad, compactación pendiente o la vista es de subagente de solo lectura.
- Mantener «Implementar plan» existente y agregar «Compactar e implementar» junto al mismo. Solo aparece con plan formal completo y vigente. Capturar el plan exacto y su identidad antes de compactar; no depender de que siga en el DOM tras la compactación. Tras éxito confirmado, revalidar que no exista una intervención o plan posterior y que el hilo siga seleccionado; confirmar modo normal y enviar una sola orden con el plan autorizado preservado. Si falta evidencia de identidad o cambió el plan, no enviar.
- Mostrar progreso accesible mientras se compacta y errores accionables; tras completarse, actualizar el indicador de contexto únicamente con datos reales del daemon. Evitar duplicar la notificación o borrar el historial. En 320 px, mantener la barra utilizable y sin desbordamiento ni pérdida de foco; los demás controles conservan su orden y áreas táctiles.

### Implementación y validación

1. Definir contratos y pruebas primero para el coordinador y sus eventos: inicio, finalización correlacionada, error, timeout, concurrencia, cambio de hilo, reconexión y respuesta ambigua; comprobar fallos esperados antes de implementar.
2. Extender el dominio propio del compositor/contexto y conectar el RPC/notificaciones existentes; no modificar innecesariamente el proveedor ni reutilizar `/compact` como texto enviado al modelo.
3. Incorporar el control manual después de Adjuntar y ampliar el widget de plan para la secuencia confirmada, preservando modo, plan, borradores y adjuntos en rutas exitosas y fallidas.
4. Probar en Chromium móvil y escritorio los dos controles, foco/teclado, restricciones de subagentes, ausencia de duplicados y orden real de eventos con un daemon simulado. Ejecutar las pruebas JavaScript pertinentes y `go test -mod=mod ./internal/handler/assets ./internal/handler/websocket`; no crear ni ejecutar pruebas Python.
5. No compactar ni enviar mensajes en sesiones reales durante las pruebas. No hacer build de frontend ni reiniciar servicios sin autorización explícita.

**Estado de la ampliación:** planificada; no implementada.

## Corrección pendiente: implementación fiel del plan

**Objetivo:** corregir el acceso existente y su variante con compactación para que implementen únicamente el plan formal vigente, íntegro y autorizado, siguiendo el protocolo disponible en la versión real del daemon.

### Inventario y evidencia

- El [flujo oficial del CLI](https://github.com/openai/codex/blob/main/codex-rs/tui/src/chatwidget/plan_implementation.rs) implementa en el hilo actual enviando `Implement the plan.` con modo de colaboración normal para ese turno. Su acción de limpiar contexto abre otra sesión con el plan; no equivale a compactar la sesión actual. El código consultado corresponde a `main` y puede diferir de la versión instalada.
- El [protocolo oficial de app-server](https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md) contempla elementos `plan` y eventos de actualización. El esquema experimental generado localmente incluye el elemento final `plan` con `id` y `text`; debe comprobarse la capacidad efectiva de la versión conectada. El elemento final completado es la fuente de verdad, no la concatenación de fragmentos transmitidos.
- El widget actual obtiene el plan desde el HTML renderizado de mensajes y el detector elimina bloques de código, código en línea y otras marcas. Una comprobación sintética reprodujo que dos planes distintos, con `const v = 1` y `const v = 2`, producen ambos `Paso:` y se consideran iguales. Por tanto, la comparación actual no garantiza identidad ni integridad.
- La interfaz existente atiende elementos `plan` como actividad, pero el detector del botón busca mensajes con `<proposed_plan>`; un plan estructurado del daemon puede quedar fuera de esa detección. Debe verificarse también la recuperación del historial según la versión conectada.
- El flujo web actual cambia primero la configuración persistente a modo normal y después envía el turno. Esto se parece a la intención del CLI, pero no es una operación atómica: el cambio de modo puede confirmarse aunque falle o quede incierto el envío. Mantener la preferencia de modo por sesión acordada, comunicando correctamente ese resultado parcial.

### Contrato corregido

- Usar como fuente el contenido original del daemon, no HTML ni texto extraído del DOM. Para `item.type = plan`, conservar el texto final completo y sus identificadores de hilo, turno y elemento; recuperar el mismo estado desde el historial soportado. Los fragmentos son solo una previsualización y nunca sustituyen el elemento final. Ofrecer compatibilidad con `<proposed_plan>` completo en mensajes de versiones anteriores, sin confundir ejemplos citados o incompletos con planes reales.
- Mostrar las acciones solo cuando exista evidencia de un plan formal completo, vigente y listo para implementar en el hilo principal. Una pregunta, intervención o revisión posterior que invalide esa condición oculta las acciones hasta que exista otra versión lista. Evitar duplicados si una misma versión se presenta en ambos formatos; si falta evidencia, no inventar disponibilidad.
- Conservar exactamente Markdown, bloques de código, código en línea y destinos de enlaces. Identificar la revisión por su contenido original e identidad; dos planes con distinto código o destino de enlace no son equivalentes aunque se rendericen parecido. Capturar esa revisión antes de cualquier cambio de modo o compactación y revalidarla antes de enviar.
- En la implementación normal, confirmar que `turn/start` use explícitamente modo normal y el modelo y razonamiento efectivos, sin enviar inadvertidamente en modo plan. Respetar la persistencia de modo por sesión y reconocer que la actualización de configuración y el envío son operaciones separadas: si se confirmó el cambio de modo pero el envío falla, informar ambos estados, conservar borrador y adjuntos y no afirmar que se revirtió. Si el resultado es incierto, reconciliar con el daemon antes de permitir otro envío; no reintentar automáticamente.
- Para «Compactar e implementar», capturar primero la revisión original autorizada y esperar la compactación correlacionada y exitosa descrita arriba. Después de comprobar que no hubo una intervención o revisión posterior, enviar una única orden en modo normal que incluya el texto íntegro del plan autorizado, para que no dependa de que el resumen de compactación lo haya conservado. Si no se puede confirmar la identidad, el resultado o el hilo, detenerse e informar sin enviar.
- Ambas acciones conservan el borrador y los adjuntos y permanecen deshabilitadas para subagentes de solo lectura, durante operaciones incompatibles o si el daemon no ofrece la capacidad necesaria. Nunca enviar mensajes a sesiones reales como prueba.

### Validación adicional obligatoria

1. Definir primero contratos y pruebas con datos sintéticos: planes estructurados completos y sus fragmentos, contenido final distinto de los fragmentos, historial recuperado, formato anterior y versiones posteriores que invalidan el plan.
2. Reproducir antes de corregir la colisión entre planes que difieren solo en código o enlaces; verificar después preservación exacta y rechazo de revisiones distintas. Cubrir citas, ejemplos y etiquetas incompletas.
3. Probar cambio confirmado de modo con envío fallido o incierto, cambios concurrentes de sesión o plan, preservación de borrador y adjuntos, ausencia de duplicados y flujo de compactación correlacionado. Verificar interacción móvil y escritorio con daemon simulado, pruebas JavaScript y Go pertinentes, sin Python.

**Estado de la corrección:** incorporada al plan; código existente todavía sin corregir.

## Seguimiento de ejecución

- Implementación iniciada; se conservarán las sesiones activas y los cambios existentes.

### Seguimiento de implementación del 27 de diciembre

- En la copia de trabajo se añadió extracción del plan desde los datos originales del hilo, soporte para elementos estructurados completados y comparación de revisión íntegra; el modelo conserva código y enlaces.
- Se añadieron el control manual después de Adjuntar y la acción combinada, con coordinación por hilo y turno, espera de elemento de compactación y fin exitoso, y preservación del borrador. La conexión perdida o un resultado ambiguo bloquea más intentos en la pestaña, incluso tras recargar.
- Verificación: 7 pruebas unitarias Node y 8 pruebas Chromium sintéticas aprobadas, incluyendo 320 px para el botón manual. `go test -mod=mod ./internal/handler/assets ./internal/handler/websocket` y `git diff --check` aprobados; Chromium y el listener temporal requirieron permisos fuera del sandbox. Sin pruebas Python ni acciones en conversaciones reales.
- Pendiente: reconciliar con el daemon un intento de compactación incierto para desbloquearlo sin cerrar la pestaña; ampliar validación integral del historial estructurado y de transiciones de conexión/fallo en la interfaz completa. La implementación no debe considerarse íntegramente validada hasta cubrir esos escenarios. No se reinició el servicio ni se hizo build frontend.

## Ampliación solicitada: procesos de Codex de la sesión actual

**Alcance confirmado:** mostrar únicamente los comandos y procesos que Codex ejecuta en la conversación seleccionada; no listar todos los procesos del servidor. Esta ampliación queda planificada, no implementada en el trabajo de compactación.

- Inventariar el contrato real del daemon y los eventos `commandExecution` y `item/commandExecution/outputDelta`, junto con la presentación de actividades existente. Identificar qué datos permiten saber si un proceso sigue ejecutándose y si su salida puede recuperarse tras recargar.
- Diseñar un acceso con icono análogo al de la cola que muestre los procesos activos de la sesión y permita previsualizar su comando, estado y salida disponible, con actualización en vivo, scroll y estados explícitos cuando no haya datos.
- Ofrecer detener solo cuando exista una capacidad del daemon comprobada para el proceso identificado. Investigar si `command/exec/terminate` corresponde realmente a estos comandos; no asumir que un identificador de item es un identificador de proceso ni presentar `turn/interrupt` como detención individual, pues puede interrumpir el turno completo. Si únicamente se permite interrumpir el turno, indicarlo claramente y no ejecutar una interrupción más amplia bajo una etiqueta engañosa.
- Limitar acciones a la sesión seleccionada y a capacidades autorizadas; mostrar progreso y errores, proteger contra selecciones obsoletas y preservar borradores, adjuntos y procesos de otras sesiones. La vista de subagentes sigue siendo de solo lectura según las reglas del proyecto.
- Definir contratos y pruebas antes de implementar: procesos simultáneos, salida incremental, finalización, reconexión, cambio de sesión, ausencia de capacidad de detención y acción exacta. Validar móvil, escritorio, accesibilidad y ejecución simulada con Go/JavaScript, sin detener procesos reales durante pruebas.

### Coordinación de ejecución

- Modalidad: supervisor, confirmada por el usuario. Worker activo: `/root/procesos_sesion`; responsable de completar la compactación y la ampliación de procesos del mismo plan. Julia coordina y verifica. Conservar los cambios parciales existentes; no reiniciar servicios ni ejecutar build frontend sin autorización adicional.

### Verificación completada por worker (27 dic 2026)

- Integración de procesos: botón «Procesos» colocado después de Adjuntar y Compactar; modal lista comandos `commandExecution` con estado activo del hilo seleccionado, comando, cwd y salida que el daemon conserve. Agrupa la detención por turno y el botón indica explícitamente «Interrumpir turno» porque `command/exec/terminate` solo cubre la RPC independiente `command/exec` con processId client-supplied y no corresponde a estos items. No se ejecutó detención real.
- Pruebas nuevas de procesos: 2/2 unitarias y 2/2 Chromium; cubren sesión/turno exactos, previsualización de salida y orden `Adjuntar → Compactar → Procesos` a 390 px.
- Compactación: además de las verificaciones anteriores, se añadió reconciliación tras reconectar usando lectura del hilo, `turnId` si se recibió o un único turno nuevo con item `contextCompaction` respecto al baseline. Si hay cero o múltiples candidatos no se desbloquea ni reintenta.
- Verificación final: 9/9 pruebas unitarias de implementar/compactar; 8/8 Chromium del widget de plan/compactación; paquetes Go assets/websocket aprobados con `-mod=mod`, y `git diff --check` aprobado. No Python, servicios reiniciados, builds de frontend ni sesiones reales tocadas.
- La integración completa de Codex Web contra daemon simulado terminó aprobada: `node test/codex-web/go-browser/full-app.test.cjs` (1/1, Chromium, protocolo, borrador y reconexión móvil/escritorio).

### Revisión de bordes final (27 dic 2026)

- La vista de procesos difiere su render a microtask para leer el cache después de que el handler principal aplique la notificación. Chromium comprueba una delta de salida y la finalización del proceso; la previsualización se actualiza y el item completado deja de aparecer como activo.
- Reconciliación negativa cubierta: un turno registrado completado sin `contextCompaction` conserva el bloqueo. Solo se elimina tras evidencia del item en el mismo turno; tests de reconnect siguen pasando.
- Última verificación tras esos cambios: implementar/compactar 10/10 Node y procesos 2/2 Chromium; `git diff --check` limpio. La validación full-app 1/1 de daemon simulado se realizó antes de estos dos ajustes locales; estos no alteran la integración de assets, y queda conveniente repetirla para máxima cobertura.
- Repetición posterior a revisión de bordes: `node test/codex-web/go-browser/full-app.test.cjs` pasó 1/1 (daemon simulado; Chromium móvil/escritorio).

### Cierre de supervisión

- Worker `/root/procesos_sesion`: finalizado. Julia revisó el alcance y solicitó corregir actualización de procesos posterior a eventos y reconciliación sin item de compactación; ambas correcciones y sus pruebas fueron incorporadas.
- Validación independiente de Julia: suites unitarias de plan/procesos aprobadas, 10 pruebas Chromium de ambos controles aprobadas y paquetes Go `assets`/`websocket` aprobados; `git diff --check` limpio. Worker confirmó además 1/1 prueba Chromium de aplicación completa con daemon simulado.
- No se reinició el servicio, no se ejecutó build frontend ni se modificaron conversaciones o procesos reales. La detención disponible interrumpe el turno completo, no un comando individual.

### Corrección: terminales realmente en segundo plano

- El esquema local del app-server anuncia `thread/backgroundTerminals/list` y `thread/backgroundTerminals/terminate`, con `threadId` y `processId`. La vista deja de inferir procesos de fondo a partir de `commandExecution` en curso y consulta la lista específica; solo muestra elementos confirmados por esa respuesta. La detención usa la operación específica y ya no interrumpe el turno completo.
- El log se muestra únicamente si existe salida en el historial accesible del item; si no existe, se indica que no está disponible. La disponibilidad efectiva de estos RPC depende de la versión y capacidades del daemon conectado; un rechazo se comunica al usuario.

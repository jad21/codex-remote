# Tags para organizar sesiones — Plan de implementación

**Objetivo:** Permitir crear etiquetas personalizadas, elegir su color al crearlas, asignarlas a conversaciones y filtrar sesiones por ellas. Guardar tags, colores y asignaciones en el servidor de Remoto, compartidos entre dispositivos.

## Antecedentes y avance comprobado

- No se encontró en los planes locales revisados una implementación ni un requisito anterior recuperable de tags personalizados. La etiqueta de subagentes corresponde a otra funcionalidad y está registrada como implementada.
- Los favoritos ya usan SQLite en el servidor (`internal/repository/pins/store.go`) y sincronización entre clientes (`internal/handler/websocket/hub.go`). Sirven como referencia, no como una implementación existente de tags.
- El menú ya admite vistas por carpeta y por estado. El catálogo de tags, sus asignaciones, la administración, el filtro y la sincronización específica de tags siguen pendientes.

## Suposiciones e interpretación

- El usuario confirmó que son etiquetas personalizadas que asigna a conversaciones y que deben guardarse en el servidor de Remoto, compartidas entre sus dispositivos.
- Propuesta inicial: catálogo compartido por la instancia; una conversación puede tener varios tags y un tag puede utilizarse en varias conversaciones.
- El filtro por tags complementa, sin reemplazar, las vistas por carpeta y estado. Con varios tags seleccionados se muestran conversaciones que tengan cualquiera de ellos.
- No se asume que el daemon de Codex almacene tags ni se cambia su protocolo.

## Contratos del dominio

- **Tag:** identificador estable, nombre visible validado y color válido. Al crearlo, nombre y color se guardan juntos en el servidor; también pueden editarse.
- **Asignación:** relación entre el identificador de conversación y el identificador de tag; un tag puede asociarse a múltiples conversaciones y viceversa.
- **Estado compartido:** catálogo y asignaciones con revisión para detectar datos obsoletos y evitar que escrituras concurrentes borren cambios de otro dispositivo.
- **Preferencias locales:** el filtro seleccionado y los tags usados recientemente se conservan por navegador y no modifican el filtro ni el orden reciente de otro dispositivo; catálogo, colores y asignaciones siguen compartidos en el servidor.
- **Sincronización:** guardar transaccionalmente, publicar a clientes conectados solo cambios confirmados y recuperar el estado al reconectar.
- **Errores:** informar explícitamente errores de carga o guardado; no mostrar como confirmado un cambio fallido ni reenviar operaciones de resultado incierto silenciosamente.
- Mostrar nombres como texto, nunca como HTML; validar nombres vacíos, duplicados y colores inválidos. El texto identifica el tag: el color nunca es el único medio para distinguirlo.

## Diseño de la interfaz

### Crear y administrar

1. Abrir el menú compacto de acciones de la conversación y elegir **Tags**. El mismo menú ofrece por separado **Fijar/Desfijar**; ambas acciones conservan su comportamiento independiente.
2. Escribir el nombre y seleccionar el color con un **picker de colores** que muestre una vista previa del tag con su texto y fondo. Advertir si el contraste dificulta su lectura.
3. Guardar el tag en el servidor y asignarlo a la conversación.
4. Permitir cambiar nombre o color, asignar o quitar tags existentes y eliminar un tag del catálogo. Antes de confirmar la eliminación, mostrar cuántas conversaciones lo usan e indicar que también se quitará de ellas; si el impacto cambió, actualizarlo antes de completar la acción.

El selector permite buscar tags por nombre y muestra primero los usados recientemente, sin impedir acceder al catálogo completo. El picker tendrá nombre accesible y funcionará en móvil, escritorio y con teclado. Conservar foco visible y áreas táctiles cómodas.

### Visualizar y filtrar

- Mostrar los tags asignados junto a cada conversación de forma compacta.
- Añadir al menú un filtro por tags compatible con las agrupaciones por carpeta y estado, con indicador de filtro activo y acción para limpiarlo.
- Incluir **Sin tags** para encontrar conversaciones sin etiquetas. El filtro es independiente por navegador: cambiarlo en un dispositivo no altera el de otro.
- Preservar la conversación seleccionada y comunicar si queda fuera del filtro sin presentarla como eliminada o descargada. Respetar además los estados pendientes y resultados sin leer.
- Conversaciones sin tags conservan su funcionamiento habitual.

### Compartir entre dispositivos

- Mantener catálogo, colores y asignaciones en el servidor de Remoto; difundir cambios confirmados a clientes conectados y consultar el estado tras reconectar.
- Conservar datos y preferencias existentes; no modificar el daemon ni inferir o crear tags automáticamente.

## Tareas de implementación

1. **Dominio:** definir contratos y tipos para identificador, nombre, color, asignación, revisión y errores. Escribir primero pruebas significativas, con comentario de objetivo y diagrama compacto, y comprobar el fallo esperado antes de implementar.
2. **Persistencia:** crear un repositorio propio, por ejemplo `internal/repository/tags/`, tomando como referencia las transacciones y permisos del repositorio de favoritos. Cubrir creación, asignación, edición, eliminación, entradas inválidas, duplicados y concurrencia.
3. **API y eventos:** añadir contratos bajo `api/proto/codexweb/v1/`, handlers propios bajo `internal/handler/api/`, composición en `internal/app/app.go` y difusión mediante el hub WebSocket. Mantener compatibilidad con clientes que no conozcan los nuevos campos o eventos.
4. **Interfaz:** crear un dominio propio en `src/codex-web/` para catálogo, asignaciones y filtro; integrar búsqueda, recientes, filtro «Sin tags», picker con vista previa y aviso de contraste, e impacto antes de eliminar, evitando cambios innecesarios en el proveedor.
5. **Validación:** ejecutar pruebas Go y JavaScript relevantes. Probar dos clientes simulados para sincronización, reconexión y conservación de cambios, y filtros independientes; cubrir búsqueda, recientes, «Sin tags», impacto de eliminación y contraste. Verificar picker, accesibilidad y visualización en móvil y escritorio. No enviar mensajes a sesiones reales ni interrumpir el daemon.

La generación de bindings JavaScript de protocolo constituye un artefacto de frontend y requiere la autorización explícita correspondiente antes de ejecutarse. No se autorizan builds de frontend u otros artefactos únicamente por guardar este plan.

## Fuera del alcance inicial

- Crear o modificar tags en el daemon de Codex.
- Compartir tags entre instalaciones diferentes de Remoto.
- Asignación automática o inferida del contenido.
- Migración de etiquetas de otro sistema sin identificar primero una fuente real.

## Seguimiento

- Estado: **implementado y verificado** por `/root/tags_conversaciones` y revisado por Julia. Se preservaron los cambios concurrentes; se actualizó únicamente la interfaz Codex Web en Artu y no se reinició el daemon.
- Evidencia inicial: revisión de planes locales, `internal/repository/pins/store.go`, `internal/handler/api/pins.go`, `internal/handler/websocket/hub.go` y contratos protobuf existentes.
- Implementación: contratos de dominio en `internal/models/contracts.go`; SQLite privado en `internal/repository/tags/` con identificadores estables, nombres únicos, colores hex, asignaciones, transacciones, permisos `0600`, revisiones optimistas y protección contra impacto obsoleto; protobuf en `api/proto/codexweb/v1/tags.proto`; API y composición en `internal/handler/api/`, `internal/app/app.go`; difusión de snapshots confirmados por `codex-web/tags/updated`; codec browser actualizado en `src/codex-web/protocol/`; módulo propio de filtro/administración en `src/codex-web/tags/`.
- Interfaz: acción accesible de tags por conversación; catálogo buscable con recientes; asignación y desasignación serializadas; edición inline; creación con selector `input[type=color]`, vista previa y contraste de texto automático con aviso bajo el nivel reforzado 7:1; borrado que confirma cuántas conversaciones afecta y rechaza/relee si la revisión o el conteo cambian. El filtro OR por tags y «Sin tags» se conserva por navegador y funciona en las vistas por carpeta o estado sin ocultar la conversación seleccionada; si la sesión seleccionada no coincide, se mantiene visible con la nota «Fuera del filtro».
- Sincronización: dos handlers/dispositivos simulados compartieron catálogo y asignaciones por SQLite; el cliente recuperó el cambio del otro al recargar/reconectar. El hub WebSocket difunde eventos tras commit; la UI acepta snapshots nuevos, descarta revisiones antiguas y vuelve a solicitar el estado al reconectar.
- Presentación solicitada en la revisión: reemplazar los dos controles adyacentes por un único disparador accesible y compacto por conversación, con acciones separadas `Tags` y `Fijar/Desfijar`. Debe mantener el estado/acción del pin, no anidar botones y permitir teclado/foco en móvil y escritorio.
- Presentación implementada: un `<details>/<summary>` accesible por fila aloja las dos acciones independientes. Se reubica el botón pin existente conservando su listener/estado; el menú cierra al ejecutar una acción, evita burbujeo al enlace de la conversación y renueva etiquetas accesibles al cambiar el título. El CSS mantiene el disparador compacto, un área de acción de 40 px y foco visible.
- Validación adicional de la presentación: la fixture Chromium DOM `test/codex-web/tags-widget-browser.test.cjs` pasó a 390 px y 1280 px, comprobando acciones separadas, ausencia de botones anidados, ejecución del listener original de pin y apertura del editor de tags. `node test/codex-web/tags.test.cjs` (5/5), `node --check` de los archivos JS modificados y `git diff --check` también pasaron.
- Integración Go real: `test/codex-web/tags-go-app.test.cjs` pasó con binario sintético fresco `/tmp/remoto-tags-go-browser` y dos clientes (uno móvil): activación/cambio/limpieza del filtro preserva carpeta, y una edición hecha por B mientras A está desconectado aparece en A tras reconectar. Se corrigió un selector que buscaba Tags dentro del diálogo antes de abrirlo, se eliminó la apertura innecesaria del menú de A y se evitó `waitForFunction` con `eval` que CSP bloqueaba. Resultado: 1/1, ~7.7 s. No se tocó ni reinició el daemon.
- API: `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/handler/api -run '^TestTagDeleteAllowsMoreThanFiveHundredAffectedConversations$' -count=1` pasó de nuevo con 501 asignaciones (0.039 s). La compilación terminó normalmente después de que Julia preparara la fixture fresca.
- El primer intento de reconstrucción de la fixture había detectado un binario desactualizado (`app.patch` no aplicaba); se reordenó el hunk, y `TestPinnedAdaptationIncludesProtobufTransport` pasó. Los timeouts previos de compilación quedaron resueltos al usar el binario fresco.
- Generación autorizada: `npm run generate --prefix src/codex-web/protocol` actualizó únicamente los bindings estático/minificado necesarios. Go se generó con `protoc-gen-go` v1.36.12 compilado desde el módulo ya cacheado y una plantilla temporal en `/tmp`; no se descargó plugin remoto. La generación también produjo `internal/protocol/gen/codexweb/v1/notifications.pb.go` desde el `notifications.proto` concurrente ya presente; ese artefacto pertenece a la actividad concurrente, no a tags, y se conservó.
- Verificación Go: `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/repository/tags ./internal/handler/api ./internal/handler/websocket ./internal/app ./internal/handler/assets ./internal/protocol/... -count=1` (pasó).
- Verificación JavaScript: `node test/codex-web/tags.test.cjs`; `node --test test/codex-web/protocol/client.test.cjs` (18 subtests, incluido bridge protobuf de tags); `node test/codex-web/tags-widget-browser.test.cjs` (Chromium DOM real, 390 px y 1280 px; pasó).
- Verificación de contratos: `buf lint api/proto` y `buf build api/proto --as-file-descriptor-set` (pasaron); `git diff --check` (pasó excluyendo artefactos generados concurrentes de Codex Web preexistentes).
- Ampliación aprobada e implementada: filtro «Sin tags», búsqueda y recientes, impacto visible antes de eliminar, filtro independiente por dispositivo y vista previa con contraste.
- Evidencia de revisión/correcciones:
  - Reproducido y corregido el límite impropio de 500 asignaciones al eliminar un tag: el límite se mantiene en tags por conversación; se agregó `TestTagDeleteAllowsMoreThanFiveHundredAffectedConversations`, que pasó para impacto de 501 conversaciones.
  - Añadido cálculo de visibilidad común para filtros y estado base de carpeta/no cargado, con prueba unitaria JS y validación de activar, cambiar y limpiar filtros en la app Go real simulada.
  - El widget ahora conserva búsqueda, formulario y edición inline al recibir snapshots; el fallo de asignación muestra «Tag creado, pero no asignado» sin falso éxito ni reintento. Una prueba Chromium con fallo API 503 y evento externo pasó.
  - La rehidratación tras `codex-web/connected` está conectada al emisor de reconexión del proxy y se validó con dos clientes sobre la app Go real simulada.
  - Fixture dirigida: `test/codex-web/tags-go-app.test.cjs`, con dos clientes de navegador, escritorio/móvil, filtro y reconexión. Julia la repitió y pasó con el binario sintético reconstruido.
  - Julia repitió las suites Go de repositorio, API, WebSocket, app, assets y protocolo; las pruebas JS de tags/protocolo; la fixture Chromium de menú/pin en móvil y escritorio; y `git diff --check`, todas aprobadas. Codex Web se reinició en Artu sesión `default`, panel 105, puerto 4176; `/healthz` respondió 200. No se reinició el daemon ni se enviaron mensajes reales.
- Corrección visual posterior: el filtro, el menú de acciones y el editor de tags usan los tokens reales del tema (`panel-bg`, `control-bg`, `text`, `input-text`, `border` y `focus`) en lugar de nombres no definidos con fallback oscuro. Una prueba Chromium reprodujo primero el fondo oscuro en Solarized Light y luego pasó para Solarized Light y Monokai en 390 y 1280 px, incluyendo cambio de tema sin recarga; también pasó la prueba de interacción de tags y la suite Go de assets. El CSS se sirve desde disco con `no-store`; no se reinició el daemon ni el servidor.
- Ajuste posterior solicitado: las acciones del menú muestran siempre icono y texto «Tags» y «Fijar»/«Desfijar»; el pin original conserva su listener y su estado. La visibilidad del pin no depende del hover. La prueba Chromium reprodujo la ausencia de icono, pasó tras la corrección en 390/1280 px y verificó ambos estados; también pasaron pruebas de tema/interacción, sintaxis JS y Go assets. El CSS y el widget se sirven desde disco sin reinicio. La revisión global `git diff --check` detectó espacios finales en `internal/handler/assets/adaptation/app.patch`, ajeno a este ajuste; no se modificó ese parche.

## Ampliación autorizada: archivar y borrar mediante pulsación sostenida

**Estado:** implementado y revisado por Julia tras el trabajo de `/root/tags_conversaciones`. La autorización previa de bindings JS cubre únicamente la funcionalidad Tags; esta ampliación no generó bindings ni realizó builds de frontend. No se ejecutaron operaciones reales de archivo o eliminación durante las pruebas.

**Capacidad del daemon verificada sin mutación:** la instancia activa reporta app-server/CLI `0.180.0`. El schema de ese CLI generado solo en `/tmp` declara `thread/archive` y `thread/delete`, ambos con parámetro requerido `threadId`; no se enviaron solicitudes de acción. El código oficial de la etiqueta `rust-v0.180.0` confirma que `thread/delete` llama a `thread_store.delete_threads`, elimina archivos de rollout de conversaciones persistidas y notifica cada ID eliminado; también recorre descendientes y rechaza worker interno vivo. Por tanto, **Borrar** es permanente y en cascada. La interfaz debe declarar antes y durante el gesto: «Borra permanentemente esta conversación y sus conversaciones descendientes». No se incluyen ni se sugieren otros recursos fuera de ese alcance. `thread/archive` está declarado por el schema; no se presupone que borrar sea equivalente a archivar.

### Seguimiento de implementación y revisión

- El contrato `ThreadListParams.ancestorThreadId` del schema local de app-server 0.180.0 especifica que devuelve descendientes de cualquier profundidad, excluye el ancestro y pagina mediante `nextCursor`; es la fuente para la comprobación fresca. La raíz se verifica por separado con `includedThreadIds`. No se considera completa la lista visible/cacheada.
- `ThreadStatus` en 0.180.0 admite `notLoaded`, `idle`, `systemError` y `active`. Aunque el servidor define `notLoaded` como runtime no cargado en ese app-server, eso **no garantiza ausencia de escritores/turnos en otro daemon o proceso externo**. Por eso la implementación falla cerrado para `notLoaded`, `systemError`, estado ausente/desconocido, inventario incompleto o desconexión; solo permite cuando raíz y todo descendiente devuelven explícitamente `idle`. No se consultó `thread/list` sobre sesiones reales para estimar proporciones: no corresponde inventar qué estados predominan y además la presencia de otros daemons no está representada. No se reanuda hilo ni se agregan consultas que carguen su historial.
- Se agregó colector paginado que falla cerrado ante respuesta malformada, ID inválido/duplicado, cursor repetido o límite de páginas. Como el schema define que `archived:true` trae solo archivados y `archived:false/null` solo no archivados, el preflight consulta ambas variantes para la raíz y los descendientes, une ambas listas y rechaza IDs solapados; así no omite hijos archivados de la cascada. Encuentra árbol completo, comprueba conexión y combina estados activos observados localmente antes de invocar RPC. El RPC conserva exactamente el `threadId` seleccionado; no hay `await` entre última comprobación local y envío. Límite residual: no existe RPC atómico ni presencia global entre daemons para «validar estado y luego mutar»; otro cliente/proceso podría iniciar o escribir después del preflight. La revalidación local minimiza la ventana, pero no puede cerrar la carrera desde UI. No se interrumpe un turno para compensarla.
- El ciclo real de conexión ahora notifica a Tags al abrir/cerrar WebSocket: al desconectarse se deshabilitan los controles y se cancela un hold en curso. No se reintenta una operación.
- La selección de **New thread** emite la misma invalidación que `openThread`. Cada gesto tiene una generación de intención: cancelaciones, selección, cierre del menú o desmontaje incrementan la generación aun si la fase ya está ejecutando el preflight; luego de la promesa se verifica el token, selección elegida y que el menú/control siga vigente justo antes del RPC. Se rechaza también un cursor inesperado en la consulta de root con `includedThreadIds`.
- `configureConversationActions` guarda el callback real `selectedThreadId` provisto por la app. La fixture comprueba cambio de identidad de selección durante preflight incluso sin notificación de evento, además del camino de New thread que sí emite el evento. Las pruebas rojas anteriores detectaron primero el envío tras selección y luego la pérdida del callback al guardarlo; con ambos fixes no sale RPC.
- La fixture Playwright usa clock virtual, DOM real del widget y callbacks RPC simulados en móvil `390 px` y escritorio `1280 px`: 2/2 casos pasan. Verifica que antes del umbral no se llama ni al preflight ni a RPC; al cancelar no hay mutación; un descendiente activo oculto y otro `notLoaded` bloquean; descendientes `idle` permiten una sola llamada `thread/delete` con ID correcto; desconexión durante el hold pone progreso en 0 y deshabilita botones; un RPC rechazado por timeout simulado refresca, muestra error y no se reenvía durante un hold adicional. El stress test retira 200 controles y confirma que el observador compartido dispone sus bindings desconectados sin que se ejecute ninguno. La suite pura `conversation-hold.test.cjs` pasa 7/7, incluyendo ambas consultas de archivo, hijos archivados, IDs duplicados, paginación y fail-closed. Estas verificaciones son únicamente sobre callback RPC simulado; **no prueban el comportamiento del daemon real**.
- El caso diferido fue rojo antes de la corrección: al emitir selección de New thread con preflight pendiente, el fixture observó un tercer RPC (esperado: ninguno). Tras el token de invalidación pasó; también cubre resolución diferida después de cerrar el menú y cursor inesperado en root. Estas verificaciones son únicamente sobre callback RPC simulado; **no prueban el comportamiento del daemon real**.
- `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/handler/assets -run '^TestPinnedAdaptationIncludesProtobufTransport$' -count=1` pasa con la huella del app patch recalculada por el propio `applyPatch` Go. Las pruebas Chromium se ejecutaron con autorización de entorno solo para navegador local y RPC simulado; no conectaron con el daemon real.
- Migración del fixture heredado: `tags-widget-browser.test.cjs` conserva cada escenario/aserción —incluido el hold de 3.1 s, RPC único, fallo de asignación 503 y dos viewports—, pero ahora usa Playwright `page.clock`/Chromium en lugar de `--dump-dom --virtual-time-budget`, que bloqueaba a 15 s incluso con 30 s y networking background desactivado. El mock `fetch` devuelve respuestas JSON síncronas en promesas para que el reloj virtual no adelante el timeout fijo de 80 ms antes de completar el 503; la prueba además espera el mensaje DOM esperado antes de medir preservación. La suite migrada pasa en móvil/escritorio. Unitarias 7/7, suites Playwright 3/3 y asset Go 1/1 pasaron; revisión independiente pendiente, por lo que el plan sigue en curso.
- Revisión independiente final: pruebas de dominio/codec/tags y Go `internal/handler/assets` aprobadas; seis pruebas Chromium de hold, menú, temas y widget aprobadas en 390 y 1280 px con RPC simulado. Se corrigió además la conservación de `selectedThreadId` y se comprobó invalidación de preflight ante cambio de selección sin evento. La fixture heredada se migró sin quitar aserciones ni reducir la pulsación. `make codex-web` se reinició únicamente en Artu `default`, panel 105, puerto 4176; `/healthz` respondió 200. El daemon no se reinició ni recibió solicitudes reales de archivar o borrar. Persisten las limitaciones del preflight fail-closed y la carrera entre daemons explicadas arriba.

### Objetivo y alcance

- Agregar al menú de opciones de cada conversación las acciones independientes **Archivar** y **Borrar**, junto a Tags y Fijar/Desfijar; cada acción conserva su icono y texto visibles.
- Las dos acciones se activan solo manteniendo pulsado su control; mostrar porcentaje y progreso que se llena hasta el 100 %. Duración inicial propuesta y aceptada para el plan: **3 segundos para ambas**.
- Al alcanzar el 100 %, ejecutar la acción correspondiente una sola vez. Soltar antes, cancelar el puntero, mover o desplazar la pantalla, perder foco, cerrar el menú, ocultar la página, cambiar de conversación o desmontar el control cancela y reinicia el progreso sin ejecutar nada.
- La pulsación sostenida también funciona con teclado mediante Enter o Espacio; la barra comunica su nombre, porcentaje y estado a tecnologías asistivas. Evitar doble envío por eventos táctiles, de puntero, clic o repetición de teclado.
- **Borrar** significa eliminar permanentemente la conversación solo si el daemon confirma que lo permite. No sustituirlo por ocultar o archivar, ni borrar archivos del anfitrión directamente. Si no existe capacidad confirmada o el daemon la rechaza, indicar que no está disponible o mostrar el error.
- **Archivar** usa únicamente la capacidad del daemon confirmada para la conversación concreta. No detener ni interrumpir un turno activo por cuenta propia; respetar la respuesta y las restricciones del daemon.

### Contratos, estados y responsabilidades

- Antes de implementar, verificar el contrato real de las solicitudes al daemon, sus parámetros, permisos, respuestas y eventos; que existan notificaciones `thread/archived` y `thread/deleted` en el cliente no demuestra por sí solo que los métodos de solicitud estén disponibles.
- Modelar el control como `idle → manteniendo → ejecutando → confirmado/error`, con cancelación de `manteniendo` a `idle`. Medir con reloj monotónico y permitir una operación activa por control; deshabilitar repeticiones durante el envío.
- Una respuesta incierta por desconexión no implica éxito: mostrar el resultado no confirmado, sincronizar con el daemon y no reintentar automáticamente. Actualizar menú, lista, selección y demás clientes únicamente a partir de respuestas o eventos confirmados.
- Preservar borradores y adjuntos, tags, favoritos y estado de otras conversaciones; respetar las reglas existentes de selección y limpieza de pins ante eventos confirmados. Mantener fuera del alcance operaciones de administración de archivos o acciones sobre subagentes si el daemon o la interfaz no las autorizan.

### Tareas y validación

1. Confirmar capacidad y semántica de archivar y borrar en la versión real del app-server sin modificar conversaciones reales; registrar cualquier método no disponible y deshabilitarlo explícitamente.
2. Definir tipos y pruebas primero para progreso, umbral de 3 s, cancelación, repetición, desconexión, respuestas/eventos obsoletos y ejecución única; verificar fallos esperados antes de implementar.
3. Implementar el control reutilizable en el dominio de acciones de conversación y conectarlo al menú existente, manteniendo Tags y Fijar sin cambios de comportamiento.
4. Probar con daemon simulado en móvil y escritorio: mantener, soltar anticipadamente, desplazar, cancelar, teclado/Escape, cambios de selección, desconexión, rechazo y éxito. Verificar texto, iconos, porcentaje, foco y sincronización entre dos clientes sin enviar operaciones a sesiones reales.
5. Ejecutar pruebas Go y JavaScript relevantes. Generar bindings o realizar builds únicamente con la autorización explícita que corresponda a esta ampliación; conservar el daemon y las demás interfaces.

### Ajuste previo del menú ya desarrollado

- El menú abierto se sitúa por encima de las filas siguientes; abrir otro cierra el anterior. Al hacer clic o tocar fuera se cierra sin impedir la acción externa; Escape también cierra y devuelve el foco al disparador.
- Verificación: pruebas Chromium de solapamiento, cierre exterior, Escape, iconos, etiquetas, temas e interacción pasaron en 390 y 1280 px; pruebas JavaScript de tags, sintaxis y Go assets pasaron. El widget/CSS se sirven desde disco sin reiniciar el daemon.
- Corrección de integración: el HTML ya cargaba `conversation-actions/hold.js` antes de `tags/widget.js`, pero el servidor no publicaba esa ruta; el GET devolvía 404 y el widget fallaba al invocar `globalThis.bindHoldAction`. Se agregó el mapeo explícito al asset y una expectativa Go que reprodujo primero el 404 y luego pasó. `go test ./internal/handler/assets` y `conversation-hold.test.cjs` pasan. La ampliación de acciones sigue en curso; esta corrección no ejecuta acciones sobre conversaciones reales ni reinicia servicios.

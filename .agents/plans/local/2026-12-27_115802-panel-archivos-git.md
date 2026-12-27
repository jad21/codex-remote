# Panel derecho de archivos y cambios Git — Plan de implementación

**Estado:** plan aprobado para registro; implementación pendiente.

**Objetivo:** explorar y editar archivos del proyecto de la sesión desde un panel derecho, previsualizar resultados compatibles y gestionar cambios Git y commits sin abandonar Codex Web.

**Arquitectura:** dominios propios de panel/archivos y Git en `src/codex-web/`, con operaciones validadas en el backend Go de `internal/handler/api/`. Reutilizar los puntos de integración existentes y mantener las personalizaciones fuera de la distribución upstream.

## Contexto

- La interfaz tiene un panel izquierdo de sesiones; el nuevo aside se abre a la derecha y debe adaptarse a móvil.
- Ya existen `/api/files` y `/api/attachments`, resolución restringida al workspace y una vista previa de imágenes. La opción de preview de adjuntos admite imágenes actualmente.
- `src/codex-web/threads/activity.cjs` presenta cambios de archivos en actividades, pero no se identificó una API Git para este flujo. Verificar contratos y puntos de integración antes de implementarlos.
- Preservar daemon, sesiones, borradores, adjuntos y preferencias existentes. No acceder a `.env` durante el desarrollo ni mostrar valores sensibles en pruebas o logs.

## Suposiciones e interpretación

- «Crear el cómic» se interpreta como crear un **commit**, por el contexto de stage y Git.
- «Todos los archivos» se interpreta como el árbol del directorio de trabajo del repositorio de la sesión, incluidas carpetas y archivos existentes; respetar los límites de acceso configurados y mostrar explícitamente restricciones o errores, sin ampliar silenciosamente el workspace.
- Los archivos agregados o nuevos se identifican en verde; los eliminados no ocupan un nodo del árbol físico y se muestran en la lista de cambios/diff en rojo. Los modificados tienen indicador propio y texto accesible: el color no es la única señal.
- La edición corresponde a archivos de texto compatibles, con guardado explícito; los binarios y otros formatos no editables se mantienen en vista previa o descarga.
- Las acciones `+` y `−` operan sobre el archivo completo. El commit incluye todo el índice preparado del repositorio, incluso archivos previamente preparados fuera de la interfaz, y nunca agrega automáticamente los no preparados.

## Contratos y reglas de dominio

- `Contexto`: identidad de sesión, directorio de trabajo, raíz autorizada y raíz Git confirmada; si no hay repositorio, conservar navegación de archivos disponible y señalar Git no disponible. No inferir ni cambiar de repositorio al cambiar archivos.
- `Nodo`: ruta relativa, nombre, tipo archivo/directorio y estado Git real, si está disponible. Presentar árbol jerárquico expandible; no recorrer ni exponer rutas fuera de los límites autorizados, incluidos enlaces simbólicos. Cargar ramas bajo demanda para proyectos grandes, con estados de carga, vacío y error.
- `Archivo`: ruta validada, tipo detectado, tamaño y versión observada; vistas texto/código, imagen, PDF, audio y video cuando sean compatibles; otro caso, descarga existente si está permitida. Para archivo ausente o inaccesible, indicar motivo sin ofrecer una descarga inexistente.
- `Editor`: cargar texto y versión, detectar cambios sin guardar, guardar solo a petición explícita y evitar sobrescribir si el archivo cambió externamente; mostrar conflicto y permitir recargar o conservar el borrador. Antes de cambiar archivo, sesión o cerrar con cambios sin guardar, ofrecer guardar, descartar o cancelar. Mantener permisos y rechazar directorios, binarios, enlaces no autorizados y archivos demasiado grandes.
- `EstadoGit`: distinguir nuevo, modificado, eliminado, renombrado, conflicto y no rastreado, más estados independiente de índice y árbol de trabajo. Un archivo puede tener ambas variantes; el diff debe indicar claramente cuál se consulta. Los eliminados solo aparecen en Cambios/diff.
- `AcciónGit`: preparar, retirar del stage y crear commit como operaciones explícitas, restringidas al repositorio de la sesión y rutas validadas. Usar argumentos separados, sin shell ni ejecutor genérico. No ejecutar push ni revertir cambios.
- `Commit`: mensaje no vacío e índice no vacío; antes de ejecutar, refrescar y presentar todos los archivos preparados. Detectar cambios concurrentes del índice cuando sea posible y bloquear o pedir revisión ante una selección desactualizada. Informar errores y resultados de Git y sus hooks; no ocultar una respuesta incierta ni reintentar automáticamente.

## Diseño de interfaz

### Aside y árbol

- Abrir el aside derecho al tocar un archivo de una respuesta, adjunto o actividad; también ofrecer acceso al árbol completo desde el panel.
- Encabezado con nombre/ruta del archivo, cierre y acceso a **Archivos** y **Cambios**. Árbol con carpetas expandibles, archivo seleccionado y estados identificados por texto o icono además de color. Los archivos agregados o nuevos se pintan de verde; los eliminados se muestran en rojo solo en Cambios/diff.
- En escritorio, compartir espacio con la conversación; en móvil usar un panel superpuesto con cierre accesible. Conservar conversación, borrador y adjuntos.

### Vista previa y edición

- Abrir el archivo seleccionado y, si la referencia contiene una línea, navegar a ella. Código/texto: números de línea y resaltado de sintaxis por lenguaje compatible, con fallback a texto sin formato.
- Permitir entrar en modo edición de texto, modificar, guardar explícitamente y observar estado de guardado/error. No ejecutar el contenido; tratar HTML, SVG y formatos activos como datos no confiables.
- Previsualizar imagen/PDF/audio/video cuando sea seguro y compatible. Si no hay preview, mantener guardar/descargar cuando el archivo exista y esté autorizado; mostrar la razón de una indisponibilidad real.

### Cambios y commit

- En Cambios listar preparados y no preparados, con estado, ruta y selección para ver diff; mostrar eliminados solo en esta vista/diff, en rojo. Presentar por separado diff del índice y del árbol de trabajo si ambos existen, y tratar binarios sin inventar un diff textual.
- Cada archivo tiene `+` o `−` según corresponda, con nombres accesibles. Refrescar tras cada operación y mostrar fallos reales.
- Pie de Cambios: resumen de archivos preparados, campo de mensaje y botón **Crear commit**. Deshabilitarlo si no hay mensaje válido o índice preparado. El resultado se muestra sin push.

## Implementación secuencial

1. Verificar contratos existentes de referencias de archivo, workspace, sesión, respuesta y Git; identificar integración en `src/codex-web/threads/`, `src/codex-web/images/`, `src/codex-web/generated/` y `internal/handler/api/` sin modificar archivos generados directamente si corresponden a adaptaciones upstream.
2. Definir tipos/estados y responsabilidades anidadas para panel, árbol, preview/editor y Git. Para lógica aislable, crear pruebas con objetivo y diagrama, ejecutarlas en rojo por la razón esperada y solo después implementar; no crear pruebas unitarias artificiales de estilos/configuración.
3. Implementar aside adaptable y árbol navegable con carga acotada, controles accesibles e identificación del archivo seleccionado. Pruebas de rutas, enlaces simbólicos, directorios inaccesibles y árboles grandes.
4. Conectar referencias de respuestas, adjuntos y actividades al panel. Implementar vistas previas por tipo, sintaxis y fallback de descarga. Validar tipo real, tamaño, rutas y contenido no confiable.
5. Implementar edición y guardado explícito con protección contra cambios externos, manejo de borradores y decisiones antes de cerrar o navegar. Probar escritura, permisos, conflicto, cancelación y preservación del borrador de la conversación.
6. Implementar backend Git restringido y árbol/lista de estados; cubrir índice y trabajo, nuevos, eliminados, renombrados, binarios, conflictos, repositorio ausente y rutas especiales.
7. Agregar diff, preparar/retirar y commit en repositorios temporales aislados de prueba, sin afectar repositorios o sesiones reales. Probar índice preexistente y cambiante, hooks que fallan, errores y ningún push.
8. Integrar y verificar navegación móvil/escritorio, foco, teclado, temas, nombres accesibles y preservación del estado. Ejecutar pruebas Go pertinentes y JavaScript bajo `test/codex-web/`; no ejecutar pruebas Python. Builds de frontend y otros artefactos requieren autorización explícita; los bindings protobuf solo se generan si son necesarios conforme a la autorización existente.

## Validación final y riesgos

- Ejecutar `GOMAXPROCS=2 GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/handler/api ./internal/handler/assets` y las suites JavaScript de archivos, Git y navegador que se creen o afecten; confirmar los comandos exactos durante la implementación.
- En móvil y escritorio comprobar: abrir archivo desde resultado, navegar árbol, abrir preview, editar y guardar, conservar cambios ante conflicto, revisar diff, `+`/`−`, crear commit y descargar formatos no compatibles.
- Verificar que no haya escape del workspace ni ejecución de contenido activo; no enviar contenido sensible a logs. Las operaciones reales de Git dependen de permisos, configuración y hooks del servidor.
- El índice puede cambiar externamente entre la revisión y el commit; documentar la garantía real que permita Git, sin prometer atomicidad que la implementación no pueda asegurar.

## Seguimiento de ejecución

- Modalidad autorizada: supervisor. Worker único: `/root/panel_archivos_git`. Estado: en implementación. Siguiente paso: leer el plan y ejecutar el alcance autorizado con pruebas; Julia revisará los cambios y la evidencia.

## Seguimiento de implementación

- Worker: `/root/panel_archivos_git`; modalidad autorizada: supervisor con un único worker. Estado: implementación en curso; Julia revisará criterios, cambios y evidencia antes de cerrar.
- Se implementaron endpoints locales de árbol, lectura y guardado UTF-8 condicional por SHA-256, preview seguro y Git status/diff/stage/unstage/commit. Las rutas pasan por el workspace configurado; los subrepositorios se detectan, las pathspec de Git son literales y el commit compara el fingerprint del índice antes de operar. No se ejecutaron operaciones sobre repositorios reales.
- Pruebas API en repositorios temporales verifican árbol, lectura/guardado y conflicto de versión, diff/stage/commit, eliminación y nombres de ruta con metacaracteres, unstage en repositorio sin `HEAD` y rutas workspace-relativas en repo anidado. Las suites Go `internal/handler/api` y `internal/handler/assets` relevantes pasan tras corregir mapeo de rutas y exclusión de `.git` del árbol.
- Se creó `src/codex-web/files/panel.js` y `.css` con aside Archivos/Cambios, árbol, preview/edición de texto, diff, stage y commit; se agregó la inyección de markup y assets en `internal/handler/assets/workspace_panel.go` / `handler.go`. La fixture Chromium aún está en ajuste; el primer fallo detectó que su estado simulado no marcaba el stage después de pulsar `+`, por lo que falta comprobar el ciclo de commit en móvil y escritorio.
- Dependencias Go que no estaban en caché se descargaron bajo `GOMODCACHE=/tmp/remoto-gomod`; no se imprimieron valores de `.env`. No se hizo build de frontend ni se reinició daemon/servidor.
- Siguiente paso: arreglar fixture para reflejar stage real simulado, completar pruebas de UI/API, ejecutar suites pertinentes y revisión final de límites de pathspec, symlinks, concurrencia y estado del repositorio.

### Cierre de implementación y ajustes de UI

- Estado: implementación completa para revisión de Julia; se atendieron los requisitos agregados durante la tarea: botón Archivos con icono sin borde y nombre accesible; árbol con iconos de carpeta/tipo, controles sin borde, foco visible y áreas táctiles; estados Git visibles mediante texto además de color; y visor con saltos de línea 1:1.
- Se evaluó Quercus.js frente a una alternativa vanilla pequeña. Se eligió por no tener dependencias runtime y permitir render custom; el upstream MIT no daba navegación de expansión suficiente por teclado ni lazy-load para este árbol, así que se adaptó localmente con botones de expansión accesibles, roles/ARIA, evento de expansión y `setChildren` para mantener carga por carpeta. Se sirve solo desde assets locales, no desde CDN. Licencia conservada en `src/codex-web/files/vendor/QUERCUS-LICENSE.txt`; código y CSS bajo `src/codex-web/files/vendor/`. Referencia del proyecto y licencia: `https://github.com/stefaneichert/quercus.js`.
- El árbol utiliza iconos compactos por directorio/extensión y texto accesible completo con tipo, ruta/nombre, symlink y estado Git; lo nuevo/agregado conserva indicador verde y texto Git. El control de expandir tiene `aria-expanded`, nombre contextual, activación Enter/Espacio, foco visible y tamaño táctil mínimo 36 px; los botones de nodo y expansión no dibujan bordes.
- El render del preview tokeniza LF, CRLF y CR como delimitadores; cada línea vacía y el segmento vacío final se representan explícitamente. No se agrega salto extra de layout: cada fila inline corresponde a un delimitador del archivo. La prueba DOM valida contenido CRLF, línea vacía, final sin newline, salto final, cantidad de números y separación geométrica de exactamente un line-height en 390 y 1280 px. El editor nativo de HTML normaliza CRLF a LF, pero el preview inicial preserva los bytes de salto observados.
- Evidencia final: `node --check src/codex-web/files/panel.js`, `node --check src/codex-web/files/vendor/quercus-treeview.js`; `GOMAXPROCS=2 GOCACHE=/tmp/remoto-go-cache GOMODCACHE=/tmp/remoto-gomod go test -mod=mod ./internal/handler/api ./internal/handler/assets -count=1` pasa; `node --test test/codex-web/workspace-panel-browser.test.cjs test/codex-web/image-preview.test.cjs` pasa 4/4, con iteraciones Chromium móvil/escritorio. `git diff --check` en archivos implementados no reportó errores.
- El primer intento Go sandboxed no pudo abrir el listener local de `httptest`; la ejecución con loopback autorizado pasó. La prueba Chromium también requirió permiso para navegador local aislado; no usó daemon/sesiones reales.
- Sin build de frontend, sin reinicio de procesos y sin commits. Los cambios preexistentes ajenos se conservaron. Próximo paso: revisión final de Julia; cualquier build o reinicio sigue fuera del alcance autorizado.
- Brechas registradas en la revisión inicial, antes de la continuación siguiente: límites de un tokenizer simple, integración de `/api/attachments`, pruebas Git especiales y validación live. La sección «Continuación: cierre de brechas» registra cuáles se resolvieron y qué límites siguen vigentes.

### Continuación: cierre de brechas

- Los links `/api/attachments` ahora abren el aside. El preview se preflighta por `HEAD`: imágenes usan la vista validada de attachments; otros tipos solo se incrustan cuando `/api/workspace/preview` responde `inline` y es un tipo seguro. El enlace de descarga apunta al endpoint original y solo aparece si la descarga responde disponible; para una ruta 404 no se ofrece descarga falsa. Prueba Chromium cubre preview, descarga real y archivo inaccesible.
- Abrir diff ahora pasa por la decisión guardar/descartar/cancelar. Cancelar conserva el editor sucio; aceptar abre la pestaña Archivos para que el diff sea visible. Errores y éxito de commit se reaplican después de refrescar Git para que no desaparezcan. El input del editor compara con el contenido de la versión más reciente guardada, incluso tras editar/guardar/editar y revertir.
- Sin cwd conocido se bloquean árbol y operaciones Git, sin sustituirlo por `.`. Antes de commit/diff se confirma que la sesión y cwd sigan siendo los seleccionados; Chromium prueba cwd desconocido y cambio de `/workspace` a otra sesión sin enviar commit.
- El resaltado token-aware identifica Go, JavaScript/CommonJS/ESM, TypeScript, Python, Rust, JSON, YAML, CSS, HTML/XML/SVG y shell; distingue keywords, comentarios, strings, números, funciones/propiedades/tags, y escapa texto antes de insertarlo. Chromium verifica Go y JavaScript, comentario/string/keyword y que `"<script>"` siga siendo texto inerte. Es un tokenizer práctico, no parser gramatical completo.
- Se añadieron pruebas Go en repositorios temporales para hook `pre-commit` que rechaza y conserva el índice preparado, rename, cambio binario (el diff reporta `Binary files`), conflicto UU y status. No se alteraron repositorios reales.
- Evidencia final tras los ajustes: API+assets completo, `GOMAXPROCS=2 GOCACHE=/tmp/remoto-go-cache GOMODCACHE=/tmp/remoto-gomod go test -mod=mod ./internal/handler/api ./internal/handler/assets -count=1` pasa; `node --test test/codex-web/workspace-panel-browser.test.cjs test/codex-web/image-preview.test.cjs` pasa 5/5, incluyendo móvil/escritorio. `node --check` para panel.js y árbol Quercus pasa. Los tests completos de assets (incluida la adaptación usada por el handler real) pasan en esta ejecución.
- Durante la primera ronda de continuación, assets falló mientras se editaba concurrentemente `adaptation/app.patch`; el diagnóstico apuntó a hunk de `renderThreads` fuera de orden y la suite también confirmó que eso bloqueaba `AdaptScript`/`assets.New`. Se notificó al supervisor. El supervisor cambió concurrentemente ese patch; al volver a ejecutar `TestPinnedAdaptationIncludesProtobufTransport` y luego la suite assets completa, ambas pasaron. Este worker no modificó `adaptation/app.patch` y no reinició procesos.
- No hay bloqueos activos. No se hizo build frontend ni se reinició Artu/Codex Web; la suite valida handler/adaptación en tests, pero el proceso web que está corriendo no se actualizó.

### Revisión de Julia

- Verificación independiente: `go test -mod=mod ./internal/handler/api ./internal/handler/assets -count=1` y `node --test test/codex-web/workspace-panel-browser.test.cjs test/codex-web/image-preview.test.cjs` aprobadas. Las pruebas de navegador cubren móvil y escritorio; se emplearon datos simulados y repositorios temporales.
- Se agregó a `AGENTS.md` la preferencia solicitada: botones sin borde, iconos y foco/nombre accesibles. El botón de archivos y los controles del árbol se verificaron sin borde.
- Siguiente paso: actualizar únicamente el proceso Codex Web identificado en Artu, conservando el daemon compartido, y comprobar disponibilidad.
- Codex Web actualizado en Artu `remoto-codex-web`, panel 1: se detuvo solo su proceso y se inició `make codex-web`; `/healthz` en 4176 respondió HTTP 200. No se reinició el daemon compartido ni se ejecutó build de frontend.

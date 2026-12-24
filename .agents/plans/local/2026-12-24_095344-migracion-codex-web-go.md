# Migración de Codex Web a Go — Plan de implementación

**Objetivo:** reemplazar el backend Python de Codex Web por Go sin perder contratos, diseño ni funcionalidad observable.

**Arquitectura:** Ki como base HTTP; paquetes Go separados por responsabilidad; HTML, CSS y JavaScript conservados. El daemon de Codex sigue siendo externo y compartido.

**Stack:** Go, [Ki](https://github.com/jad21/ki), WebSocket compatible con `net/http`, JavaScript, CSS y HTML. La revisión consultada de Ki declara Go 1.21.5 y una dependencia de `github.com/jad21/di`; fijar su versión en `go.mod`.

## Contexto

- El backend actual combina `src/codex-web/app.py` y `adapter.py` con la distribución upstream, enviada previamente a la papelera.
- La copia upstream está disponible allí. El usuario autorizó recuperarla como referencia y conservar los recursos de navegador necesarios durante la migración.
- La aplicación tiene contratos HTTP, WebSocket, archivos, historial, búsqueda, configuración y estado persistente. La interfaz contiene personalizaciones locales.
- El puerto actual es 4176 y la conexión habitual usa el socket Unix del daemon compartido. No reiniciar ese daemon ni modificar sesiones reales.
- La referencia de `main` de Ki consultada durante la planificación corresponde al commit `c31233ffb96266fa7c618f6ee2a33dbaf34c0dba`.

## Suposiciones e interpretación

- **«Pasar a Go»** → migrar el backend; conservar HTML, CSS y JavaScript en el navegador. Confirmado por el usuario.
- **«Sin perder contratos ni diseño ni funcionalidad»** → mantener comportamiento observable, rutas, formatos, datos y apariencia existentes; no añadir funcionalidades nuevas como parte de la migración.
- **Recuperar recursos necesarios** → restaurar la copia retirada para establecer la línea base y conservar sus recursos de navegador.
- Cola, preguntas y sonidos se tratarán según el comportamiento realmente verificado de la copia y sus pruebas, sin asumir que las secciones históricas del plan representan por sí solas el estado final.

## Contratos y tipos del dominio

Antes de implementar, fijar una matriz de compatibilidad mediante pruebas y fixtures:

| Dominio | Contrato que debe conservarse |
| --- | --- |
| HTTP | Métodos, rutas, parámetros, JSON, códigos, errores, cabeceras, caché y contenido estático. |
| Transporte | `/ws`, mensajes JSON-RPC, IDs, notificaciones, solicitudes del servidor, límites, cierre y reconexión. |
| Daemon | Conexión Unix existente; conservar también el transporte remoto WebSocket y su configuración cuando corresponda. |
| Conversaciones | Listado, historial fragmentado, búsqueda, cursores, preguntas pendientes y estados no disponibles. |
| Archivos | Uploads, manifiestos, límites, nombres, imágenes y acceso al workspace con las mismas restricciones. |
| Persistencia | Pins y datos de `.codex-web-data/` legibles sin pérdida ni cambios silenciosos. |
| Interfaz | Rutas de recursos, DOM, estilos, accesibilidad, preferencias del navegador y comportamiento móvil/escritorio. |
| Sesiones | Subagentes de solo lectura, borradores, adjuntos, títulos en tiempo real y avisos según los contratos existentes. |

Los tipos Go representarán configuración, transporte, solicitudes/respuestas, cursores, archivos y pins. Los mensajes JSON-RPC extensibles conservarán campos desconocidos donde el proxy deba transmitirlos sin alterarlos.

### Estados y precedencias

- **Conexión:** desconectada → conectando → conectada → cerrada/error; no reenviar acciones inciertas automáticamente.
- **Datos del daemon:** desconocido o error no equivale a vacío; conservar paginación y solicitudes obsoletas.
- **Subagentes:** relación confirmada antes de aplicar el modo de solo lectura; un hijo no genera aviso de finalización del principal.
- **Cola y preguntas:** aceptación de cola no equivale a ejecución; respuestas requieren acción explícita y no se envían a subagentes.
- Usar tipos y `switch` acotados; aplicar State pattern solo si las transiciones reales justifican esa complejidad, conforme a `arch-go`.

## Diseño propuesto

```text
main.go                         # único punto de entrada productivo
cmd/cli/                        # registro y ejecución del comando
internal/
  app.go                        # composición e inicio
  handler/
    assets/                     # HTML, estáticos y PWA
    api/                        # contratos HTTP por subdominio
    websocket/                  # entrada y cierre de conexiones
  service/
    daemon/                     # conexión y JSON-RPC
    conversations/              # listado, historial y búsqueda
    files/                      # uploads y acceso controlado
    pins/                       # reglas de pins
  repository/
    pins/                       # formato y persistencia existentes
  models/                       # tipos compartidos realmente necesarios
src/codex-web/                  # interfaz y recursos actuales
test/codex-web/                 # regresiones existentes
```

Los subpaquetes concretos se crearán según responsabilidades comprobadas, sin paquetes genéricos ni abstracciones especulativas. Ki acepta handlers `net/http`; verificar mediante una prueba de integración que su cadena de respuesta conserva las capacidades necesarias para actualizar a WebSocket.

### Contratos Go compartidos implementados

`internal/models/contracts.go` es la frontera tipada ya compilable:

```go
type AppServerEndpoint struct { URL, Token, Socket string }
type AppServerClient interface {
    Call(context.Context, string, json.RawMessage) (json.RawMessage, error)
    Close() error
}
type AppServerConnector interface {
    Open(context.Context, AppServerEndpoint, string, string) (AppServerClient, string, error)
}
type PinSnapshot struct { StoreID string; Revision int64; ThreadIDs []string }
type PinStore interface { Snapshot([]string, map[string]bool) (PinSnapshot, error) }
type PinBroadcaster interface { PublishPins(PinSnapshot) }
```

`config.Settings` (`internal/config/config.go`) es la configuración de composición. `internal/handler/api.New(settings, store, hub)` depende de `PinStore` y `PinBroadcaster`; `internal/service/daemon.Connector` implementa `AppServerConnector`. Estos tipos habilitan trabajo separado de API de archivos/búsqueda sin compartir estado no tipado.

## Tareas

### 1. Recuperar la línea base y fijar contratos

**Archivos:** restaurar `vendor/sjtrny-codex-web/` desde la papelera; conservar `src/codex-web/` y `test/codex-web/`.

1. Verificar que la copia recuperada contiene la distribución y los recursos esperados, sin alterar datos persistentes.
2. Inventariar rutas, métodos, respuestas, cabeceras, variables de configuración y formatos persistidos.
3. Registrar fixtures sintéticos para daemon, archivos, historial y navegador, sin credenciales ni datos reales.
4. Ejecutar la suite actual y registrar sus resultados antes de migrar:

   ```sh
   node --test test/codex-web/*.test.cjs
   python3 -m unittest discover -s test/codex-web -p 'test_*.py'
   ```

5. Identificar qué módulos del upstream son realmente parte de la ejecución actual; no incorporar servicios auxiliares como autenticación separada si no forman parte del contrato activo.

**Criterio:** existe una línea base reproducible y una matriz de contratos con evidencia; cualquier ausencia bloquea afirmar paridad.

### 2. Crear el esqueleto Go y verificar Ki

**Crear:** `go.mod`, `go.sum`, `main.go`, `cmd/cli/`, `internal/app.go` y paquetes mínimos de transporte.

1. Fijar Ki al commit identificado y la versión Go compatible.
2. Escribir primero pruebas de arranque, rutas y cierre; comprobar el fallo esperado.
3. Registrar rutas mediante Ki y verificar una actualización WebSocket real con cliente y servidor de prueba.
4. Mantener configuración y comportamiento de errores explícitos; no introducir autenticación o cambios de acceso.
5. Ejecutar `go test ./...` y `go vet ./...`.

**Criterio:** servidor Go aislado y comprobable, sin sustituir todavía el servicio en uso.

### 3. Migrar transporte y daemon

**Crear:** paquetes bajo `internal/service/daemon/` e `internal/handler/websocket/`, con pruebas propias.

1. Definir contratos tipados de conexión, ciclo de vida y mensajes; preservar contenido extensible.
2. Aplicar TDD a Unix socket, WebSocket remoto, errores, límites, cancelación, cierre y concurrencia.
3. Reproducir el proxy bidireccional y las transformaciones existentes, incluidas instrucciones y auditoría cuando correspondan.
4. Probar con un daemon simulado: solicitudes, respuestas, eventos, desconexión y reconexión.

**Criterio:** equivalencia verificable del tráfico sin iniciar, reiniciar ni enviar mensajes al daemon real.

### 4. Migrar APIs y persistencia

**Crear:** paquetes bajo `internal/handler/api/`, `internal/service/` y `internal/repository/pins/`.

Migrar por subdominio, siempre con prueba fallida previa y comparación contra la línea base:

1. Configuración y `/healthz`.
2. Conversaciones, historial fragmentado y preguntas pendientes.
3. Búsqueda y su respuesta en streaming.
4. Pins, migración y actualizaciones.
5. Uploads, adjuntos, archivos del workspace e imágenes.

**Criterio:** rutas, formatos, límites, errores, persistencia y comportamiento de seguridad equivalentes para entradas válidas, inválidas y casos límite. No cambiar formatos de datos existentes sin una migración explícita y comprobada.

### 5. Conservar la interfaz y sus adaptaciones

**Modificar según necesidad:** `src/codex-web/`; conservar los recursos upstream autorizados y sus atribuciones.

1. Servir las mismas rutas `/static/`, `/codex-web/`, manifiesto y service worker.
2. Sustituir la adaptación Python por un mecanismo Go que reproduzca la salida existente y falle explícitamente si la distribución no coincide con el contrato esperado.
3. Mantener DOM, orden de scripts, estilos, recursos de audio existentes, preferencias y accesibilidad.
4. Conservar las pruebas JavaScript y reemplazar progresivamente las pruebas Python de integración por equivalentes de contrato Go.

**Criterio:** mismo diseño y comportamiento observable, sin build de frontend ni generación de audio.

### 6. Integración y transición

**Modificar:** `Makefile`, `README.md` y únicamente los archivos necesarios para iniciar Codex Web en Go.

1. Ejecutar el servidor Go con fixtures en un puerto de prueba, sin ocupar ni reiniciar el servicio activo.
2. Comparar HTTP, WebSocket, recursos y comportamiento de navegador frente a la línea base.
3. Cambiar `make codex-web` al servidor Go solo después de superar la paridad.
4. Retirar el backend Python reemplazado únicamente tras pasar las validaciones; conservar recursos de navegador y datos existentes.
5. Para actualizar un proceso activo, identificar previamente sesión, panel y proceso exactos mediante Artu; preservar el daemon compartido y las sesiones.

## Validación final

- `go test ./...`, `go test -race ./...` y `go vet ./...`.
- `gofmt` y `goimports` en Go; comprobación de arquitectura y límite de líneas mediante el script de `arch-go`.
- `node --test test/codex-web/*.test.cjs` y las pruebas Python que sigan aplicando durante la transición.
- Comparación automatizada de rutas, códigos, cabeceras, JSON, streaming, WebSocket, archivos y persistencia frente a fixtures de la línea base.
- Navegador con datos sintéticos en móvil y escritorio: diseño, teclado, foco, accesibilidad, borradores, subagentes, títulos y preferencias.
- Sin enviar mensajes, responder preguntas ni modificar títulos de sesiones reales; sin reiniciar el daemon.
- Sin builds de frontend o Docker, salvo autorización explícita posterior.

## Riesgos y tradeoffs

- **Paridad:** el backend upstream es amplio; la migración no debe darse por terminada por cubrir únicamente `/ws` y la página principal.
- **Ki y WebSocket:** la compatibilidad efectiva de upgrade, cierre y streaming debe demostrarse con pruebas antes de depender de ella.
- **Recursos recuperados:** la copia de la papelera es la referencia disponible; si falta algún archivo necesario, detener esa parte y comunicarlo.
- **Datos existentes:** pins, adjuntos y configuraciones deben conservar formato y ubicación; no se migrarán destructivamente.
- **Dependencias:** se añadirá Ki y una implementación WebSocket Go con versiones fijadas; no asumir que Ki cubre por sí solo todos los contratos.

## Seguimiento de implementación

### Coordinación paralela autorizada

- `/root` coordina e integra; es el único que modifica este registro y los puntos de composición compartidos mientras trabajan los frentes paralelos.
- `/root/migracion_codex_web_go`: conversaciones, historial, preguntas y pins; archivos existentes de esos dominios y sus pruebas. No modifica los archivos exclusivos de otros frentes ni el registro común durante el reparto.
- `/root/archivos`: endpoints de archivos, adjuntos, imágenes y uploads; archivos exclusivos `internal/handler/api/files*.go` y pruebas correspondientes.
- `/root/busqueda`: búsqueda y streaming NDJSON; archivos exclusivos `internal/handler/api/search*.go` y pruebas correspondientes.
- `/root/interfaz`: paridad de recursos, HTML y adaptación de JavaScript; archivos exclusivos bajo `internal/handler/assets/` y sus pruebas. No modifica interfaz de usuario existente ni los puntos de composición comunes.
- **Contratos de coordinación:** `internal/models/contracts.go`, `internal/config/config.go` y las firmas registradas en el seguimiento del worker original. Los frentes no modifican estos contratos ni `internal/app/app.go`, `Makefile` o este plan; proponen al coordinador cualquier cambio necesario. Solo el worker original puede modificar `internal/handler/api/api.go`; la integración de nuevos registros la realiza el coordinador una vez termine ese frente.
- Cada frente entrega estado, contratos implementados, archivos, pruebas y limitaciones al coordinador. La integración y verificación final siguen siendo responsabilidad de `/root`.
- **Ajuste de interfaz de archivos:** `RegisterFiles` recibe `models.AppServerConnector` además de mux y configuración, necesario para `fs/readFile` de imágenes del anfitrión; no se usa estado global.
- **Integración de interfaz:** `/root/interfaz` recibió además exclusividad temporal sobre `internal/app/app.go` y `internal/app/app_test.go` para conectar sus assets con Ki; el resto de frentes no modifica esos archivos.
- `/root/auditoria_paridad`: revisión independiente de solo lectura del daemon, WebSocket, configuración y contratos críticos; comunica hallazgos al coordinador sin editar archivos.
- `/root/busqueda`: búsqueda terminada; pruebas dirigidas, `go vet` y control de tamaño aprobados. Se fijó `golang.org/x/text` para casefold Unicode completo; queda por validar la integración global.
- `/root/archivos`: endpoints y pruebas dirigidas completos; se añadieron verificaciones de symlink, MIME, rangos y límites; queda la comprobación adicional de cantidad máxima de archivos y la validación final integrada.
- **Hallazgos de auditoría:** `/root/migracion_codex_web_go` corrige validación JSON estricta y escritura WebSocket concurrente; `/root/busqueda` recibe exclusividad temporal en `internal/config/` para compatibilidad de booleanos, enteros vacíos y validación de workspace. `/root/interfaz` verifica los campos de `/healthz` y `/api/config`.
- **Avances adicionales:** recursos adaptados conectados a Ki con pruebas; configuración y contratos `/healthz`/`/api/config` corregidos. La auditoría añadió heartbeat WebSocket y la distinción HTTP 413/502 para imágenes del anfitrión a los frentes correspondientes. La suite global inicial pasó antes de estas correcciones; falta repetirla tras integrarlas.
- `/root/auditoria_paridad` continúa con validación de navegador aislada en escritorio y móvil, usando exclusivamente fixtures, un puerto de prueba y Artu; no interactúa con sesiones ni daemon reales.
- **Evidencia integrada:** `go test -mod=mod -race ./...` y `go vet -mod=mod ./...` pasan; 74 pruebas Node y 22 Python pasan. El control de `arch-go` pasa para 31 archivos Go. Prueba de navegador con daemon sintético: escritorio 1280×900 y móvil 360×732, sin overflow ni errores de consola; borrador conservado. Evidencia en `.playwright-cli/go-browser-final-desktop.yml` y `.playwright-cli/go-browser-final-mobile.yml`.
- **Regresión de transporte:** validación JSON estricta, serialización de escrituras WebSocket, heartbeat en ambos extremos y cancelación RPC sin deadline se verificaron con peers simulados y detector de carreras. No se reinició el daemon ni se enviaron mensajes reales.
- **Validación diferencial:** `/root/busqueda` comparó HTTP y WebSocket contra el backend Python antes de cambiar el comando principal; las diferencias detectadas se corrigieron y se repitieron las pruebas.
- **Diferencial:** 14 escenarios Go/Python pasan con daemon y archivos sintéticos: configuración y salud GET/HEAD, pins, threads y preguntas, búsqueda paginada con casefold Unicode, fragmentos y cursores de historial byte a byte, errores de daemon, uploads/adjuntos y relay WebSocket. Durante esta comprobación se corrigieron registro de rutas, cabeceras, nombres de archivos, búsqueda vacía y error de conexión, HEAD y orden JSON del historial.
- **Transición en disco:** `make codex-web` ejecuta el backend Go con `-mod=mod`; el adaptador y arranque Python previos se conservaron bajo `test/codex-web/reference/` exclusivamente como referencia de pruebas. La interfaz upstream y las personalizaciones se conservaron.
- **Verificación final:** `go test -mod=mod -race ./...`, `go vet -mod=mod ./...`, 74 pruebas Node, 36 pruebas Python (incluidas las 14 diferenciales), `goimports` y verificador de tamaño `arch-go` pasan. `make -n codex-web` confirma el arranque Go sin ejecutarlo.
- **Proceso activo:** el puerto 4176 seguía atendido por el proceso Python existente del panel Artu 103, con conexiones establecidas. Se preservó para no desconectar sesiones; el nuevo comando Go entrará en vigor en el próximo arranque de Codex Web. No se reinició el daemon compartido.
- **Limitaciones:** las pruebas usan daemon y datos sintéticos, no una cuenta real. En JSON no estándar con claves duplicadas o exponentes fuera de rango IEEE-754 puede diferir la serialización del historial respecto a Python. Se detectó una copia upstream anidada de procedencia no confirmada y se conservó sin cambios.

- **Worker:** `/root/migracion_codex_web_go`; modalidad `worker` bajo supervisión única de `/root`.
- **Estado:** línea base levantada. Se restauró `vendor/sjtrny-codex-web/` desde la papelera, autorizado por el usuario. `node --test test/codex-web/*.test.cjs`: 74/74 pasan. `python3 -m unittest discover -s test/codex-web -p 'test_*.py'`: 22/22 pasan.
- **Cambios previos detectados:** `src/codex-web/app.py`, `adapter.py`, `workspaces.css`, `src/codex-web/images/` y `test/codex-web/image-preview.test.cjs`; se conservan como trabajo existente y se incorporan a los contratos. También hay bytecode Python modificado por ejecución; no se limpiará fuera de la validación necesaria.
- **Decisión:** el usuario autorizó recuperar la copia upstream retirada y mantener los recursos de navegador necesarios. Se recuperará desde la papelera a su ruta original para inspección y compatibilidad.
- **Worker actual:** `/root/migracion_codex_web_go`, implementador con modalidad `worker` bajo supervisión de `/root`.
- **Siguiente paso:** inventariar rutas/configuración y diseñar contratos Go antes de las pruebas de servidor y transporte.
- **Implementación Go inicial:** añadido `go.mod`/`go.sum` con Ki en el commit fijado y Gorilla WebSocket; creado `main.go` único que delega en `cmd/cli`, `internal/config` y `internal/app`.
- **Contratos verificados:** `/api/config`, `/healthz`, index, manifiesto, service worker, `/static/*` y `/codex-web/*`; la aplicación registra Ki como router y un test confirma `101`/frames WebSocket a través del router. Las adaptaciones actuales de navegador se materializaron bajo `src/codex-web/generated/` con la función de adaptación ya probada, sin frontend build. Pruebas Go parciales de app/daemon/WebSocket pasan.
- **Transporte:** `internal/service/daemon` ya cubre WebSocket remoto con Bearer y secuencia JSON-RPC `initialize`/`initialized`/call. `internal/handler/websocket` cubre relay, límites, inyección de instrucciones y retirada/auditoría de metadatos de interrupción.
- **Evidencia de transporte:** `go test -mod=mod ./internal/service/daemon ./internal/handler/websocket ./internal/app` pasa; el test de app comprueba WebSocket 101 y frames a través de Ki.
- **APIs en curso:** `internal/handler/api` implementa listado paginado con proyección de campos y validación, estado de preguntas y cursor/NDJSON de historial por bloques. Prueba del listado y validaciones pasan.
- **Persistencia en curso:** creado `internal/repository/pins` con mismo esquema SQLite, transacción inmediata, revisión/store ID, importación idempotente y archivo 0600; su primera compilación CGo de SQLite sigue ejecutándose.
- **Interfaces estables para paralelismo:** `internal/models` exporta endpoint, cliente/connector app-server, snapshot/store/broadcaster de pins; aserciones de implementación del connector, SQLite store y Hub compilan. API de conversación ya consume cliente typed y persiste pins con SQLite compatible.
- **Verificación parcial actual:** `go test -mod=mod ./internal/models ./internal/config ./internal/app ./internal/handler/api ./internal/handler/websocket ./internal/service/daemon ./internal/repository/pins` pasa.
- **Firmas aún por aportar al API:** archivos: `RegisterFiles(mux *http.ServeMux, settings config.Settings) error` y handlers `GET /api/files`, `GET /api/attachments`, `GET /api/host-images`, `POST /api/uploads`; búsqueda: `RegisterSearch(mux *http.ServeMux, settings config.Settings, connector models.AppServerConnector) error`, handler `POST /api/search` con streaming NDJSON. Deben usar las interfaces de `internal/models` y tipos del paquete `api` sin cambiar paths públicos.
- **Siguiente paso:** completar endpoints HTTP de conversación, archivos y persistencia, y ampliar fixtures de contrato antes de cambiar Makefile o retirar backend Python.

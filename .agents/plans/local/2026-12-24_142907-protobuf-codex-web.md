# Migración Protobuf entre Codex Web y Go — plan de implementación

**Objetivo:** Migrar las solicitudes, respuestas y eventos estructurados entre Codex Web y Go a Protobuf, preservando el comportamiento actual y reduciendo los datos transferidos.

## Alcance e interpretación

- Frontend ↔ Go: Protobuf binario para datos estructurados, por HTTP y WebSocket. Retirar la compatibilidad JSON desde el inicio en ese tramo; los clientes anteriores deberán actualizarse junto con el backend.
- Go ↔ daemon: conservar JSON-RPC y traducirlo en el backend. No modificar ni reiniciar el daemon compartido.
- Archivos, imágenes, audio, HTML, CSS y JavaScript: conservar sus formatos nativos y mecanismos de transferencia. Envolver binarios en Protobuf no garantiza reducción y puede aumentar memoria; evaluar compresión y caché para textos y recursos cuando corresponda, sin modificar originales automáticamente.
- La aplicación Python permanece como referencia de pruebas; no se extiende.
- Trabajar en la copia original, preservar cambios existentes y no leer `.env` ni modificar `.gitlab-ci.yml`. El usuario autorizó explícitamente instalar/pinear tooling y generar bindings/códecs y artefactos frontend necesarios; no incluye despliegues, sesiones ni daemon real.

## Contratos del dominio

### HTTP estructurado

Definir esquemas versionados por responsabilidad: conversaciones (listado, cursores, estados, preguntas pendientes); historial (solicitud, fragmentos, cursor y reinicio); búsqueda (solicitud, progreso, resultados y finalización); preferencias (pines, sonido y tema); configuración pública y capacidades; errores (código, mensaje y datos de reintento).

Peticiones con cuerpo y respuestas estructuradas usan Protobuf. Un GET sin cuerpo no añade uno artificialmente. No aceptar JSON como alternativa entre cliente nuevo y backend.

### Streaming de historial y búsqueda

Sustituir NDJSON en el tramo Go ↔ navegador por una secuencia delimitada por longitud: `[longitud][registro Protobuf]…`. El lector maneja fragmentos de red incompletos, límites, cancelación, errores y fin de stream. Preservar cursores, orden, reinicio y entrega progresiva; no confundir límites de bytes codificados con los cursores existentes sin definir el contrato de migración.

### WebSocket

Mensajes binarios Protobuf con sobre versionado que distingue solicitud, respuesta, error y notificación; ID de correlación, método y datos; y eventos locales de Codex Web. Negociar un subprotocolo versionado, por ejemplo `codexweb.protobuf.v1`.

El adaptador Go traduce al JSON-RPC del daemon y viceversa. Preservar IDs numéricos o de texto, valores nulos, campos opcionales y eventos desconocidos. Para datos dinámicos, definir representación Protobuf que no pierda precisión numérica ni descarte campos; no asumir que todos los eventos futuros están previstos. Definir semántica y fallos explícitos para versiones, mensajes mal formados y límites.

### Archivos y recursos nativos

- Subidas: conservar transferencia binaria por partes y límites; no codificar imágenes en Base64.
- Descargas e imágenes: entregar bytes y tipos de contenido originales, conservar rangos y vistas previas.
- HTML, CSS y JavaScript: continuar sirviéndolos como recursos web.
- Evaluar gzip o Brotli para texto y caché para recursos versionados. Evitar recomprimir imágenes, audio u otros archivos ya comprimidos.
- No reducir calidad, convertir imágenes ni cambiar originales sin una decisión posterior.

## Tareas

### 1. Inventario y medición inicial

1. Inventariar rutas estructuradas de `internal/app/`, `internal/handler/api/` y `/ws`, junto con consumidores en `src/codex-web/`, incluyendo preferencias recientes, pines, temas y sonido.
2. Registrar tamaños, cantidad de mensajes, latencia y CPU con datos sintéticos o métricas agregadas, sin registrar contenido privado.
3. Conservar como comparación el historial medido previamente y medir también listados y tráfico WebSocket.

### 2. Esquemas y herramientas

1. Crear contratos versionados bajo `api/proto/codexweb/v1/`, agrupados por dominio y responsabilidad.
2. Fijar versiones compatibles de `protoc`, `protoc-gen-go` y generador JavaScript; documentar la generación reproducible.
3. Generar tipos Go y codecs JavaScript desde los mismos esquemas; no escribir serializadores binarios manuales.
4. Mantener números de campo estables, reservar campos retirados y rechazar versiones incompatibles explícitamente.

**Completado:** se fijó Buf CLI 1.76.0 y generación Go + JavaScript. La posterior autorización explícita cubrió la generación de bindings y assets frontend requeridos. El config `buf.gen.yaml` genera solo Go; JavaScript usa el script npm propio que consume los `.proto` versionados.

### 3. Adaptador del daemon

1. Definir el contrato de traducción Protobuf ↔ JSON-RPC en una unidad propia sin modificar el daemon.
2. Escribir pruebas antes de implementar y comprobar el fallo esperado.
3. Cubrir solicitudes, respuestas, errores, notificaciones, preguntas, cola, cancelación, interrupción, reconexión y eventos futuros.
4. Verificar que IDs y números se preserven sin pérdida y que no se eliminen campos desconocidos.

### 4. Migración HTTP

1. Migrar configuración, conversaciones, preguntas, pines, temas y sonido a contratos Protobuf.
2. Migrar historial y búsqueda a streams Protobuf delimitados, manteniendo paginación, progreso y cancelación.
3. Mantener intactos uploads, descargas y recursos nativos.
4. Rechazar formatos o versiones incompatibles explícitamente; no aceptar JSON como alternativa en los endpoints migrados.
5. Actualizar conjuntamente todos los consumidores de la interfaz.

### 5. Migración WebSocket

1. Negociar un subprotocolo versionado e intercambiar mensajes binarios en navegador y Go.
2. Mantener relay, heartbeat, correlación de solicitudes, límites y reconexión.
3. Verificar ausencia de pérdida de eventos durante cambios de conversación; preservar subagentes en solo lectura, borradores y adjuntos.
4. No enviar instrucciones ni responder preguntas reales durante las pruebas.

### 6. Compresión y comparación

1. Medir Protobuf sin comprimir, Protobuf comprimido y la línea base JSON/NDJSON con gzip.
2. Comparar bytes transferidos, CPU, memoria y latencia inicial y de streaming.
3. Activar compresión solo donde la medición demuestre beneficio. No prometer que Protobuf será menor que JSON comprimido para todas las cargas.
4. Comprobar que la compresión no retrase el progreso de búsqueda ni la salida en vivo.

## Validación final

Para cada lógica aislable definir contratos y tipos primero; escribir cada prueba antes de implementar, verificar el fallo esperado e implementar lo mínimo. Cada prueba incluye comentario de objetivo o criterio y diagrama de flujo compacto. Validar documentos y configuraciones con herramientas apropiadas, sin pruebas artificiales.

- Equivalencia entre el protocolo del daemon y Protobuf, incluidos valores desconocidos y numéricos.
- Fragmentación de streams, cursores, errores, cancelación y reconexión.
- Conversaciones, historial, búsqueda, preguntas, cola, preferencias y subagentes.
- Subida y descarga de archivos sin modificaciones ni envolturas innecesarias.
- Interacción en móvil y escritorio con datos sintéticos sin enviar mensajes ni responder solicitudes reales.
- Suites Go, JavaScript y `python3 -m unittest discover -s test/codex-web -p 'test_*.py'`.
- Conservación de cambios existentes, borradores, sesiones, daemon compartido, Redex y Unkernel. Para procesos `run`, `dev` o `watch`, utilizar Artu y verificar el panel y proceso exactos antes de cualquier reinicio.

## Riesgos

Retirar JSON desde el inicio exige actualizar frontend y backend coordinadamente; una versión antigua del navegador no podrá comunicarse hasta recargar la interfaz actualizada. Mantener formatos originales de archivos y no interpretar ausencia de datos como valores confirmados.

## Excepciones documentadas

- `/healthz` conserva JSON de liveness como endpoint de operación externo al flujo de datos UI; comunica disponibilidad/backend únicamente. `/auth/logout` no tiene request/response estructurado: POST sin body y 204 con cookie revocada.
- `POST /auth/session` ya es Protobuf en ambos sentidos; conserva same-origin/CSRF, límite de 256 B, rate limiting, cookie HttpOnly y no-store. El login carga públicamente los tres assets de protocolo allowlisted antes de `login.js`; los errores son `ApiError` Protobuf. El adaptador de UI acepta su objeto interno, pero no envía JSON a la red. El e2e navega la app real y hace login con código sintético.

## Seguimiento de implementación

- Modalidad: supervisor; worker único `/root/migracion_protobuf`. El usuario autorizó instalar/pinear tooling y generar bindings/browser assets. Se preservan cambios existentes y no se modifica `.gitlab-ci.yml`, daemon ni sesiones.
- Integración en ejecución: no se reinició ni recargó ningún proceso real. El árbol contiene cambios concurrentes de acceso/QR; un reinicio los activaría junto con estos cambios, así que se mantuvo intacto el proceso existente. La validación cubre la app compilada/servida por el fixture sintético, no el proceso live ni su comportamiento de autenticación durante una actualización.
- Estado: schemas y bindings generados; HTTP estructurado incluida autenticación de sesión migrada; consumidor UI bridge y WebSocket binario versionado integrados. Validaciones Go, Node/Chromium, Python y Buf repetidas con fixtures sintéticos. No se tocó `.gitlab-ci.yml`, daemon compartido ni sesiones reales; no se reinició ni activó en proceso ningún cambio concurrente de auth/QR.
- Browser real: `vendor/sjtrny-codex-web/static/app.js` adaptado por patch versionado y allowlist exacta; `src/codex-web/generated/app.js` no se modifica (referencia Python deprecated). El fetch bridge usa Protobuf en red para config/threads/questions/history/search/pins/themes/sound/theme preference/upload metadata. Sube archivos por multipart original. Decoder WebSocket normaliza `ArrayBuffer` cross-realm y typed views preservando `byteOffset`/`byteLength`; Chromium real había entregado un buffer cross-realm que causaba `illegal buffer` y dejaba `ready=false`.
- HTTP history: el daemon JSON se convierte en `HistoryRecord{JsonValue}`; cursor byte-offset/digest cubre el stream interior `[varint][HistoryRecord]`. El envelope HTTP entrega header, `HistoryFragment{data}`, complete/error mediante frames Protobuf delimitados. Los cortes contienen fragmentos del Protobuf interno, no JSON. El marshal de records es determinista por mapas para que el offset no cambie entre requests. El browser conserva el parser por thread entre cursores y reinicia al recibir reset.
- HTTP search: solicitud, progreso, respuesta y error Protobuf. El handler limita y flush por record; browser reader acepta chunks partidos y respeta cancelación/abort del `fetch`. Los progress/final con cero resultados emiten `results: []` requerido por el renderer en cada registro.
- HTTP auth: `/auth/session` request/response y errores son Protobuf; `/auth` carga assets protocol públicos allowlisted antes del script de login. Cookies, same-origin, CSRF, límite 256 B, rate limit y no-store se conservan. Logout es POST sin entidad/204; healthz JSON queda exclusivamente operativo.
- WebSocket: cliente negocia `codexweb.protobuf.v1` y usa binary frames. Relay rechaza texto, valida versión/sobre y convierte Go↔JSON-RPC daemon. `_codexWebAudit` sigue disponible al relay para auditar/intervenir y se retira antes del daemon según comportamiento actual. Eventos local/errores/pins también son binary.
- Errores: `ApiError` binario en HTTP; stream errors tienen oneof específico. JSON malformado, content type incorrecto, longitud/framing corrupto, versión incorrecta o exceso de tamaño fallan explícitamente.
- Números: Go conserva tokens vía `JsonValue.number_json`; browser WebSocket usa `ExactNumber` para unsafe ints/decimals y puede recodificarlos sin redondeo. Como UI upstream usa `JSON.parse`, el bridge rechaza explícitamente valores `ExactNumber` al convertir al modelo JSON si el token se perdería; nunca los convierte en `{json: ...}`.
- Archivos: los bytes de uploads siguen multipart y descargas/MIME originales. La respuesta estructurada con metadata de upload es `UploadResponse` Protobuf.
- Toolchain: Buf CLI 1.76.0; runtime/plugin Go `google.golang.org/protobuf` 1.36.12; protobufjs 8.8.1, protobufjs-cli 2.7.1, Terser 5.51.4. npm lockfile existe, `node_modules` ignorado. Browser runtime UMD incluye licencia BSD-3-Clause.
- Tests agregados con comentario de objetivo: `internal/protocol/dynamic`, `internal/protocol/stream` (incluye encoding determinista), `internal/protocol/websocket`, tests de API history/search/upload/auth, relay y assets; Node `test/codex-web/protocol/client.test.cjs` cubre codec, auth exchange binario/error, HTTP bridge, streams fragmentados, cursor multipágina, empty metadata-only stream, exact numbers, decimales comunes, ArrayBuffer cross-realm y progreso de búsqueda vacío. `test/codex-web/go-browser/full-app.test.cjs` usa Playwright sobre la aplicación Go completa y un daemon sintético para login Protobuf, selección/render real de history y pregunta pendiente en DOM, búsqueda vía UI, ida/vuelta WS binaria, corte/restauración de red, reconexión real de la app y borrador conservado en 390/1280 px. La prueba reveló y reprodujo los dos fallos del cliente (decoder ArrayBuffer y `results` omitido en progreso vacío); ambos quedaron cubiertos y corregidos.
- Tooling del browser e2e: `test/codex-web/package.json` y lock fijan Playwright 1.66.1. Ejecutar `npm ci --prefix test/codex-web --ignore-scripts --no-audit --no-fund`, `npx --prefix test/codex-web playwright install chromium` una vez y `npm run --prefix test/codex-web test:browser`. El ejecutable del sistema puede seleccionarse por `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`; en ausencia se busca en `PATH` y luego se usa Chromium empaquetado por Playwright. No se requiere una ruta personal ni se guardan navegadores en git.
- Evidencia final tras auth, gzip, empty stream, WS ArrayBuffer cross-realm y search progress fix: `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/... -count=1` pasó; `python3 -m unittest discover -s test/codex-web -p 'test_*.py'` pasó 36/36; `node --test test/codex-web/*.test.cjs test/codex-web/protocol/*.test.cjs` pasó 195/195; `npm run --prefix test/codex-web test:browser` pasó 1/1 con navegación/render y búsqueda UI real; `BUF_CACHE_DIR=/tmp/remoto-buf-cache mise exec buf@1.76.0 -- buf lint api/proto`, `buf build api/proto` y `git diff --check` pasaron. La suite Go y Node requiere permisos de sockets/Chrome locales en este sandbox; repetidas con escalación usando solo fixtures efímeros. La paridad Python WebSocket tuvo una falla previa intermitente 1006, luego la repetición aislada y la suite completa pasaron. No se contactó daemon real.
- Compresión streaming: test red con dos registros <512 B lee el primero y ambos incrementalmente en gzip antes de que termine el handler y compara el contenido final; cubre `gzip;q=0.0`. La prueba inicial detectó pérdida del primer record; luego se corrigió el buffer y los errores de escritura. La integración history vacío encontró además que el bridge browser se detenía ante records solo de metadata; ahora continúa pulls hasta fin o hasta entregar datos. El test `Response.text()` con header y complete en chunks separados detecta el stall y pasa.
- Benchmark sintético reproducible: `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/protocol/httpcompress -run '^$' -bench 'Benchmark(ListWireFormats|DelimitedFirstFlush)' -benchmem -benchtime=500ms -count=1`. Una corrida (Linux amd64, Intel i7-6600U, Go 1.26.9; 25 summaries sintéticos) dio: JSON 8,178 B, 100,391 ns/op, 21,148 B/op, 381 allocs; Protobuf 8,825 B, 198,599 ns/op, 15,074 B/op, 351 allocs; JSON+gzip 537 B, 401,377 ns/op, 836,637 B/op, 399 allocs; Protobuf+gzip 610 B, 570,341 ns/op, 828,930 B/op, 368 allocs. Primer flush del stream gzip ~309,661 ns/op y 820,981 B/op, 50 allocs. Resultados son una sola muestra no estadística, de payload y CPU locales; no incluyen red real, navegador, TLS, concurrencia ni perfil de memoria sostenido. Proto quedó 8% mayor raw y ~14% mayor que gzip-JSON; comprimir aumentó CPU y allocs en ese tamaño. No se afirma ahorro de bytes ni activación óptima para todos los endpoints/cargas; mantener el umbral/flush actual se limita al contrato medido y cualquier cambio debe respaldarse con perfiles representativos.
- Medición sintética de bytes: `threads` 25 elementos: JSON 4,299 B, Protobuf 4,739 B, gzip(JSON) 340 B, gzip(Protobuf) 425 B; RPC notification: 141 B y 141 B, gzip 129 B y 149 B; history record: 1,227 B y 1,249 B, gzip 148 B y 182 B. Estas muestras muestran que Protobuf quedó igual o mayor que JSON sin comprimir y mayor que JSON+gzip; por lo tanto no se afirma ahorro de bytes frente a la línea base comprimida. La migración prioriza tipado/framing/contrato, no reducción de bytes en las cargas medidas.
- Archivos no estructurados: `/healthz` conserva JSON de liveness para herramientas de salud externas; recursos web/descargas y manifiestos internos de almacenamiento permanecen nativos/internos. No se amplía la aplicación Python.

### Activación autorizada

- El usuario autorizó activar Protobuf y el acceso por código/QR, y pidió reiniciar la instancia existente del puerto 4176 iniciada por otro agente.
- Se identificó el panel Artu 103 (`remoto-codex-web-run`), se detuvo únicamente ese proceso, se confirmó el puerto libre y se reinició con `make codex-web` en el mismo panel. No se reinició el daemon ni la instancia 4177; no se leyó ni mostró el código de acceso.
- Verificación posterior: `/healthz` y los tres recursos Protobuf respondieron HTTP 200; `/auth/session` rechazó JSON con 415 y `application/protobuf`. Las pruebas funcionales de sesión/WebSocket se realizaron con fixture sintético durante la implementación; no se envió mensaje ni se autenticó una sesión real para validar.

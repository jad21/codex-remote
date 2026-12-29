# Contratos binarios Codex Web v1

**Estado:** contratos, bindings y transporte están implementados en el árbol de trabajo. La red browser↔Go usa Protobuf; los adaptadores internos del navegador conservan la API JavaScript existente, pero no envían JSON al servidor. Go↔daemon permanece JSON-RPC. No se modifica la aplicación Python deprecated.

## Transporte

- HTTP estructurado, incluido `POST /auth/session`: `application/protobuf`; errores `ApiError` también en Protobuf. Los endpoints migrados rechazan JSON. `/auth/session` conserva same-origin, límite de body, rate limit, cookie y `Cache-Control: no-store`; el código no se registra ni se retorna. La UI de login conserva JSON únicamente en su adaptador interno; en red usa Protobuf.
- Excepciones: `/healthz` conserva JSON de liveness operativo; `/auth/logout` no envía cuerpo estructurado y retorna `204`/cookie revocada.
- History/search: records externos length-delimited. History conserva cursor/offset sobre un stream interno de records length-delimited `HistoryRecord{JsonValue}`. `HistoryFragment.data` solo corta bytes de esos records Protobuf para respetar chunks reanudables; no contiene JSON. Go usa encoding determinista para offsets estables. El browser conserva el reader de historial por thread y reensambla antes de decodificar.
- Search envía records `SearchStreamRecord` con progreso, resultado o error, flush por record y lector browser incremental acotado.
- WebSocket negocia `codexweb.protobuf.v1` y solo intercambia frames binarios `WebSocketEnvelope`. El relay traduce al JSON-RPC del daemon. ID, null, campos dinámicos, error y `_codexWebAudit` se conservan.
- Subidas mantienen el cuerpo multipart original; solo su metadata de respuesta usa Protobuf. Descargas, imágenes, audio y recursos web conservan bytes/MIME nativos.
- `JsonValue.number_json` preserva tokens numéricos. En una frontera UI que solo acepta objetos JSON JavaScript, un número que no se puede representar sin pérdida genera error explícito, nunca objeto numérico falso.

## Toolchain fijado

| Herramienta | Versión | Uso |
| --- | --- | --- |
| Buf CLI | 1.76.0 | lint/build y plugin Go fijado |
| `google.golang.org/protobuf` / plugin Go | 1.36.12 | runtime y bindings Go |
| `protobufjs` | 8.8.1 | runtime UMD oficial vendoreado con licencia BSD-3-Clause |
| `protobufjs-cli` | 2.7.1 | bindings JavaScript estáticos clásicos |
| Terser | 5.51.4 | output JS minificado |

Protobuf-ES genera ESM/imports bare, incompatible con el HTML actual de scripts clásicos sin bundler/import map. El HTML carga runtime, output generado y cliente clásico mediante rutas exactas del allowlist (`internal/handler/assets/handler.go`), antes de consumidores. La adaptación upstream permanece fijada por hashes; no se modifica el vendor upstream. `node_modules` no se versiona.

## Generar y validar

Desde la raíz del repo:

```sh
BUF_CACHE_DIR=/tmp/remoto-buf-cache mise exec buf@1.76.0 -- buf lint api/proto
BUF_CACHE_DIR=/tmp/remoto-buf-cache mise exec buf@1.76.0 -- buf build api/proto
BUF_CACHE_DIR=/tmp/remoto-buf-cache mise exec buf@1.76.0 -- buf generate api/proto --template api/proto/buf.gen.yaml
npm ci --prefix src/codex-web/protocol --ignore-scripts --no-audit --no-fund
npm run generate --prefix src/codex-web/protocol
node --test test/codex-web/protocol/client.test.cjs
npm ci --prefix test/codex-web --ignore-scripts --no-audit --no-fund
npx --prefix test/codex-web playwright install chromium
npm run --prefix test/codex-web test:browser
```

Buf solo genera Go bajo `internal/protocol/gen/codexweb/v1/`. npm genera JavaScript bajo `src/codex-web/protocol/generated/`. El runtime browser se sirve desde `src/codex-web/protocol/third-party/`; no hace falta red en producción.

## Pruebas principales

- Go dynamic JSON, framing, API, assets y relay WS: `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/protocol/... ./internal/handler/api ./internal/handler/websocket ./internal/handler/assets -count=1`.
- Node browser codecs/bridge: `node --test test/codex-web/protocol/client.test.cjs`.
- Auth y browser: `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/auth -count=1`; `npm run --prefix test/codex-web test:browser` incluye login binario, app Go, viewports 390/1280, history/questions/search, WS binario, reconexión y borrador.
- Bench sintético reproducible: `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/protocol/httpcompress -run '^$' -bench 'Benchmark(ListWireFormats|DelimitedFirstFlush)' -benchmem -benchtime=500ms -count=1`.
- Los tests cubren framing parcial/límites, history page/cursor/reset y records estructurados, search streams, request/response/error/null, ID numérico >2^53, decimal léxico, auditoría, multipart nativo, auth request/response/error Protobuf y rechazo de conversiones numéricas UI con pérdida.

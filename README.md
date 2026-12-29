# Remoto — Codex Web

Interfaz web de Codex con backend Go basado en Ki, personalizada en `src/codex-web/` y conectada al daemon compartido de Codex. Las pruebas se encuentran en `test/codex-web/`.

## Inicio

Con Go 1.24 o posterior y Codex disponibles y el daemon compartido en ejecución:

```sh
make run
```

Abre `http://localhost:4176`. Este target inicia Codex Web con las fuentes locales y usa el socket Unix de control de Codex; no es necesario reiniciar el daemon ni sus sesiones. Para procesos de desarrollo o ejecución, utiliza Artu.

Para ejecutar la distribución publicada desde otro directorio, sin clonar el repositorio:

```sh
go run github.com/jad21/codex-remote@latest
```

Este modo incluye los recursos del navegador en el módulo Go, usa el directorio actual como workspace inicial y guarda uploads/estado bajo `~/.local/share/codex-remote/`. Requiere Go 1.24 o posterior y el daemon compartido de Codex en el mismo equipo. Se pueden cambiar estas rutas con `CODEX_DEFAULT_CWD`, `CODEX_WORKSPACE_ROOT`, `CODEX_UPLOAD_DIR`, `CODEX_UPLOAD_HOST_DIR` y `CODEX_WEB_STATE_DIR`; las rutas de recursos también admiten overrides `CODEX_WEB_STATIC_DIR`, `CODEX_WEB_CUSTOM_ASSET_DIR` y `CODEX_WEB_INSTRUCTIONS_PATH`.

`make run` selecciona explícitamente `upstream/codex-web/` y `src/codex-web/`, así que los cambios locales se sirven al instante. El bundle usado por la ejecución remota se actualiza con `scripts/sync-embedded-resources.sh`; vuelve a sincronizarlo y publicar la revisión para que `@latest` reciba esos cambios. Redex se inicia por separado con `make run-redex` en el puerto 4175.

Al arrancar, Codex Web anuncia un enlace y un QR con un código numérico temporal de seis dígitos. Selecciona automáticamente una IPv4 pública de interfaz activa; si no hay, intenta una IPv4 de interfaz VPN (túnel punto a punto o prefijos `tun`, `tap`, `wg` o `tailscale`) y por último `127.0.0.1`. La detección de VPN es heurística. Las direcciones privadas LAN ordinarias no se anuncian. La IP pública local no garantiza accesibilidad desde Internet: el firewall y el enrutamiento también deben permitirla. El QR con localhost solo funciona en el propio dispositivo.

El primer acceso de cada navegador intercambia el código por una cookie `HttpOnly` y crea una sesión recordada por 30 días de inactividad; el servicio genera un código nuevo en cada arranque, pero las sesiones recordadas continúan válidas. El enlace del QR lleva el código en el fragmento y la página lo retira antes de enviarlo al servidor. Se limita el número de intentos y se puede cerrar la sesión desde el botón **Cerrar sesión**. El acceso HTTP no cifra el código ni las cookies; esta primera barrera no sustituye HTTPS.

## Pruebas

```sh
go test -mod=mod -race ./...
go vet -mod=mod ./...
node --test test/codex-web/*.test.cjs
python3 -m unittest discover -s test/codex-web -p 'test_*.py'
```

Las pruebas Python son opcionales y solo están disponibles si sus archivos se conservan localmente: Git los ignora y no están incluidos en un checkout nuevo. Las pruebas diferenciales requieren `uv` y Python 3.12. Se pasa `-mod=mod` explícitamente para resolver dependencias Go desde `go.mod`; los recursos de interfaz se mantienen fuera del árbol de dependencias.

## Organización

- `src/codex-web/` y `test/codex-web/`: código y pruebas de la interfaz principal.
- `internal/` y `cmd/cli/`: backend Go y entrada de la aplicación.
- `upstream/codex-web/`: distribución upstream usada para los recursos del navegador.
- `internal/resources/bundle/`: snapshot embebido de recursos para ejecuciones Go sin checkout. Se sincroniza desde las rutas locales mediante `scripts/sync-embedded-resources.sh`.
- `test/codex-web/reference/`: adaptación Python local, no versionada, conservada exclusivamente como referencia de pruebas cuando esté disponible.
- `.codex-web-data/`: datos persistentes de Codex Web; conserva su ruta.

El backend de Codex Web está implementado en Go. Los archivos Python y sus cachés se mantienen fuera de Git; esto también afecta al código Python de la distribución upstream. El comando `make run-redex` utiliza una instalación Python local bajo `third_party/`, que tampoco está versionada.

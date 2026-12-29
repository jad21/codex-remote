.PHONY: run app-server unkernel codex-web codex daemon-bridge

# Inicia la interfaz web de Codex conectada al servidor local.
run-redex:
	PYTHONPATH=third_party/redex/deps/pywebpush:third_party/redex/deps/http-ece uv run --no-project --no-build --with 'websocket-client>=1.8,<2' --with 'cryptography>=42,<46' --with 'py-vapid==1.9.2' --with aiohttp --with requests --with six python third_party/redex/vendor/redex.py --app-server-url ws://127.0.0.1:4501 serve --host 0.0.0.0 --port 4175

# Expone el servidor de Codex únicamente en la máquina anfitriona.
app-server:
	codex app-server --listen ws://127.0.0.1:4500

# Conecta la terminal de Codex al mismo servidor usado por ambas interfaces.
codex:
	codex --remote unix://$(HOME)/.codex/app-server-control/app-server-control.sock

# Adapta WebSocket TCP al socket Unix del daemon sin reiniciarlo.
daemon-bridge:
	socat TCP-LISTEN:4501,bind=127.0.0.1,reuseaddr,fork UNIX-CONNECT:$(HOME)/.codex/app-server-control/app-server-control.sock

# Inicia la interfaz principal sin ocupar el puerto usado por Redex.
run:
	@mkdir -p -m 700 $(CURDIR)/.codex-web-data/uploads
	scripts/export-dotenv.sh .env env HOST=0.0.0.0 PORT=4176 CODEX_APP_SERVER_URL= CODEX_APP_SERVER_TOKEN= CODEX_APP_SERVER_SOCKET=$(HOME)/.codex/app-server-control/app-server-control.sock CODEX_WEB_STATIC_DIR=$(CURDIR)/upstream/codex-web/static CODEX_WEB_CUSTOM_ASSET_DIR=$(CURDIR)/src/codex-web CODEX_WEB_INSTRUCTIONS_PATH=$(CURDIR)/upstream/codex-web/codex-web-instructions.md CODEX_DEFAULT_CWD=$(CURDIR) CODEX_WORKSPACE_ROOT=/home/jad21/codes CODEX_UPLOAD_DIR=$(CURDIR)/.codex-web-data/uploads CODEX_UPLOAD_HOST_DIR=$(CURDIR)/.codex-web-data/uploads go run -mod=mod .

# Conserva la terminal de Unkernel y sus herramientas del anfitrión.
unkernel:
	$(MAKE) -C third_party/unkernel run


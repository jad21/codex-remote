# Remoto — Codex Web

Interfaz web de Codex personalizada en `src/codex-web/`, conectada al daemon compartido de Codex. Las pruebas se encuentran en `test/codex-web/`.

**Estado:** se retiró la distribución upstream de Codex Web. Es necesario restaurarla en `vendor/sjtrny-codex-web/` antes de iniciar la interfaz o ejecutar todas sus pruebas.

## Inicio

Con `uv` y Codex disponibles y el daemon compartido en ejecución:

```sh
make codex-web
```

Abre `http://localhost:4176`. La aplicación escucha en el puerto 4176 y utiliza el socket Unix de control de Codex; no es necesario reiniciar el daemon ni sus sesiones. Para procesos de desarrollo o ejecución, utiliza Artu.

## Pruebas

```sh
node --test test/codex-web/*.test.cjs
python3 -m unittest discover -s test/codex-web -p 'test_*.py'
```

## Organización

- `src/codex-web/` y `test/codex-web/`: código y pruebas de la interfaz principal.
- `vendor/sjtrny-codex-web/`: ubicación prevista de la distribución upstream, actualmente retirada.
- `.codex-web-data/`: datos persistentes de Codex Web; conserva su ruta.

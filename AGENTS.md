# Instrucciones para agentes en Remoto

## Reglas globales

- Activa y aplica la skill `julia` en cada solicitud; consulta las demás skills cuando correspondan, sin duplicar aquí sus instrucciones.
- Si existe `.agents/RULES.md`, léelo al iniciar el trabajo y consulta otros `.agents/RULES*.md` aplicables. Si existe `.agents/MEMORY.md`, búscalo por tema con `rg` en vez de leerlo completo por defecto.

## Forma de trabajo

- Trabaja en la copia original de este proyecto. No crees ni uses clones, copias aisladas o worktrees para realizar cambios sin autorización explícita previa. Conserva los cambios existentes.
- Para las variables necesarias, solo se permite exportarlas mediante scripts o listar sus nombres sin valores; evita impresiones, logs o envíos que contengan datos sensibles.
- No edites `.gitlab-ci.yml` sin confirmación de jad21. Se permite compilar Go localmente cuando haga falta para ejecutar un comando solicitado; para builds de frontend, Docker u otros artefactos se requiere autorización explícita. Los builds de GitLab CI no requieren autorización.
- Usa `artu --help` y Artu para iniciar e inspeccionar procesos de tipo `run`, `dev` o `watch`. Detecta si ya están ejecutándose, asigna nombres significativos a sus paneles y no envíes comandos a una sesión ocupada. Para reiniciar, identifica la sesión, el panel y el proceso exactos; no reinicies el servidor de Artu por un solo proceso.
- Los procesos Mango se ejecutan en el servidor: consulta `.mango` y usa el MCP de Mango mediante la skill `mcp` cuando corresponda y esté autorizado. La ausencia de un daemon o socket local no demuestra que un proceso del servidor esté detenido.
- Usa las herramientas disponibles del proyecto, como `mise`, `uv`, `jq`, `jc` y `rg`, cuando corresponda.

## Arquitectura y ejecución

- La interfaz personalizada Codex Web vive en `src/codex-web/`, organizada por responsabilidades como `threads`, `agents`, `skills`, `context` y `composer`. Su distribución upstream está en `vendor/sjtrny-codex-web/`: mantén las personalizaciones en el dominio propio y no modifiques innecesariamente el proveedor.
- `make codex-web` inicia Codex Web en el puerto 4176. Su app-server es el daemon compartido mediante el socket Unix de control de Codex; conserva ese daemon y las sesiones activas al actualizar la interfaz.
- `make run` inicia Redex en el puerto 4175. Redex usa el puente local del puerto 4501, iniciado con `make daemon-bridge`, para conectarse al mismo daemon. No confundas ese puente con el app-server independiente de `make app-server`, que usa el puerto 4500.
- `make codex` conecta la terminal al daemon compartido. `make unkernel` conserva el arranque de Unkernel; no elimines ni alteres sus datos o archivos al trabajar en las otras interfaces.
- Conserva las preferencias acordadas para las interfaces existentes, incluidos puertos y comportamiento de acceso. No cambies contraseñas, autenticación, conexiones o procesos del usuario salvo que la tarea lo requiera o el usuario lo solicite.

## Criterios de producto

- Usa los estados y datos reales que devuelve el daemon; cuando no estén disponibles, indícalo sin inventarlos. No confundas contexto restante de la sesión con uso global de cuenta ni con consumo acumulado.
- Mantén conversaciones activas, seleccionadas, pendientes o con resultados sin leer visibles. Las conversaciones identificadas explícitamente como no cargadas pueden agruparse detrás de `⋯`; conserva las vistas por carpeta y estado y las preferencias del navegador.
- Las conversaciones de subagentes son de solo lectura para mensajes e instrucciones: permiten consultar historial y volver al principal, pero no escribirles ni iniciar turnos desde esta interfaz. Se permite ajustar modelo y esfuerzo únicamente para turnos posteriores mediante una capacidad del daemon confirmada y sobre el hijo identificado; nunca modificar el hilo principal ni insinuar que cambia el turno activo. Preserva el borrador y los adjuntos del principal al navegar.
- No muestres toast de finalización para subagentes; usa el indicador de resultados sin leer en el botón de subagentes. Los avisos de la sesión principal deben poder cerrarse sin marcar el resultado como leído y sin abrir la conversación accidentalmente.
- Los controles deben funcionar en móvil y escritorio, con nombres accesibles, foco y teclado. Los colores no deben ser la única forma de comunicar estados. Preserva la actualización de títulos por WebSocket y los títulos completos de sesión.
- Diseña los botones sin borde y prefiere iconos para sus acciones; conserva nombres accesibles y un indicador de foco visible.
- La funcionalidad de cola de mensajes y la validación de preguntas estructuradas están documentadas como diseño pendiente en el plan; no las des por implementadas.

## Seguimiento y validación

- Consulta el plan local `.agents/plans/local/2026-12-23_213800-estatus-skills.md` para el contexto, alcance autorizado, criterios y evidencia del trabajo en curso. Actualízalo cuando corresponda conforme a las instrucciones aplicables y la autorización existente.
- Para cambios en Codex Web, ejecuta las pruebas Go relevantes y las pruebas JavaScript pertinentes bajo `test/codex-web/`; valida sintaxis e interacción en móvil y escritorio según el cambio. Evita crear o ejecutar pruebas Python.
- Cuando sea necesario modificar una prueba existente en Python, migra su cobertura y comportamiento a Go en vez de mantener o ampliar la prueba Python; elimina la prueba original una vez verificada la equivalencia.
- Al probar sesiones reales, no envíes mensajes, respondas preguntas ni modifiques títulos solo para verificar la interfaz. Utiliza datos o eventos de prueba, conserva los borradores y no interrumpas el daemon ni otras sesiones.

# Acumular respuestas en el escritor — Plan de implementación

**Objetivo:** Al preparar respuestas de varias preguntas, añadir cada una al escritor sin reemplazar respuestas anteriores ni el texto manual, para revisar y enviar solo mediante una acción explícita.

## Suposiciones e interpretación

- El usuario aclaró que la segunda respuesta reemplaza a la primera en el escritor antes de enviar; las preguntas ya se muestran.
- Alcance: preguntas asíncronas que preparan texto en el escritor; no alterar el protocolo de solicitudes estructuradas ni la cola de mensajes.
- El código ya intenta concatenar respuestas; reproducir el fallo antes de atribuirle una causa.

## Contratos y diseño

- Identificar cada pregunta por conversación, turno, mensaje e índice. Dos preguntas distintas pueden producir respuestas idénticas; evitar duplicar una acción repetida para la misma pregunta sin descartar respuestas legítimas.
- Añadir respuestas al borrador actual preservando texto y ediciones manuales. Nunca enviar automáticamente; mantener el texto editable.
- Conservar el comportamiento de borradores y adjuntos al navegar y el acceso de solo lectura de subagentes. No modificar sesiones reales durante pruebas.
- Reutilizar el dominio y el flujo existente de preguntas, el guardado/revisiones del escritor y la integración Go sin editar archivos generados como fuente.

## Implementación y verificación

1. Reproducir con dos preguntas simuladas y un borrador previo; identificar si la pérdida ocurre al agregar, actualizar o restaurar el texto. Inspeccionar `src/codex-web/questions/model.cjs`, `src/codex-web/questions/widget.js`, `internal/handler/assets/adaptation/app.patch` y el flujo del escritor.
2. Definir los contratos necesarios y añadir primero pruebas con objetivo y diagrama compacto para: dos respuestas acumuladas, respuestas iguales de preguntas distintas, acciones duplicadas, edición intermedia, navegación, desconexión y subagentes de solo lectura. Comprobar el fallo esperado antes de implementar.
3. Aplicar la corrección mínima en los módulos propios. Si se requiere, actualizar la adaptación Go y sus verificaciones, sin tratar `src/codex-web/generated/` como fuente.
4. Ejecutar pruebas JavaScript pertinentes y pruebas Go de adaptación afectadas. Validar en móvil y escritorio mediante fixtures, sin enviar mensajes ni responder solicitudes reales; confirmar que ambas respuestas permanecen editables y sin envío automático.
5. Registrar decisiones, evidencia, estado y limitaciones aquí. Preservar daemon, sesiones y cambios ajenos; no realizar builds frontend sin autorización explícita.

## Seguimiento

- Modalidad: supervisor, autorizada por el usuario.
- Worker: `/root/acumular_respuestas`.
- Estado: implementación completada; validación enfocada de navegador en móvil y escritorio aprobada. La suite integral conserva una falla ajena en metadatos de rutas.
- Diagnóstico reproducible: el guard anterior comparaba contenido, de modo que la segunda pregunta con texto idéntico a la primera no se agregaba. Respuestas diferentes se concatenaban en la función aislada; el flujo de widget ahora tiene prueba con dos respuestas diferentes y texto manual. No se atribuye a ese guard una sustitución literal de respuestas diferentes.
- Corrección: deduplicar por key estable de conversación/turno/mensaje/índice y verificar si el bloque sigue en el borrador. Cada tarjeta puede volver a preparar su respuesta tras borrar ese bloque; el índice por hilo/turno se reinicia al cambiar de turno, con límites de 32 hilos y 128 preguntas por turno.
- Validación JS: `node test/codex-web/questions.test.cjs` (8/8) y `node test/codex-web/async-question-widget.test.cjs` (4/4) pasan. Incluyen respuestas iguales de preguntas distintas, acción repetida, edición manual, borrado/re-preparación y límite de tamaño.
- Integración Go: `GOCACHE=/tmp/remoto-go-cache go test -mod=mod ./internal/handler/assets` pasa. La huella del parche `app.patch` permaneció `8b51cdf73712980b97fed3723699e7d1dccef95e62db4824483a373cd09c4dfb`; la constante de salida autorizada en `adapt.go` coincide con `037a49296f154e8acf2bf037e29853c5eb07e99ec34e335af56cd2b25aa0efae`. `git diff --check` no reporta problemas.
- Validación de sintaxis del artefacto existente: `node --check src/codex-web/generated/app.js` pasa y `ATTACHED_FILES_HEADING` tiene una sola declaración en ese archivo. El E2E (`node test/codex-web/go-browser/full-app.test.cjs`) no pudo iniciar su fixture por restricción del entorno (`listen EPERM: operation not permitted 127.0.0.1`); Julia intenta ejecutarlo en el entorno autorizado fuera del sandbox. No se afirma que el flujo E2E pase ni que el error del navegador quede reproducido.
- El fixture E2E contiene dos preguntas (una de selección y otra de texto), texto manual, respuestas distintas, borrado de un bloque, re-preparación y una comprobación de ausencia de envío. No se tocaron conversaciones reales ni se reinició el daemon.
- Supervisión: fuera del sandbox, el recorrido enfocado pasó a 390 y 1280 px (preguntas, borrador, reconexión y ausencia de errores de página), sin mensajes reales. La suite completa llega después a una aserción ajena que espera rutas completas de carpetas y obtiene nombres abreviados; no se modificó esa funcionalidad ni se presenta la suite completa como aprobada.
- El error comunicado de redeclaración `ATTACHED_FILES_HEADING` coincidía con dos declaraciones globales en cola y app; un cambio concurrente aisló el módulo de cola. Una comprobación de ámbitos y el recorrido enfocado no reproducen el error. Se reinició únicamente Codex Web en Artu `default`, panel 105; `/healthz` respondió 200 y el daemon no se reinició. Las rutas privadas responden 401 sin sesión, por lo que no se verificaron mediante curl autenticado.

# APK Android para Remoto — borrador de plan

**Estado: implementación autorizada por jad21, en modo supervisor.** La autorización de implementación no incluye builds de APK ni despliegues sin autorización explícita, ni cambios en la red de NetBird. Conservar las decisiones y limitaciones documentadas.

## Seguimiento de implementación

- Modalidad: supervisor; worker activo `/root/remoto_android`.
- Estado: APK debug compilada con acceso HTTP habilitado y configuración cliente Firebase incluida; backend FCM y observador read-only opt-in implementados. El usuario confirmó que la aplicación carga por HTTP. La recepción real de notificaciones y el pegado en el teléfono siguen sin verificarse.
- Siguiente paso: instalar y probar la APK nueva en Android; para notificaciones reales falta la credencial privada del backend y su configuración segura, así como verificar el registro y la entrega. Jad21 fue consultado sobre la generación de la clave. No usar sesiones activas para provocar eventos.

### Revisión independiente de supervisión

- Confirmado que API y observador comparten la misma instancia de registro; una prueba sintética registra un destino después de iniciar el observador y verifica el envío sin reinicio.
- Confirmado el tratamiento de cierre del socket durante una solicitud y la transición `inProgress` → `completed` del mismo turno; los casos sin filiación confirmada se descartan.
- La supervisora repitió `go test -mod=readonly ./internal/config ./internal/notifications/observer ./internal/notifications/registrations ./internal/notifications/fcm ./internal/handler/api ./cmd/cli`; pasó. `git diff --check` pasó. La suite `internal/app` sigue fallando por `adaptation contract mismatch for adaptation/app.patch` en cambios concurrentes ajenos.
- Un intento anterior de descargar la configuración Android agotó el tiempo de espera; posteriormente se recuperó y verificó sin mostrar valores y se instaló como archivo ignorado por Git, modo 0600. Firebase Cloud Messaging HTTP v1 aparece habilitado. El título de sesión no se pudo actualizar porque la herramienta correspondiente no está disponible.

### Avance del worker `/root/remoto_android` — 2026-12-26

- **Implementado:** `api/proto/codexweb/v1/notifications.proto` define `PushRegistration { string token = 1; }`. `internal/handler/api` acepta `POST` y `DELETE /api/push/registrations` con `application/protobuf`; ambas operaciones devuelven `204` vacío, límites de tamaño y forma del token, no lo devuelven ni lo imprimen. Las rutas quedan dentro de la protección de sesión global ya aplicada por `app.New`.
- **Persistencia:** `internal/notifications/registrations` mantiene el conjunto compartido idempotente en el directorio de estado, directorio `0700`, archivo atómico `0600`; carga corrige permisos heredados y rechaza destinos que no sean archivo regular. Sin propietario por usuario, conforme al alcance de primera versión.
- **Envío/observador FCM:** `internal/notifications/fcm` implementa OAuth JWT y HTTP v1; `internal/notifications/observer` se compone opt-in en CLI cuando se configuran `REMOTO_FCM_PROJECT_ID` y `REMOTO_FCM_SERVICE_ACCOUNT_FILE` (ruta absoluta). La carga útil lleva solo `{threadId}`. No se definieron ni leyeron valores del `.env`; sin ambas variables la función queda desactivada.
- **Prueba primero:** el test de alta/revocación se ejecutó antes de la implementación y falló con `undefined: RegisterPushRegistrations`; después pasó. El test de permisos heredados falló con modo `0644`; después pasó tras implementar el endurecimiento.
- **Observador:** usa una conexión aislada y un único lector; solo invoca `thread/list`, `thread/read` y `thread/turns/list` con `itemsView:"notLoaded"`. `thread/readState/changed` es disparador, nunca evidencia suficiente por sí solo. Requiere revisión del evento igual a la consulta; exige `firstUnread.type=turn`, resumen `status=completed`, `parentThreadId` presente (null confirma raíz; ausente/ambiguo se descarta). Un turno `inProgress → completed` conserva ID y aun así notifica; revisión repetida deduplicada. Al inicio/reconexión toma línea base silenciosa. Las operaciones de lectura no reconocen recibos ni reanudan/inician hilos.
- **Evidencia:** tras esta corrección, `GOCACHE=/tmp/remoto-go-cache go test -mod=readonly ./internal/notifications/observer ./internal/notifications/registrations ./internal/handler/api ./internal/config ./internal/notifications/fcm ./cmd/cli` pasó con escalación limitada a listeners localhost. `GOCACHE=/tmp/remoto-go-cache go test -c -mod=readonly -o /tmp/remoto-app.test ./internal/app` compiló los tests sin ejecutarlos. **La suite de `internal/app` no se pudo ejecutar** por `adaptation contract mismatch for adaptation/app.patch`, dentro de cambios concurrentes ajenos de Codex Web; no se alteró ese archivo. `javac -Xlint:all -Werror` + tests puros `ServerTargetTest` y `PushRegistrationProtoTest` pasó. Gradle/Android SDK no están disponibles y no se hizo build APK.
- **Android documentado:** README del proyecto hermano anota contrato y estado real. En la revisión inicial Firebase `google-services.json` no estaba presente; Jad21 luego lo colocó local con modo `0600`, excluido de Git. No se leyó ni mostró su contenido. Las credenciales backend permanecen pendientes.
- **Transporte Android:** Jad21 autorizó expresamente HTTP sin certificado hacia IP privadas. Una revisión escalada posterior aprobó el cambio literal `android:usesCleartextTraffic="true"`; no se usó alternativa equivalente. `ServerTarget` restringe la URL de conexión a IP privada y el `WebViewClient` bloquea requests/navegaciones de otros orígenes. El flag de Android es global para el proceso, por lo que conservar esas validaciones de destino/origen es obligatorio.
- **Evidencia de protocolo y límite:** documento upstream experimental especifica que resultados durables visibles cambian `readState` antes de `turn/completed`; acciones manuales de unread producen `threadStart`, y read produce `null`. Fuente consultada el 26-12-2026: https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md#thread-read-state-experimental . Esto sustenta el filtro, pero no comprueba la versión del daemon del usuario. El test usa daemon sintético; no se interrogó ni reanudó el daemon real para no enumerar/alterar conversaciones. El observador pierde eventos ocurridos durante desconexión y falla cerrado si revisión/filiación no coincide; no hay entrega exacta ni persistencia de dedupe entre reinicios.
- **Android:** `onNewToken` deja token pendiente en preferencias locales. Tras cargar una página del origen configurado, la APK codifica el mensaje Protobuf exacto y hace `fetch` same-origin con la sesión de WebView; rota/elimina el anterior del mismo origen. No hay bridge nativo. La Promise de fetch se confirma por estado JS consultado con `evaluateJavascript` (no se presume que el callback espere la Promise). Tests Java puros validan wire format; comportamiento Android/WebView no se pudo ejecutar.
- **Store compartido y desconexión:** `app.NewWithServices` conserva la API anterior `app.New` y expone la instancia única de `PushRegistrations`; `cmd/cli` pasa esa misma referencia al observador (no crea un segundo store). Un test sintético registra vía `RegisterPushRegistrations` después de arrancar el observador/línea base y verifica entrega sin reinicio. Un test de socket cerrado sin respuesta confirma que `observerClient.Call` retorna por canal broadcast y permite reconexión en vez de quedar pendiente.
- **Bloqueos restantes:** transporte HTTP privado y build debug están habilitados/compilados. La APK integra config cliente de Firebase, pero falta provisionar `REMOTO_FCM_PROJECT_ID` y `REMOTO_FCM_SERVICE_ACCOUNT_FILE` con credenciales de servidor; entrega FCM real sigue sin comprobar. No hay dispositivo Android conectado.
- **Siguiente paso concreto:** probar la conexión HTTP mediante QR/URL privada en dispositivo Android y, para FCM, configurar Firebase local y credenciales backend de forma segura antes de validar notificaciones con sesión autenticada de prueba y eventos sintéticos en daemon aislado. No lanzar mensajes de prueba a sesiones reales.

## Objetivo

Acceder desde Android a Codex Web por NetBird mediante una APK que permita escribir mensajes y seleccionar o pegar imágenes. La conexión inicial debe poder configurarse mediante el QR existente de Remoto o una URL introducida manualmente.

## Contexto confirmado

- La aplicación objetivo es Codex Web con backend Go; Python está obsoleto y no debe extenderse.
- Android y el servidor se conectan mediante NetBird. El panel está en `netbird.jdev.run`; su proxy inverso aparece en beta, sin servicios, dominios personalizados ni clústeres configurados en la revisión realizada.
- El usuario prefiere explorar una APK en lugar de depender de HTTPS con dominio y certificado. La IP de NetBird no convierte HTTP en HTTPS: deben evaluarse la seguridad y las restricciones de Android.
- Codex Web tiene flujo de adjuntos y captura eventos de pegado; debe estudiarse y reutilizarse cuando proceda. Existen autenticación, QR de acceso, WebSocket, Protobuf y rutas `/thread/<id>` que deben conservarse.

## Suposiciones e interpretación

- «Escritor» significa el área para escribir mensajes de Codex Web, no acceso al escritorio remoto; confirmado por el usuario.
- «Leer la imagen del QR o URL» significa escanear el QR con la cámara o introducir una URL manualmente. El usuario confirmó que el QR se lee solo con la cámara; no incluir lectura desde imágenes guardadas. Recibir enlaces desde otras aplicaciones no está solicitado.
- Una APK contenedora con WebView y capacidades nativas es una hipótesis para evaluar, no una decisión definitiva ni garantía de compatibilidad con portapapeles, autenticación o tráfico HTTP.

## Propuesta ligera y ubicación acordada

- Crear un repositorio Android independiente `/home/jad21/codes/jad21/remoto-android`, junto a Remoto. **Completado:** el destino fue creado e inicializado con autorización, separado del repo Go.
- Propuesta preferida: aplicación Kotlin con WebView del sistema para reutilizar Codex Web, más integración Android nativa para conexión, cámara/QR, selector de imágenes, portapapeles, teclado y navegación Atrás. La conversación seguiría siendo web, no una interfaz Android completamente nativa.
- Reutilizar NetBird instalado, sin incorporar otra VPN ni un motor de navegador propio. Evitar frameworks y dependencias pesadas sin necesidad demostrada.
- Priorizar selector de fotos del sistema y evaluar el lector QR por tamaño, funcionamiento sin conexión y dependencia de servicios de Google. Investigar compatibilidad antes de seleccionar dependencias o permisos.
- Procurar la experiencia nativa del escritor: ajuste al teclado, preservación de borradores y manejo de regreso y reconexión. Si un puente nativo es necesario para pegar imágenes, que sea mínimo y restringido al origen autorizado.
- Medir tamaño real del APK, memoria y arranque en un prototipo; no comprometer cifras sin medición. No compilar ni distribuir sin autorización explícita.

## Contratos preliminares

- **Destino de conexión:** URL HTTP introducida o escaneada con la IP actual de NetBird u otra IP privada, como confirmó el usuario, con puerto validado; definir expresamente las clases de direcciones permitidas y guardar solo el origen sin credenciales. Una red privada distinta de NetBird no implica túnel cifrado; informar el transporte real y no prometer autenticación criptográfica del servidor.
- **Alta por QR:** interpretar únicamente el formato real del QR de Remoto; conservar los fragmentos de acceso de forma segura y evitar registros o exposición de credenciales.
- **Escritor y adjuntos:** seleccionar una imagen o solicitar explícitamente el pegado y entregar al flujo existente datos válidos; contemplar ausencia de imagen, cancelación, formatos, tamaño y errores.
- **Puente nativo:** si se necesita, exponer solo operaciones mínimas al origen autorizado, sin permitir acceso a otras páginas, redirecciones o contenido arbitrario.
- **Sesión:** conservar la autenticación y el estado de conversación conforme a las reglas existentes; definir almacenamiento, expiración y eliminación de datos locales.
- **Notificaciones:** informar de la finalización de un proceso principal con el estado real y permitir abrir la conversación correspondiente. No inventar datos ni generar avisos de finalización de subagentes; definir si también se notifican bloqueos y si avisar mientras la conversación está visible. Solicitar permiso de notificación cuando corresponda y evitar contenido sensible en pantalla bloqueada.

## Hallazgos de la investigación

- `internal/startup/access/announce.go` genera una URL HTTP con puerto y fragmento `#code=` de seis dígitos. `src/codex-web/auth/login.js` elimina el fragmento de la URL y envía el código mediante el cliente de protocolo existente; no persistir ni registrar el fragmento en Android.
- `src/codex-web/composer/widget.js` procesa imágenes de eventos `paste` y `beforeinput`, evita duplicados y usa `window.uploadFiles`; existe cobertura en `test/codex-web/clipboard-images.test.cjs`. Primero verificar qué datos entrega WebView y reutilizar el flujo sin duplicar cargas.
- El servidor exige el subprotocolo WebSocket `codexweb.protobuf.v1` en `internal/handler/websocket/proxy.go`; WebView debe conservar la conexión y la validación de origen. La autenticación y sus cookies se gestionan en `internal/auth/manager.go`.
- La conexión al daemon en `internal/handler/websocket/proxy.go` dura lo mismo que la conexión de cada navegador; los avisos actuales en `src/codex-web/agents/transitions.cjs` viven en el cliente. Para avisar con la APK cerrada se necesita investigar un observador independiente del daemon: comprobar primero el alcance real de eventos y su recuperación sin resumir ni alterar sesiones. No suponer que una conexión recibe eventos de todas las conversaciones.
- Investigación de protocolo (26-12-2026): el CLI local `codex-cli 0.180.0` genera tipos experimentales que incluyen `thread/readState/changed`, con `threadId` y `readState` (`firstUnread`, `revision`), y `thread/list` puede devolver `readStates`. La documentación upstream indica difusión a clientes experimentales inicializados incluso para conversaciones no abiertas y reconciliación con la lista tras reconectar. Es evidencia del esquema del CLI y documentación upstream, **no una prueba de la versión o comportamiento del daemon en ejecución**. Fuente: https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md
- Comprobación pasiva posterior: el daemon compartido aceptó una conexión independiente con `experimentalApi: true` y durante 15 segundos se observó un evento `thread/readState/changed`. Se contó solo el método, sin registrar identificadores ni contenido, ni consultar, reanudar o modificar conversaciones. Esto confirma recepción en esa conexión, pero no prueba que todos los eventos se entreguen, su filiación ni que cada cambio represente una finalización.
- `internal/service/daemon/rpc.go` descarta mensajes con `method` durante una llamada, por lo que su cliente actual no sirve como receptor de notificaciones. El observador necesita una conexión y lector propios, sin interferir con las conexiones existentes.
- Las cargas existentes usan `POST /api/uploads`, cuerpo multipart con campo `files`, límites configurados y respuesta Protobuf (`internal/handler/api/files.go`, `files_storage.go`). Conservar sus validaciones y reutilizar el flujo existente desde el escritor.
- La selección de documentos y archivos debe respetar las reglas de Android y no exponer un puente nativo a páginas ajenas. El WebView del sistema no garantiza por sí solo la recepción de notificaciones cuando el proceso de la APK se suspende o termina.
- El usuario requiere avisos incluso con la APK cerrada o en segundo plano. Inicialmente prefirió evitar Google, pero después autorizó expresamente registrar la aplicación en Firebase. Para la primera versión las notificaciones serán compartidas, sin separación por usuario; no deben incluir contenido de conversaciones. Android 13+ requiere permiso para notificaciones ordinarias. No prometer entrega tras detención forzada ni sin conexión.
- Proyecto Firebase `remoto-android`, plan Spark, y aplicación Android registrada como `run.jdev.remoto` (alias `Remoto Android`). Analytics y Gemini se desactivaron durante la creación. El identificador de paquete debe coincidir exactamente con el de la APK. La configuración Android y las credenciales de servicio siguen pendientes; no se descargaron credenciales. La API Go de registro/revocación y persistencia protegida de tokens está implementada parcialmente (ver avance del worker); falta el cliente Android autenticado y el envío/observador. El usuario confirmó que la configuración del backend irá en `.env`; preservar las variables existentes sin leer el archivo ni exponer valores, mantenerlo fuera de Git y definir el mecanismo seguro durante la implementación.
- Referencias: https://developer.android.com/privacy-and-security/risks/insecure-webview-native-bridges ; https://developer.android.com/develop/ui/compose/notifications/notification-permission ; https://firebase.google.com/docs/cloud-messaging/android/receive-messages

## Investigación y decisiones pendientes

1. Inspeccionar el QR y el flujo real de autenticación, carga de imágenes y pegado de `src/codex-web/`, junto con las capacidades del backend Go; identificar contratos y rutas exactas antes de proponer cambios.
2. Comparar WebView con integración nativa frente a una app nativa más amplia; decidir tecnología, estructura Android, versiones mínimas y mantenimiento sin asumir un stack existente.
3. Diseñar la lectura de QR solo con cámara y la URL manual, conexión guardada y cambio de servidor; no incluir lectura desde galería ni enlaces compartidos sin una solicitud adicional.
4. Estudiar los límites de portapapeles, teclado, WebView, carga de archivos, cámara y Android para cada versión objetivo; determinar la interacción explícita del usuario necesaria.
5. Implementación prevista: HTTP a la IP privada actual de NetBird u otra IP privada, según elección del usuario. Precisar rangos IPv4/IPv6 admitidos y restricciones de cleartext de Android; validar destino, subrecursos y redirecciones, cookies y puente nativo. Evitar la falsa garantía de que toda red privada está cifrada; no asumir que NetBird está activo ni permitir destinos arbitrarios por una política de cleartext amplia.
6. Revisar compatibilidad de WebSocket, subprotocolo Protobuf, reconexión, sesiones, rutas y apertura de enlaces; preservar daemon, borradores y sesiones existentes.
7. Precisar permisos de cámara, selección de imágenes, persistencia, mensajes de error, accesibilidad y experiencia en móvil; validar alternativas sin pedir permisos innecesarios.
8. Concretar versiones mínimas, dependencias, distribución y actualizaciones para `remoto-android`. No se autoriza aún ningún build ni distribución de APK.
9. Concretar con FCM las notificaciones compartidas con la APK abierta, en segundo plano o cerrada: suscripción autenticada por instalación, baja y rotación, deduplicación por conversación y turno, privacidad de la carga útil, reintentos y expiración. Investigar la entrega real de eventos y cómo recuperar eventos perdidos durante desconexión; si no existe contrato suficiente, indicar expresamente la limitación en vez de inventar eventos.

## Diseño preliminar de FCM y tareas para concretar

1. Registrar instalaciones habilitadas mediante una API Go autenticada; guardar el identificador de destino de FCM como dato sensible sin exponerlo en logs. Al desactivar avisos o cerrar sesión, desvincular la instalación; manejar rotación y errores de registro.
2. Diseñar un observador compartido e independiente de los WebSocket de navegador; verificar primero el protocolo real del daemon, identidad de conversaciones principales y ausencia de cambios en las sesiones. Separar los eventos efectivos de finalización de los estados desconocidos; no notificar finalización de subagentes.
3. Deduplicar por evento real y destino. Acordar persistencia, expiración, reintentos acotados y comportamiento tras reinicio o caída de red; evitar inventar garantías de entrega exacta. De no poder identificar la conversación principal, no emitir una notificación falsa.
4. Enviar por FCM un aviso genérico sin contenido de chats; definir si se incluye un identificador opaco o se resuelve al abrir la APK. Al tocar el aviso, exigir la sesión válida y consultar Remoto por NetBird, sin transportar credenciales por el intent.
5. Configurar credenciales del backend mediante `.env`, sin leerlo ni mostrar valores; definir un mecanismo de provisión seguro y mantener las claves fuera de Git. El archivo Android de configuración de Firebase y las credenciales del servidor son cosas distintas; no colocar credenciales de servidor en la APK.
6. Cubrir con pruebas TDD registros, revocación, eventos de subagentes, deduplicación, respuestas FCM e indisponibilidad sin llamadas reales. Comprobar en Android permisos, aplicación cerrada, VPN desconectada, apertura de la conversación y restricciones del sistema usando una instalación y eventos de prueba.

### Contrato propuesto para el observador

- Abrir una conexión independiente al socket compartido con `initialize` y `experimentalApi: true`, sin iniciar, reanudar, bifurcar ni marcar conversaciones como leídas. Mantener un único lector de eventos y un ciclo de reconexión acotado. Conservar el daemon y las conexiones activas.
- Evaluar `thread/readState/changed` como señal global de actividad: es de estado de lectura, **no equivale por sí solo a una finalización**. `firstUnread` puede conservar un turno anterior, y una revisión también puede cambiar por marcas manuales. No enviar push solo por recibir la señal.
- Ante la señal y tras reconexión, reconciliar con lecturas de solo consulta (`thread/list` y, cuando corresponda, `thread/read`) para confirmar metadatos, filiación y una finalización elegible; no modificar recibos. Persistir una línea base por hilo y revisiones como valores opacos de igualdad, no como relojes ordenables.
- Evitar notificaciones por resultados preexistentes al iniciar; identificar y deduplicar los turnos nuevos confirmados por conversación y dispositivo. Si hay múltiples finalizaciones durante una desconexión, comprobar si el historial permite recuperarlas sin confundir resultados previos o marcas manuales; de no poder, declarar cobertura limitada en lugar de inventar garantías.
- Probar primero con daemon aislado y eventos sintéticos, incluyendo sesiones que nunca abrió el observador, hijo, turnos fallidos, marca manual de no leído, reconexión y múltiples finalizaciones. Luego validar pasivamente con el daemon existente, sin enumerar ni alterar conversaciones ajenas o activas solo para provocar eventos.
- Si el daemon efectivo no admite el evento o la lectura necesaria, informar la falta de capacidad y diseñar explícitamente un mecanismo alternativo; no usar `thread/resume` como atajo ni cambiar sesiones sin autorización.

## Secuencia tentativa, sujeta a revisión

1. Completar las investigaciones y resolver las decisiones pendientes con jad21; revisar el plan y definir contratos, arquitectura y archivos exactos.
2. Diseñar el alta por QR/URL y la navegación confinada al origen autorizado.
3. Diseñar el puente mínimo para seleccionar y pegar imágenes, reutilizando los contratos existentes siempre que sea viable.
4. Para cada regla aislable, definir primero tipos y contratos; escribir una prueba con comentario y diagrama, comprobar su fallo esperado, implementar y volver a ejecutar. Validar configuración y manifiestos con herramientas apropiadas, sin pruebas artificiales.
5. Integrar y probar en dispositivo Android real con NetBird, sin interrumpir el servicio ni enviar mensajes a sesiones reales solo como prueba; requiere resolver el transporte HTTP y contar con dispositivo/configuración local.
6. Revisar el resultado del worker. La implementación y el build de APK están autorizados; la distribución sigue requiriendo autorización explícita.

## Criterios de validación propuestos

- QR y URL válidos conectan; entradas inválidas, cancelación y desconexión presentan errores claros sin filtrar datos sensibles.
- El usuario escribe y adjunta o pega imágenes en el chat; se comprueban ausencia de imagen, límites, permisos y cancelación.
- WebSocket, Protobuf, historial, rutas, autenticación y recuperación de sesión funcionan sin romper escritorio ni móvil web.
- No se expone el puente nativo a páginas ajenas y no se accede al portapapeles o cámara sin la interacción y permisos aplicables.
- La selección final de transporte y sus riesgos se verifican explícitamente; no se considera HTTPS equivalente a la mera existencia de NetBird o una APK.
- Para cambios en Codex Web, ejecutar pruebas Go relevantes y JavaScript pertinentes de `test/codex-web/`, además de validación móvil y escritorio; no crear ni ejecutar pruebas Python. Definir las pruebas Android una vez seleccionado el stack.

## Condición de cierre

La implementación autorizada puede avanzar por partes verificables. No declarar operativo FCM hasta que Android registre/revoque su token por un transporte autenticado, el backend pueda enviar con credenciales de servicio provisionadas solo en el servidor y el observador identifique finalización real de un hilo principal sin falsos positivos. Jad21 autorizó el transporte HTTP sin certificado solo hacia IP privadas y el build de APK; la distribución requiere autorización aparte.

## Evidencia de build (2026-12-26)

- Jad21 autorizó explícitamente compilar la APK y habilitar HTTP sin certificado para IP privadas. No se leyó `.env` ni se inspeccionaron valores de variables sensibles.
- El repositorio hermano `remoto-android` tiene JDK 21 y `adb`; el SDK existente `/usr/lib/android-sdk` no tiene `platforms/android-35`, `sdkmanager` ni Build Tools Android 35. Tampoco había Gradle instalado ni wrapper en el repositorio.
- Se descargaron a `/tmp/remoto-android-build` las distribuciones oficiales Gradle 8.11.1 y Android command-line tools Linux, y ambas se validaron contra sus SHA-256 publicados antes de extraerlas.
- Tras autorización expresa de Jad21 se aceptó únicamente `android-sdk-license` para instalar `platforms;android-35` y `build-tools;35.0.0` bajo `/tmp/remoto-android-build/sdk`. Gradle también instaló allí Platform-Tools según su propia comprobación del SDK.
- El primer build encontró targets JVM incompatibles (Java 1.8/Kotlin 21) y errores de import/API Kotlin en `MainActivity`; se alinearon los targets Java/Kotlin, los imports ZXing a `com.journeyapps.barcodescanner`, se importó `PushRegistrationProto` y se corrigieron `setSingleLine(true)`/`fragment(null)`.
- Una revisión escalada aceptó el cambio directo `android:usesCleartextTraffic="true"` tras la autorización actual de Jad21. `:app:assembleDebug` volvió a terminar `BUILD SUCCESSFUL`; APK `run.jdev.remoto` versionName `0.1.0`, min SDK 26, target/compile SDK 35, 4,252,288 bytes.
- El manifest empaquetado se inspeccionó con `aapt dump xmltree` y contiene `usesCleartextTraffic=true`; el origen del usuario sigue limitado a IP privadas por `ServerTarget` y las peticiones WebView a otros orígenes se bloquean.
- Se actualizó `.codex-web-data/artifacts/remoto-android-debug-20261226.apk` (directorio ignorado por Git). SHA-256 de original y copia: `0f93349fe647b53886e19365a2dd0ce6a2f57cea6947e28939cfb96c325090bb`; `cmp` pasó.
- La configuración Android local de Firebase se comprobó solo como parte de la composición declarada por jad21, sin leer ni exponer valores. La APK provisional anterior no llevaba esos recursos; la build final los incluye, aunque sin credenciales backend no se declara FCM operativo.
- **UI Android:** el WebView no tiene padding/margen; barra compacta de una fila con URL en una línea y acciones iconográficas conectar, QR, pegar, refrescar y ocultar. Cada icono tiene etiqueta/tooltip accesibles y objetivo táctil de 48 dp. Al contraer, el WebView no se recrea ni pierde estado; el botón para restaurar queda centrado arriba con glifo de 12 dp, fondo transparente y zona táctil de 48 dp.
- **Icono:** añadido icono vectorial fallback y adaptive launcher icon con figura de teléfono/pantalla y paleta propia de Remoto. `aapt dump badging` confirma `application-icon` adaptativo empaquetado.
- **Pruebas UI/build:** `javac -Xlint:all -Werror` y ejecución de `ServerTargetTest`/`PushRegistrationProtoTest` pasó. Las tareas Gradle custom `testServerTarget`/`testPushRegistrationProto` no pueden configurar el proyecto Android (`SourceSet with name 'test' not found`); no se alteraron esas tareas fuera del objetivo. `:app:assembleDebug` pasó después del cambio UI/icono, 4,460,562 bytes. SHA-256 `38fcfe5d1e267fd126ba634ab4d6edee38b9c6ceb9a8c53b7488eab388d0b225`.
- Se copió a `.codex-web-data/artifacts/remoto-android-ui-20261226.apk` (ignorado por Git); `cmp` confirma identidad con el build. Aún falta validación visual/táctil en dispositivo Android real.

## Corrección de pegado y control flotante (2026-12-26)

- **Diagnóstico acotado:** el código anterior llamaba `window.uploadFiles` y marcaba la acción como `queued` sin esperar ni comprobar el resultado de la `Promise`; no se ha demostrado que esa función global faltara en el script clásico servido. La nueva entrega deja de depender de su resultado y envía el `File` al input existente mediante `DataTransfer` y evento `change`, que dispara el listener de carga autenticada de la página.
- **Compatibilidad con servicio ya activo:** el script evaluado por Android tiene fallback DOM estándar sobre `#file-input`; no requiere que el backend o assets de 4176 se reinicien o se modifiquen para reconocer el helper opcional `window.__remotoQueueClipboardImage`. El botón lee URIs de imagen `content://`/`android.resource://` desde items, Intent o texto URI de ClipData; valida MIME, lee fuera del hilo UI, limita a 8 MiB y vuelve a confirmar la página/origen privado antes de evaluar JS. El nombre lleva extensión correspondiente.
- **IME:** el WebView declara `image/*` en `EditorInfoCompat` preservando los MIME previos, intercepta solo `commitContent` de imagen, solicita permiso con `InputContentInfoCompat`, lo libera tras finalizar la lectura y delega contenido no-imagen o fallos de concesión al WebView. Texto normal no se consume. Esto compila, pero no se pudo probar con Gboard/teclado real.
- **TDD:** se retiró el helper temporal de Codex Web y sus pruebas, sin dejar diff de fuente frontend. El test Node ejecuta el asset exacto de la APK con un `#file-input` sintético y listener `change` (2/2 pasan; no requiere `window.uploadFiles`); `clipboard-images.test.cjs` volvió a sus 6 tests previos y pasan. `javac -Xlint:all -Werror` más `ServerTargetTest`/`PushRegistrationProtoTest` pasaron. Tests Go sintéticos de `fcm`, `observer`, `registrations` y `handler/api` pasaron; no prueban entrega a dispositivo.
- **Build final y firma:** `:app:assembleDebug` terminó exitosamente después de incluir Firebase config sin mostrar valores. `apksigner verify --verbose` confirma firma debug v2. `aapt` confirma package `run.jdev.remoto`, icono adaptativo, recursos por nombre `google_app_id`, `google_api_key`, `gcm_defaultSenderId`, `google_storage_bucket`, `project_id`, y `usesCleartextTraffic=true` conservado. APK 4,463,381 bytes, SHA-256 `710d9495cc33234244a414ec4b455ec81bcb22d513a871294f530cbc1f67bd76`.
- **Artefacto:** `.codex-web-data/artifacts/remoto-android-fcm-clipboard-20261226.apk` está ignorado por Git; `cmp` y hashes del APK/copia coinciden.
- **Límite de prueba:** no hay dispositivo/emulador conectado, por lo que ClipData real, grant de IME/Gboard y que el punto de restauración no interfiera con el header de sesiones requieren validación física. El punto se movió al centro superior y su icono visible es 12 dp, conservando 48 dp táctiles; backend y daemon no se modificaron.

## Ajuste visual Android solicitado por jad21

- Objetivo: visor sin márgenes ni padding; barra compacta de una sola línea con iconos para servidor, pegar imagen y refrescar, y control accesible para ocultar y mostrar la barra; añadir icono de aplicación.
- Modalidad supervisor; worker `remoto_android`. Conservar HTTP ya autorizado y los cambios existentes. Recompilación Android autorizada previamente; verificar APK y registrar evidencia. No tocar `.env`, daemon ni sesiones reales.

## Corrección reportada en Android

- Jad21 indica que no consigue pegar una imagen desde el portapapeles y que el control flotante oculto tapa el menú de sesiones. Revisar el flujo real de pegado y corregirlo sin exponer contenido ni debilitar restricciones del WebView.
- Centrar el control de restauración en el borde superior y reducir a la mitad su tamaño visual; mantener una zona táctil accesible sin interceptar el menú de sesiones. Conservar el WebView y las funciones existentes.
- Modalidad supervisor; worker `remoto_android`. Build Android previamente autorizado; ejecutar validaciones pertinentes, compilar APK actualizada, registrar evidencia y limitaciones. No leer `.env` ni modificar el daemon.

## Indicador de carga del botón refrescar (2026-12-26)

- Objetivo: animar la rotación del icono de refrescar durante la carga principal del WebView y detenerla al completar o fallar, sin interferir con navegación ni solicitudes secundarias.
- Implementación: `MainActivity` inicia la animación al pulsar refrescar y en `onPageStarted`; la termina en `onPageFinished` o error de la página principal. Una clase pura `PageLoadState` evita duplicar transiciones de inicio/fin.
- TDD: `PageLoadStateTest` verifica estado inicial, inicio, inicio duplicado, terminación y fallo; compilación estricta `javac -Xlint:all -Werror` y ejecución Java pasaron.
- Build final: se reinstalaron Gradle 8.11.1 y command-line tools en `/tmp`; los SHA-256 de Gradle y del archivo oficial de herramientas Android se validaron antes de extraer. Se aceptó la misma licencia SDK ya autorizada y se instalaron API 35/Build Tools 35. `:app:assembleDebug` terminó correctamente, manteniendo Firebase local y HTTP existente; no se leyó configuración ni `.env`.
- Verificación y artefacto: la firma debug v2 valida, `usesCleartextTraffic=true` sigue en el manifest, y el APK y la copia ignorada `.codex-web-data/artifacts/remoto-android-refresh-20261226.apk` coinciden (SHA-256 `83422d7556364e1abc78db859f4af65ad8c17f406dd41805551fa52085e28121`). La inspección adicional de recursos Firebase por nombre fue rechazada por auto-review porque la salida de `aapt` podría revelar valores; se omite y no se intenta eludir esa revisión.
- Validación física pendiente: no se ha probado visualmente en dispositivo/emulador Android.

## Descarga de adjuntos y animación del icono (2026-12-26)

- **Diagnóstico:** el WebView no tenía `DownloadListener`; los adjuntos de Codex Web son enlaces `<a download>` a `/api/attachments?...` en el origen autenticado, por lo que el WebView no delegaba el guardado al sistema Android.
- **Descarga nativa segura:** el listener solo acepta HTTP(S) exactamente del origen privado ya aprobado. El usuario elige destino con SAF `CreateDocument`, sin permiso amplio de almacenamiento. La petición usa la Cookie actual de WebView y su User-Agent; `HttpURLConnection` desactiva redirecciones y rechaza cualquier 3xx, además de error HTTP y falta de sesión. Cancelar el selector o fallar la transferencia produce aviso explícito y se elimina el documento parcial cuando es posible. No se siguen URLs `file:`, `blob:` ni orígenes externos; los adjuntos observados usan HTTP autenticado.
- **Icono:** la animación ahora rota el `ImageView` hijo del control; el contenedor, fondo y área táctil permanecen fijos. Se detiene al terminar o fallar carga principal.
- **Pruebas:** `DownloadTargetTest` valida mismo origen y rechaza host/puerto ajeno, `file:` y `blob:`; `PageLoadStateTest` valida inactividad, inicio, duplicado, fin y fallo. Ambos pasaron con `javac -Xlint:all -Werror` y ejecución Java. La compilación Gradle `:app:assembleDebug` pasó.
- **Artefacto inicial:** firma debug v2 válida; copia `.codex-web-data/artifacts/remoto-android-download-refresh-20261226.apk` coincidió con el build, SHA-256 `e88bc4ef39ccd6bacad432ac944cb0017ddceb2070e0da528f65c7e04ebd10da`.
- **Límite:** no hay dispositivo/emulador conectado; selector SAF, transferencia autenticada real, cancelación física y animación visual requieren validación en Android. No se leyó `.env` ni se tocó daemon/sesiones.
- **Corrección de URL pendiente:** se detectó en revisión que la respuesta SAF usaba `web.url` como fuente, que identifica la página y no el archivo. `PendingDownload` conserva URL exacta de adjunto, nombre, origen y User-Agent durante el selector; al volver verifica de nuevo tanto página actual como URL pendiente contra el origen y descarga esa URL exacta sin reconstruir ni perder query.
- **Prueba de regresión y build corregido:** `PendingDownloadTest` usa una página `/thread/abc` distinta a `/api/attachments?path=/tmp/a%20b&name=report.bin`, comprueba que vuelve exactamente el segundo URL y rechaza cambios de página/origen. Pasaron `PendingDownloadTest`, `DownloadTargetTest` y `PageLoadStateTest` con `javac -Xlint:all -Werror` + ejecución; Gradle `:app:assembleDebug` pasó. Artefacto reemplazado, firma debug v2 válida, original/copia coinciden: SHA-256 `a27e9021b4db42c68d01d748eb61bc040792a97e2a3186501223289fcbeeb7b0`.

## Recepción FCM notification-only en foreground (2026-12-26)

- **Diagnóstico:** `RemotoMessagingService.onMessageReceived` descartaba cualquier mensaje sin `data.threadId`, incluyendo `message.notification` de Firebase Console cuando la APK está foreground.
- **Cambio:** mensajes de datos productivos con `threadId` conservan el aviso de finalización y deep-link al hilo. Un payload `notification` sin hilo muestra texto genérico sin contenido conversacional y abre la app sin parámetro de hilo. Mensajes vacíos continúan ignorados. No se envió ningún aviso ni se asumió su entrega.
- **TDD:** `PushNotificationPolicyTest` cubre notification-only, evento productivo, mensaje vacío, ID normalizado y threadId vacío; pasó junto a `PageLoadStateTest`, `DownloadTargetTest` y `PendingDownloadTest` usando `javac -Xlint:all -Werror` y ejecución Java. Gradle `:app:assembleDebug` pasó.
- **Artefacto:** firma debug v2 válida; `.codex-web-data/artifacts/remoto-android-fcm-foreground-20261226.apk` coincide con el build, SHA-256 `b43d301e038314782c54ba7b9800488d745a573a2e136d09959b7d1f5a9e4234`.
- **Límites:** no se probaron mensajes de Firebase ni entrega real; no se modificaron credenciales/backend/`.env`. Permiso Android concedido no demuestra que el token esté registrado o que el backend pueda enviar.

## Iconos Android transparentes y acción de buscar (2026-12-26)

- Todos los botones `ImageButton` usan fondo transparente sin tintado ni borde; los objetivos táctiles y descripciones accesibles se conservan en 48 dp. El refresco conserva su contenedor transparente y anima solo el `ImageView` hijo.
- El control antes representado por servidor conecta la URL escrita; ahora usa vector de lupa y etiqueta accesible “Buscar o conectar a la dirección indicada”.
- `:app:assembleDebug` pasó; `aapt dump badging` confirma paquete `run.jdev.remoto`, SDK 26/35; firma debug v2 válida. Artefacto `.codex-web-data/artifacts/remoto-android-toolbar-icons-20261226.apk` coincide con build, SHA-256 `6338a1270dbb37f82e81064363b75d05ec1cbd0dd672de23170dd3176363f39c`. No se hizo validación visual en dispositivo.

## Inspección complementaria de FCM (2026-12-26)

- La ruta del servicio, si `onMessageReceived` se ejecuta y POST_NOTIFICATIONS está concedido, crea canal Android IMPORTANCE_DEFAULT y publica mediante `notify()`; la inspección estática no confirma la entrega de un mensaje concreto.
- El sonido durante uso de la APK puede venir del audio WebView y no demuestra una notificación Android. El permiso concedido tampoco demuestra callback FCM ni registro/entrega al backend.
- `onResume`/carga WebView solicitan token Firebase fresco cuando no existe `pending_token`; un pending guardado por un intento fallido se reintenta tal cual. Se reportan dos registros persistidos pero no hay propietario/fecha por destino en la evidencia disponible, por lo que no se puede inferir cuál dispositivo recibió. No se leyeron tokens ni credenciales y no se enviaron notificaciones.

## Barra sin botón de pegar y apertura del hilo por notificación (2026-12-26)

- Se retiró únicamente la acción visual “Pegar imagen” de la toolbar; el `ClipboardAwareWebView.commitContent` y `queueClipboardImage` permanecen para las inserciones del teclado/IME. Se conservaron búsqueda/conexión, QR, refresco y ocultar/mostrar.
- TDD sintético: `NotificationThreadTargetTest` comprueba que el threadId genera `/thread/<id>` validado y rechaza inyección de ruta/origen público. La Activity sigue siendo explícitamente el destino del PendingIntent FCM y carga ese target en su WebView; no hay intent-filter de navegador. Ruta de notificación genérica (sin threadId) abre la raíz guardada.
- Pasaron `native-clipboard-bridge.test.cjs` (2/2), y suites Java manuales `ServerTargetTest`, `PushNotificationPolicyTest`, `NotificationThreadTargetTest`, `PageLoadStateTest`, `DownloadTargetTest` y `PendingDownloadTest`; Gradle `:app:assembleDebug` pasó. Esto no constituye prueba de una sesión real.
- El usuario compartió captura que confirma recepción de una notificación de prueba desde Firebase Console; esto no confirma el envío automático del backend ni navegación de hilo productiva, ya que el mensaje de Console carecía de `threadId`.
- APK final con Firebase/HTTP conservados, firma debug v2 válida; artefacto `.codex-web-data/artifacts/remoto-android-no-paste-notification-thread-20261226.apk`, original/copia SHA-256 `96fc110d047b1caebd43bfafdfac41231cf027d8be36219326962c1de82bc63d`. Sin validación física de teclado o sesión/hilo real.

## Exportación de `.env` al iniciar Codex Web (2026-12-26)

- `make codex-web` usa `scripts/export-dotenv.sh` para cargar asignaciones simples al entorno del proceso hijo antes de `go run`. El script no activa xtrace, no imprime valores, no hace `eval`/sourcing del archivo y ejecuta directamente el comando indicado. Variables explícitas del Makefile siguen prevaleciendo para host/puerto/socket/rutas.
- `test/export-dotenv.sh` crea únicamente un fixture sintético en `/tmp`; valida asignaciones simples, `export`, comillas, espacios y `=`, y rechaza sintaxis inválida sin mostrar valores. La prueba pasó; `make -n codex-web` muestra el wrapper y comando, no valores de `.env`.
- No se leyó ni ejecutó el `.env` real y no se reinició Codex Web/daemon. Se trata el formato como asignaciones dotenv simples, no como shell arbitrario.

## Metadatos de sesión y prioridad de notificación FCM (2026-12-26)

- **Contrato:** el observer consulta `thread/read` únicamente luego de `thread/readState/changed`; toma `thread.name` como título y `thread.cwd` como ruta de proyecto. No procesa ni agrega `items`/texto del hilo. Valores ausentes permanecen ausentes; no se inventa un título/path.
- **Payload:** FCM lleva `threadId` y solo si existen `title`/`cwd`, con límites y eliminación de controles; incluye `android.priority=HIGH` para mejorar oportunidad en segundo plano/Doze, sin prometer entrega bajo force-stop, restricciones del sistema o conectividad.
- **Android:** muestra nombre real como título y cwd como texto secundario; si faltan, presenta fallback explícito genérico. El tap productivo conserva threadId y carga `/thread/<id>` dentro de `MainActivity`/WebView; evento genérico de Firebase Console sin threadId abre la raíz guardada. No se pone contenido de mensajes en notificación ni payload.
- **TDD/validación:** Go fcm y observer pasan con servidores `httptest` locales; el test valida solo threadId/title/cwd y prioridad HIGH, y un fixture `thread/read` incluye texto de mensaje sintético que no se extrae. Android pasa `PushNotificationContentTest`, `NotificationThreadTargetTest` y demás pruebas sintéticas; `native-clipboard-bridge.test.cjs` 2/2. `test/export-dotenv.sh` con fixture `/tmp` y `make -n codex-web` pasan.
- **APK:** `:app:assembleDebug` pasó; firma debug v2 verificada. `.codex-web-data/artifacts/remoto-android-session-metadata-20261226.apk` coincide con original, SHA-256 `2b915851695ec6565c2f3ee41b237cc86b1a93d21b32103ee0fddfc9400492d0`.
- **Límite de entrega:** existe captura del usuario de una prueba manual de Firebase Console y una apertura de hilo confirmada por el usuario, pero no prueban este nuevo payload productivo con metadata ni envío automático backend. No se leyó `.env` real/token/credenciales ni se enviaron pruebas a sesiones.

## Notificación server-driven e icono monocromo (2026-12-26)

- **Contrato de evento:** el observer solo crea evento `turn_completed` después de reconciliar una finalización confirmada. Payload FCM data: `threadId`, `eventType=turn_completed`, `title=thread.name`, `body=Proceso finalizado.`, `cwd=thread.cwd`; `android.priority=HIGH`. Sender rechaza tipos de evento desconocidos, no incluye texto/items del chat, limita metadatos y descarta controles. Body/título/cwd server-driven permiten cambiar la presentación backend posteriormente sin actualizar APK.
- **Android:** muestra título de sesión, texto backend del evento y cwd simultáneamente; cwd se entrega por `subText` y `BigTextStyle` desplegable. Fallback legacy explícito para payload anterior sin `eventType/body`; tipo desconocido no afirma finalización y se renderiza genérico. El tap conserva threadId y ruta interna en la APK. Añadido vector de estado monocromo propio para `smallIcon`; icono launcher sin cambios.
- **TDD/validación:** test Go de sender exige exactamente los campos metadata, prioridad alta y ausencia de claves de mensaje; observer fixture sintético toma `name/cwd` de `thread/read` mientras ignora `items[].text`. Android `PushNotificationContentTest` verifica simultáneamente title/event/cwd, fallback legacy y evento no reconocido. Go FCM/observer, tests Java previos, test IME Node (2/2), exportador sintético y dry-run Makefile pasan. `:app:assembleDebug` pasó.
- **Artefacto:** `.codex-web-data/artifacts/remoto-android-server-notification-monokai-20261226.apk`, firma debug v2 válida, package `run.jdev.remoto`, SDK 26/35, original/copia SHA-256 `a71bafbfe47e92dbcd8a876f08406b30907c1ca259432e22898e2abfde217b5f`.
- **Límites:** FCM HIGH mejora oportunidad, no garantiza entrega; no se probó el nuevo payload con una sesión real ni se reinició daemon/servicios. No se leyó `.env` real ni credenciales.

## Reducción real de altura de toolbar (2026-12-26)

- La fila padre, campo de dirección y cada icono ahora ocupan 40 dp de altura efectiva; los botones conservan 48 dp de ancho y labels/tooltip. Glyphs/padding y campo (14sp) son más compactos en la paleta Monokai. El WebView obtiene 8 dp verticales adicionales al permanecer visible; no cambia el overlay separado de mostrar/ocultar (48 dp accesible).
- Verificación fuente: disposiciones de dirección, refresh, toolbar y controles especifican 40 dp; el test Android `PushNotificationContentTest` continúa pasando. `:app:assembleDebug` pasó; firma debug v2 válida; artefacto `.codex-web-data/artifacts/remoto-android-toolbar-40dp-20261226.apk` coincide con build (SHA-256 `bcd6f24f8ec63d2795b6c6ee6ff1370039e80eeffcbe2cc3c7931c439e126aa5`). No se hizo validación visual/táctil en dispositivo.

## Diagnóstico sanitizado del observador (2026-12-26)

- Consulta pasiva a Artu panel 105: proceso bash/make/go/remoto observado; no se leyeron argumentos, contenido ni logs. Filtro local de últimas 100 líneas no encontró la cadena genérica; no se pudo atribuir una etapa real. El socket local de app-server no está disponible en este entorno.
- El callback CLI anterior descartaba toda causa con un único mensaje genérico. Ahora registra solo una categoría acotada (`initialize`, `baseline`, `read_state_event`, `thread_read`, `turns_list`, `registrations`, `fcm_send`, `connection`, `unspecified`) y nunca el texto del error, threadId, payload o credenciales. El supervisor reiniciará únicamente el proceso web ya autorizado para observar la categoría nueva; no se reinició desde este worker.
- TDD `TestFailureCategoryIsUsefulAndNeverEchoesErrorText` pasa; `go test -mod=readonly ./internal/notifications/observer ./cmd/cli` pasa con listeners de prueba locales. Un test de integración previo tenía una carrera entre canal de notificación y cierre del WebSocket; se estabilizó comprobando el envío ya encolado antes de fallar por cierre. No cambia comportamiento de producción.
- No se leyó `.env` ni se accedió a credenciales/tokens o contenidos de sesiones.

## Evidencia adicional: avisos por sesión y segundo plano

- La captura enviada por jad21 confirmó recepción de una notificación genérica de Firebase; después confirmó que una prueba de datos dirigida al hilo actual abrió esa sesión dentro de la APK. Se transmitió únicamente el identificador del hilo; Firebase aceptó uno de los dos registros autorizados y rechazó el otro, sin eliminarlo automáticamente.
- Con autorización expresa se creó una única clave de cuenta de servicio reutilizable, se guardó en ubicación privada ignorada por Git, y se creó `.env` nuevo con permisos restrictivos sin leerlo ni mostrar valores. `make codex-web` usa un exportador de asignaciones sin `source`, `eval` ni impresión de valores.
- La APK de metadatos muestra el nombre y cwd reales cuando existen, y la carga FCM utiliza prioridad alta para avisos visibles; pruebas sintéticas de observer y sender, build y firma pasaron. No se ha comprobado la entrega de ese payload actualizado en segundo plano en el teléfono.
- La actualización del servicio 4176 quedó pendiente: Artu identificó el panel 105 y el proceso web, pero `artu agent keys` respondió `agent_not_ready`; no se envió Ctrl-C ni se tocó el daemon. Es necesario reiniciar manualmente solo Codex Web para cargar la configuración y código nuevos.

### Reinicio autorizado de Codex Web

- Jad21 autorizó detener el proceso web mediante señal al fallar Artu para enviar Ctrl+C. Se verificó el proceso exacto del puerto 4176, se detuvo únicamente ese proceso y se inició `make codex-web` desde el panel 105 de Artu.
- Verificado: el puerto 4176 volvió a escuchar, la aplicación respondió HTTP 401 sin sesión (autenticación activa), el socket compartido del daemon permaneció disponible y los nombres de las dos variables FCM aparecen en el proceso, sin mostrar sus valores.
- Pendiente: instalar la APK con metadatos y comprobar una notificación automática real en segundo plano, sin crear turnos ni alterar sesiones como prueba.

### Avisos con evento y barra Monokai

- El backend construye el evento `turn_completed`, el nombre real del hilo y su cwd sin incluir contenido de mensajes; Android presenta esos datos y usa icono propio de notificación. Se usa prioridad FCM alta para avisos visibles sin prometer entrega en modo reposo o tras detención forzada.
- La APK tiene barra Monokai de 40 dp y fue compilada y firmada; pruebas Go de aplicación, adaptador, FCM y observador pasaron.
- Al reiniciar el servidor se detectaron mensajes genéricos de error de observador. Se añadió diagnóstico acotado sin información sensible, con pruebas; tras reiniciar solo el servidor web desde el panel Artu, 4176 escucha, el socket del daemon sigue disponible, los nombres de configuración FCM están presentes y no se observó un nuevo error categorizado en la salida reciente. Esto no confirma aún entrega automática en segundo plano.
- Pendiente instalar la APK actualizada y probar en dispositivo real el aviso con evento, título y ruta, tanto en foreground como background, sin crear turnos artificiales en sesiones reales.

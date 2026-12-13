# Bambalinas

Bambalinas te ayuda a preparar tus directos de TikTok desde Windows. Lee comentarios en voz alta y muestra en pantalla alertas, clasificaciones de likes y regalos, o la canción que estás escuchando.

## Instala Bambalinas

1. Descarga **Bambalinas-Setup.exe** para Windows de 64 bits.
2. Abre el archivo y sigue los pasos del instalador.
3. Busca **Bambalinas** en el menú Inicio y ábrelo.

Si ya usabas Stream Buddy, tus perfiles, ajustes y escenas se migran automáticamente al abrir Bambalinas por primera vez. También puedes importar una instalación anterior desde otra carpeta.

## Prepara tu primer directo

1. Pulsa **Conectar TikTok**, escribe tu nombre de usuario y pulsa **Conectar** cuando estés en directo.
2. En **Voz y chat**, escribe un texto de prueba y pulsa **Probar estos ajustes** para escucharlo. La voz española Lola viene incluida. La primera vez que uses otra voz de Pocket TTS, necesitarás Internet para descargarla.
3. Elige qué quieres mostrar, por ejemplo **Notificaciones**, **Top likes** o una escena con marcos para tu cámara y tu juego.
4. Con **Puntos del canal**, tu audiencia escribe `!puntos`, acumula saldo por participar y lo gasta en acciones del directo:
   - **Comandos con coste**: cada comando de **Comandos de chat** tiene un campo **Coste en puntos**. Si el viewer no tiene saldo, el comando no se ejecuta.
   - **TTS con puntos**: en **Texto a voz → Lectura y filtros** activa **Leer por puntos** y define el coste. Solo se cobra cuando usan el comando de voz.
   - **Texto en pantalla**: en **Comandos de chat** hay un comando fijo `!escribir` (editable y desactivable). El viewer escribe `!escribir tu texto` y aparece 10 segundos en la salida de Comandos, con el coste y los efectos que configures.
   - **Rueda de desafíos**: define tus retos, el comando y el coste. Cuando alguien lo escribe, gasta sus puntos y la rueda gira en el directo hasta mostrar un desafío al azar. También puede girar con una recompensa de puntos del canal de Twitch: Twitch descuenta sus puntos y no se toca el saldo interno.
   - **Quiz del chat**: mezcla trivias con respuesta libre, preguntas con imagen u opciones A/B/C/D y rondas de ahorcado. El primer acierto de cada pregunta suma los puntos configurados y, al terminar, la salida muestra el top 3 con medallas. El banco de preguntas se puede importar y exportar como JSON, las imágenes pueden ser archivos o URLs https y puedes generar plantillas con instrucciones para que una IA cree el quiz.
   - **Twitch**: con Twitch conectado, el chat, los bits, las suscripciones y los follows también suman puntos internos. Son los puntos de Bambalinas, no los Channel Points nativos de Twitch.

## Muestra un overlay en tu directo

Un overlay es un elemento que aparece encima del vídeo, como una alerta o un marco para tu cámara.

1. En Bambalinas, abre el elemento que quieras mostrar y pulsa **Copiar salida**.
2. En TikTok LIVE Studio, añade una fuente de **Enlace**. Pega el enlace que copiaste.
3. Mantén Bambalinas en ejecución mientras transmites.

Para mostrar el chat y los eventos del directo en una sola lista, abre **Chat y eventos**. Combina eventos de TikTok y Twitch y cada fila lleva el badge de su plataforma. Desde su editor puedes abrir una ventana flotante con opacidad, click-through y tamaño ajustable.

Si quieres el efecto de comentarios deslizándose estilo NicoNico Douga, abre **Chat flotante**. Muestra el chat de TikTok o de Twitch, uno a la vez, con filas configurables (desde una sola fila hasta varias), colores por usuario y salida transparente para colocar sobre el directo. Sus filtros de usuarios y palabras prohibidas se comparten con **Texto a voz** y **Comandos de chat**.

Las salidas usan consultas ligeras en vez de conexiones permanentes, así que puedes repartir varios widgets entre escenas sin agotar el límite de conexiones del navegador de TikTok. Si usas muchas fuentes de **Enlace**, desactiva **Mantener siempre activa** en las que estén en escenas que no están al aire. Después de actualizar Bambalinas, recarga la fuente en TikTok (o reinicia TikTok LIVE Studio) para que cargue el panel nuevo.

Si solo quieres preparar el diseño, puedes editar tus escenas y probar la voz sin conectarte a TikTok.

## Pantalla de espera y despedida

En **Escenas y pantallas → Intro, Outro y BRB** puedes diseñar la pantalla de **Starting Soon** y la despedida. Define cuántos minutos faltan y pulsa **Iniciar cuenta regresiva**. Al llegar a `00:00`, la capa de Intro se desvanece y la fuente de TikTok queda transparente sin cambiar de escena. Al terminar el directo, pulsa **Activar Outro** para que la despedida entre con un fundido.

La salida es una sola: `/output/intro-outro`. Puedes personalizar el fondo, los textos, el contador, los temas, la biblioteca de escenas y las plantillas, además de añadir música opcional para la espera y la despedida.

La pestaña **BRB** diseña la pantalla de pausa. Configura un atajo global (por defecto `Ctrl+Shift+B`): al pulsarlo aparece la pantalla y al volver a pulsarlo se oculta con un fundido. Coloca la misma fuente de navegador en las escenas donde quieras que aparezca; cuando está oculta es transparente. Los atajos globales están disponibles en Windows.

## Plataformas, perfiles y actualizaciones

El **menú superior** agrupa el perfil local, la selección y conexión de plataformas y el acceso desde otros equipos. Para configurar cada cuenta, usa **Configurar cuentas** o abre **Plataformas** en el menú lateral. La versión y los enlaces oficiales (web, repositorio y Discord) están en el pie de la barra lateral. Usa un perfil distinto si quieres guardar voces, escenas y ajustes separados para cada canal o tipo de directo.

Bambalinas comprueba si hay una versión nueva al abrir la aplicación, al volver a ella y cada pocas horas, sin consultar el servidor constantemente. Cuando encuentra una actualización, muestra un aviso dentro del panel con el progreso de la descarga. También puedes buscarla cuando quieras desde **Buscar actualizaciones** en el menú de la bandeja del sistema. Si estás transmitiendo, elige **Más tarde** para que los overlays sigan funcionando.

[Comparte temas CSS de los widgets](docs/temas-widgets.md) · [Guía para quienes mantienen el proyecto](docs/publicar.md)

## Licencia

El código propio de Bambalinas se distribuye bajo la [Licencia Pública General de GNU, versión 3](LICENSE) (`GPL-3.0-only`). Los componentes de terceros conservan sus respectivas licencias.

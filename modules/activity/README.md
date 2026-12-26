# Chat y eventos

Registro combinado de chat y eventos del LIVE de TikTok y Twitch: comentarios, seguidores, compartidos, regalos, bits, suscripciones, cofres y entradas.

- `config.js`: valores iniciales, tipos de evento, validación y migración.
- `index.js`: configuración persistida en `data/activity.json`, lista en memoria y contadores por directo.
- Editor: `/activity`. Salida transparente: `/?activity-output=1#tiktok.studio`. «Copiar salida» usa `/?activity-output=1&source=1#tiktok.studio`, la versión limpia para una fuente o un muelle de navegador de OBS.
- Cada fila muestra un badge compacto con el logo de su plataforma (TikTok o Twitch). Se puede ocultar con «Mostrar plataforma» en la pestaña Vista.
- La pestaña Eventos muestra solo las secciones de las plataformas activas en el selector superior. Con TikTok y Twitch activos aparecen ambas, y los tipos se activan o desactivan por separado.
- La lista y los contadores viven en memoria. Al detectar un directo nuevo se reinicia la actividad de esa plataforma; si TikTok y Twitch emiten a la vez, una no borra la lista de la otra. El editor también permite vaciar la lista o reiniciar los contadores.
- Los comentarios se capturan antes de los comandos del chat. La opción «Ocultar comandos» esconde los mensajes que empiezan por `!`.
- Los joins del mismo usuario se agrupan durante 30 segundos para evitar repetir entradas cuando TikTok envía varias notificaciones seguidas.
- Super Fan y las suscripciones comparten el tipo «Suscripción». En Twitch los regalos son bits y los regalos masivos de suscripciones se resumen en una sola fila. Los cofres llegan desde los eventos de sobre/cofre del conector de TikTok.
- La tipografía usa las fuentes del sistema o familias instaladas desde Google Fonts, compartidas con Notificaciones. La hora se puede mostrar en formato de 24 o 12 horas.
- **Color de nombre** tiñe solo el nombre del viewer en cada fila y se configura por plataforma: TikTok usa `#fe2c55` y Twitch `#9146ff` por defecto. En el editor solo aparecen los colores de las plataformas activas; las configuraciones anteriores con un único color lo conservan en ambas.
- La ventana de escritorio se puede arrastrar desde cualquier zona del panel, sin barra de títulos de Windows, y tiene un diseño tipo TikTok. El engranaje abre los ajustes de opacidad del fondo, opacidad del contenido y tamaño del texto, además del interruptor para mostrar u ocultar la ventana en la barra de tareas. Todos se guardan al momento.
- El borde y la sombra del panel se desvanecen junto con la opacidad del fondo, y la ventana flotante no dibuja sombra propia para no recortarse contra el marco transparente.
- La ventana de escritorio admite opacidad nativa y click-through. La fuente web para OBS conserva la transparencia del fondo.
- `source=1` nunca abre la ventana flotante: no muestra pin, click-through, ajustes ni cerrar, aunque la URL se abra dentro de la app de escritorio. La fuente tampoco tiene scrollbars, selección de texto ni tooltips, y sigue siempre el último evento.
- «Copiar salida» usa la dirección de red cuando está activo «Acceso desde otros equipos». Si cambias de red, vuelve a copiar y reemplaza la URL ya pegada en OBS: OBS no actualiza una fuente existente por sí solo.
- Las salidas consultan `GET /api/output?tool=activity` cada ~300 ms, sin mantener una conexión SSE abierta.
- Los espectadores conectados llegan en el mensaje periódico `RoomUserSeq` de TikTok: se muestra el número actual (y el pico del directo en el editor y en el tooltip). Si hace más de un minuto sin actualización, se usa el total de la sala que acompaña a cada entrada.
- En Twitch no hay evento de espectadores: mientras el canal está en directo se consulta Helix cada minuto y se envía el `viewer_count` a la actividad.
- Con TikTok y Twitch activos a la vez, la cabecera muestra un ojo con el nombre y el número de cada plataforma (`👁 TikTok 812 / 👁 Twitch 96`); con una sola plataforma queda el contador compacto. Cada número guarda su propio pico.
- TikTok no emite un evento de salida por espectador: solo se puede observar cómo baja el contador de personas conectadas.

Validación: `node --test tests/activity.test.js` cubre configuración, cola de eventos, contadores y plataformas; `node --test tests/center.test.js` comprueba la integración con el centro.

export const moduleGuides = {
  tts: {
    title: 'Texto a voz',
    root: '.voice-editor',
    elements: [
      {
        id: 'heading',
        selector: '[data-guide="tts-heading"]',
        title: 'Cabecera y reparación de voz',
        description: 'Aquí ves el título, el estado de guardado y el botón «Reparar voces». Úsalo si el motor local no funciona: reinstala Pocket TTS y comprueba la voz guardada. Si la reparación no termina, aparecerá «Detectar voces y audio» para volver a buscar voces y dispositivos.',
      },
      {
        id: 'activation',
        selector: '[data-guide="tts-activation"]',
        title: 'Activar la lectura',
        description: 'El interruptor «Lectura de comentarios» decide si los comentarios admitidos se leen en voz alta. El resto de ajustes se organiza en pestañas debajo de esta cabecera.',
      },
      {
        id: 'audio',
        selector: '[data-guide="tts-audio-output"]',
        title: 'Salida de audio',
        description: 'Elige aquí cualquier dispositivo de salida para la voz del TTS. Si TikTok LIVE Studio captura la voz con una captura de audio, selecciona aquí ese mismo dispositivo. Usa «Probar estos ajustes» en la vista previa para comprobarlo.',
      },
      {
        id: 'settings',
        selector: '[data-guide="tts-settings"]',
        title: 'Voz, lectura y biblioteca',
        description: 'La pestaña «Voz y audio» elige el motor, la voz, la velocidad y el volumen. «Lectura y filtros» decide qué comentarios se leen, los filtros y si el comando de voz cuesta puntos. «Tiempo fuera» muestra a quién se ha silenciado. «Biblioteca» exporta o importa tus ajustes. Los cambios se guardan automáticamente.',
      },
      {
        id: 'preview',
        selector: '[data-guide="tts-preview"]',
        title: 'Prueba local',
        description: 'Escribe un texto y pulsa «Probar estos ajustes» para escucharlo sin guardar. También puedes simular un comentario del chat para comprobar los filtros o probar un ejemplo de tiempo fuera.',
      },
      {
        id: 'queue',
        selector: '[data-guide="tts-queue"]',
        title: 'Cola de voz',
        description: 'Muestra el mensaje que se está leyendo y los pendientes. Desde aquí puedes pausar, reanudar, saltar, detener o vaciar la cola.',
      },
    ],
  },

  platforms: {
    title: 'Plataformas del directo',
    root: '.app-shell',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="platforms-header"]',
        title: 'Cabecera y estado',
        description: 'Aquí ves el título y si TikTok y Twitch están conectadas. Cada plataforma guarda sus propios datos por separado: esta pantalla no elige con qué plataformas emites.',
      },
      {
        id: 'tiktok',
        selector: '[data-guide="platforms-tiktok"]',
        title: 'TikTok',
        description: 'Guarda el usuario de TikTok y verifica la cuenta cuando conectes. El código de verificación se escribe en el chat de tu propio LIVE y solo se leerá el chat de esa sala.',
      },
      {
        id: 'twitch',
        selector: '[data-guide="platforms-twitch"]',
        title: 'Twitch',
        description: 'Pega el Client ID de tu aplicación de Twitch y el nombre del canal. El Client ID es público, no es una contraseña y se guarda cifrado en este equipo; nunca escribas el Client Secret. Si no tienes uno, «¿Cómo consigo el Client ID?» explica el registro paso a paso.',
      },
      {
        id: 'selector',
        selector: '[data-guide="platforms-selector"]',
        title: 'Elegir plataformas activas',
        description: 'Usa este menú superior para activar TikTok, Twitch o ambas y conectar las cuentas. La sección de arriba solo configura cada plataforma; el menú decide cuáles se usan en el directo.',
      },
    ],
  },

  layout: {
    title: 'Editor de escenas',
    root: '.layout-studio',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="layout-header"]',
        title: 'Cabecera, escenas y salida',
        description: 'Arriba están el nombre de la escena, el estado de autoguardado y el enlace de salida. En la segunda fila, las acciones de edición: Deshacer, Rehacer, el menú Escena, Guardar ahora, Mis escenas y Plantillas.',
      },
      {
        id: 'setup',
        selector: '[data-guide="layout-setup"]',
        title: 'Diseño de la escena',
        description: 'Pulsa el nombre de la escena, a la izquierda, para editar el tema, el fondo y el tamaño de la pantalla. Estos ajustes aparecen en el panel derecho cuando no hay ningún elemento seleccionado.',
      },
      {
        id: 'preview',
        selector: '[data-guide="layout-preview"]',
        title: 'Pantalla y botón Añadir',
        description: 'Arrastra los elementos para moverlos y pulsa uno para editarlo. Usa el botón flotante «Añadir» para crear textos, formas, ventanas, cámara flotante, barra inferior, iconos o imágenes.',
      },
      {
        id: 'inspector',
        selector: '[data-guide="layout-inspector"]',
        title: 'Propiedades y elementos',
        description: 'El panel derecho muestra las propiedades del elemento seleccionado. Para cambiar de elemento, usa la lista «Elementos» de la izquierda; arrastra un elemento para reordenarlo o usa las flechas. Para volver a la escena, pulsa la flecha del panel, el nombre de la escena o la tecla Esc.',
      },
    ],
  },

  introOutro: {
    title: 'Intro, Outro y BRB',
    root: '.intro-outro-studio',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="intro-outro-header"]',
        title: 'Cabecera, escena y salida',
        description: 'Aquí ves la escena de Intro, Outro o BRB que estás editando, el estado de autoguardado y los botones para deshacer o rehacer. El menú Escena crea, duplica, renombra o elimina variantes; Mis escenas y Plantillas están también en esta cabecera, junto al enlace de salida.',
      },
      {
        id: 'tabs',
        selector: '[data-guide="intro-outro-tabs"]',
        title: 'Intro, Outro y BRB',
        description: 'Cambia de pestaña para diseñar la entrada, la despedida o la pantalla de pausa. En BRB configuras un atajo global: al pulsarlo aparece la pantalla y al volver a pulsarlo se oculta. Los botones de la derecha también muestran u ocultan el BRB y controlan la salida.',
      },
      {
        id: 'controls',
        selector: '[data-guide="intro-outro-controls"]',
        title: 'Cuenta regresiva y audio',
        description: 'Define cuántos minutos faltan, inicia, pausa o reinicia el contador y añade música opcional. La pantalla de bienvenida es opcional: actívala y elige cuántos segundos dura tras el contador; también puedes cargar un sonido de bienvenida (o usar el de Windows XP) que suena al llegar a 00:00, después de la música del Intro y nunca a la vez. Sin bienvenida, al llegar a 00:00 la capa de Intro se desvanece y la salida queda transparente.',
      },
      {
        id: 'preview',
        selector: '[data-guide="layout-preview"]',
        title: 'Vista previa del widget',
        description: 'Así se verá la escena en la salida. Arrastra textos, formas, imágenes y el contador para colocarlos. Usa el botón flotante «Añadir» para crear textos, formas, cuenta regresiva y GIF o imágenes.',
      },
      {
        id: 'inspector',
        selector: '[data-guide="layout-inspector"]',
        title: 'Propiedades y elementos',
        description: 'Ajusta el contenido, la etiqueta y el tamaño del contador; en «Estilo» puedes elegir entre texto y barra de carga. Arrastra el elemento en la pantalla para colocarlo. En «Elementos» cambias la visibilidad y el orden; la lista muestra solo los elementos de la fase que estás editando (cuenta regresiva o bienvenida), y cada elemento indica a qué fase pertenece. En la bienvenida también puedes elegir un color de fondo propio, distinto al de la cuenta regresiva. Para el tema, el fondo y el tamaño de la escena, pulsa el nombre de la escena en la columna izquierda.',
      },
    ],
  },

  censor: {
    title: 'Censura rápida',
    root: '.censor-studio',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="censor-header"]',
        title: 'Cabecera y enlace de salida',
        description: 'El título del módulo, el estado de guardado y el enlace de salida que se coloca por encima del juego en OBS o TikTok LIVE Studio.',
      },
      {
        id: 'activation',
        selector: '[data-guide="censor-activation"]',
        title: 'Activar la censura',
        description: 'El interruptor «Censura activa» cubre o descubre la salida al instante sin usar el teclado. Las pestañas de debajo agrupan la cubierta y el atajo global.',
      },
      {
        id: 'mode',
        selector: '[data-guide="censor-mode"]',
        title: 'Tipo de censura',
        description: 'En la pestaña Cubierta eliges entre vidrio esmerilado, desenfoque gaussiano, mosaico de píxeles, color sólido o una imagen propia. Ajusta el color, la opacidad y la intensidad; el desenfoque y el mosaico son translúcidos para dejar ver el juego de fondo.',
      },
      {
        id: 'hotkey',
        selector: '[data-guide="censor-hotkey"]',
        title: 'Atajo global',
        description: 'En la pestaña Atajo defines la combinación de teclas que censura y quita la censura al instante. También puedes activarla o retirarla desde el interruptor o el botón de la vista previa.',
      },
      {
        id: 'preview',
        selector: '[data-guide="censor-preview"]',
        title: 'Vista previa',
        description: 'Así se verá la cubierta sobre el juego cuando actives el atajo. Cuando la censura está oculta, la salida es completamente transparente.',
      },
    ],
  },

  riot: {
    title: 'Tarjeta de rango',
    root: '.spotify-studio',
    elements: [
      {
        id: 'heading',
        selector: '[data-guide="riot-heading"]',
        title: 'Cabecera del módulo',
        description: 'El título de la tarjeta. Funciona sin conectar TikTok; solo necesita tu Riot ID y conexión a Internet.',
      },
      {
        id: 'preview',
        selector: '[data-guide="riot-preview"]',
        title: 'Vista previa',
        description: 'Así se verá la tarjeta en el directo. Si tienes varias cuentas o juegos, la salida seleccionada en «Ajustes del widget» es la que se previsualiza.',
      },
      {
        id: 'output',
        selector: '[data-guide="riot-output"]',
        title: 'Enlace para el directo',
        description: 'Copia este enlace y pégalo como fuente de tipo «Enlace» en TikTok LIVE Studio.',
      },
      {
        id: 'settings',
        selector: '[data-guide="riot-settings"]',
        title: 'Ajustes del widget',
        description: 'En «Salidas» añades cuentas y eliges juego; en «Diseño» cambias formato, tema, fuente y estadísticas; en «Avanzado» editas el CSS de la tarjeta.',
      },
    ],
  },

  ads: {
    title: 'Cola de anuncios',
    root: '.ads-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="ads-header"]',
        title: 'Cabecera y enlace de salida',
        description: 'El título, el estado de guardado y los enlaces para copiar o abrir la salida de la cola de anuncios.',
      },
      {
        id: 'activation',
        selector: '[data-guide="ads-activation"]',
        title: 'Programación de la cola',
        description: 'Desde aquí inicias o detienes la programación automática. La cola necesita al menos un video y respeta el intervalo configurado en la pestaña Programación.',
      },
      {
        id: 'videos',
        selector: '[data-guide="ads-videos"]',
        title: 'Videos en cola',
        description: 'Añade videos MP4, WebM u Ogg, ordénalos y elimina los que no quieras. La cola los reproduce en orden o en aleatorio.',
      },
      {
        id: 'schedule',
        selector: '[data-guide="ads-schedule"]',
        title: 'Programación y escenas',
        description: 'En la pestaña Programación defines cada cuánto entra la tanda, el tamaño de la fuente, el orden aleatorio y los atajos que cambian a la escena de anuncios y vuelven a la escena principal. «Probar atajo» comprueba que coinciden con TikTok LIVE Studio.',
      },
      {
        id: 'output',
        selector: '[data-guide="ads-output"]',
        title: 'Salida y prueba',
        description: 'Revisa el estado de la fuente y la cola. «Probar salida» reproduce toda la cola una vez para comprobar el video y el audio sin cambiar de escena.',
      },
    ],
  },

  banners: {
    title: 'Anuncios rotativos',
    root: '.banner-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="banners-header"]',
        title: 'Cabecera y enlace de salida',
        description: 'El título del módulo y el enlace que se pega en TikTok LIVE Studio. La rotación funciona sin conectar TikTok.',
      },
      {
        id: 'summary',
        selector: '[data-guide="banners-summary"]',
        title: 'Resumen y visibilidad',
        description: 'El interruptor «Mostrar en el directo» oculta toda la rotación sin borrar nada. El resumen de anuncios activos y el botón «Añadir anuncio» están en el bloque de anuncios.',
      },
      {
        id: 'list',
        selector: '[data-guide="banners-list"]',
        title: 'Lista de anuncios',
        description: 'Pulsa un anuncio para verlo en la vista previa, cambia el orden con las flechas, actívalo, edítalo o elimínalo con sus botones. También puedes arrastrar imágenes o SVG a la zona de carga.',
      },
      {
        id: 'timing',
        selector: '[data-guide="banners-timing"]',
        title: 'Ritmo y transición',
        description: 'Controla cada cuántos segundos cambia, cuánto dura la animación, cómo entra y sale, en qué posición aparece y si el orden es aleatorio.',
      },
      {
        id: 'design',
        selector: '[data-guide="banners-design"]',
        title: 'Espacio y diseño',
        description: 'Aquí ajustas si el banner usa el tamaño original de cada imagen, el marco, los colores, la etiqueta de publicidad, el movimiento y el CSS personalizado.',
      },
      {
        id: 'preview',
        selector: '[data-guide="banners-preview"]',
        title: 'Vista previa',
        description: 'Así lo verá tu audiencia. Pulsa un anuncio de la lista para previsualizarlo y usa las flechas para cambiar de creatividad.',
      },
    ],
  },

  notifications: {
    title: 'Notificaciones',
    root: '.notifications-studio',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="notifications-header"]',
        title: 'Cabecera y enlace de alertas',
        description: 'El enlace que se añade al directo. El estado de TikTok indica si los eventos reales están llegando.',
      },
      {
        id: 'activation',
        selector: '[data-guide="notifications-activation"]',
        title: 'Activar el editor',
        description: 'El interruptor «Mostrar en el directo» enciende o apaga todas las alertas. Debajo tienes el editor donde eliges el evento y su aspecto.',
      },
      {
        id: 'types',
        selector: '[data-guide="notifications-types"]',
        title: 'Tipo de alerta',
        description: 'Elige entre seguidor, regalo o bits, compartido, Super Fan o suscripción, entrada y cofre. Solo aparecen los tipos de tus plataformas activas y cada uno guarda su texto, multimedia, sonido y diseño.',
      },
      {
        id: 'editor',
        selector: '[data-guide="notifications-editor"]',
        title: 'Contenido y diseño',
        description: 'La pestaña «Contenido» edita título, mensaje, variables, imagen o video y sonido. «Diseño» cambia colores, posición, animación y duración.',
      },
      {
        id: 'preview',
        selector: '[data-guide="notifications-preview"]',
        title: 'Vista previa y prueba',
        description: 'Repite la animación o envía una prueba al directo. La prueba usa los ajustes actuales y sirve para comprobar que la fuente está bien colocada.',
      },
      {
        id: 'queue',
        selector: '[data-guide="notifications-queue"]',
        title: 'Cola de alertas',
        description: 'Muestra cuántas alertas esperan y cuál está en pantalla. Puedes saltar la actual o vaciar la cola si llegan demasiadas.',
      },
    ],
  },

  activity: {
    title: 'Chat y eventos',
    root: '.activity-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="activity-header"]',
        title: 'Cabecera y enlace',
        description: 'El título del módulo y el enlace que se añade al directo. «Copiar salida» genera la URL limpia para una fuente o un muelle de OBS. El estado de TikTok y Twitch indica si la actividad está llegando y el badge de cada fila muestra su origen.',
      },
      {
        id: 'activation',
        selector: '[data-guide="activity-activation"]',
        title: 'Activar en el directo',
        description: 'El interruptor «Mostrar en el directo» decide si el panel aparece en la salida. Las pestañas de debajo agrupan la vista, los eventos, el diseño y el CSS.',
      },
      {
        id: 'toolbar',
        selector: '[data-guide="activity-toolbar"]',
        title: 'Ventana flotante',
        description: 'Abre o cierra el panel como ventana independiente. Dentro del panel, el candado activa los clics a través y el pin lo mantiene siempre encima.',
      },
      {
        id: 'types',
        selector: '[data-guide="activity-types"]',
        title: 'Tipos de evento',
        description: 'Las secciones se ajustan a las plataformas activas del menú superior: TikTok, Twitch o ambas. En cada una puedes activar o desactivar sus comentarios, seguidores, regalos o bits, suscripciones, cofres y entradas. Los contadores siguen registrando toda la actividad recibida.',
      },
      {
        id: 'design',
        selector: '[data-guide="activity-design"]',
        title: 'Diseño del panel',
        description: 'Cambia colores, tipografía, tamaño, separación, borde, opacidad del fondo y animación. La pestaña CSS permite personalizar el resto.',
      },
      {
        id: 'css',
        selector: '[data-guide="activity-css"]',
        title: 'CSS personalizado',
        description: 'Edita el CSS del panel con la lista de selectores y variables disponibles. También puedes importar o exportar temas de la comunidad.',
      },
      {
        id: 'preview',
        selector: '[data-guide="activity-preview"]',
        title: 'Vista previa',
        description: 'Así se verá la actividad. Si aún no hay eventos reales, la vista usa ejemplos para colocar la fuente en OBS.',
      },
      {
        id: 'test',
        selector: '[data-guide="activity-test"]',
        title: 'Probar y limpiar',
        description: 'Envía un evento de prueba a la salida, vacía la lista en pantalla o reinicia los contadores del directo.',
      },
    ],
  },

  chat: {
    title: 'Chat flotante',
    root: '.chat-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="chat-header"]',
        title: 'Cabecera y salida',
        description: 'El título del módulo, las plataformas conectadas y el enlace que se añade al directo. El overlay muestra un solo chat: TikTok o Twitch, nunca los dos mezclados.',
      },
      {
        id: 'test',
        selector: '[data-guide="chat-test"]',
        title: 'Probar y vaciar',
        description: '«Probar comentario» envía un mensaje de ejemplo a la salida real para colocar la fuente en OBS. «Vaciar pantalla» quita de golpe los comentarios que están en movimiento.',
      },
      {
        id: 'settings',
        selector: '[data-guide="chat-settings"]',
        title: 'Ajustes del chat',
        description: 'La pestaña Chat elige la plataforma, el límite de caracteres, la cantidad de filas y si se ve el nombre. Filtros comparte usuarios ocultos y palabras prohibidas con Texto a voz y Comandos. Estilo cambia tipografía, colores, borde, velocidad y la zona de la pantalla donde aparecen.',
      },
      {
        id: 'preview',
        selector: '[data-guide="chat-preview"]',
        title: 'Vista previa',
        description: 'Así se verán los comentarios deslizándose. La vista previa usa mensajes de ejemplo en bucle para probar el ritmo, la velocidad y los colores sin esperar a que llegue chat real.',
      },
    ],
  },

  likes: {
    title: 'Top likes',
    root: '.ranking-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="ranking-header"]',
        title: 'Cabecera y enlace',
        description: 'El título del módulo y el enlace que se añade al directo. El estado de TikTok indica si los likes están llegando.',
      },
      {
        id: 'activation',
        selector: '[data-guide="ranking-activation"]',
        title: 'Activar la clasificación',
        description: 'El interruptor «Mostrar en el directo» decide si el ranking aparece. El resto de ajustes se organiza en pestañas debajo de esta cabecera.',
      },
      {
        id: 'style',
        selector: '[data-guide="ranking-style"]',
        title: 'Estilo visual',
        description: 'En la pestaña Contenido puedes elegir uno de los acabados. Después puedes afinar colores, tamaño y efectos desde las pestañas Estilo y Efectos.',
      },
      {
        id: 'content',
        selector: '[data-guide="ranking-content"]',
        title: 'Contenido',
        description: 'Cambia el título, cuántos usuarios se muestran y si se ve el total recibido. Activa «Voltear horizontalmente» para invertir la disposición del ranking sin reflejar el texto. El reinicio en cada directo también se configura aquí.',
      },
      {
        id: 'appearance',
        selector: '[data-guide="ranking-appearance"]',
        title: 'Colores',
        description: 'En la pestaña Estilo ajusta los colores del panel como tarjetas. Los bloques de medidas, efectos y CSS están en las pestañas contiguas.',
      },
      {
        id: 'preview',
        selector: '[data-guide="ranking-preview"]',
        title: 'Vista previa',
        description: 'Así se verá en el directo. Activa «Ver ejemplo» para probar el diseño sin esperar a los primeros likes; también aparece en la salida para colocar la fuente en TikTok LIVE Studio y desaparece al primer like real.',
      },
      {
        id: 'count',
        selector: '[data-guide="ranking-count"]',
        title: 'Conteo local',
        description: 'Resume los datos guardados del directo. Desde aquí descargas el scoreboard o reinicias el conteo; el reinicio automático en cada directo se activa en la pestaña Contenido.',
      },
    ],
  },

  gifters: {
    title: 'Top gifters',
    root: '.ranking-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="ranking-header"]',
        title: 'Cabecera y enlace',
        description: 'El título del módulo y el enlace que se añade al directo. El estado de TikTok o Twitch indica si los regalos o bits están llegando.',
      },
      {
        id: 'activation',
        selector: '[data-guide="ranking-activation"]',
        title: 'Activar la clasificación',
        description: 'El interruptor «Mostrar en el directo» decide si el ranking aparece. El resto de ajustes se organiza en pestañas debajo de esta cabecera.',
      },
      {
        id: 'style',
        selector: '[data-guide="ranking-style"]',
        title: 'Estilo visual',
        description: 'En la pestaña Contenido puedes elegir uno de los acabados. Después puedes afinar colores, tamaño y efectos desde las pestañas Estilo y Efectos.',
      },
      {
        id: 'content',
        selector: '[data-guide="ranking-content"]',
        title: 'Contenido y métrica',
        description: 'Cambia el título, cuántos usuarios se muestran y si se ve el total recibido. Activa «Voltear horizontalmente» para invertir la disposición del ranking sin reflejar el texto. La plataforma viene del selector superior; si activas TikTok y Twitch, puedes ajustar el valor de 1 bit para combinar ambos rankings. El reinicio en cada directo se configura aquí.',
      },
      {
        id: 'appearance',
        selector: '[data-guide="ranking-appearance"]',
        title: 'Colores',
        description: 'En la pestaña Estilo ajusta los colores del panel como tarjetas. Los bloques de medidas, efectos y CSS están en las pestañas contiguas.',
      },
      {
        id: 'preview',
        selector: '[data-guide="ranking-preview"]',
        title: 'Vista previa',
        description: 'Así se verá en el directo. Activa «Ver ejemplo» para probar el diseño sin esperar a los primeros regalos o bits; también aparece en la salida para colocar la fuente y desaparece al primer dato real.',
      },
      {
        id: 'count',
        selector: '[data-guide="ranking-count"]',
        title: 'Conteo local',
        description: 'Resume los datos guardados del directo. Desde aquí descargas el scoreboard o reinicias el conteo; el reinicio automático en cada directo se activa en la pestaña Contenido.',
      },
    ],
  },

  points: {
    title: 'Puntos del canal',
    root: '.points-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="points-header"]',
        title: 'Cabecera y salida',
        description: 'El título del módulo y el enlace del overlay. El estado de las plataformas indica si la actividad del directo está llegando.',
      },
      {
        id: 'activation',
        selector: '[data-guide="points-activation"]',
        title: 'Activar los puntos',
        description: 'El interruptor «Puntos activos» decide si las reglas reparten puntos en el directo. El resto de ajustes se organiza en pestañas debajo de esta cabecera.',
      },
      {
        id: 'earn',
        selector: '[data-guide="points-earn"]',
        title: 'Cómo se ganan los puntos',
        description: 'Define los puntos por presencia, comentarios, likes, regalos y bonificaciones. Cada regla se activa con su propio interruptor y sus opciones aparecen debajo. En Twitch también se gana con bits y suscripciones.',
      },
      {
        id: 'preview',
        selector: '[data-guide="points-preview"]',
        title: 'Vista previa',
        description: 'Así se verá el ranking en el directo, con los totales guardados y el enlace para colocar la fuente. Activa «Ver ejemplo» para probar el diseño antes del primer punto real.',
      },
      {
        id: 'tabs',
        selector: '[data-guide="points-tabs"]',
        title: 'Espectadores, diseño y CSS',
        description: 'Las pestañas abren cómo se gana, los saldos de cada espectador, el diseño del overlay y su CSS personalizado. En Espectadores eliges a un viewer de la lista para darle o quitarle puntos. En Diseño puedes activar «Voltear horizontalmente» para invertir la disposición del ranking sin reflejar el texto. Los comandos con coste y el texto en pantalla se configuran en Comandos de chat; el TTS, en Texto a voz.',
      },
    ],
  },

  auction: {
    title: 'Subasta',
    root: '.auction-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="auction-header"]',
        title: 'Cabecera y salida',
        description: 'El título y el enlace de la subasta. El estado de las plataformas indica si las pujas con regalos o bits están llegando.',
      },
      {
        id: 'activation',
        selector: '[data-guide="auction-activation"]',
        title: 'Activar la subasta',
        description: 'El interruptor «Mostrar subasta en el directo» decide si el widget aparece. El resto de ajustes se organiza en pestañas debajo de esta cabecera.',
      },
      {
        id: 'design',
        selector: '[data-guide="auction-design"]',
        title: 'Ajustes de la subasta',
        description: 'La pestaña Subasta elige estilo, títulos, duración de la ronda y qué elementos se ven. Activa «Voltear horizontalmente» para invertir la disposición sin reflejar el texto. Diseño ajusta colores, medidas y efectos; CSS permite retocar la apariencia.',
      },
      {
        id: 'preview',
        selector: '[data-guide="auction-preview"]',
        title: 'Vista previa',
        description: 'Muestra la puja líder, el tiempo restante, la lista y el ganador. Activa «Ver ejemplo» para probar el diseño con datos de muestra; también aparece en la salida para colocar la fuente, solo con la ronda sin iniciar y sin pujas.',
      },
      {
        id: 'control',
        selector: '[data-guide="auction-control"]',
        title: 'Control de la subasta',
        description: 'Inicia, cierra o pasa de ronda. También reinicia la subasta o descarga los resultados de la ronda.',
      },
    ],
  },

  wheel: {
    title: 'Rueda de desafíos',
    root: '.wheel-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="wheel-header"]',
        title: 'Cabecera y salida',
        description: 'El título del módulo y el enlace de la rueda. El estado de las plataformas indica si los comandos del chat o los canjes de Twitch están llegando.',
      },
      {
        id: 'settings',
        selector: '[data-guide="wheel-settings"]',
        title: 'Configuración de la rueda',
        description: 'Activa la rueda con «Mostrar en el directo», cambia el comando, el coste en puntos y las duraciones. Los cambios se guardan automáticamente.',
      },
      {
        id: 'twitch',
        selector: '[data-guide="wheel-twitch"]',
        title: 'Puntos del canal de Twitch',
        description: 'Activa los canjes de puntos del canal, escribe el nombre de la recompensa y gira la rueda sin descontar el saldo interno de Bambalinas.',
      },
      {
        id: 'challenges',
        selector: '[data-guide="wheel-challenges"]',
        title: 'Lista de desafíos',
        description: 'Añade, edita, ordena o elimina los desafíos. El orden define las secciones de la rueda y cada texto tiene hasta 80 caracteres.',
      },
      {
        id: 'design',
        selector: '[data-guide="wheel-design"]',
        title: 'Diseño y sonido',
        description: 'Elige la posición, los colores, el tamaño y los efectos. Aquí también activas los sonidos del giro y del acierto y ajustas su volumen.',
      },
      {
        id: 'preview',
        selector: '[data-guide="wheel-preview"]',
        title: 'Vista previa',
        description: 'Así se verá la rueda en el directo. Activa «Ver ejemplo» para colocar la fuente en TikTok LIVE Studio antes del primer giro real.',
      },
      {
        id: 'control',
        selector: '[data-guide="wheel-control"]',
        title: 'Control de la rueda',
        description: 'Gira la rueda manualmente para probarla, oculta el último resultado y consulta el desafío que salió en el último giro.',
      },
    ],
  },

  viewerCounter: {
    title: 'Contador de espectadores',
    root: '.viewer-counter-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="viewer-counter-header"]',
        title: 'Cabecera y salida',
        description: 'El título del módulo, la compatibilidad con TikTok y Twitch y el enlace que se añade al directo para mostrar el contador.',
      },
      {
        id: 'activation',
        selector: '[data-guide="viewer-counter-activation"]',
        title: 'Activar el contador',
        description: 'Activa o desactiva la visibilidad del contador en el directo. El resto de ajustes se organiza en pestañas debajo de esta cabecera.',
      },
      {
        id: 'platforms',
        selector: '[data-guide="viewer-counter-platforms"]',
        title: 'Plataformas',
        description: 'Elige qué plataformas integradas aparecen en la fila del contador. Cada una muestra su icono con el color real de la plataforma y su número.',
      },
      {
        id: 'icon',
        selector: '[data-guide="viewer-counter-icon"]',
        title: 'Icono y número',
        description: 'Ajusta con controles deslizantes el tamaño del icono y del número, elige si los contadores van en fila o en columna, si el número va arriba, abajo, a la izquierda o a la derecha de cada icono y la animación al cambiar el número. Los iconos usan siempre el color real de su plataforma.',
      },
      {
        id: 'text',
        selector: '[data-guide="viewer-counter-text"]',
        title: 'Tipografía',
        description: 'Elige la fuente (incluidas las instaladas desde Google Fonts), el grosor y el color del número. En Efectos ajustas la sombra y el efecto de texto. Los iconos usan siempre el color real de su plataforma.',
      },
      {
        id: 'appearance',
        selector: '[data-guide="viewer-counter-appearance"]',
        title: 'Apariencia',
        description: 'Elige las tarjetas de color y ajusta con controles deslizantes el fondo, el borde, el radio, el espaciado y las separaciones. Con la opacidad del fondo al 0 solo se ven los iconos con sus números.',
      },
      {
        id: 'css',
        selector: '[data-guide="viewer-counter-css"]',
        title: 'CSS personalizado',
        description: 'Añade CSS personalizado si necesitas retocar el contador en la vista previa y en la salida.',
      },
      {
        id: 'preview',
        selector: '[data-guide="viewer-counter-preview"]',
        title: 'Vista previa',
        description: 'Así se verá el contador en el directo. Activa «Ver ejemplo» para colocarlo antes de que llegue el primer dato real.',
      },
    ],
  },

  giveaway: {
    title: 'Sorteo',
    root: '.giveaway-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="giveaway-header"]',
        title: 'Cabecera y salida',
        description: 'El título del módulo y el enlace que se añade al directo. El sorteo funciona sin conectar TikTok ni Twitch.',
      },
      {
        id: 'setup',
        selector: '[data-guide="giveaway-setup"]',
        title: 'Configuración y participantes',
        description: 'Activa el sorteo con «Mostrar en el directo», elige cuántos ganadores y suplentes habrá y pega un participante por línea. También puedes pulsar «Viewers activos» para cargar a quienes están participando en TikTok y Twitch con su foto y nombre. Al guardar se eliminan los duplicados.',
      },
      {
        id: 'prizes',
        selector: '[data-guide="giveaway-prizes"]',
        title: 'Premios',
        description: 'Escribe un premio por línea. El primer ganador recibe el primer premio, el segundo el segundo, y así sucesivamente.',
      },
      {
        id: 'design',
        selector: '[data-guide="giveaway-design"]',
        title: 'Diseño del sorteo',
        description: 'Elige la posición, los colores, el ancho, el tamaño del texto y el efecto del título. La tragaperras muestra tres rodillos.',
      },
      {
        id: 'preview',
        selector: '[data-guide="giveaway-preview"]',
        title: 'Vista previa',
        description: 'Así se verá el sorteo en el directo. Activa «Ver ejemplo» para colocar la fuente antes del primer sorteo real.',
      },
      {
        id: 'control',
        selector: '[data-guide="giveaway-control"]',
        title: 'Control del sorteo',
        description: 'Pulsa «Sortear ahora» para revelar el ganador. Si un ganador no cumple las reglas, «Sustituir» lo cambia por el siguiente suplente sin repetir el sorteo. «Reiniciar historial» devuelve a todos los participantes.',
      },
    ],
  },

  quiz: {
    title: 'Quiz del chat',
    root: '.quiz-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="quiz-header"]',
        title: 'Cabecera y salida',
        description: 'El título del módulo, la compatibilidad con TikTok y Twitch y el enlace que se añade al directo para mostrar el quiz.',
      },
      {
        id: 'questions',
        selector: '[data-guide="quiz-questions"]',
        title: 'Banco de preguntas',
        description: 'Añade preguntas de trivia o de ahorcado. Selecciona una pregunta para verla en la vista previa y pulsa «Editar» para abrir su editor en una ventana: tipo, respuesta libre u opciones A/B/C/D, imagen opcional (archivo o URL https) y palabra del ahorcado. Puedes reordenar, duplicar, eliminar, importar y exportar el banco como JSON, o generar una plantilla con instrucciones para una IA.',
      },
      {
        id: 'round',
        selector: '[data-guide="quiz-round"]',
        title: 'Reglas de la ronda',
        description: 'Define el tiempo para responder, cuánto se muestra la respuesta, cuántos puntos gana el primer acierto, cuántas preguntas entran en la ronda y cuántos fallos admite el ahorcado.',
      },
      {
        id: 'design',
        selector: '[data-guide="quiz-design"]',
        title: 'Diseño del quiz',
        description: 'Elige la posición, el ancho, los colores, la opacidad, los bordes y el efecto del título. La tarjeta muestra la imagen o un icono a la izquierda y la pregunta a la derecha.',
      },
      {
        id: 'preview',
        selector: '[data-guide="quiz-preview"]',
        title: 'Vista previa',
        description: 'Así se verá la pregunta, el tablero del ahorcado o el podio en el directo. Activa «Ver ejemplo» para colocar la fuente en TikTok LIVE Studio antes de la primera ronda.',
      },
      {
        id: 'control',
        selector: '[data-guide="quiz-control"]',
        title: 'Control de la ronda',
        description: 'Inicia la ronda, pasa a la siguiente pregunta, salta una pregunta, termina la ronda o limpia el podio. El panel muestra el ranking completo con aciertos y puntos.',
      },
    ],
  },

  social: {
    title: 'Redes sociales',
    root: '.social-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="social-header"]',
        title: 'Cabecera y enlace',
        description: 'El título y el enlace que se añade al directo. La rotación funciona sin conectar TikTok.',
      },
      {
        id: 'summary',
        selector: '[data-guide="social-summary"]',
        title: 'Resumen y visibilidad',
        description: 'El interruptor «Mostrar en el directo» oculta toda la rotación sin borrar nada. Debajo están la lista de redes y sus ajustes.',
      },
      {
        id: 'channels',
        selector: '[data-guide="social-channels"]',
        title: 'Lista de redes',
        description: 'Pulsa una red para previsualizarla, usa Editar para cambiar su tarjeta, cambia el orden, actívala o elimínala. Desde aquí también añades redes nuevas. El banner de Bambalinas es fijo.',
      },
      {
        id: 'rotation',
        selector: '[data-guide="social-rotation"]',
        title: 'Rotación y auto ocultar',
        description: 'Define cada cuántos segundos cambia, si el orden es aleatorio, la barra de progreso y, al activar «Auto ocultar el banner», cuánto tiempo se muestra y se oculta.',
      },
      {
        id: 'preview',
        selector: '[data-guide="social-preview"]',
        title: 'Vista previa',
        description: 'Así se verá la tarjeta. Usa Anterior, Siguiente y Reiniciar para recorrer las redes, y activa la rotación automática de la vista previa.',
      },
    ],
  },

  commands: {
    title: 'Comandos de chat',
    root: '.commands-editor',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="commands-header"]',
        title: 'Cabecera y salida',
        description: 'El título, el enlace de la salida y el botón para detener los comandos en pantalla.',
      },
      {
        id: 'summary',
        selector: '[data-guide="commands-summary"]',
        title: 'Resumen y activación',
        description: 'Muestra cuántos comandos están activos y cuántos hay en total. El interruptor «Mostrar en el directo» enciende o apaga todos los comandos.',
      },
      {
        id: 'toolbar',
        selector: '[data-guide="commands-toolbar"]',
        title: 'Buscar, filtrar y crear',
        description: 'Busca por palabra, coste o texto, filtra activos/inactivos, cambia entre lista y cuadrícula y crea un comando con «Nuevo comando». El comando de texto en pantalla es fijo: se edita y desactiva, pero no se borra ni se duplica.',
      },
      {
        id: 'save',
        selector: '[data-guide="commands-save"]',
        title: 'Guardar cambios',
        description: 'El estado de guardado aparece también en la cabecera. Guarda los comandos antes de cerrar el módulo; también puedes descartar los cambios.',
      },
      {
        id: 'preview',
        selector: '[data-guide="commands-preview"]',
        title: 'Vista previa y prueba',
        description: 'Muestra cómo se verá el comando seleccionado. «Probar en salida» envía una prueba a la ventana de comandos y «Editar» abre su editor.',
      },
      {
        id: 'list',
        selector: '[data-guide="commands-list"]',
        title: 'Lista en el directo',
        description: 'La palabra que muestra el catálogo, sus esperas y el enlace de la lista se ajustan en la pestaña «Lista en el directo». Desde aquí también puedes probar el comando de lista.',
      },
    ],
  },

  spotify: {
    title: 'Canción actual',
    root: '.spotify-studio',
    elements: [
      {
        id: 'heading',
        selector: '[data-guide="spotify-heading"]',
        title: 'Cabecera del módulo',
        description: 'El título del módulo. La salida de música funciona sin conectar TikTok.',
      },
      {
        id: 'source',
        selector: '[data-guide="spotify-source"]',
        title: 'Fuente de música',
        description: 'Elige la lectura local o conecta tu cuenta de Spotify. Aquí también ves si la fuente está conectada y puedes desconectarla.',
      },
      {
        id: 'preview',
        selector: '[data-guide="spotify-preview"]',
        title: 'Vista previa y enlace',
        description: 'Muestra la canción con tu diseño y las dimensiones exactas. «Probar entrada» y «Probar salida» comprueban las animaciones.',
      },
      {
        id: 'settings',
        selector: '[data-guide="spotify-settings"]',
        title: 'Ajustes del widget',
        description: 'La cabecera reúne el estado de la fuente y el resumen general del módulo. Cuatro pestañas: Diseño cambia el reproductor; Carátula ajusta la portada; Visibilidad decide cuándo se muestra; Avanzado permite editar el CSS.',
      },
    ],
  },
};

export function guideFor(module) {
  return moduleGuides[module] ?? null;
}

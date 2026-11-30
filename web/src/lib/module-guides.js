const outputInstructions = 'En TikTok LIVE Studio añade una fuente de tipo «Enlace». Pega el enlace y coloca la fuente donde quieras que aparezca.';

function connectStep(description = 'Abre el panel de conexión y escribe tu usuario de TikTok. No necesitas contraseña.') {
  return {
    id: 'connect',
    title: 'Conecta tu TikTok',
    description,
    done: ({ connected }) => Boolean(connected),
    action: 'connect',
    actionLabel: 'Conectar',
  };
}

function copyStep(description = 'Copia el enlace de esta salida. Lo pegarás en TikTok LIVE Studio.') {
  return {
    id: 'copy',
    title: 'Copia el enlace de la salida',
    description,
    action: 'copy',
    actionLabel: 'Copiar enlace',
  };
}

function addStep(description = outputInstructions) {
  return {
    id: 'add',
    title: 'Añádelo a tu directo',
    description,
    action: 'manual',
    actionLabel: 'Ya lo añadí',
  };
}

export const moduleGuides = {
  tts: {
    title: 'Tu primera voz en el directo',
    intro: 'Convierte los comentarios de TikTok en voz. Empieza conectando TikTok y probando el sonido.',
    note: 'Stream Buddy debe seguir abierto mientras estás en directo.',
    elements: [
      {
        id: 'heading',
        selector: '[data-guide="tts-heading"]',
        title: 'Cabecera y detección de audio',
        description: 'Aquí ves el título del estudio y el botón «Detectar voces y audio». Úsalo si conectas un micrófono, unos auriculares o un altavoz nuevo.',
      },
      {
        id: 'settings',
        selector: '[data-guide="tts-settings"]',
        title: 'Voz, lectura y biblioteca',
        description: 'La pestaña «Voz y audio» elige el motor, la voz, la velocidad, el volumen y el dispositivo de salida. «Lectura y filtros» decide qué comentarios se leen. «Biblioteca» exporta o importa tus ajustes.',
      },
      {
        id: 'preview',
        selector: '[data-guide="tts-preview"]',
        title: 'Prueba local',
        description: 'Escribe un texto y pulsa «Probar estos ajustes» para escucharlo sin guardar. También puedes simular un comentario del chat para comprobar los filtros.',
      },
      {
        id: 'queue',
        selector: '[data-guide="tts-queue"]',
        title: 'Cola de voz',
        description: 'Muestra el mensaje que se está leyendo y los pendientes. Desde aquí puedes pausar, reanudar, saltar o detener la lectura.',
      },
    ],
    steps: [
      connectStep('Así Stream Buddy puede leer los comentarios que llegan a tu LIVE.'),
      {
        id: 'preview',
        title: 'Prueba cómo suena',
        description: 'Elige la voz, la velocidad y el volumen en los ajustes de la izquierda. Después pulsa «Probar voz» para escucharla antes de empezar.',
        action: 'preview',
        actionLabel: 'Probar voz',
      },
      {
        id: 'audio',
        title: 'Escucha el chat en TikTok LIVE Studio',
        description: 'En TikTok LIVE Studio elige como entrada de audio el mismo dispositivo que aparece en «Salida de audio». Así la voz llegará al directo.',
        action: 'manual',
        actionLabel: 'Ya lo configuré',
      },
    ],
    troubleshoot: [
      'Comprueba que el volumen de Windows y el de Stream Buddy no estén silenciados.',
      'Si usas Pocket TTS con una voz nueva, la primera vez necesita Internet para descargarla.',
      'En TikTok LIVE Studio revisa que el dispositivo de audio elegido sea el mismo que ves en «Salida de audio».',
    ],
  },

  layout: {
    title: 'Tu primera escena en el directo',
    intro: 'El editor de escenas coloca tu cámara, tu juego y otros elementos. Lo que ves en el lienzo es lo que se emite.',
    note: 'No necesitas conectar TikTok para usar una escena.',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="layout-header"]',
        title: 'Cabecera y guardado',
        description: 'Aquí están el nombre de la escena, el estado de guardado y los botones Deshacer, Rehacer y Guardar layout.',
      },
      {
        id: 'toolbar',
        selector: '[data-guide="layout-toolbar"]',
        title: 'Composiciones, plantillas y salida',
        description: 'Desde esta barra abres tus escenas guardadas, aplicas una plantilla o copias el enlace que se añade al directo. También muestra el formato, el tamaño y el número de elementos.',
      },
      {
        id: 'setup',
        selector: '[data-guide="layout-setup"]',
        title: 'Escena, lienzo y fondo',
        description: 'Elige el tema visual, el tamaño del lienzo y el fondo: transparente, color, imagen o video. Cada bloque se puede plegar para dejar espacio.',
      },
      {
        id: 'preview',
        selector: '[data-guide="layout-preview"]',
        title: 'Lienzo y barra de añadir',
        description: 'Arrastra los elementos para moverlos y pulsa uno para seleccionarlo. La barra «Añadir» crea textos, marcos, cámara, barra de tareas, iconos o imágenes.',
      },
      {
        id: 'inspector',
        selector: '[data-guide="layout-inspector"]',
        title: 'Propiedades y capas',
        description: 'Ajusta el contenido, la posición, el tamaño y los estilos del elemento seleccionado. En «Capas» ordenas qué se dibuja encima.',
      },
    ],
    steps: [
      {
        id: 'scene',
        title: 'Prepara tu escena',
        description: 'Puedes empezar con una plantilla desde el botón «Plantillas» o ajustar el lienzo a tu gusto. Cuando la tengas lista, marca este paso.',
        action: 'manual',
        actionLabel: 'Ya la preparé',
      },
      copyStep('Copia el enlace de la escena. Si has creado una composición, elige la composición correcta antes de copiar.'),
      addStep('En TikTok LIVE Studio añade una fuente de tipo «Enlace». Pega el enlace y ajusta el tamaño al de tu escena.'),
    ],
    troubleshoot: [
      'Comprueba que la fuente esté visible y por encima de la cámara en TikTok LIVE Studio.',
      'Si usas una composición, asegúrate de haber copiado el enlace de esa composición y no el del layout principal.',
      'Los cambios se aplican al guardar la escena con el botón «Guardar layout».',
    ],
  },

  riot: {
    title: 'Tu tarjeta de rango en el directo',
    intro: 'Muestra tu rango actual de League of Legends, TFT o Valorant con una tarjeta que se actualiza sola.',
    note: 'No necesitas conectar TikTok para esta salida.',
    elements: [
      {
        id: 'heading',
        selector: '[data-guide="riot-heading"]',
        title: 'Cabecera del módulo',
        description: 'El título y el botón de la guía. La tarjeta funciona sin conectar TikTok; solo necesita tu Riot ID y conexión a Internet.',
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
    steps: [
      {
        id: 'account',
        title: 'Añade tu cuenta de Riot',
        description: 'Pulsa «Añadir salida», elige el juego y escribe tu Riot ID, por ejemplo Nombre#LAS. Después actualiza el rango.',
        done: ({ tool }) => Boolean(tool?.outputs?.some(output => output.config?.riotId)),
        action: 'setup',
        actionLabel: 'Añadir salida',
        actionMarks: false,
      },
      copyStep('Copia el enlace de la salida que quieres mostrar. Si tienes varias cuentas, elige la correcta antes de copiar.'),
      addStep(),
    ],
    troubleshoot: [
      'Si el rango no aparece, revisa que el Riot ID tenga el formato Nombre#Región y pulsa «Actualizar».',
      'La tarjeta se actualiza cada pocos minutos; puedes forzar una actualización desde la lista de salidas.',
      'En Valorant el rango se elige manualmente desde la pestaña «Diseño».',
    ],
  },

  ads: {
    title: 'Tu primera tanda de anuncios',
    intro: 'La cola reproduce videos en una escena aparte y después vuelve a tu escena habitual. Prepara el contenido y las escenas antes de empezar.',
    note: 'Necesitas TikTok LIVE Studio para cambiar de escena automáticamente.',
    elements: [
      {
        id: 'output',
        selector: '[data-guide="ads-output"]',
        title: 'Salida y prueba',
        description: 'Copia el enlace o abre la salida. «Probar salida» reproduce toda la cola una vez para comprobar el video y el audio sin cambiar de escena.',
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
        description: 'Define cada cuánto entra la tanda, el tamaño de la fuente y los atajos que cambian a la escena de anuncios y vuelven a la escena principal. «Probar atajo» comprueba que coinciden con TikTok LIVE Studio.',
      },
    ],
    steps: [
      {
        id: 'videos',
        title: 'Sube tus videos',
        description: 'Añade uno o varios videos MP4, WebM u Ogg desde el botón «Añadir videos». Puedes ordenarlos antes de programar la tanda.',
        done: ({ tool }) => (tool?.videos?.length ?? 0) > 0,
        action: 'setup',
        actionLabel: 'Añadir videos',
        actionMarks: false,
      },
      {
        id: 'source',
        title: 'Copia la salida y pégala en la escena de anuncios',
        description: 'En TikTok LIVE Studio añade una fuente de tipo «Enlace» dentro de la escena que usarás para anuncios. Activa su audio y usa el mismo tamaño que configures aquí.',
        action: 'copy',
        actionLabel: 'Copiar salida',
      },
      {
        id: 'binding',
        title: 'Configura las escenas de ida y vuelta',
        description: 'Elige qué escena se abre al empezar los anuncios y a cuál volver al terminar. Después usa «Probar atajo» para comprobarlo.',
        done: ({ tool }) => Boolean(tool?.config?.adsKey && tool?.config?.homeKey),
        action: 'manual',
        actionLabel: 'Ya las configuré',
      },
      {
        id: 'start',
        title: 'Inicia la programación',
        description: 'Pulsa «Iniciar programación». La primera tanda empezará según el intervalo que hayas elegido.',
        done: ({ tool }) => Boolean(tool?.enabled || tool?.current || tool?.testing),
        action: 'start',
        actionLabel: 'Iniciar programación',
      },
    ],
    troubleshoot: [
      'Si el video no se ve, revisa que la fuente de anuncios esté en la escena correcta y que su audio esté activado.',
      'Si la escena no cambia, comprueba que los atajos de TikTok LIVE Studio coincidan con los configurados aquí.',
      'Algunos navegadores bloquean el audio automático: abre la salida una vez y pulsa «Reproducir con audio».',
    ],
  },

  banners: {
    title: 'Tu primer banner en el directo',
    intro: 'Muestra anuncios o imágenes rotando en pantalla, sin necesidad de conectar TikTok.',
    note: 'No necesitas conectar TikTok para esta salida.',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="banners-header"]',
        title: 'Cabecera y enlace de salida',
        description: 'El título del módulo, el botón Guía y el enlace que se pega en TikTok LIVE Studio. La rotación funciona sin conectar TikTok.',
      },
      {
        id: 'summary',
        selector: '[data-guide="banners-summary"]',
        title: 'Resumen y visibilidad',
        description: 'Muestra cuántos anuncios están activos y cuántos hay en total. El interruptor «Mostrar en el directo» oculta toda la rotación sin borrar nada; «Añadir anuncio» sube una nueva creatividad.',
      },
      {
        id: 'list',
        selector: '[data-guide="banners-list"]',
        title: 'Lista de anuncios',
        description: 'Cada fila es un anuncio: cambia el orden con las flechas, actívalo, edítalo, duplícalo o elimínalo. También puedes arrastrar imágenes o SVG a la zona de carga.',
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
    steps: [
      {
        id: 'content',
        title: 'Sube tu primer anuncio',
        description: 'Añade una imagen PNG, JPG, WebP, GIF o SVG. Puedes subir varios y cambiar el orden de la rotación.',
        done: ({ tool }) => (tool?.config?.ads?.length ?? 0) > 0,
        action: 'setup',
        actionLabel: 'Añadir anuncio',
        actionMarks: false,
      },
      copyStep('Copia el enlace de la rotación cuando tengas al menos un anuncio activo.'),
      addStep('En TikTok LIVE Studio añade una fuente de tipo «Enlace». Pega el enlace y ajusta el tamaño al espacio que quieras ocupar.'),
    ],
    troubleshoot: [
      'Comprueba que el anuncio esté activo y que el interruptor «Mostrar en el directo» esté encendido.',
      'Si la imagen se ve borrosa, sube un archivo con más resolución o ajusta el tamaño de salida.',
      'Las imágenes SVG animadas también se reproducen como banner.',
    ],
  },

  notifications: {
    title: 'Tu primera alerta en el directo',
    intro: 'Diseña cómo reacciona el directo a un seguidor nuevo, un regalo o un mensaje destacado.',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="notifications-header"]',
        title: 'Cabecera y enlace de alertas',
        description: 'El botón Guía y el enlace que se añade al directo. El estado de TikTok indica si los eventos reales están llegando.',
      },
      {
        id: 'activation',
        selector: '[data-guide="notifications-activation"]',
        title: 'Activar el editor',
        description: 'El interruptor «Activar notificaciones» enciende o apaga todas las alertas. A su lado tienes el editor donde eliges el evento y su aspecto.',
      },
      {
        id: 'types',
        selector: '[data-guide="notifications-types"]',
        title: 'Tipo de alerta',
        description: 'Elige entre seguidor, regalo, compartido o Super Fan. Cada tipo guarda su propio texto, multimedia, sonido y diseño.',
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
    steps: [
      connectStep('Así llegan a Stream Buddy los seguidores, regalos, likes y comentarios del LIVE.'),
      copyStep('Copia el enlace de alertas. Puedes cambiar el evento y el diseño antes de copiarlo.'),
      addStep(),
    ],
    troubleshoot: [
      'La alerta solo aparece cuando llega un evento real de TikTok o cuando envías una prueba desde la vista previa.',
      'Comprueba que la alerta esté activa para el evento que quieres mostrar.',
      'Si no se ve, revisa que la fuente esté visible y por encima de la cámara.',
    ],
  },

  likes: {
    title: 'Tu primer Top likes',
    intro: 'Muestra una clasificación en directo de las personas que más «Me gusta» han dado.',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="ranking-header"]',
        title: 'Cabecera y enlace',
        description: 'El título del módulo, el botón Guía y el enlace que se añade al directo. El estado de TikTok indica si los likes están llegando.',
      },
      {
        id: 'activation',
        selector: '[data-guide="ranking-activation"]',
        title: 'Activar la clasificación',
        description: 'El interruptor «Mostrar en el directo» decide si el ranking aparece. El título es el texto que se ve en la parte superior de la tarjeta.',
      },
      {
        id: 'style',
        selector: '[data-guide="ranking-style"]',
        title: 'Estilo visual',
        description: 'Elige uno de los acabados. Después puedes afinar colores, tamaño y efectos desde los bloques de abajo.',
      },
      {
        id: 'content',
        selector: '[data-guide="ranking-content"]',
        title: 'Contenido',
        description: 'Cambia el título, cuántos usuarios se muestran y si se ve el total recibido. En Top gifters también eliges la métrica (regalos o diamantes).',
      },
      {
        id: 'appearance',
        selector: '[data-guide="ranking-appearance"]',
        title: 'Posición y colores',
        description: 'Elige dónde aparece en pantalla y ajusta los colores del panel. Los bloques de dimensiones, bordes, efectos y CSS están justo debajo.',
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
        description: 'Resume los datos guardados del directo. Desde aquí descargas el scoreboard o reinicias el conteo sin borrar el diseño.',
      },
    ],
    steps: [
      connectStep('Los likes solo llegan si TikTok está conectado durante el LIVE.'),
      copyStep('Copia el enlace de Top likes cuando quieras mostrarlo en pantalla.'),
      addStep(),
    ],
    troubleshoot: [
      'Si la clasificación está vacía, espera a recibir los primeros likes del LIVE.',
      'Puedes activar «Ver ejemplo» en la vista previa para comprobar el diseño y colocar la fuente sin esperar eventos.',
      'Comprueba que el interruptor «Mostrar en el directo» esté encendido.',
    ],
  },

  gifters: {
    title: 'Tu primer Top gifters',
    intro: 'Reconoce en pantalla a las personas que más regalos envían durante el LIVE.',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="ranking-header"]',
        title: 'Cabecera y enlace',
        description: 'El título del módulo, el botón Guía y el enlace que se añade al directo. El estado de TikTok indica si los regalos están llegando.',
      },
      {
        id: 'activation',
        selector: '[data-guide="ranking-activation"]',
        title: 'Activar la clasificación',
        description: 'El interruptor «Mostrar en el directo» decide si el ranking aparece. El título es el texto que se ve en la parte superior de la tarjeta.',
      },
      {
        id: 'style',
        selector: '[data-guide="ranking-style"]',
        title: 'Estilo visual',
        description: 'Elige uno de los acabados. Después puedes afinar colores, tamaño y efectos desde los bloques de abajo.',
      },
      {
        id: 'content',
        selector: '[data-guide="ranking-content"]',
        title: 'Contenido y métrica',
        description: 'Cambia el título, cuántos usuarios se muestran y si se ve el total recibido. Elige si el ranking cuenta regalos o diamantes.',
      },
      {
        id: 'appearance',
        selector: '[data-guide="ranking-appearance"]',
        title: 'Posición y colores',
        description: 'Elige dónde aparece en pantalla y ajusta los colores del panel. Los bloques de dimensiones, bordes, efectos y CSS están justo debajo.',
      },
      {
        id: 'preview',
        selector: '[data-guide="ranking-preview"]',
        title: 'Vista previa',
        description: 'Así se verá en el directo. Activa «Ver ejemplo» para probar el diseño sin esperar a los primeros regalos; también aparece en la salida para colocar la fuente en TikTok LIVE Studio y desaparece al primer regalo real.',
      },
      {
        id: 'count',
        selector: '[data-guide="ranking-count"]',
        title: 'Conteo local',
        description: 'Resume los datos guardados del directo. Desde aquí descargas el scoreboard o reinicias el conteo sin borrar el diseño.',
      },
    ],
    steps: [
      connectStep('Los regalos solo llegan si TikTok está conectado durante el LIVE.'),
      copyStep('Copia el enlace de Top gifters cuando quieras mostrarlo en pantalla.'),
      addStep(),
    ],
    troubleshoot: [
      'Si la clasificación está vacía, espera a recibir los primeros regalos del LIVE.',
      'Puedes activar «Ver ejemplo» en la vista previa para comprobar el diseño y colocar la fuente sin esperar eventos.',
      'Comprueba que el interruptor «Mostrar en el directo» esté encendido.',
    ],
  },

  auction: {
    title: 'Tu primera subasta en el directo',
    intro: 'Los espectadores pujan con regalos y compiten por el primer puesto de la ronda.',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="auction-header"]',
        title: 'Cabecera y salida',
        description: 'El título, el botón Guía y el enlace de la subasta. El estado de TikTok indica si las pujas están llegando.',
      },
      {
        id: 'design',
        selector: '[data-guide="auction-design"]',
        title: 'Diseño de la subasta',
        description: 'Elige estilo, posición, títulos, duración de la ronda y qué elementos se ven. Abajo ajustas colores, tamaño, efectos y CSS.',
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
    steps: [
      connectStep('Las pujas llegan como regalos, así que TikTok debe estar conectado.'),
      copyStep('Copia el enlace de la subasta y añádelo al directo antes de iniciar la ronda.'),
      addStep(),
      {
        id: 'start',
        title: 'Inicia la subasta',
        description: 'Cuando la salida ya esté en pantalla, pulsa «Iniciar subasta». Al cerrar la ronda se muestra el ganador.',
        done: ({ tool }) => tool?.status === 'live' || Number(tool?.round) > 0,
        action: 'start',
        actionLabel: 'Iniciar subasta',
      },
    ],
    troubleshoot: [
      'Si no aparecen pujas, comprueba que TikTok esté conectado y que los regalos estén llegando al LIVE.',
      'La duración 0 significa que la subasta no termina sola: ciérrala manualmente.',
      'Puedes activar «Ver ejemplo» para comprobar el diseño y colocar la fuente antes de empezar.',
    ],
  },

  social: {
    title: 'Tus redes en el directo',
    intro: 'Tus redes sociales se turnan en pantalla con un pop-up animado.',
    note: 'No necesitas conectar TikTok para esta salida.',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="social-header"]',
        title: 'Cabecera y enlace',
        description: 'El título, el botón Guía y el enlace que se añade al directo. La rotación funciona sin conectar TikTok.',
      },
      {
        id: 'summary',
        selector: '[data-guide="social-summary"]',
        title: 'Resumen y visibilidad',
        description: 'Cuántas redes están activas, el interruptor «Mostrar en el directo» y el botón «Añadir red».',
      },
      {
        id: 'channels',
        selector: '[data-guide="social-channels"]',
        title: 'Lista de redes',
        description: 'Cada fila es una red. Pulsa para previsualizarla, usa Editar para cambiar su tarjeta, cambia el orden, actívala o elimínala. El banner de Stream Buddy es fijo.',
      },
      {
        id: 'rotation',
        selector: '[data-guide="social-rotation"]',
        title: 'Rotación y auto ocultar',
        description: 'Define cada cuántos segundos cambia, si el orden es aleatorio, la barra de progreso y cuánto tiempo se muestra y se oculta el banner.',
      },
      {
        id: 'preview',
        selector: '[data-guide="social-preview"]',
        title: 'Vista previa',
        description: 'Así se verá la tarjeta. Usa Anterior, Siguiente y Reiniciar para recorrer las redes, y activa la rotación automática de la vista previa.',
      },
    ],
    steps: [
      {
        id: 'content',
        title: 'Añade tu primera red',
        description: 'Pulsa «Añadir red», elige la plataforma y escribe tu usuario o enlace. Puedes activar o desactivar cada red cuando quieras.',
        done: ({ tool }) => (tool?.config?.channels || []).some(channel => channel?.enabled && channel.platform !== 'stream-buddy' && (channel.handle || channel.url)),
        action: 'setup',
        actionLabel: 'Añadir red',
        actionMarks: false,
      },
      copyStep('Copia el enlace de la rotación cuando tengas al menos una red activa.'),
      addStep('En TikTok LIVE Studio añade una fuente de tipo «Enlace». Pega el enlace y coloca el pop-up donde quieras que aparezca.'),
    ],
    troubleshoot: [
      'Comprueba que la red esté activa y que el interruptor «Mostrar en el directo» esté encendido.',
      'El banner de apoyo a Stream Buddy no se puede eliminar, pero puedes desactivarlo.',
      'Si la rotación no cambia, revisa el intervalo configurado.',
    ],
  },

  commands: {
    title: 'Tu primer comando de chat',
    intro: 'Tu comunidad activa GIF, clips y sonidos escribiendo una palabra en el chat.',
    elements: [
      {
        id: 'header',
        selector: '[data-guide="commands-header"]',
        title: 'Cabecera y salida',
        description: 'El título, el botón Guía, el enlace de la salida y el botón para detener los comandos en pantalla.',
      },
      {
        id: 'summary',
        selector: '[data-guide="commands-summary"]',
        title: 'Resumen y activación',
        description: 'Muestra cuántos comandos están activos y cuántos hay en total. El interruptor «Comandos activos» enciende o apaga todos los comandos.',
      },
      {
        id: 'toolbar',
        selector: '[data-guide="commands-toolbar"]',
        title: 'Buscar, filtrar y crear',
        description: 'Busca por palabra o descripción, filtra activos/inactivos, cambia entre lista y cuadrícula y crea un comando con «Nuevo comando».',
      },
      {
        id: 'save',
        selector: '[data-guide="commands-save"]',
        title: 'Guardar cambios',
        description: 'Aquí ves si hay cambios pendientes. Guarda los comandos antes de cerrar el módulo; también puedes descartar los cambios.',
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
        description: 'Configura la palabra que muestra el catálogo, su cooldown y el enlace de la lista. Desde aquí también puedes probar el comando de lista.',
      },
    ],
    steps: [
      connectStep('Los comandos llegan desde el chat del LIVE, así que TikTok debe estar conectado.'),
      {
        id: 'command',
        title: 'Crea y activa un comando',
        description: 'Pulsa «Añadir comando», escribe la palabra (por ejemplo !hola), añade una imagen, un video, un sonido o un texto y activa el interruptor.',
        done: ({ tool }) => (tool?.config?.commands || []).some(command => command?.enabled && (command.image || command.video || command.audio || command.text)),
        action: 'setup',
        actionLabel: 'Crear comando',
        actionMarks: false,
      },
      copyStep('Copia el enlace de la salida de comandos. Si quieres mostrar la lista de comandos, usa también el enlace de lista que aparece en la cabecera.'),
      addStep(),
    ],
    troubleshoot: [
      'Si el comando no se activa, revisa que tenga una imagen, video, sonido o texto.',
      'Comprueba que la palabra esté escrita igual en el chat, incluyendo el signo !.',
      'La lista de comandos tiene su propio enlace y se copia desde la cabecera del módulo.',
    ],
  },

  spotify: {
    title: 'Tu música en el directo',
    intro: 'Muestra la canción, el artista y la carátula que estás escuchando.',
    note: 'No necesitas conectar TikTok para esta salida.',
    elements: [
      {
        id: 'heading',
        selector: '[data-guide="spotify-heading"]',
        title: 'Cabecera del módulo',
        description: 'El título y el botón de la guía. La salida de música funciona sin conectar TikTok.',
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
        description: 'Cuatro pestañas: Diseño cambia el reproductor; Carátula ajusta la portada; Visibilidad decide cuándo se muestra; Avanzado permite editar el CSS.',
      },
    ],
    steps: [
      {
        id: 'source',
        title: 'Activa la lectura de música',
        description: 'En la tarjeta «Fuente de música» elige la lectura local o conecta tu cuenta de Spotify. Después reproduce una canción para comprobar que se detecta.',
        done: ({ tool }) => Boolean(tool?.connected),
        action: 'setup',
        actionLabel: 'Ir a la fuente',
        actionMarks: false,
      },
      {
        id: 'playback',
        title: 'Reproduce una canción',
        description: 'Pon música en tu navegador o reproductor. La vista previa debería mostrar la canción y la carátula.',
        done: ({ tool }) => Boolean(tool?.playback),
      },
      copyStep('Copia el enlace de música cuando la vista previa ya esté mostrando una canción.'),
      addStep('En TikTok LIVE Studio añade una fuente de tipo «Enlace». Pega el enlace y usa las dimensiones que aparecen junto a la vista previa.'),
    ],
    troubleshoot: [
      'Si no se detecta la canción, comprueba que estés reproduciendo música en el mismo equipo.',
      'Con Spotify conectado, la cuenta debe estar reproduciendo en algún dispositivo.',
      'La portada puede tardar unos segundos en actualizarse.',
    ],
  },
};

export function guideFor(module) {
  return moduleGuides[module] ?? null;
}

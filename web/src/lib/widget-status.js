import { tiktokEventModules, platformNames } from './platform-scope.js';

const statusText = { idle: 'Sin iniciar', live: 'En vivo', ended: 'Cerrada' };

export function formatNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('es') : '0';
}

export function relativeTime(timestamp, now = Date.now()) {
  if (!timestamp) return '';
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 10) return 'hace unos segundos';
  if (seconds < 60) return 'hace ' + seconds + ' s';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return 'hace ' + minutes + ' min';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return 'hace ' + hours + ' h';
  return 'hace ' + Math.floor(hours / 24) + ' d';
}

export function widgetStatus({ id, tool, state, online }) {
  if (!online) return { label: 'Sin conexión', tone: 'muted' };
  if (!tool) return { label: 'No cargado', tone: 'muted' };
  if (tool.error) return { label: 'Error', tone: 'danger' };

  if (id === 'ads') return { label: tool.current ? 'Reproduciendo' : tool.enabled ? 'Programada' : 'Detenida', tone: tool.enabled ? 'live' : 'muted' };
  if (id === 'layout') {
    if (tool.starting) return { label: 'Iniciando', tone: 'warn' };
    if (tool.available === false) return { label: 'No disponible', tone: 'muted' };
    if (!tool.running) return { label: 'Detenido', tone: 'muted' };
    return { label: 'En pantalla', tone: 'live' };
  }

  if (id === 'introOutro') {
    if (tool.available === false) return { label: 'No disponible', tone: 'muted' };
    if (tool.brb?.visible) return { label: 'BRB en pantalla', tone: 'live' };
    if (tool.mode === 'intro') return { label: 'Intro en pantalla', tone: 'live' };
    if (tool.mode === 'outro') return { label: 'Outro en pantalla', tone: 'live' };
    return { label: 'Oculto', tone: 'muted' };
  }

  if (id === 'censor') {
    if (tool.available === false) return { label: 'No disponible', tone: 'muted' };
    if (tool.active) return { label: 'Censura activa', tone: 'live' };
    return tool.hotkeyStatus === 'active'
      ? { label: 'Lista', tone: 'muted' }
      : { label: 'Atajo inactivo', tone: 'warn' };
  }

  if (tool.config?.enabled === false) return { label: 'Oculto', tone: 'muted' };

  if (id === 'chat') {
    const connected = tool.config?.platform === 'twitch' ? state?.twitch?.connected : state?.tts?.connected;
    return connected ? { label: 'En pantalla', tone: 'live' } : { label: 'Sin conectar', tone: 'warn' };
  }

  if (id === 'banners' && !tool.config?.ads?.length) return { label: 'Sin anuncios', tone: 'warn' };

  if (id === 'riot' && !tool.rank) return { label: tool.pending ? 'Consultando' : 'Sin rango', tone: 'warn' };

  if (id === 'spotify') {
    if (tool.playback?.playing) return { label: 'Reproduciendo', tone: 'live' };
    if (tool.connected) return { label: 'Esperando reproducción', tone: 'warn' };
    return { label: 'Sin conectar', tone: 'warn' };
  }

  if (id === 'notifications' && !state?.tts?.connected && !state?.twitch?.connected) return { label: 'Sin conectar', tone: 'warn' };
  if (id === 'activity' && !state?.tts?.connected && !state?.twitch?.connected) return { label: 'Sin conectar', tone: 'warn' };
  if (id === 'gifters' || id === 'auction') {
    const connected = tool.source === 'twitch'
      ? state?.twitch?.connected
      : tool.source === 'both' ? state?.tts?.connected || state?.twitch?.connected : state?.tts?.connected;
    if (!connected) return { label: 'Sin conectar', tone: 'warn' };
    return { label: 'En pantalla', tone: 'live' };
  }
  if (id !== 'notifications' && id !== 'wheel' && tiktokEventModules.has(id) && !state?.tts?.connected) return { label: 'Sin conectar', tone: 'warn' };
  if (id === 'points' && !state?.tts?.connected && !state?.twitch?.connected) return { label: 'Sin conectar', tone: 'warn' };
  if (id === 'commands' && !state?.tts?.connected && !state?.twitch?.connected) return { label: 'Sin conectar', tone: 'warn' };

  if (id === 'wheel') {
    const twitchReady = Boolean(tool.config?.twitch?.enabled && state?.twitch?.connected);
    if (!state?.tts?.connected && !twitchReady) return { label: 'Sin conectar', tone: 'warn' };
    if (!tool.config?.items?.length) return { label: 'Sin desafíos', tone: 'warn' };
    if (tool.phase === 'spinning') return { label: 'Girando', tone: 'live' };
    if (tool.phase === 'result') return { label: 'Mostrando desafío', tone: 'live' };
    return { label: 'Lista', tone: 'live' };
  }

  if (id === 'giveaway') {
    if (!tool.config?.participants?.length) return { label: 'Sin participantes', tone: 'warn' };
    if (tool.phase === 'spinning') return { label: 'Sorteando', tone: 'live' };
    if (tool.phase === 'result') return { label: 'Mostrando ganador', tone: 'live' };
    return { label: 'Listo', tone: 'live' };
  }

  if (id === 'quiz') {
    if (!tool.config?.questions?.length) return { label: 'Sin preguntas', tone: 'warn' };
    if (tool.phase === 'question') return { label: 'Pregunta activa', tone: 'live' };
    if (tool.phase === 'reveal') return { label: 'Mostrando respuesta', tone: 'live' };
    if (tool.phase === 'summary') return { label: 'Podio en pantalla', tone: 'live' };
    return { label: 'Listo', tone: 'live' };
  }

  return { label: 'En pantalla', tone: 'live' };
}

export function widgetSummary({ id, tool, state, now = Date.now() }) {
  if (!tool) return 'Esperando al servidor.';
  if (tool.error) return tool.error;

  if (id === 'layout') {
    const count = tool.compositions?.length || 0;
    return count + (count === 1 ? ' escena guardada' : ' escenas guardadas') + (tool.running ? ' · salida abierta' : '');
  }

  if (id === 'introOutro') {
    const minutes = Math.round((Number(tool.intro?.settings?.countdown?.durationMs) || 0) / 60000);
    const duration = minutes > 0 ? 'Cuenta regresiva de ' + minutes + ' min' : 'Sin cuenta regresiva';
    const mode = tool.brb?.visible ? 'BRB en pantalla' : tool.mode === 'intro' ? 'Intro en pantalla' : tool.mode === 'outro' ? 'Outro en pantalla' : 'Salida oculta';
    return duration + ' · ' + mode;
  }

  if (id === 'censor') {
    const status = tool.active ? 'Censura activa' : 'Censura oculta';
    return status + (tool.config?.hotkey ? ' · ' + tool.config.hotkey : '');
  }

  if (id === 'ads') return tool.current?.name || (tool.videos?.length || 0) + ' videos en cola';

  if (id === 'notifications') {
    const queued = Number(tool.queued) || 0;
    return queued + ' en cola' + (tool.current ? ' · mostrando una alerta' : ' · esperando eventos');
  }

  if (id === 'activity') {
    const events = Number(tool.events?.length) || 0;
    if (!events) return 'Esperando actividad del directo.';
    return events + (events === 1 ? ' evento guardado' : ' eventos guardados');
  }

  if (id === 'chat') {
    const count = Number(tool.comments?.length) || 0;
    const platform = platformNames[tool.config?.platform] || 'TikTok';
    return count + (count === 1 ? ' comentario · ' : ' comentarios · ') + platform;
  }

  if (id === 'likes') {
    if (!tool.updatedAt) return 'Esperando likes.';
    return formatNumber(tool.participants) + ' usuarios · ' + formatNumber(tool.total) + ' likes · ' + relativeTime(tool.updatedAt, now);
  }

  if (id === 'gifters') {
    if (!tool.updatedAt) return tool.source === 'twitch' ? 'Esperando bits.' : tool.source === 'both' ? 'Esperando regalos y bits.' : 'Esperando regalos.';
    if (tool.source === 'twitch') return formatNumber(tool.participants) + ' usuarios · ' + formatNumber(tool.totalBits) + ' bits · ' + relativeTime(tool.updatedAt, now);
    if (tool.source === 'both') return formatNumber(tool.participants) + ' usuarios · ' + formatNumber(tool.totalBits) + ' bits · ' + formatNumber(tool.totalDiamonds) + ' ◆ · ' + relativeTime(tool.updatedAt, now);
    return formatNumber(tool.participants) + ' usuarios · ' + formatNumber(tool.totalGifts) + ' regalos · ' + formatNumber(tool.totalDiamonds) + ' ◆';
  }

  if (id === 'points') {
    if (!tool.updatedAt) return 'Esperando actividad.';
    return formatNumber(tool.participants) + ' espectadores · ' + formatNumber(tool.totalPoints) + ' puntos en circulación';
  }

  if (id === 'auction') {
    const round = tool.round > 0 ? ' · ronda ' + tool.round : '';
    const participants = Number(tool.participants) || 0;
    const remaining = tool.status === 'live' && tool.remainingMs > 0
      ? ' · quedan ' + Math.ceil(tool.remainingMs / 1000) + ' s'
      : '';
    const amount = tool.source === 'twitch'
      ? formatNumber(tool.totalBits) + ' bits'
      : tool.source === 'both'
        ? formatNumber(tool.totalBits) + ' bits · ' + formatNumber(tool.totalDiamonds) + ' ◆'
        : formatNumber(tool.totalDiamonds ?? tool.total) + ' ◆';
    return (statusText[tool.status] || 'Sin iniciar') + round + ' · ' + formatNumber(participants) + ' pujas · ' + amount + remaining;
  }

  if (id === 'wheel') {
    if (tool.phase === 'spinning') return 'Girando la rueda…';
    if (tool.phase === 'result' && tool.chosenText) return 'Desafío: ' + tool.chosenText;
    const items = tool.config?.items?.length || 0;
    const cost = Number(tool.config?.cost) || 0;
    return formatNumber(items) + ' desafíos · ' + (cost > 0 ? formatNumber(cost) + ' puntos por giro' : 'giro gratis');
  }

  if (id === 'giveaway') {
    if (tool.phase === 'spinning') return 'Sorteando…';
    if (tool.phase === 'result' && tool.winners?.length) return 'Ganador: ' + tool.winners.map(person => person.name).join(', ');
    const participants = tool.config?.participants?.length || 0;
    const winners = Number(tool.config?.winnerCount) || 1;
    const substitutes = Number(tool.config?.substituteCount) || 0;
    return formatNumber(participants) + ' participantes · ' + winners + (winners === 1 ? ' ganador' : ' ganadores') + ' · ' + substitutes + ' suplentes';
  }

  if (id === 'quiz') {
    if (tool.phase === 'question') {
      const remaining = Math.max(0, Math.ceil((Number(tool.endsAt) - now) / 1000));
      return 'Pregunta ' + (Number(tool.questionIndex) + 1) + ' de ' + (Number(tool.totalQuestions) || 0) + ' · quedan ' + remaining + ' s';
    }
    if (tool.phase === 'reveal') return tool.lastAnswer ? 'Respuesta: ' + tool.lastAnswer : 'Mostrando la respuesta…';
    if (tool.phase === 'summary') {
      const top = (tool.summary?.ranking || []).filter(person => person.correct > 0).slice(0, 3);
      if (!top.length) return 'Ronda terminada sin aciertos.';
      return 'Top 3: ' + top.map(person => person.name + ' (' + person.correct + ')').join(' · ');
    }
    const questions = tool.config?.questions?.length || 0;
    const seconds = Number(tool.config?.answerSeconds) || 20;
    const points = Number(tool.config?.pointsPerCorrect) || 0;
    return formatNumber(questions) + (questions === 1 ? ' pregunta' : ' preguntas') + ' · ' + seconds + ' s · ' + formatNumber(points) + ' pts por acierto';
  }

  if (id === 'social') {
    const channels = (tool.config?.channels || []).filter(channel => channel?.enabled).length;
    const interval = Number(tool.config?.interval) || 6;
    return channels + (channels === 1 ? ' red' : ' redes') + ' · cambia cada ' + interval + ' s';
  }

  if (id === 'banners') {
    const ads = (tool.config?.ads || []).filter(ad => ad?.enabled).length;
    const width = Number(tool.config?.width) || 728;
    const height = Number(tool.config?.height) || 90;
    if (!tool.config?.ads?.length) return 'Sube tu primer banner para empezar.';
    const size = tool.config?.fitToCreative === false ? width + '×' + height + ' px' : 'tamaño original';
    return ads + (ads === 1 ? ' anuncio activo' : ' anuncios activos') + ' · ' + size;
  }

  if (id === 'commands') {
    const enabled = (tool.config?.commands || []).filter(command => command?.enabled).length;
    return formatNumber(enabled) + (enabled === 1 ? ' comando activo' : ' comandos activos') + (tool.visual ? ' · mostrando uno' : '');
  }

  if (id === 'spotify') {
    if (tool.playback) return [tool.playback.title, tool.playback.artist].filter(Boolean).join(' — ');
    if (tool.config?.enabled === false) return 'Lectura de música desactivada.';
    return tool.connected ? 'Sin reproducción ahora mismo.' : 'Reproduce música en tu navegador o reproductor.';
  }

  return '';
}

export function visibleCount(widgets, tools) {
  return widgets.filter(({ id }) => {
    const tool = tools?.[id];
    if (!tool) return false;
    if (id === 'layout' || id === 'ads') return !!tool.running;
    if (id === 'introOutro') return Boolean(tool.brb?.visible) || tool.mode === 'intro' || tool.mode === 'outro';
    if (id === 'censor') return Boolean(tool.active);
    return tool.config?.enabled !== false;
  }).length;
}

export function lastActivityAt(tools) {
  return Math.max(0, ...['likes', 'gifters', 'points', 'auction', 'wheel', 'giveaway', 'quiz'].map(id => Number(tools?.[id]?.updatedAt) || 0));
}

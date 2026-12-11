import { validateLayout } from './layout.js';
import { normalizeShortcut } from './scene-keys.js';

export const introOutroKinds = ['intro', 'outro', 'brb'];
export const maxIntroOutroCompositions = 20;
export const maxIntroOutroDurationMs = 24 * 60 * 60 * 1000;
export const minIntroOutroDurationMs = 1000;

const audioPattern = /^\/notification-assets\/[a-f0-9]{64}\.(mp3|wav|ogg)$/;
export const welcomeSoundPresets = { 'preset:xp-notification': 'Sonido de Windows XP' };

export function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const clock = String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
  return hours ? hours + ':' + clock : clock;
}

export function remainingFor(scene, now = Date.now()) {
  const runtime = scene?.runtime ?? scene;
  if (!runtime) return 0;
  if (runtime.status === 'running' && Number(runtime.endsAt) > 0) {
    return Math.max(0, Number(runtime.endsAt) - now);
  }
  return Math.max(0, Number(runtime.remainingMs) || 0);
}

export function validateAudioSettings(input = {}) {
  const url = input?.url ?? '';
  if (url !== '' && (typeof url !== 'string' || !audioPattern.test(url))) throw new Error('El audio no es válido.');
  const name = typeof input?.name === 'string' ? input.name.slice(0, 80) : '';
  const volume = input?.volume === undefined ? 80 : input.volume;
  if (!Number.isInteger(volume) || volume < 0 || volume > 100) throw new Error('El volumen debe estar entre 0 y 100.');
  const loop = input?.loop === undefined ? true : input.loop;
  if (typeof loop !== 'boolean') throw new Error('La opción de bucle no es válida.');
  const playAt = input?.playAt === undefined ? 'start' : input.playAt;
  if (!['start', 'countdownEnd'].includes(playAt)) throw new Error('El momento de reproducción del audio no es válido.');
  return { url, name: url ? name : '', volume, loop, playAt };
}

export function validateWelcomeAudioSettings(input = {}) {
  const url = input?.url ?? '';
  const isPreset = typeof url === 'string' && Object.hasOwn(welcomeSoundPresets, url);
  if (url !== '' && (typeof url !== 'string' || (!audioPattern.test(url) && !isPreset))) throw new Error('El sonido de bienvenida no es válido.');
  const name = typeof input?.name === 'string' ? input.name.slice(0, 80) : '';
  const volume = input?.volume === undefined ? 80 : input.volume;
  if (!Number.isInteger(volume) || volume < 0 || volume > 100) throw new Error('El volumen debe estar entre 0 y 100.');
  const loop = input?.loop === undefined ? false : input.loop;
  if (typeof loop !== 'boolean') throw new Error('La opción de bucle no es válida.');
  return { url, name: url ? name : '', volume, loop };
}

export function validateCountdownSettings(input = {}) {
  const durationMs = input?.durationMs === undefined ? 10 * 60 * 1000 : input.durationMs;
  if (!Number.isInteger(durationMs) || durationMs < minIntroOutroDurationMs || durationMs > maxIntroOutroDurationMs) {
    throw new Error('La cuenta regresiva debe durar entre 1 segundo y 24 horas.');
  }
  const welcomeMs = input?.welcomeMs === undefined ? 0 : input.welcomeMs;
  if (!Number.isInteger(welcomeMs) || welcomeMs < 0 || welcomeMs > 120000) {
    throw new Error('La pantalla de bienvenida debe durar entre 0 y 120 segundos.');
  }
  const welcomeEnabled = input?.welcomeEnabled === undefined ? welcomeMs > 0 : input.welcomeEnabled;
  if (typeof welcomeEnabled !== 'boolean') {
    throw new Error('La opción de bienvenida no es válida.');
  }
  return { durationMs, welcomeMs, welcomeEnabled };
}

export function welcomeEnabledFor(scene) {
  const countdown = scene?.settings?.countdown;
  if (typeof countdown?.welcomeEnabled === 'boolean') return countdown.welcomeEnabled;
  return (Number(countdown?.welcomeMs) || 0) > 0;
}

export function welcomeRemainingFor(scene, now = Date.now()) {
  const runtime = scene?.runtime;
  const welcomeMs = Number(scene?.settings?.countdown?.welcomeMs) || 0;
  if (!welcomeEnabledFor(scene) || !runtime || !runtime.endsAt || welcomeMs <= 0) return 0;
  const finished = runtime.status === 'done' || (runtime.status === 'running' && Number(runtime.endsAt) <= now);
  if (!finished) return 0;
  return Math.max(0, Number(runtime.endsAt) + welcomeMs - now);
}

export function validateBrbSettings(input = {}) {
  const hotkey = typeof input?.hotkey === 'string' ? input.hotkey.trim() : '';
  if (!hotkey) throw new Error('Elige un atajo para la pantalla BRB.');
  const normalized = normalizeShortcut(hotkey);
  if (!normalized.includes('+')) throw new Error('El atajo de BRB debe incluir Ctrl, Alt o Shift.');
  return { hotkey: normalized };
}

export function validateIntroOutroSettings(kind, settings = {}) {
  if (!introOutroKinds.includes(kind)) throw new Error('Escena de Intro, Outro o BRB inválida.');
  if (kind === 'brb') return validateBrbSettings(settings);
  const audio = validateAudioSettings(settings?.audio);
  return kind === 'intro'
    ? { audio, welcomeAudio: validateWelcomeAudioSettings(settings?.welcomeAudio), countdown: validateCountdownSettings(settings?.countdown) }
    : { audio };
}

const element = (id, title, text, kind, x, y, w, h, fontSize, extra = {}) => ({ id, title, text, kind, x, y, w, h, fontSize, hidden: false, ...extra });

const introClassic = {
  name: 'Starting Soon clásico',
  description: 'Fondo oscuro, mensaje de bienvenida y un contador grande en el centro.',
  theme: 'dark',
  background: '#0b1020',
  elements: [
    element('intro-title', '¡Bienvenidos al directo!', '', 'text', 8, 24, 84, 12, 46),
    element('intro-countdown', 'El directo comienza en', 'Gracias por esperar', 'countdown', 8, 40, 84, 24, 96),
    element('intro-note', 'Sígueme para no perderte el próximo directo', '', 'text', 8, 72, 84, 8, 24),
  ],
};

const introNeon = {
  name: 'Starting Soon neón',
  description: 'Contador luminoso con el tema Neón y un mensaje corto.',
  theme: 'neon',
  background: '#120a1f',
  elements: [
    element('intro-title', 'EN VIVO EN', '', 'text', 8, 26, 84, 10, 40),
    element('intro-countdown', 'El directo comienza en', 'Prepara tus regalos y saluda', 'countdown', 8, 40, 84, 26, 112),
    element('intro-note', '@tu_usuario', '', 'text', 8, 74, 84, 8, 26),
  ],
};

const introMinimal = {
  name: 'Starting Soon minimalista',
  description: 'Fondo claro y contador limpio para un directo tranquilo.',
  theme: 'minimal',
  background: '#f4f1ea',
  elements: [
    element('intro-title', 'Empezamos pronto', '', 'text', 8, 28, 84, 10, 38),
    element('intro-countdown', 'El directo comienza en', '', 'countdown', 8, 42, 84, 22, 104),
    element('intro-note', 'Gracias por acompañarme', '', 'text', 8, 72, 84, 8, 24),
  ],
};

const introGaming = {
  name: 'Starting Soon gaming',
  description: 'Estilo windows con bienvenida, contador y comunidad.',
  theme: 'xp',
  background: '#14223d',
  elements: [
    element('intro-title', 'GAMING LIVE', '', 'text', 8, 22, 84, 10, 42),
    element('intro-countdown', 'La partida comienza en', 'Preparando el setup', 'countdown', 8, 38, 84, 26, 104),
    element('intro-note', '@tu_usuario · ¡Sígueme!', '', 'text', 8, 74, 84, 8, 26),
  ],
};

const outroThanks = {
  name: 'Gracias por acompañarnos',
  description: 'Despedida sobria con título grande y una línea de cierre.',
  theme: 'dark',
  background: '#0b1020',
  elements: [
    element('outro-title', '¡Gracias por acompañarnos!', '', 'text', 8, 30, 84, 14, 48),
    element('outro-note', 'Nos vemos en el próximo directo', '', 'text', 8, 50, 84, 10, 30),
    element('outro-social', '@tu_usuario', '', 'text', 8, 66, 84, 8, 24),
  ],
};

const outroNeon = {
  name: 'Nos vemos pronto',
  description: 'Despedida con el tema Neón y un mensaje corto.',
  theme: 'neon',
  background: '#120a1f',
  elements: [
    element('outro-title', 'NOS VEMOS PRONTO', '', 'text', 8, 32, 84, 14, 58),
    element('outro-note', 'Gracias por acompañarme en este directo', '', 'text', 8, 52, 84, 10, 28),
    element('outro-social', '@tu_usuario', '', 'text', 8, 68, 84, 8, 24),
  ],
};

const outroCredits = {
  name: 'Créditos',
  description: 'Cierre minimalista con espacio para agradecimientos.',
  theme: 'minimal',
  background: '#f4f1ea',
  elements: [
    element('outro-title', 'Gracias por ver', '', 'text', 8, 26, 84, 12, 46),
    element('outro-note', 'Dirección y producción: tu nombre', '', 'text', 8, 46, 84, 9, 24),
    element('outro-social', 'Música: artista · Herramientas: Bambalinas', '', 'text', 8, 60, 84, 9, 20),
  ],
};

const brbClassic = {
  name: 'BRB clásico',
  description: 'Pantalla oscura con un mensaje grande de pausa y una nota breve.',
  theme: 'dark',
  background: '#0b1020',
  elements: [
    element('brb-title', 'Vuelvo enseguida', '', 'text', 8, 34, 84, 16, 64),
    element('brb-note', 'Be right back · El directo continúa', '', 'text', 8, 52, 84, 8, 26),
  ],
};

const brbMinimal = {
  name: 'BRB minimalista',
  description: 'Fondo claro y un mensaje limpio para una pausa corta.',
  theme: 'minimal',
  background: '#f4f1ea',
  elements: [
    element('brb-title', 'En pausa', '', 'text', 8, 36, 84, 14, 58),
    element('brb-note', 'Vuelvo en un momento', '', 'text', 8, 53, 84, 8, 24),
  ],
};

export const bookendTemplates = {
  intro: { classic: introClassic, neon: introNeon, minimal: introMinimal, gaming: introGaming },
  outro: { thanks: outroThanks, neon: outroNeon, credits: outroCredits },
  brb: { classic: brbClassic, minimal: brbMinimal },
};

export function createBookendLayout(kind, template = 'classic', theme = 'dark') {
  const templates = bookendTemplates[kind] ?? bookendTemplates.intro;
  const selected = templates[template] ?? Object.values(templates)[0];
  return {
    theme: selected.theme ?? theme,
    format: 'portrait',
    background: selected.background ?? '#0b1020',
    transparent: false,
    backgroundMode: 'color',
    elements: selected.elements.map(item => ({ ...item })),
    ...(selected.customThemes ? { customThemes: selected.customThemes.map(item => ({ ...item })) } : {}),
  };
}

export function defaultIntroOutro() {
  const intro = createBookendLayout('intro', 'classic', 'dark');
  const outro = createBookendLayout('outro', 'thanks', 'dark');
  const brb = createBookendLayout('brb', 'classic', 'dark');
  return {
    mode: 'hidden',
    intro: {
      document: intro,
      compositions: [],
      activeId: null,
      settings: {
        audio: { url: '', name: '', volume: 80, loop: true, playAt: 'start' },
        welcomeAudio: { url: '', name: '', volume: 80, loop: false },
        countdown: { durationMs: 10 * 60 * 1000, welcomeMs: 0, welcomeEnabled: false },
      },
      runtime: { status: 'idle', endsAt: 0, remainingMs: 10 * 60 * 1000 },
      revision: Date.now(),
    },
    outro: {
      document: outro,
      compositions: [],
      activeId: null,
      settings: { audio: { url: '', name: '', volume: 80, loop: true, playAt: 'start' } },
      revision: Date.now(),
    },
    brb: {
      document: brb,
      compositions: [],
      activeId: null,
      settings: { hotkey: 'Ctrl+Shift+B' },
      revision: Date.now(),
    },
  };
}

export function activeLayout(scene) {
  return scene?.compositions?.find(item => item.id === scene.activeId)?.document ?? scene?.document ?? null;
}

export function validateIntroOutroDocument(document) {
  return validateLayout(document);
}

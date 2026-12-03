import { validateLayout } from './layout.js';

export const introOutroKinds = ['intro', 'outro'];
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
  return { durationMs, welcomeMs };
}

export function welcomeRemainingFor(scene, now = Date.now()) {
  const runtime = scene?.runtime;
  const welcomeMs = Number(scene?.settings?.countdown?.welcomeMs) || 0;
  if (!runtime || !runtime.endsAt || welcomeMs <= 0) return 0;
  const finished = runtime.status === 'done' || (runtime.status === 'running' && Number(runtime.endsAt) <= now);
  if (!finished) return 0;
  return Math.max(0, Number(runtime.endsAt) + welcomeMs - now);
}

export function validateIntroOutroSettings(kind, settings = {}) {
  if (!introOutroKinds.includes(kind)) throw new Error('Escena de entrada o salida inválida.');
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
    element('outro-social', 'Música: artista · Herramientas: Stream Buddy', '', 'text', 8, 60, 84, 9, 20),
  ],
};

const xpFlagImage = 'data:image/png;base64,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';

const xpIntroCSS = `:host {
  --accent: #3b7bd8;
  --text: #ffffff;
  --title-background: transparent;
  background: #000;
}
.overlay-root { background: #000; }
[data-element-id^="xp-"] { border: 0 !important; background: transparent !important; box-shadow: none !important; }
[data-element-id^="xp-"] .layout-title { display: none; }
[data-element-id^="xp-"] .layout-content {
  padding: 0;
  background: transparent;
  line-height: 1;
  display: flex;
  align-items: center;
  overflow: hidden;
}
[data-element-id="xp-flag"] .layout-fill {
  width: 100%;
  height: 100%;
  background-image: url("${xpFlagImage}");
  background-size: contain;
  background-position: center;
  background-repeat: no-repeat;
}
[data-element-id="xp-microsoft"] .layout-content {
  justify-content: flex-start;
  font-family: Tahoma, "Segoe UI", sans-serif;
  color: #fff;
  letter-spacing: .3px;
}
[data-element-id="xp-windows"] .layout-content {
  justify-content: flex-end;
  font-family: "Trebuchet MS", Tahoma, sans-serif;
  color: #fff;
  font-weight: 400;
}
[data-element-id="xp-xp"] .layout-content {
  justify-content: flex-start;
  font-family: "Trebuchet MS", Tahoma, sans-serif;
  color: #ff6a00;
  font-weight: 700;
  font-style: italic;
}
[data-element-id="xp-r"] .layout-content {
  justify-content: flex-start;
  align-items: flex-start;
  font-family: Tahoma, "Segoe UI", sans-serif;
  color: #fff;
}
[data-element-id="xp-welcome-bg"] .layout-fill {
  width: 100%;
  height: 100%;
  background:
    linear-gradient(180deg, #0a2f6f 0 6%, #e8b64a 6% 6.4%, transparent 6.4%),
    linear-gradient(0deg, #0a2f6f 0 7%, #e8b64a 7% 7.4%, transparent 7.4%),
    radial-gradient(ellipse at 28% 18%, #c3ddf5 0%, #7aa9dc 28%, #4a7fc4 52%, #2b5da5 76%, #173f7d 100%);
}
[data-element-id="xp-welcome-text"] .layout-content {
  justify-content: center;
  font-family: "Trebuchet MS", Tahoma, sans-serif;
  font-style: italic;
  font-weight: 700;
  color: #fff;
  text-shadow: 4px 4px 0 #1e4d8f, 0 0 24px #d7ecff99;
}
[data-element-id="xp-loading-bar"] .layout-countdown-bar {
  position: relative;
  width: 100%;
  height: 46%;
  margin: auto 0;
  padding: 6px;
  border: 3px solid #d8d8d8;
  border-radius: 16px;
  background: #050505;
  box-shadow: inset 0 0 0 2px #6a6a6a, 0 2px 8px #0008;
  overflow: hidden;
}
[data-element-id="xp-loading-bar"] .layout-countdown-bar-fill {
  height: 100%;
  border-radius: 9px;
  background: repeating-linear-gradient(90deg, #2f6fd0 0 18%, #7fb2ff 18% 22%, #2f6fd0 22% 48%, #7fb2ff 48% 52%, #2f6fd0 52% 78%, #7fb2ff 78% 82%, #2f6fd0 82% 100%);
  box-shadow: inset 0 0 6px #bfe0ff88;
  transition: width .25s linear;
}`;

const xpIntroTheme = { id: 'custom-xp-intro', name: 'Windows XP Intro', css: xpIntroCSS };

export function upgradeXpFlagTheme(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.customThemes)) return input;
  let changed = false;
  const customThemes = input.customThemes.map(theme => {
    if (theme?.id !== 'custom-xp-intro' || typeof theme.css !== 'string' || !theme.css.includes('xp-flag')) return theme;
    const css = theme.css.replace(/(\[data-element-id="xp-flag"\] \.layout-fill\s*\{[^{}]*?background-image:\s*url\(")[^"]*(")/, (_, start, end) => start + xpFlagImage + end);
    if (css === theme.css) return theme;
    changed = true;
    return { ...theme, css };
  });
  return changed ? { ...input, customThemes } : input;
}

const introXP = {
  name: 'Windows XP',
  description: 'Inicio de Windows XP con barra de carga y pantalla de bienvenida.',
  theme: 'custom-xp-intro',
  background: '#000000',
  customThemes: [xpIntroTheme],
  elements: [
    element('xp-flag', 'Bandera de Windows', '', 'fill', 24, 12, 52, 26, 20, { preset: 'xp-flag', phase: 'countdown' }),
    element('xp-microsoft', 'Microsoft', 'Microsoft®', 'text', 22, 45, 35, 5, 22, { phase: 'countdown' }),
    element('xp-windows', 'Windows', 'Windows', 'text', 18, 50, 54, 12, 132, { phase: 'countdown' }),
    element('xp-xp', 'XP', 'XP', 'text', 74, 50, 16, 12, 132, { phase: 'countdown' }),
    element('xp-loading-bar', 'Barra de carga', '', 'countdown', 28, 77.5, 44, 5, 20, { variant: 'bar', phase: 'countdown' }),
    element('xp-welcome-bg', 'Fondo de bienvenida', '', 'fill', 0, 0, 100, 100, 20, { preset: 'xp-welcome', phase: 'welcome' }),
    element('xp-welcome-text', 'Bienvenida', 'welcome', 'text', 20, 44, 60, 12, 120, { phase: 'welcome' }),
  ],
};

const outroXP = {
  name: 'Windows XP',
  description: 'Pantalla azul de Windows XP con el mensaje «Apagando directo».',
  theme: 'custom-xp-intro',
  background: '#000000',
  customThemes: [xpIntroTheme],
  elements: [
    element('xp-welcome-bg', 'Fondo de apagado', '', 'fill', 0, 0, 100, 100, 20, { preset: 'xp-welcome' }),
    element('xp-welcome-text', 'Apagando directo', 'Apagando directo', 'text', 10, 42, 80, 16, 86),
  ],
};

export const bookendTemplates = {
  intro: { classic: introClassic, neon: introNeon, minimal: introMinimal, gaming: introGaming, xp: introXP },
  outro: { thanks: outroThanks, neon: outroNeon, credits: outroCredits, xp: outroXP },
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
  return {
    mode: 'hidden',
    intro: {
      document: intro,
      compositions: [],
      activeId: null,
      settings: {
        audio: { url: '', name: '', volume: 80, loop: true, playAt: 'start' },
        welcomeAudio: { url: '', name: '', volume: 80, loop: false },
        countdown: { durationMs: 10 * 60 * 1000, welcomeMs: 0 },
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
  };
}

export function activeLayout(scene) {
  return scene?.compositions?.find(item => item.id === scene.activeId)?.document ?? scene?.document ?? null;
}

export function validateIntroOutroDocument(document) {
  return validateLayout(document);
}

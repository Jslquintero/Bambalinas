import { validateLayout } from './layout.js';

export const introOutroKinds = ['intro', 'outro'];
export const maxIntroOutroCompositions = 20;
export const maxIntroOutroDurationMs = 24 * 60 * 60 * 1000;
export const minIntroOutroDurationMs = 1000;

const audioPattern = /^\/notification-assets\/[a-f0-9]{64}\.(mp3|wav|ogg)$/;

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
    ? { audio, countdown: validateCountdownSettings(settings?.countdown) }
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
  background-image: url("data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAyMDAgMTcwJz48ZyB0cmFuc2Zvcm09J3JvdGF0ZSgtNiAxMDAgODUpJz48cGF0aCBmaWxsPScjZjY1MzE0JyBkPSdNOCA0MCBDMzAgMjUgNjUgMjIgOTIgMzAgTDk0IDgyIEM2NSA3NSAzMiA3OCA4IDkyIFonLz48cGF0aCBmaWxsPScjN2NiYjAwJyBkPSdNMTA4IDMwIEMxMzUgMjIgMTcwIDI1IDE5MiA0MCBMMTkyIDkyIEMxNjggNzggMTM1IDc1IDEwNiA4MiBaJy8+PHBhdGggZmlsbD0nIzAwYTFmMScgZD0nTTggMTAwIEMzMiA4NiA2NSA4OSA5NCA5NiBMOTIgMTQ4IEM2NSAxNDAgMzAgMTQzIDggMTU4IFonLz48cGF0aCBmaWxsPScjZmZiYjAwJyBkPSdNMTA2IDk2IEMxMzUgODkgMTY4IDg2IDE5MiAxMDAgTDE5MiAxNTggQzE3MCAxNDMgMTM1IDE0MCAxMDYgMTQ4IFonLz48L2c+PC9zdmc+");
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

export const bookendTemplates = {
  intro: { classic: introClassic, neon: introNeon, minimal: introMinimal, gaming: introGaming, xp: introXP },
  outro: { thanks: outroThanks, neon: outroNeon, credits: outroCredits },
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

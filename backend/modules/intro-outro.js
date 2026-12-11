import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { validateLayout } from '../../shared/layout.js';
import { introOutroOutputPath } from '../../shared/intro-outro-url.js';
import {
  activeLayout,
  defaultIntroOutro,
  introOutroKinds,
  maxIntroOutroCompositions,
  validateIntroOutroSettings,
} from '../../shared/intro-outro.js';
import { createGlobalHotkey } from './global-hotkey.js';

const runtimeStatuses = ['idle', 'running', 'paused', 'done'];
const modes = ['hidden', 'intro', 'outro'];

export function createIntroOutroModule({ dataDir, changed, log, hotkey = createGlobalHotkey() }) {
  const file = path.join(dataDir, 'intro-outro.json');
  const defaults = defaultIntroOutro();
  let saved = defaults;
  let revision = Date.now();
  let error = '';
  let brbVisible = false;
  let hotkeyEnabled = false;
  let registeredChord = '';
  let lastHotkeyPress = 0;

  const nameOf = value => {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > 80) {
      throw new Error('Escribe un nombre de hasta 80 caracteres');
    }
    return value.trim();
  };

  const normalizeRuntime = (runtime, durationMs, now = Date.now()) => {
    const status = runtimeStatuses.includes(runtime?.status) ? runtime.status : 'idle';
    let endsAt = Number(runtime?.endsAt) || 0;
    let remainingMs = Number.isFinite(runtime?.remainingMs) ? Math.max(0, runtime.remainingMs) : durationMs;
    if (status === 'running') {
      if (!endsAt || endsAt <= now) {
        return { status: 'done', endsAt, remainingMs: 0 };
      }
      remainingMs = Math.max(0, endsAt - now);
    } else if (status === 'idle') {
      remainingMs = remainingMs || durationMs;
    }
    return { status, endsAt: status === 'running' || status === 'done' ? endsAt : 0, remainingMs };
  };

  const normalizeScene = (kind, scene, now = Date.now()) => {
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) throw new Error('Escena inválida');
    const document = validateLayout(scene.document);
    const sceneRevision = Number.isFinite(scene.revision) ? scene.revision : now;
    const ids = new Set();
    const compositions = (Array.isArray(scene.compositions) ? scene.compositions : []).slice(0, maxIntroOutroCompositions).map(item => {
      if (!item || typeof item.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(item.id) || ids.has(item.id)) {
        throw new Error('Identificador de escena inválido');
      }
      ids.add(item.id);
      return {
        id: item.id,
        name: nameOf(item.name),
        document: validateLayout(item.document),
        revision: Number.isFinite(item.revision) ? item.revision : sceneRevision,
      };
    });
    const activeId = compositions.some(item => item.id === scene.activeId) ? scene.activeId : null;
    const settings = validateIntroOutroSettings(kind, scene.settings);
    const result = { document, compositions, activeId, settings, revision: sceneRevision };
    if (kind === 'intro') result.runtime = normalizeRuntime(scene.runtime, settings.countdown.durationMs, now);
    return result;
  };

  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const now = Date.now();
    saved = {
      mode: modes.includes(raw?.mode) ? raw.mode : 'hidden',
      intro: normalizeScene('intro', raw?.intro, now),
      outro: normalizeScene('outro', raw?.outro, now),
      brb: raw?.brb ? normalizeScene('brb', raw.brb, now) : { ...defaults.brb, revision: now },
    };
    revision = Math.max(saved.intro.revision, saved.outro.revision, saved.brb.revision, now);
  } catch (cause) {
    if (cause.code !== 'ENOENT') error = 'No se pudo cargar intro-outro.json: ' + cause.message;
  }

  const persist = next => {
    const json = JSON.stringify(next, null, 2);
    if (Buffer.byteLength(json) > 50000000) throw new Error('La biblioteca supera 50 MB. Reduce las imágenes de tus escenas.');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file + '.tmp', json, 'utf8');
    fs.renameSync(file + '.tmp', file);
    saved = next;
    revision = Math.max(Date.now(), revision + 1);
    error = '';
    changed();
  };

  // El estado visible de BRB es de sesión: cambia la revisión para que la
  // salida lo reciba sin reescribir el archivo (puede contener imágenes grandes).
  const touch = () => {
    revision = Math.max(Date.now(), revision + 1);
    changed();
  };

  const setVisible = visible => {
    if (brbVisible === visible) return;
    brbVisible = visible;
    touch();
  };

  const applyHotkey = () => {
    if (!hotkeyEnabled) return;
    const chord = saved.brb.settings.hotkey;
    const status = hotkey.state().status;
    if (registeredChord === chord && (status === 'active' || status === 'starting')) return;
    registeredChord = chord;
    hotkey.start(chord, {
      onPress: () => {
        const now = Date.now();
        if (now - lastHotkeyPress < 400) return;
        lastHotkeyPress = now;
        setVisible(!brbVisible);
      },
      onStatus: () => changed(),
    });
  };

  const snapshotScene = (kind, scene, now = Date.now()) => {
    if (kind !== 'intro') return scene;
    return { ...scene, runtime: normalizeRuntime(scene.runtime, scene.settings.countdown.durationMs, now) };
  };

  const snapshot = () => {
    const now = Date.now();
    const hotkeyState = hotkey.state();
    return {
      available: true,
      running: true,
      url: introOutroOutputPath,
      error,
      revision,
      mode: saved.mode,
      intro: snapshotScene('intro', saved.intro, now),
      outro: saved.outro,
      brb: {
        ...saved.brb,
        visible: brbVisible,
        hotkeyStatus: hotkeyState.status,
        hotkeyError: hotkeyState.error,
      },
    };
  };

  const sceneOf = kind => {
    if (!introOutroKinds.includes(kind)) throw new Error('Escena de Intro, Outro o BRB inválida.');
    return saved[kind];
  };

  return {
    state: snapshot,
    output() {
      const state = snapshot();
      return {
        revision: state.revision,
        mode: state.mode,
        intro: {
          document: activeLayout(state.intro),
          settings: state.intro.settings,
          runtime: state.intro.runtime,
        },
        outro: {
          document: activeLayout(state.outro),
          settings: state.outro.settings,
        },
        brb: {
          document: activeLayout(state.brb),
          visible: state.brb.visible,
        },
      };
    },
    saveDocument(input) {
      const scene = sceneOf(input.kind);
      const next = { ...scene, document: validateLayout(input.document), revision: Math.max(Date.now(), scene.revision + 1) };
      persist({ ...saved, [input.kind]: next });
      return { layoutRevision: next.revision };
    },
    saveComposition(input) {
      const scene = sceneOf(input.kind);
      const item = scene.compositions.find(entry => entry.id === input.id);
      if (!item) throw new Error('Escena no encontrada');
      const next = { ...item, document: validateLayout(input.document), revision: Math.max(Date.now(), item.revision + 1) };
      persist({
        ...saved,
        [input.kind]: { ...scene, compositions: scene.compositions.map(entry => entry.id === next.id ? next : entry) },
      });
      return { layoutRevision: next.revision };
    },
    create(input) {
      const scene = sceneOf(input.kind);
      if (scene.compositions.length >= maxIntroOutroCompositions) throw new Error('Puedes guardar hasta 20 escenas.');
      const item = {
        id: randomUUID(),
        name: nameOf(input.name),
        document: validateLayout(input.document),
        revision: Date.now(),
      };
      persist({ ...saved, [input.kind]: { ...scene, compositions: [...scene.compositions, item] } });
      return { compositionId: item.id };
    },
    rename(input) {
      const scene = sceneOf(input.kind);
      if (!scene.compositions.some(item => item.id === input.id)) throw new Error('Escena no encontrada');
      const name = nameOf(input.name);
      persist({
        ...saved,
        [input.kind]: { ...scene, compositions: scene.compositions.map(item => item.id === input.id ? { ...item, name } : item) },
      });
      return {};
    },
    deleteComposition(input) {
      const scene = sceneOf(input.kind);
      const next = scene.compositions.filter(item => item.id !== input.id);
      if (next.length === scene.compositions.length) throw new Error('Escena no encontrada');
      persist({
        ...saved,
        [input.kind]: {
          ...scene,
          compositions: next,
          activeId: scene.activeId === input.id ? null : scene.activeId,
        },
      });
    },
    activate(input) {
      const scene = sceneOf(input.kind);
      const activeId = input.id ?? null;
      if (activeId !== null && !scene.compositions.some(item => item.id === activeId)) throw new Error('Escena no encontrada');
      persist({ ...saved, [input.kind]: { ...scene, activeId } });
      return {};
    },
    saveSettings(input) {
      const scene = sceneOf(input.kind);
      const settings = validateIntroOutroSettings(input.kind, input.settings);
      const next = { ...scene, settings, revision: Math.max(Date.now(), scene.revision + 1) };
      if (input.kind === 'intro') {
        const durationChanged = settings.countdown.durationMs !== scene.settings.countdown.durationMs;
        if (scene.runtime.status === 'running' || !durationChanged) {
          next.runtime = scene.runtime;
        } else {
          next.runtime = {
            status: scene.runtime.status === 'done' ? 'idle' : scene.runtime.status,
            endsAt: 0,
            remainingMs: settings.countdown.durationMs,
          };
        }
      }
      persist({ ...saved, [input.kind]: next });
      if (input.kind === 'brb') applyHotkey();
      return { introOutroRevision: revision };
    },
    countdown(input) {
      if (!['start', 'pause', 'reset'].includes(input.action)) throw new Error('Acción de cuenta regresiva inválida.');
      const scene = saved.intro;
      const now = Date.now();
      let runtime = scene.runtime;
      let mode = saved.mode;
      if (input.action === 'start') {
        const remaining = runtime.status === 'paused' && runtime.remainingMs > 0 ? runtime.remainingMs : scene.settings.countdown.durationMs;
        runtime = { status: 'running', endsAt: now + remaining, remainingMs: remaining };
        mode = 'intro';
        brbVisible = false;
      } else if (input.action === 'pause') {
        runtime = runtime.status === 'running'
          ? { status: 'paused', endsAt: 0, remainingMs: Math.max(0, runtime.endsAt - now) }
          : runtime;
      } else {
        runtime = { status: 'idle', endsAt: 0, remainingMs: scene.settings.countdown.durationMs };
        mode = 'hidden';
        brbVisible = false;
      }
      persist({ ...saved, mode, intro: { ...scene, runtime } });
      return {};
    },
    setMode(input) {
      if (!modes.includes(input.mode)) throw new Error('Modo de salida inválido.');
      let intro = saved.intro;
      if (input.mode === 'outro' && intro.runtime.status === 'running') {
        const remaining = Math.max(0, Number(intro.runtime.endsAt) - Date.now());
        intro = {
          ...intro,
          runtime: remaining > 0
            ? { status: 'paused', endsAt: 0, remainingMs: remaining }
            : { status: 'done', endsAt: 0, remainingMs: 0 },
        };
      }
      brbVisible = false;
      persist({ ...saved, mode: input.mode, intro });
      return {};
    },
    setBrbVisible(input) {
      if (typeof input?.visible !== 'boolean') throw new Error('Estado de la pantalla BRB inválido.');
      setVisible(input.visible);
      return { visible: brbVisible };
    },
    enableHotkey() {
      hotkeyEnabled = true;
      applyHotkey();
      return hotkey.state();
    },
    health: async () => {},
    start: async () => { hotkeyEnabled = true; applyHotkey(); changed(); },
    close: () => { hotkey.stop(); },
  };
}

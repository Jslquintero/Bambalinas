import fs from 'node:fs';
import path from 'node:path';
import { createGlobalHotkey } from '../../backend/modules/global-hotkey.js';
import { censorOutputPath, defaultCensor, validateCensor } from './config.js';
import { censorAssets } from './assets.js';

export function createCensorModule({ dataDir, changed, log, hotkey = createGlobalHotkey() } = {}) {
  const file = path.join(dataDir, 'censor.json');
  const assets = censorAssets(dataDir);
  let config = structuredClone(defaultCensor);
  let revision = Date.now();
  let error = '';
  let active = false;
  let hotkeyEnabled = false;
  let registeredChord = '';
  let lastHotkeyPress = 0;

  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    config = validateCensor(raw);
  } catch (cause) {
    if (cause.code !== 'ENOENT') error = 'No se pudo cargar Censura rápida: ' + cause.message;
  }

  const persist = next => {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(file + '.tmp', file);
    config = next;
    revision = Math.max(Date.now(), revision + 1);
    error = '';
    changed?.();
  };

  const touch = () => {
    revision = Math.max(Date.now(), revision + 1);
    changed?.();
  };

  const setActive = next => {
    if (active === next) return;
    active = next;
    touch();
  };

  const applyHotkey = () => {
    if (!hotkeyEnabled) return;
    const chord = config.hotkey;
    const status = hotkey.state().status;
    if (registeredChord === chord && (status === 'active' || status === 'starting')) return;
    registeredChord = chord;
    hotkey.start(chord, {
      onPress: () => {
        const now = Date.now();
        if (now - lastHotkeyPress < 400) return;
        lastHotkeyPress = now;
        setActive(!active);
      },
      onStatus: () => changed?.(),
    });
  };

  const snapshot = () => {
    const hotkeyState = hotkey.state();
    return {
      available: true,
      running: true,
      url: censorOutputPath,
      error,
      revision,
      config,
      active,
      hotkeyStatus: hotkeyState.status,
      hotkeyError: hotkeyState.error,
    };
  };

  return {
    assets,
    state: snapshot,
    output() {
      const state = snapshot();
      return { revision: state.revision, active: state.active, config: state.config };
    },
    save(input) {
      const next = validateCensor(input);
      try {
        persist(next);
      } catch (cause) {
        error = 'No se pudo guardar Censura rápida: ' + cause.message;
        log?.(error);
        throw new Error(error);
      }
      applyHotkey();
      changed?.();
      return { censorRevision: revision };
    },
    setActive(input) {
      if (typeof input?.active !== 'boolean') throw new Error('Estado de censura inválido.');
      setActive(input.active);
      return { active };
    },
    enableHotkey() {
      hotkeyEnabled = true;
      applyHotkey();
      changed?.();
      return hotkey.state();
    },
    health: async () => {},
    start: async () => {
      hotkeyEnabled = true;
      applyHotkey();
      changed?.();
    },
    close: () => { hotkey.stop(); },
  };
}

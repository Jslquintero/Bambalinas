import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { keyCodes } from '../../shared/scene-keys.js';

const scriptPath = fileURLToPath(new URL('./brb-hotkey.ps1', import.meta.url));

// Los procesos hijos se cierran al salir Node. Se registra un único listener
// para no acumular uno por cada perfil o módulo creado.
const runningChildren = new Set();
let exitHook = false;
function track(child) {
  runningChildren.add(child);
  if (exitHook) return;
  exitHook = true;
  process.once('exit', () => {
    for (const item of runningChildren) {
      try { item.kill(); } catch { /* el proceso ya terminó */ }
    }
    runningChildren.clear();
  });
}

// Escucha un atajo global de Windows con RegisterHotKey. El proceso PowerShell
// se mantiene vivo mientras la escena BRB esté habilitada y avisa por stdout.
export function createGlobalHotkey({ platform = process.platform, script = scriptPath, spawnProcess = spawn } = {}) {
  let child = null;
  let status = 'disabled';
  let error = '';
  let onPress = null;
  let onStatus = null;
  let buffer = '';

  const state = () => ({ status, error });
  const notify = () => {
    try { onStatus?.(); } catch { /* el aviso de estado no debe tumbar el listón */ }
  };
  const settle = (nextStatus, message = '') => {
    if (status === nextStatus && error === message) return;
    status = nextStatus;
    error = message;
    notify();
  };

  const stop = () => {
    const running = child;
    child = null;
    onPress = null;
    onStatus = null;
    buffer = '';
    if (running) {
      running.stdin?.destroy?.();
      runningChildren.delete(running);
      try { running.kill(); } catch { /* el proceso ya terminó */ }
    }
    if (status !== 'unsupported') {
      status = 'disabled';
      error = '';
    }
  };

  const start = (chord, handlers = {}) => {
    stop();
    onPress = typeof handlers.onPress === 'function' ? handlers.onPress : null;
    onStatus = typeof handlers.onStatus === 'function' ? handlers.onStatus : null;
    if (platform !== 'win32') {
      status = 'unsupported';
      error = 'Los atajos globales solo están disponibles en Windows.';
      return state();
    }
    let keys;
    try {
      keys = keyCodes(chord);
    } catch (cause) {
      status = 'error';
      error = cause?.message || 'El atajo no es válido.';
      return state();
    }
    status = 'starting';
    error = '';
    let running;
    try {
      running = spawnProcess('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, keys.join(',')], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (cause) {
      status = 'error';
      error = cause?.message || 'No se pudo iniciar el atajo global.';
      return state();
    }
    child = running;
    track(running);
    running.stdout?.setEncoding?.('utf8');
    running.stdout?.on('data', chunk => {
      if (child !== running) return;
      buffer += chunk;
      let index;
      while ((index = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, index).trim();
        buffer = buffer.slice(index + 1);
        if (line === 'ready') settle('active');
        else if (line === 'press') onPress?.();
      }
    });
    running.stderr?.setEncoding?.('utf8');
    running.stderr?.on('data', chunk => {
      if (child !== running) return;
      const text = String(chunk).trim().split(/\r?\n/).filter(Boolean)[0];
      if (text) settle('error', text);
    });
    running.on('error', cause => {
      if (child !== running) return;
      child = null;
      runningChildren.delete(running);
      settle('error', cause?.message || 'No se pudo iniciar el atajo global.');
    });
    running.on('exit', code => {
      if (child !== running) return;
      child = null;
      runningChildren.delete(running);
      if (status === 'starting' || status === 'active') {
        settle('error', code === 0
          ? 'El atajo global se detuvo. Vuelve a guardar el atajo para activarlo.'
          : 'No se pudo registrar el atajo global. Puede estar ocupado por otra aplicación.');
      }
    });
    return state();
  };

  // Si el proceso padre muere sin llamar a close(), el listener compartido de
  // arriba cierra el proceso hijo.

  return { start, stop, state, get running() { return Boolean(child); } };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { checkUpdate, installUpdate, isDesktopApp, onDesktopEvent } from '../lib/desktop';

const dismissedKey = 'stream-buddy.update.dismissed.v1';
const dismissedMs = 7 * 24 * 60 * 60 * 1000;
// Rust limita las comprobaciones automáticas a una cada 6 h. El intervalo del
// panel espera un poco más para no chocar con ese throttle.
const autoCheckMs = 6 * 60 * 60 * 1000 + 60 * 1000;

function readDismissed() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(dismissedKey) || 'null');
    return saved && typeof saved.version === 'string' ? saved : null;
  } catch {
    return null;
  }
}

function writeDismissed(value) {
  try {
    window.localStorage.setItem(dismissedKey, JSON.stringify(value));
  } catch {
    // La ventana de actualización sigue funcionando aunque no haya localStorage.
  }
}

export function useUpdateCheck() {
  const [update, setUpdate] = useState(null);
  const [phase, setPhase] = useState('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const dismissed = useRef(undefined);
  if (dismissed.current === undefined) dismissed.current = readDismissed();
  const busy = phase === 'downloading' || phase === 'installing';
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const installingRef = useRef(false);

  const show = useCallback((info, force = false) => {
    if (!info?.version || busyRef.current) return;
    const saved = dismissed.current;
    if (!force
      && saved
      && saved.version === info.version
      && Date.now() - (Number(saved.at) || 0) < dismissedMs) return;
    setUpdate(info);
    setPhase('available');
    setProgress(0);
    setError('');
  }, []);

  useEffect(() => {
    if (!isDesktopApp()) return;
    let stopped = false;
    const run = async (manual, retry) => {
      try {
        for (let attempt = 0; attempt < (retry ? 6 : 1) && !stopped; attempt += 1) {
          const status = await checkUpdate(attempt === 0 ? manual : false);
          if (stopped) return;
          if (status?.update) {
            show(status.update);
            return;
          }
          // `checked` es false si otra comprobación estaba en curso o si el
          // throttle la saltó. En el primer arranque esperamos un momento y
          // volvemos a leer el resultado, así el diálogo no se pierde.
          if (!status || status.checked || !retry) return;
          await new Promise(resolve => window.setTimeout(resolve, 2000));
        }
      } catch {
        // Las comprobaciones automáticas no interrumpen al usuario.
      }
    };
    const tick = () => {
      if (document.visibilityState !== 'hidden') void run(false, false);
    };
    // El primer chequeo es forzado para que el diálogo aparezca aunque otra
    // comprobación (por ejemplo, desde la bandeja) acabe de ejecutarse.
    void run(true, true);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    const timer = window.setInterval(tick, autoCheckMs);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [show]);

  useEffect(() => {
    if (!isDesktopApp()) return;
    const offAvailable = onDesktopEvent('update-available', info => show(info, true));
    const offProgress = onDesktopEvent('update-progress', detail => {
      const percent = Math.max(0, Math.min(100, Math.round(Number(detail?.percent) || 0)));
      setProgress(percent);
    });
    return () => {
      offAvailable();
      offProgress();
    };
  }, [show]);

  const install = useCallback(async () => {
    if (!update || busy || installingRef.current) return;
    installingRef.current = true;
    setPhase('downloading');
    setProgress(0);
    setError('');
    try {
      const installed = await installUpdate();
      if (!installed) {
        setPhase('error');
        setError('Ya no hay una actualización disponible.');
      } else {
        setPhase('installing');
      }
    } catch (reason) {
      setError(reason?.message || String(reason) || 'No se pudo actualizar Stream Buddy.');
      setPhase('error');
    } finally {
      installingRef.current = false;
    }
  }, [update, busy]);

  const dismiss = useCallback(() => {
    if (update?.version) {
      dismissed.current = { version: update.version, at: Date.now() };
      writeDismissed(dismissed.current);
    }
    setUpdate(null);
    setPhase('idle');
    setProgress(0);
    setError('');
  }, [update]);

  return { update, phase, progress, error, install, dismiss };
}

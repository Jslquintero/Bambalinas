import { useCallback, useEffect, useRef, useState } from 'react';

const outputPollMs = Number(globalThis.__BAMBALINAS_POLL_MS__) || 300;

export function useStudio(output) {
  const [state, setState] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [online, setOnline] = useState(false);
  const current = useRef(null);
  const timers = useRef(new Map());
  const sequence = useRef(0);

  const dismissToast = useCallback(id => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts(list => list.filter(toast => toast.id !== id));
  }, []);

  const notice = useCallback((message, options = {}) => {
    if (message === null || message === undefined || message === '') return;
    const type = options.type || 'success';
    const item = {
      id: ++sequence.current,
      type,
      message: String(message),
      key: options.key || null,
    };
    setToasts(list => {
      if (list.some(toast => toast.type === item.type && toast.message === item.message)) return list;
      const next = item.key ? list.filter(toast => toast.key !== item.key) : list;
      return [...next, item].slice(-5);
    });
    const sticky = options.sticky ?? type === 'error';
    if (!sticky) {
      const timer = setTimeout(() => {
        timers.current.delete(item.id);
        setToasts(list => list.filter(toast => toast.id !== item.id));
      }, options.duration ?? (type === 'success' ? 3600 : 5000));
      timers.current.set(item.id, timer);
    }
  }, []);

  useEffect(() => () => {
    timers.current.forEach(timer => clearTimeout(timer));
    timers.current.clear();
  }, []);

  useEffect(() => {
    const restart = window.__BAMBALINAS_DESKTOP__ ? 'Vuelve a abrir Bambalinas desde el menú Inicio.' : 'Abre Iniciar.cmd para volver a conectar el panel.';
    if (output) {
      // Las salidas consultan un endpoint ligero en vez de mantener un SSE abierto:
      // así no consumen las 6 conexiones por host del navegador (TikTok/OBS).
      let stopped = false, busy = false, offline = false, failures = 0, timer = null, inflight = null, etag = '', lastPayload = '';
      const design = output === 'riot' ? new URLSearchParams(window.location.search).get('design') || 'principal' : '';
      const url = '/api/output?tool=' + encodeURIComponent(output) + (design ? '&design=' + encodeURIComponent(design) : '');
      const tick = async () => {
        if (busy || stopped) return;
        busy = true;
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        inflight = controller;
        const timeout = controller ? setTimeout(() => controller.abort(), 4000) : null;
        try {
          const response = await fetch(url, { cache: 'no-store', signal: controller?.signal, headers: etag ? { 'If-None-Match': etag } : undefined });
          if (response.status !== 304) {
            if (!response.ok) throw new Error('No se pudo leer la salida.');
            const next = await response.json();
            if (!next || typeof next !== 'object' || !next.tools) throw new Error('Respuesta de salida inválida.');
            etag = response.headers?.get?.('ETag') || '';
            const payload = JSON.stringify(next);
            if (payload !== lastPayload) {
              lastPayload = payload;
              current.current = next;
              setState(next);
            }
          }
          setOnline(true);
          if (offline) notice('Conexión con el centro restablecida.', { type: 'success', key: 'connection' });
          offline = false;
          failures = 0;
        } catch {
          if (stopped) return;
          failures += 1;
          if (failures >= 2 && !offline) {
            offline = true;
            setOnline(false);
            notice(`Sin conexión con Bambalinas. ${restart}`, { type: 'error', key: 'connection', sticky: true });
          }
        } finally {
          clearTimeout(timeout);
          busy = false;
          if (!stopped) timer = setTimeout(tick, outputPollMs);
        }
      };
      const onVisible = () => {
        if (document.visibilityState === 'visible' && !stopped) {
          clearTimeout(timer);
          void tick();
        }
      };
      document.addEventListener('visibilitychange', onVisible);
      void tick();
      return () => {
        stopped = true;
        clearTimeout(timer);
        inflight?.abort();
        document.removeEventListener('visibilitychange', onVisible);
      };
    }
    // El panel de control mantiene su única conexión SSE.
    let disconnected = false;
    const stream = new EventSource('/api/events');
    stream.onmessage = event => {
      try {
        const next = JSON.parse(event.data);
        current.current = next;
        setState(next);
        setOnline(true);
        if (disconnected) notice('Conexión con el centro restablecida.', { type: 'success', key: 'connection' });
        disconnected = false;
      } catch {
        notice('No se pudo leer el estado del servidor.', { type: 'error' });
      }
    };
    stream.onerror = () => {
      disconnected = true;
      setOnline(false);
      notice(`Sin conexión con Bambalinas. ${restart}`, { type: 'error', key: 'connection', sticky: true });
    };
    return () => stream.close();
  }, [output, notice]);

  const token = state?.token;
  const api = useCallback(async (action, body = {}, options = {}) => {
    try {
      if (!current.current) throw new Error('Espera a que el centro termine de conectar.');
      if (current.current.token !== token) throw new Error('El perfil activo ha cambiado.');
      const response = await fetch('/api/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Studio': token },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo completar la acción.');
      // Acciones cuyo resultado necesita el panel (por ejemplo, la URL de OAuth).
      return ['connect','spotify/connect','twitch/connect','ads/refresh-scenes','viewer-counter/save','likes/export','likes/save','gifters/export','gifters/save','auction/export','auction/save','points/export','points/save','points/adjust','wheel/save','wheel/spin','wheel/clear','giveaway/save','giveaway/draw','giveaway/promote','giveaway/auto','giveaway/clear','giveaway/reset','quiz/save','quiz/upload','quiz/start','quiz/next','quiz/skip','quiz/stop','quiz/clear','quiz/reset','social/save','social/upload','banners/save','banners/upload','layout/create','layout/save-composition','layout/rename','layout/save','introOutro/save','introOutro/create','introOutro/save-composition','introOutro/rename','introOutro/activate','introOutro/save-settings','introOutro/countdown','introOutro/mode','introOutro/brb','censor/save','censor/upload','censor/active','notifications/upload','notifications/save','notifications/fonts/search','notifications/fonts/install','activity/save','chat/save'].includes(action)?result:true;
    } catch (error) {
      notice(error.message, { type: 'error' });
      if(options.throwOnError)throw error;
      return false;
    }
  }, [notice, token]);

  return { state, notice, toasts, dismissToast, online, api };
}

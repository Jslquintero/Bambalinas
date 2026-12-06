import { useCallback, useEffect, useRef, useState } from 'react';

// Guarda los ajustes de voz automáticamente, conservando los campos que no se
// editan en este estudio (como el usuario de TikTok o la plataforma del directo).
export function useSettingsAutosave(remote, api, online, { action = 'settings', preserve = [] } = {}) {
  const [settings, setValue] = useState(remote);
  const [dirty, setDirty] = useState(false), [saving, setSaving] = useState(false), [error, setError] = useState('');
  const current = useRef(remote), edited = useRef(false), version = useRef(0), inFlight = useRef(false);
  const latest = useRef(remote), lastRemote = useRef(JSON.stringify(remote)), connected = useRef(online), preserved = useRef(preserve);
  connected.current = online;
  preserved.current = preserve;
  useEffect(() => {
    latest.current = remote;
    const serialized = JSON.stringify(remote);
    if (serialized === lastRemote.current) return;
    lastRemote.current = serialized;
    if (edited.current || inFlight.current) return;
    current.current = remote;
    setValue(remote);
  }, [remote]);
  const commit = useCallback(next => {
    current.current = next;
    version.current++;
    edited.current = true;
    setValue(next);
    setDirty(true);
    setError('');
  }, []);
  const update = useCallback((key, value) => commit({ ...current.current, [key]: value }), [commit]);
  const replace = useCallback(value => commit({ ...(typeof value === 'function' ? value(current.current) : value) }), [commit]);
  const save = useCallback(async () => {
    if (!edited.current || inFlight.current || !connected.current) return false;
    const sentVersion = version.current;
    const payload = { ...current.current };
    for (const key of preserved.current) payload[key] = latest.current?.[key];
    inFlight.current = true;
    setSaving(true);
    setError('');
    try {
      const result = await api(action, payload, { throwOnError: true });
      if (!result) throw new Error('No se pudo guardar. Se reintentará al editar de nuevo.');
      if (version.current === sentVersion) {
        edited.current = false;
        setDirty(false);
        current.current = payload;
        setValue(payload);
      }
      return true;
    } catch (cause) {
      setError(cause?.message || 'No se pudo guardar la configuración.');
      return false;
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }, [action, api]);
  useEffect(() => {
    if (!dirty || saving || error || !online) return;
    const timer = setTimeout(() => void save(), 650);
    return () => clearTimeout(timer);
  }, [settings, dirty, saving, error, online, save]);
  useEffect(() => {
    const flush = () => { if (document.visibilityState === 'hidden' && edited.current) void save(); };
    document.addEventListener('visibilitychange', flush);
    return () => document.removeEventListener('visibilitychange', flush);
  }, [save]);
  return { settings, update, replace, dirty, saving, error, save };
}

import { useCallback, useEffect, useState } from 'react';
import { isDesktopApp } from '../lib/desktop';
import { planLaunchFor, releaseNotesFor } from '../lib/release-notes';

const seenKey = 'bambalinas.releaseNotes.seenVersion.v1';
const usagePrefixes = ['bambalinas.', 'live-studio.', 'studio.'];

function readSeenVersion() {
  try {
    return window.localStorage.getItem(seenKey);
  } catch {
    return null;
  }
}

function writeSeenVersion(version) {
  try {
    window.localStorage.setItem(seenKey, version);
  } catch {
    // La ventana de novedades sigue funcionando aunque no haya localStorage.
  }
}

function hasPriorUsage() {
  try {
    const storage = window.localStorage;
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key || key === seenKey) continue;
      if (usagePrefixes.some(prefix => key.startsWith(prefix))) return true;
    }
  } catch {
    // Sin acceso a localStorage se trata como instalación nueva.
  }
  return false;
}

function currentVersion() {
  return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '';
}

export function useReleaseNotes() {
  const [state, setState] = useState({ open: false, entries: [] });

  useEffect(() => {
    const version = currentVersion();
    if (!version) return;
    const plan = planLaunchFor(version, {
      seenVersion: readSeenVersion(),
      desktop: isDesktopApp(),
      priorUsage: hasPriorUsage(),
    });
    if (plan.markVersion) writeSeenVersion(plan.markVersion);
    if (plan.entries.length) setState({ open: true, entries: plan.entries });
  }, []);

  const show = useCallback(() => {
    const entry = releaseNotesFor(currentVersion());
    setState({ open: true, entries: entry ? [entry] : [] });
  }, []);

  const close = useCallback(() => {
    setState(current => ({ ...current, open: false }));
  }, []);

  return { open: state.open, entries: state.entries, show, close };
}

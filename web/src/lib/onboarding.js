const key = 'live-studio.onboarding.v1';
const toursKey = 'live-studio.onboarding.tours.v1';

export const emptyOnboarding = { dismissed: false, copied: false, added: false, completed: false };

export function readOnboarding() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) || '{}');
    return {
      dismissed: saved.dismissed === true,
      copied: saved.copied === true,
      added: saved.added === true,
      completed: saved.completed === true,
    };
  } catch {
    return { ...emptyOnboarding };
  }
}

export function writeOnboarding(value) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ ...emptyOnboarding, ...value }));
  } catch {
    // El panel sigue funcionando aunque el navegador no permita guardar preferencias.
  }
}

function readTourStore() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(toursKey) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

export function hasSeenModuleTour(module) {
  return typeof module === 'string' && module.length > 0 && readTourStore()[module] === true;
}

export function markModuleTourSeen(module) {
  if (typeof module !== 'string' || module.length === 0 || module.length > 80) return;
  try {
    const store = readTourStore();
    if (store[module] === true) return;
    store[module] = true;
    window.localStorage.setItem(toursKey, JSON.stringify(store));
  } catch {
    // El recorrido sigue funcionando en esta sesión aunque el navegador no permita guardar.
  }
}

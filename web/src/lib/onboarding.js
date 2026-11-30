const key = 'live-studio.onboarding.v1';
export const moduleGuideKey = 'live-studio.onboarding.modules.v2';

export const emptyOnboarding = { dismissed: false, copied: false, added: false, completed: false };
export const emptyModuleGuide = { dismissed: false, completed: false, steps: {} };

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

function readModuleStore() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(moduleGuideKey) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

function cleanSteps(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([id, done]) => typeof id === 'string' && id.length > 0 && id.length <= 80 && done === true));
}

function cleanModuleGuide(value) {
  return {
    dismissed: value?.dismissed === true,
    completed: value?.completed === true,
    steps: cleanSteps(value?.steps),
  };
}

export function readModuleGuide(module) {
  const saved = readModuleStore()[module];
  return { ...emptyModuleGuide, ...cleanModuleGuide(saved), steps: cleanSteps(saved?.steps) };
}

export function writeModuleGuide(module, value) {
  try {
    const store = readModuleStore();
    store[module] = cleanModuleGuide(value);
    window.localStorage.setItem(moduleGuideKey, JSON.stringify(store));
  } catch {
    // La guía sigue funcionando en esta sesión aunque el navegador no permita guardar.
  }
}

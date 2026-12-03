const normalize = value => String(value ?? '').trim().toLocaleLowerCase('es');
const principalName = 'Escena principal';

export function sceneNameTaken(compositions, name, ignoreId) {
  const target = normalize(name);
  if (!target) return false;
  if (target === normalize(principalName)) return true;
  return (compositions ?? []).some(item => item.id !== ignoreId && normalize(item.name) === target);
}

export function nextSceneName(compositions) {
  const names = new Set((compositions ?? []).map(item => normalize(item.name)));
  names.add(normalize(principalName));
  let index = 1;
  while (names.has(normalize(`Escena ${index}`))) index++;
  return `Escena ${index}`;
}

export function copiedSceneName(name, compositions) {
  const base = String(name ?? principalName).trim() || principalName;
  const names = new Set((compositions ?? []).map(item => normalize(item.name)));
  names.add(normalize(principalName));
  let suffix = ' (copia)', index = 2;
  while (names.has(normalize(base + suffix))) {
    suffix = ` (copia ${index})`;
    index++;
  }
  return base.slice(0, 80 - suffix.length) + suffix;
}

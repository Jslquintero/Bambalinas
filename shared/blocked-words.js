// Palabras y frases bloqueadas por defecto para el TTS y el texto en pantalla.
// La coincidencia exige palabra completa e ignora mayúsculas y tildes.
export const defaultBlocked = Object.freeze([
  // Insultos
  'idiota', 'imbécil', 'estúpido', 'estúpida', 'gilipollas', 'capullo',
  'cretino', 'cretina', 'tarado', 'tarada', 'subnormal', 'retrasado',
  'retrasada', 'mongólico', 'mongólica', 'pendejo', 'pendeja', 'pendejos',
  'pendejas', 'cabrón', 'cabrona', 'cabrones', 'culero', 'culera',
  'culiao', 'culiada', 'malparido', 'malparida', 'gonorrea', 'pinche',
  // Groserías
  'puta', 'puto', 'putas', 'putos', 'putita', 'putito', 'hijoputa',
  'hijueputa', 'hijo de puta', 'hija de puta', 'mierda', 'mierdas',
  'joder', 'jódete', 'jodido', 'jodida', 'coño', 'cojones', 'carajo',
  'verga', 'vergas', 'chinga', 'chingar', 'chingada', 'chingón',
  // Contenido sexual
  'pito', 'pitos', 'polla', 'pollas', 'pene', 'penes', 'vagina',
  'vaginas', 'culo', 'culos', 'teta', 'tetas', 'tetona',
  // Insultos discriminatorios
  'maricón', 'marica', 'maricones', 'sudaca', 'negrata',
  // Frases
  'vete a la mierda', 'que te jodan', 'a tomar por culo',
  // Inglés
  'fuck', 'fucking', 'fucked', 'shit', 'bitch', 'bitches', 'asshole',
  'bastard', 'cunt', 'dick', 'pussy', 'whore', 'slut', 'nigga', 'nigger',
  'faggot', 'retard',
]);

// Normaliza tildes y ñ para comparar palabras sin distinguir mayúsculas.
const normalize = value => String(value).toLowerCase().replace(/ñ/g, '\u0000').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Coincidencia de palabra o frase completa, sin distinguir mayúsculas ni tildes.
export function blockedWordsPattern(words) {
  const list = [...new Set((words || []).map(word => normalize(String(word).trim())).filter(Boolean))];
  if (!list.length) return null;
  const body = list.map(word => escapeRegExp(word).replace(/\s+/g, '\\s+')).join('|');
  return new RegExp(`(?<![\\p{L}\\p{N}\\u0000])(?:${body})(?![\\p{L}\\p{N}\\u0000])`, 'iu');
}

export function containsBlockedWords(text, words) {
  const pattern = blockedWordsPattern(words);
  return Boolean(pattern && pattern.test(normalize(text)));
}

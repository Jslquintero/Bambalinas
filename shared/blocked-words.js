// Palabras y frases que el TTS no lee por defecto.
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

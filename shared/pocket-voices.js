// Voices published by Kyutai for Pocket TTS Spanish that are licensed as CC0.
// Voices under CC BY or non-commercial datasets are intentionally not offered.
// `gender` is curated metadata used only to filter the voice picker.
const catalog = [
  ['lola', 'female'],
  ['bill_boerst', 'male'],
  ['caro_davy', 'female'],
  ['estelle', 'female'],
  ['giovanni', 'male'],
  ['javert', 'male'],
  ['marius', 'male'],
  ['peter_yearsley', 'male'],
  ['stuart_bell', 'male'],
];

export const pocketVoices = catalog.map(([id, gender]) => ({
  id,
  gender,
  name: id.split('_').map(word => word[0].toUpperCase() + word.slice(1)).join(' '),
}));

export const defaultPocketVoice = pocketVoices[0].id;

export const voiceGenderGroups = [
  { id: 'female', label: 'Femeninas' },
  { id: 'male', label: 'Masculinas' },
  { id: 'other', label: 'Otras voces' },
];

export function voiceGender(voice) {
  const value = String(voice?.gender ?? '').toLowerCase();
  return value === 'female' || value === 'male' ? value : 'other';
}

export function groupVoicesByGender(voices) {
  return voiceGenderGroups.map(group => ({
    ...group,
    voices: (voices || []).filter(voice => voiceGender(voice) === group.id),
  }));
}

const pocketVoiceIds = new Set(pocketVoices.map(voice => voice.id));

export function migratePocketVoice(id) {
  return pocketVoiceIds.has(id) ? id : defaultPocketVoice;
}

export function migrateVoiceEngine(engine) {
  return engine === 'Piper' ? 'PocketTTS' : engine;
}

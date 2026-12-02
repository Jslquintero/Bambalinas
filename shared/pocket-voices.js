// Voices published by Kyutai for Pocket TTS Spanish that are licensed as CC0.
// Voices under CC BY or non-commercial datasets are intentionally not offered.
export const pocketVoices = [
  'lola', 'bill_boerst', 'caro_davy', 'estelle', 'giovanni',
  'javert', 'marius', 'peter_yearsley', 'stuart_bell',
].map(id => ({
  id,
  name: id.split('_').map(word => word[0].toUpperCase() + word.slice(1)).join(' '),
}));

export const defaultPocketVoice = pocketVoices[0].id;

const pocketVoiceIds = new Set(pocketVoices.map(voice => voice.id));

export function migratePocketVoice(id) {
  return pocketVoiceIds.has(id) ? id : defaultPocketVoice;
}

export function migrateVoiceEngine(engine) {
  return engine === 'Piper' ? 'PocketTTS' : engine;
}

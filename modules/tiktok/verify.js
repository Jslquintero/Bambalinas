// Prueba de control de una cuenta de TikTok sin credenciales: la aplicación
// genera un código y solo el dueño de la sala puede publicarlo como comentario.
// Así el LIVE que se lee siempre pertenece a la cuenta que lo confirma.
export const VERIFY_TTL = 3 * 60 * 1000;

// Sin vocales ni caracteres que se confunden al copiarlos a mano (0/O, 1/I).
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function verificationCode(random = Math.random) {
  let code = 'SB-';
  for (let index = 0; index < 6; index++) {
    const value = Math.min(Math.max(Number(random()) || 0, 0), .999999);
    code += alphabet[Math.floor(value * alphabet.length)];
  }
  return code;
}

export function normalizeCode(value) {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function normalizeUniqueId(value) {
  return String(value ?? '').trim().replace(/^@/, '').toLowerCase();
}

// El comentario solo vale si lo escribió el dueño de la sala, si es posterior
// al inicio de la verificación y si contiene el código generado. Se acepta el
// nombre único o el id numérico del dueño porque el conector puede omitir uno.
export function isVerificationComment(comment, ownerUniqueId, code, startedAt = 0, ownerIdentifier = '') {
  const owner = normalizeUniqueId(ownerUniqueId);
  const author = normalizeUniqueId(comment?.uniqueId || comment?.user);
  const ownerId = String(ownerIdentifier ?? '').trim();
  const authorId = String(comment?.userId ?? '').trim();
  const fromOwner = Boolean(owner && author === owner) || Boolean(ownerId && authorId === ownerId);
  if (!fromOwner) return false;
  const expected = normalizeCode(code);
  if (expected.length < 6) return false;
  const createdAt = Number(comment?.createdAt) || 0;
  if (startedAt && createdAt && createdAt < startedAt) return false;
  return normalizeCode(comment?.text).includes(expected);
}

export function sameOwner(verification, ownerUniqueId) {
  const stored = normalizeUniqueId(verification?.uniqueId);
  const owner = normalizeUniqueId(ownerUniqueId);
  return Boolean(stored) && stored === owner;
}

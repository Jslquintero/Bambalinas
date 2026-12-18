// Utilidades compartidas para las novedades por versión. El contenido vive en
// release-notes.json y lo consumen el panel y los scripts de publicación.

export const releaseGroupLabels = Object.freeze({
  new: 'Novedades',
  improved: 'Mejoras',
  fixed: 'Correcciones',
});

const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function parseVersion(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  if (!stableVersion.test(normalized)) return null;
  return normalized.split('.').map(Number);
}

function compareParsed(left, right) {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

export function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) return 0;
  return compareParsed(a, b);
}

export function findReleaseNotes(releases, version) {
  if (!Array.isArray(releases)) return null;
  return releases.find(entry => entry?.version === version) ?? null;
}

export function notesSince(releases, previousVersion, currentVersion) {
  if (!Array.isArray(releases)) return [];
  const previous = parseVersion(previousVersion);
  const current = parseVersion(currentVersion);
  if (!previous || !current) return [];
  return releases
    .filter(entry => {
      const version = parseVersion(entry?.version);
      return version
        && compareParsed(version, previous) > 0
        && compareParsed(version, current) <= 0;
    })
    .sort((left, right) => compareParsed(parseVersion(right.version), parseVersion(left.version)));
}

/**
 * Decide qué novedades mostrar al arrancar la aplicación.
 *
 * - En la web no se abre solo.
 * - Si la versión vista coincide con la actual, no hace nada.
 * - En una instalación nueva (sin versión vista ni datos previos) solo guarda
 *   la versión actual.
 * - Si hay versión vista anterior o datos de una instalación existente, muestra
 *   las entradas publicadas desde la última versión vista.
 */
export function planReleaseNotesLaunch(releases, { currentVersion, seenVersion, desktop, priorUsage }) {
  const current = parseVersion(currentVersion);
  if (!desktop || !current) return { markVersion: currentVersion || '', entries: [] };
  if (seenVersion === currentVersion) return { markVersion: currentVersion, entries: [] };
  const seen = parseVersion(seenVersion) ? seenVersion.trim() : null;
  if (!seen && !priorUsage) return { markVersion: currentVersion, entries: [] };
  const entries = seen
    ? notesSince(releases, seen, currentVersion)
    : [findReleaseNotes(releases, currentVersion)].filter(Boolean);
  return { markVersion: currentVersion, entries };
}

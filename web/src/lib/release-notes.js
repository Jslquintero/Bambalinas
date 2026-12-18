import releases from '../../../shared/release-notes.json';
import {
  findReleaseNotes,
  notesSince,
  parseVersion,
  planReleaseNotesLaunch,
  releaseGroupLabels,
} from '../../../shared/release-notes.js';

export const releaseNotes = Array.isArray(releases) ? releases : [];

export function releaseNotesFor(version) {
  return findReleaseNotes(releaseNotes, version);
}

export function releaseNotesSince(previousVersion, currentVersion) {
  return notesSince(releaseNotes, previousVersion, currentVersion);
}

export function planLaunchFor(currentVersion, options) {
  return planReleaseNotesLaunch(releaseNotes, { ...options, currentVersion });
}

export function formatReleaseDate(value) {
  if (!value) return '';
  try {
    if (typeof value === 'string') {
      const [year, month, day] = value.split('-').map(Number);
      if (!year || !month || !day) return '';
      return new Intl.DateTimeFormat('es', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date(year, month - 1, day));
    }
    return new Intl.DateTimeFormat('es', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(Number(value) * 1000));
  } catch {
    return '';
  }
}

export { parseVersion, releaseGroupLabels };

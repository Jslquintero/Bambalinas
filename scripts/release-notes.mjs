import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { findReleaseNotes, parseVersion, releaseGroupLabels } from '../shared/release-notes.js';

const notesPath = fileURLToPath(new URL('../shared/release-notes.json', import.meta.url));
const [command, version] = process.argv.slice(2);

function fail(message) {
  console.error(message);
  process.exit(1);
}

function validateEntry(entry) {
  if (!parseVersion(entry.version)) {
    fail(`Versión inválida en shared/release-notes.json: ${entry.version}`);
  }
  if (entry.date && !/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) {
    fail(`Fecha inválida para ${entry.version}: ${entry.date}`);
  }
  if (!Array.isArray(entry.groups) || entry.groups.length === 0) {
    fail(`La versión ${entry.version} no tiene secciones de novedades.`);
  }
  for (const group of entry.groups) {
    if (!Object.hasOwn(releaseGroupLabels, group?.kind)) {
      fail(`Sección desconocida en ${entry.version}: ${group?.kind}`);
    }
    if (!Array.isArray(group.items) || group.items.length === 0
      || group.items.some(item => typeof item !== 'string' || !item.trim())) {
      fail(`La sección ${group.kind} de ${entry.version} necesita elementos de texto.`);
    }
  }
}

async function main() {
  if (!['check', 'text', 'markdown'].includes(command) || !parseVersion(version)) {
    fail('Uso: node scripts/release-notes.mjs <check|text|markdown> <version>');
  }
  let releases;
  try {
    releases = JSON.parse(await readFile(notesPath, 'utf8'));
  } catch (error) {
    fail(`No se pudo leer shared/release-notes.json: ${error.message}`);
  }
  if (!Array.isArray(releases)) {
    fail('shared/release-notes.json debe contener una lista de versiones.');
  }
  const entry = findReleaseNotes(releases, version);
  if (!entry) {
    fail(`Faltan las novedades de la versión ${version} en shared/release-notes.json.`);
  }
  validateEntry(entry);
  if (command === 'check') {
    console.log(`Novedades listas para ${version}.`);
    return;
  }
  const groups = entry.groups.map(group => ({
    title: releaseGroupLabels[group.kind],
    items: group.items,
  }));
  if (command === 'text') {
    console.log(groups
      .map(group => [group.title, ...group.items.map(item => `• ${item}`)].join('\n'))
      .join('\n\n'));
    return;
  }
  const lines = [`## Bambalinas ${version}`, ''];
  for (const group of groups) {
    lines.push(`### ${group.title}`, '');
    for (const item of group.items) lines.push(`- ${item}`);
    lines.push('');
  }
  console.log(lines.join('\n').trim());
}

main().catch(error => fail(error.message));

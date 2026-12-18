import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  compareVersions,
  findReleaseNotes,
  notesSince,
  parseVersion,
  planReleaseNotesLaunch,
  releaseGroupLabels,
} from '../shared/release-notes.js';

const root = new URL('../', import.meta.url);
const notes = JSON.parse(fs.readFileSync(new URL('shared/release-notes.json', root), 'utf8'));
const packageVersion = JSON.parse(fs.readFileSync(new URL('package.json', root), 'utf8')).version;

test('Las novedades incluyen una entrada válida para la versión actual', () => {
  assert.ok(Array.isArray(notes));
  assert.ok(notes.length > 0);
  const versions = new Set();
  for (const entry of notes) {
    assert.ok(parseVersion(entry.version), `versión inválida: ${entry.version}`);
    assert.ok(!versions.has(entry.version), `versión duplicada: ${entry.version}`);
    versions.add(entry.version);
    assert.ok(Array.isArray(entry.groups) && entry.groups.length > 0);
    for (const group of entry.groups) {
      assert.ok(Object.hasOwn(releaseGroupLabels, group.kind), `sección desconocida: ${group.kind}`);
      assert.ok(Array.isArray(group.items) && group.items.length > 0);
      assert.ok(group.items.every(item => typeof item === 'string' && item.trim()));
    }
  }
  assert.ok(findReleaseNotes(notes, packageVersion), `falta la entrada de ${packageVersion}`);
});

test('Compara versiones y selecciona las novedades desde la última vista', () => {
  assert.deepEqual(parseVersion('0.3.24'), [0, 3, 24]);
  assert.equal(parseVersion('v0.3.24'), null);
  assert.ok(compareVersions('0.3.24', '0.3.23') > 0);
  assert.ok(compareVersions('0.3.23', '0.3.24') < 0);
  assert.equal(compareVersions('0.3.24', '0.3.24'), 0);
  const selected = notesSince(notes, '0.3.23', '0.3.24');
  assert.deepEqual(selected.map(entry => entry.version), ['0.3.24']);
  assert.deepEqual(notesSince(notes, '0.3.21', '0.3.24').map(entry => entry.version), ['0.3.24', '0.3.23']);
});

test('Planifica la ventana de novedades al arrancar Tauri', () => {
  const currentVersion = packageVersion;
  const previous = notes.find(entry => entry.version < currentVersion)?.version || '0.3.22';
  const updated = planReleaseNotesLaunch(notes, {
    currentVersion,
    seenVersion: previous,
    desktop: true,
    priorUsage: true,
  });
  assert.equal(updated.markVersion, currentVersion);
  assert.ok(updated.entries.length > 0);
  assert.equal(updated.entries[0].version, currentVersion);

  const fresh = planReleaseNotesLaunch(notes, {
    currentVersion,
    seenVersion: null,
    desktop: true,
    priorUsage: false,
  });
  assert.deepEqual(fresh, { markVersion: currentVersion, entries: [] });

  const migrated = planReleaseNotesLaunch(notes, {
    currentVersion,
    seenVersion: null,
    desktop: true,
    priorUsage: true,
  });
  assert.deepEqual(migrated.entries.map(entry => entry.version), [currentVersion]);

  const web = planReleaseNotesLaunch(notes, {
    currentVersion,
    seenVersion: previous,
    desktop: false,
    priorUsage: true,
  });
  assert.deepEqual(web.entries, []);
});

test('El script de publicación valida y formatea las novedades', () => {
  const run = (...args) => spawnSync(process.execPath, ['scripts/release-notes.mjs', ...args], {
    cwd: new URL('.', root),
    encoding: 'utf8',
  });
  const checked = run('check', packageVersion);
  assert.equal(checked.status, 0, checked.stderr);
  const plain = run('text', packageVersion);
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(plain.stdout, /Novedades/);
  assert.match(plain.stdout, /• /);
  const markdown = run('markdown', packageVersion);
  assert.equal(markdown.status, 0, markdown.stderr);
  assert.match(markdown.stdout, new RegExp(`## Bambalinas ${packageVersion.replace(/\./g, '\\.')}`));
  const missing = run('check', '9.9.9');
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /9\.9\.9/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moduleGuideKey, readModuleGuide, readOnboarding, writeModuleGuide, writeOnboarding } from '../web/src/lib/onboarding.js';

test('onboarding preferences are sanitized and restored', () => {
  const store = new Map();
  const previous = globalThis.window;
  globalThis.window = { localStorage: {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  } };
  try {
    assert.deepEqual(readOnboarding(), { dismissed: false, copied: false, added: false, completed: false });
    writeOnboarding({ copied: true, added: true });
    assert.deepEqual(readOnboarding(), { dismissed: false, copied: true, added: true, completed: false });
    store.set('live-studio.onboarding.v1', '{broken');
    assert.deepEqual(readOnboarding(), { dismissed: false, copied: false, added: false, completed: false });
  } finally {
    globalThis.window = previous;
  }
});

test('module guides keep independent progress and sanitize bad data', () => {
  const store = new Map();
  const previous = globalThis.window;
  globalThis.window = { localStorage: {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  } };
  try {
    assert.deepEqual(readModuleGuide('banners'), { dismissed: false, completed: false, steps: {} });
    writeModuleGuide('banners', { steps: { content: true, copy: false, '': true } });
    writeModuleGuide('notifications', { dismissed: true, completed: false, steps: { copy: true } });
    assert.deepEqual(readModuleGuide('banners'), { dismissed: false, completed: false, steps: { content: true } });
    assert.deepEqual(readModuleGuide('notifications'), { dismissed: true, completed: false, steps: { copy: true } });
    assert.deepEqual(readModuleGuide('missing'), { dismissed: false, completed: false, steps: {} });

    const saved = JSON.parse(store.get(moduleGuideKey));
    assert.deepEqual(Object.keys(saved).sort(), ['banners', 'notifications']);

    store.set(moduleGuideKey, '{broken');
    assert.deepEqual(readModuleGuide('banners'), { dismissed: false, completed: false, steps: {} });
    writeModuleGuide('banners', { steps: { copy: true } });
    assert.deepEqual(readModuleGuide('banners'), { dismissed: false, completed: false, steps: { copy: true } });
  } finally {
    globalThis.window = previous;
  }
});

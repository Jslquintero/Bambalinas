import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasSeenModuleTour, markModuleTourSeen, readOnboarding, writeOnboarding } from '../web/src/lib/onboarding.js';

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

test('module tours remember the first visit per module and sanitize bad data', () => {
  const store = new Map();
  const previous = globalThis.window;
  globalThis.window = { localStorage: {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  } };
  try {
    assert.equal(hasSeenModuleTour('banners'), false);
    markModuleTourSeen('banners');
    markModuleTourSeen('notifications');
    assert.equal(hasSeenModuleTour('banners'), true);
    assert.equal(hasSeenModuleTour('notifications'), true);
    assert.equal(hasSeenModuleTour('missing'), false);
    assert.equal(hasSeenModuleTour(''), false);

    const saved = JSON.parse(store.get('live-studio.onboarding.tours.v1'));
    assert.deepEqual(Object.keys(saved).sort(), ['banners', 'notifications']);

    store.set('live-studio.onboarding.tours.v1', '{broken');
    assert.equal(hasSeenModuleTour('banners'), false);
    markModuleTourSeen('banners');
    assert.equal(hasSeenModuleTour('banners'), true);
  } finally {
    globalThis.window = previous;
  }
});

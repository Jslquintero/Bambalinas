import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moduleGuides } from '../web/src/lib/module-guides.js';

const modules = ['tts', 'platforms', 'layout', 'introOutro', 'censor', 'riot', 'ads', 'banners', 'notifications', 'activity', 'chat', 'likes', 'gifters', 'points', 'auction', 'viewerCounter', 'wheel', 'giveaway', 'quiz', 'social', 'commands', 'spotify'];

test('all modules have a complete, safe screen tour', () => {
  assert.deepEqual(Object.keys(moduleGuides).sort(), [...modules].sort());
  for (const module of modules) {
    const guide = moduleGuides[module];
    assert.ok(guide, module + ' needs a tour');
    assert.equal(typeof guide.title, 'string');
    assert.ok(guide.title.length > 5, module + ' needs a title');
    assert.match(guide.root, /^(main|\.[a-z-]+)$/, module + ' needs a screen root');
    assert.ok(Array.isArray(guide.elements), module + ' needs screen elements');
    assert.ok(guide.elements.length >= 3, module + ' needs at least 3 explained elements');
    const elementIds = new Set();
    for (const element of guide.elements) {
      assert.equal(typeof element.id, 'string');
      assert.ok(!elementIds.has(element.id), module + ' repeats element ' + element.id);
      elementIds.add(element.id);
      assert.match(element.selector, /^\[data-guide="[a-z-]+"\]$/, module + '/' + element.id + ' needs a data-guide selector');
      assert.ok(element.title?.length > 3, module + '/' + element.id + ' needs an element title');
      assert.ok(element.description?.length > 20, module + '/' + element.id + ' needs an element description');
    }
  }
});

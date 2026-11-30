import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moduleGuides } from '../web/src/lib/module-guides.js';

const modules = ['tts', 'layout', 'riot', 'ads', 'banners', 'notifications', 'likes', 'gifters', 'auction', 'social', 'commands', 'spotify'];
const actions = new Set(['connect', 'copy', 'manual', 'setup', 'preview', 'start']);

test('all modules have a complete, safe first-run guide', () => {
  assert.deepEqual(Object.keys(moduleGuides).sort(), [...modules].sort());
  for (const module of modules) {
    const guide = moduleGuides[module];
    assert.ok(guide, module + ' needs a guide');
    assert.equal(typeof guide.title, 'string');
    assert.ok(guide.title.length > 5, module + ' needs a title');
    assert.equal(typeof guide.intro, 'string');
    assert.ok(guide.intro.length > 10, module + ' needs an intro');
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
    assert.ok(Array.isArray(guide.steps), module + ' needs steps');
    assert.ok(guide.steps.length >= 3 && guide.steps.length <= 5, module + ' needs 3 to 5 steps');

    const ids = new Set();
    for (const step of guide.steps) {
      assert.equal(typeof step.id, 'string');
      assert.ok(step.id.length > 0);
      assert.ok(!ids.has(step.id), module + ' repeats step ' + step.id);
      ids.add(step.id);
      assert.ok(step.title?.length > 3, module + '/' + step.id + ' needs a title');
      assert.ok(step.description?.length > 15, module + '/' + step.id + ' needs a description');
      if (step.action) {
        assert.ok(actions.has(step.action), module + '/' + step.id + ' has an unknown action');
        assert.ok(step.actionLabel?.length > 0, module + '/' + step.id + ' needs an action label');
      }
      if (step.done !== undefined) assert.equal(typeof step.done, 'function');
    }
    if (module !== 'tts') assert.ok(guide.steps.some(step => step.action === 'copy'), module + ' needs a copy step');
    assert.ok(guide.steps.some(step => step.action === 'manual'), module + ' needs a manual confirmation step');
    assert.ok(Array.isArray(guide.troubleshoot) && guide.troubleshoot.length >= 2, module + ' needs troubleshooting tips');
  }
});

test('guide step conditions do not throw with missing state', () => {
  for (const guide of Object.values(moduleGuides)) {
    for (const step of guide.steps) {
      if (!step.done) continue;
      assert.doesNotThrow(() => step.done({}));
      assert.doesNotThrow(() => step.done({ tool: undefined, connected: false, online: false }));
    }
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cycleSample } from '../web/src/lib/sample-rows.js';
import { fitFontSize } from '../web/src/lib/board-fit.js';
import { defaultLikes, validateLikes } from '../modules/likes/config.js';
import { defaultGifters, validateGifters } from '../modules/gifters/config.js';
import { defaultAuction, validateAuction } from '../modules/auction/config.js';
import { defaultPointsOverlay, validatePointsOverlay } from '../modules/points/config.js';

const likesSample = [
  { id: 'a', name: 'María', likes: 2500 },
  { id: 'b', name: 'Carlos', likes: 1800 },
  { id: 'c', name: 'Ana', likes: 950 },
  { id: 'd', name: 'José', likes: 830 },
  { id: 'e', name: 'Sofía', likes: 420 },
];

test('ranking examples reuse the existing users up to the configured limit', () => {
  const rows = cycleSample(likesSample, 10, ['likes']);
  assert.equal(rows.length, 10);
  assert.deepEqual(rows.map(row => row.name), ['María', 'Carlos', 'Ana', 'José', 'Sofía', 'María', 'Carlos', 'Ana', 'José', 'Sofía']);
  assert.equal(new Set(rows.map(row => row.id)).size, 10);
  assert.equal(rows[0].likes, 2500);
  assert.ok(rows[5].likes < rows[0].likes);
  assert.equal(cycleSample(likesSample, 20).length, 20);
  assert.equal(cycleSample(likesSample, 0).length, 1);
});

test('ranking boards reduce the font size instead of cropping rows', () => {
  const fiveRows = fitFontSize(32, 681, 536);
  assert.ok(fiveRows > 25 && fiveRows < 26);
  const tallerOutput = fitFontSize(32, 681, 656);
  assert.ok(tallerOutput > 30.8 && tallerOutput < 30.9);
  assert.equal(fitFontSize(32, 681, 1016), 32);
  assert.ok(fitFontSize(32, 1170, 530) < 15);
  assert.equal(fitFontSize(32, 300, 300), 32, 'boards that fit keep their configured text size');
});

test('ranking width mode validates pixels and percentage of the output', () => {
  const percentLikes = validateLikes({ ...defaultLikes, widthMode: 'percent', widthPercent: 75 });
  assert.equal(percentLikes.widthMode, 'percent');
  assert.equal(percentLikes.widthPercent, 75);
  assert.throws(() => validateLikes({ ...defaultLikes, widthMode: 'vw' }));
  assert.throws(() => validateLikes({ ...defaultLikes, widthMode: 'percent', widthPercent: 5 }));
  assert.equal(validateLikes({ ...defaultLikes, widthMode: 'px', widthPercent: '' }).widthPercent, 50);

  const percentGifters = validateGifters({ ...defaultGifters, widthMode: 'percent', widthPercent: 60 });
  assert.equal(percentGifters.widthMode, 'percent');
  assert.throws(() => validateGifters({ ...defaultGifters, widthMode: 'percent', widthPercent: 101 }));

  const percentPoints = validatePointsOverlay({ ...defaultPointsOverlay, widthMode: 'percent', widthPercent: 80 });
  assert.equal(percentPoints.widthPercent, 80);
  assert.throws(() => validatePointsOverlay({ ...defaultPointsOverlay, widthMode: 'fit' }));

  const percentAuction = validateAuction({ ...defaultAuction, widthMode: 'percent', widthPercent: 90 });
  assert.equal(percentAuction.widthMode, 'percent');
  assert.throws(() => validateAuction({ ...defaultAuction, widthMode: 'percent', widthPercent: 0 }));
});

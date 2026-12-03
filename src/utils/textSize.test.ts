// Issue #40: text-size setting helpers. Plain `node --test`, no DOM.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_TEXT_SIZE,
  TEXT_SIZES,
  TEXT_SIZE_BODY_PX,
  TEXT_SIZE_SCALE,
  displayScale,
  parseTextSize,
  scaledPx
} from './textSize.ts';

test('the three settings give 16 / 18 / 21 px body text and Standard is the default', () => {
  assert.deepEqual([...TEXT_SIZES], ['small', 'standard', 'large']);
  assert.deepEqual(TEXT_SIZE_BODY_PX, { small: 16, standard: 18, large: 21 });
  assert.equal(DEFAULT_TEXT_SIZE, 'standard');
  assert.equal(TEXT_SIZE_SCALE.small, 1);
  assert.equal(TEXT_SIZE_SCALE.standard, 1.125);
  assert.equal(TEXT_SIZE_SCALE.large, 1.3125);
});

test('parseTextSize accepts only the known settings and falls back to Standard', () => {
  assert.equal(parseTextSize('small'), 'small');
  assert.equal(parseTextSize('standard'), 'standard');
  assert.equal(parseTextSize('large'), 'large');
  for (const bad of [null, undefined, '', 'LARGE', 'huge', 21, {}, 'large ']) {
    assert.equal(parseTextSize(bad), 'standard');
  }
});

test('display sizes grow at a damped rate and never shrink', () => {
  assert.equal(displayScale(1), 1);
  assert.equal(displayScale(1.125), 1.05);
  assert.equal(displayScale(1.3125), 1.125);
  assert.ok(displayScale(1.3125) < 1.3125);
});

test('scaledPx scales canvas/SVG text with the setting', () => {
  assert.equal(scaledPx(11, 'small'), 11);
  assert.equal(scaledPx(11, 'standard'), 12.38);
  assert.equal(scaledPx(11, 'large'), 14.44);
});

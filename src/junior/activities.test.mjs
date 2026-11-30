import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alphabet, balanceTargets, mixPaint, numbers, paints } from './activities.ts';

test('every paint pair has a matching result in either order', () => {
  const paintsInOrder = Object.keys(paints);
  for (const first of paintsInOrder) {
    for (const second of paintsInOrder) {
      assert.match(mixPaint(first, second).hex, /^#[a-f0-9]{6}$/i);
      assert.deepEqual(mixPaint(first, second), mixPaint(second, first));
    }
  }
  assert.equal(mixPaint('Red', 'Yellow').name, 'Orange');
  assert.equal(mixPaint('Blue', 'Yellow').name, 'Green');
  assert.equal(mixPaint('Red', 'Blue').name, 'Purple');
  assert.equal(mixPaint('Red', 'White').name, 'Pink');
});

test('the alphabet and counting activities cover their full ranges', () => {
  assert.equal(alphabet.map(([letter]) => letter).join(''), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  assert.ok(alphabet.every(([, sound, word, icon]) => sound && word && icon));
  assert.equal(numbers.length, 11);
  assert.deepEqual([...balanceTargets].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(balanceTargets[0], 4);
});

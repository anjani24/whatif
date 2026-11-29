import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advancePlayback, BALL_PRESETS, compareWorlds } from '../src/simulation/experiment.ts';

test('all three ball presets change weight while keeping the same flights', () => {
  const cricket = compareWorlds(20, 45, 'cricket');
  const tennis = compareWorlds(20, 45, 'tennis');
  const football = compareWorlds(20, 45, 'football');
  assert.deepEqual(Object.values(BALL_PRESETS).map(({ massGrams }) => massGrams), [60, 160, 450]);

  for (const comparison of [tennis, cricket, football]) {
    assert.ok(comparison[0].weightNewtons > comparison[1].weightNewtons);
    for (const [index, { flight }] of comparison.entries()) {
      assert.equal(flight.range, cricket[index].flight.range);
      assert.equal(flight.flightTime, cricket[index].flight.flightTime);
      assert.deepEqual(flight.positionAt(2), cricket[index].flight.positionAt(2));
    }
  }

  assert.equal(cricket[0].weightNewtons.toFixed(2), '1.57');
  assert.equal(cricket[1].weightNewtons.toFixed(2), '0.26');
  assert.equal(football[0].weightNewtons.toFixed(2), '4.41');
});

test('changing playback speed advances from the current simulated time and clamps at landing', () => {
  let time = advancePlayback(0, 1, 1, 10);
  assert.equal(time, 1);
  time = advancePlayback(time, 0, 2, 10);
  assert.equal(time, 1);
  time = advancePlayback(time, 1, 2, 10);
  assert.equal(time, 3);
  time = advancePlayback(time, 2, 0.25, 10);
  assert.equal(time, 3.5);
  assert.equal(advancePlayback(time, 9, 1, 10), 10);
});

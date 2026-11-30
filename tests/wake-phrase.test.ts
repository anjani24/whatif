import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afterWakePhrase } from '../src/circuit/wakePhrase.ts';
import { editBench, NEW_BENCH } from '../src/circuit/playableBench.ts';
import { applyLiveEdit } from '../src/circuit/liveActions.ts';

test('accepts the wake phrase at the start and preserves the rest of the command', () => {
  assert.equal(afterWakePhrase('Hey WhatIf, Add a bulb.'), 'Add a bulb.');
  assert.equal(afterWakePhrase('hey, what if — bulb लगाओ'), 'bulb लगाओ');
  assert.equal(afterWakePhrase('Hey WhatIf!'), '');
  assert.equal(afterWakePhrase('Hey, what, if. Add a switch.'), 'Add a switch.');
  assert.equal(afterWakePhrase('I said hey WhatIf yesterday'), null);
  assert.equal(afterWakePhrase('Hey whatiffer add a bulb'), null);
  assert.equal(afterWakePhrase('Add a bulb'), null);
});

test('typed shelf navigation preserves the experiment and bench camera', () => {
  const orbit = editBench(NEW_BENCH, { type: 'command', text: 'Orbit' }).bench;
  const shelf = editBench(orbit, { type: 'command', text: 'Take me to the shelf.' }).bench;
  assert.equal(shelf.location, 'shelf');
  const stocked = editBench(shelf, { type: 'add', items: ['fan', 'wire'] }).bench;
  const back = editBench(stocked, { type: 'command', text: 'Back to the bench.' }).bench;
  assert.equal(back.location, 'bench');
  assert.equal(back.view, 'orbit');
  assert.equal(back.circuit, stocked.circuit);
});

test('live location edits are validated atomically and exposed in the snapshot', () => {
  const request = (location: string) => applyLiveEdit(NEW_BENCH, 0, { revision: 0, actions: [
    { op: 'add', kind: 'bulb', count: 1 }, { op: 'location', location },
  ] });
  assert.equal(request('shelf').response.snapshot.location, 'shelf');
  assert.equal(request('unknown').bench, NEW_BENCH);
});

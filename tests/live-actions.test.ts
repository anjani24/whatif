import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyLiveEdit, liveSnapshot, MAX_LIVE_ACTIONS } from '../src/circuit/liveActions.ts';
import { editBench, NEW_BENCH } from '../src/circuit/playableBench.ts';

const add = (kind: string, count = 1) => ({ op: 'add', kind, count });
const attach = (wireId: number, end: 0 | 1, partId: string, terminal: 0 | 1) =>
  ({ op: 'attach', wireId: `wire-${wireId}`, end, partId, terminal });
const setSwitch = (closed: boolean) => ({ op: 'set_switch', partId: 'switch-1', closed });

test('a single validated voice batch builds the bulb and switched fan branches', () => {
  const result = applyLiveEdit(NEW_BENCH, 0, { revision: 0, actions: [
    add('battery'), add('bulb'), add('switch'), add('fan'), add('wire', 5),
    attach(1, 0, 'battery-1', 0), attach(1, 1, 'bulb-1', 0),
    attach(2, 0, 'bulb-1', 1), attach(2, 1, 'battery-1', 1),
    attach(3, 0, 'battery-1', 0), attach(3, 1, 'switch-1', 0),
    attach(4, 0, 'switch-1', 1), attach(4, 1, 'fan-1', 0),
    attach(5, 0, 'fan-1', 1), attach(5, 1, 'battery-1', 1),
  ] });
  assert.equal(result.response.status, 'ok');
  assert.equal(result.response.acceptedActions, 15);
  const state = (snapshot: typeof result.response.snapshot, id: string) =>
    snapshot.parts.find((part) => part.id === id)?.reading?.state;
  assert.equal(state(result.response.snapshot, 'bulb-1'), 'powered');
  assert.equal(state(result.response.snapshot, 'fan-1'), 'off');
  const closed = applyLiveEdit(result.bench, 1, { revision: 1, actions: [setSwitch(true)] });
  assert.equal(state(closed.response.snapshot, 'bulb-1'), 'powered');
  assert.equal(state(closed.response.snapshot, 'fan-1'), 'powered');
  const repeat = applyLiveEdit(closed.bench, 2, { revision: 2, actions: [setSwitch(true)] });
  assert.equal(repeat.revision, 2);
});

test('an invalid later edit never commits an earlier valid edit', () => {
  for (const action of [
    attach(1, 0, 'missing', 0), add('arduino'), add('wire', 13),
    { op: 'attach', wireId: 'wire-1', terminal: 'positive', end: 0, partId: 'battery-1' },
    { op: 'set_switch', partId: 'switch-1', closed: 'false' },
    { op: 'view', view: 'unknown' },
    { op: 'remove_part', partId: 'missing' },
    { op: 'remove_wire', wireId: 'missing' },
  ]) {
    const result = applyLiveEdit(NEW_BENCH, 0, { revision: 0, actions: [add('battery'), add('wire'), action] });
    assert.equal(result.response.status, 'invalid_argument');
    assert.equal(result.response.acceptedActions, 0);
    assert.equal(result.revision, 0);
    assert.equal(result.bench, NEW_BENCH);
  }
});

test('voice removal detaches the right connections and reset preserves the view', () => {
  const setup = applyLiveEdit(NEW_BENCH, 0, { revision: 0, actions: [
    add('battery'), add('bulb', 2), add('wire', 2),
    attach(1, 0, 'battery-1', 0), attach(1, 1, 'bulb-2', 0),
    attach(2, 0, 'bulb-2', 1), attach(2, 1, 'battery-1', 1),
    { op: 'view', view: 'overhead' },
  ] });
  const removed = applyLiveEdit(setup.bench, 1, { revision: 1, actions: [
    { op: 'remove_part', partId: 'bulb-2' }, { op: 'remove_wire', wireId: 'wire-2' }, add('bulb'),
  ] });
  assert.equal(removed.response.acceptedActions, 3);
  assert.deepEqual(removed.response.snapshot.parts.map(({ id }) => id), ['battery-1', 'bulb-1', 'bulb-3']);
  assert.deepEqual(removed.response.snapshot.wires, [{
    id: 'wire-1', color: 'red', ends: [{ partId: 'battery-1', terminal: 0 }, null],
  }]);
  assert.equal(removed.response.snapshot.nextNumbers.bulb, 4);
  const reset = applyLiveEdit(removed.bench, 2, { revision: 2, actions: [{ op: 'reset' }] });
  assert.equal(reset.response.acceptedActions, 1);
  assert.equal(reset.response.snapshot.view, 'overhead');
  assert.deepEqual(reset.bench.circuit, { parts: [], wires: [] });
  assert.deepEqual(reset.response.snapshot.nextNumbers, NEW_BENCH.nextNumbers);
});

test('a fully wired bench and camera change fit in one validated batch', () => {
  const wiring = Array.from({ length: 12 }, (_, index) => [
    attach(index + 1, 0, 'battery-1', index % 2 === 0 ? 0 : 1),
    attach(index + 1, 1, 'bulb-1', index % 2 === 0 ? 0 : 1),
  ]).flat();
  const actions = [add('battery'), add('bulb'), add('wire', 12), ...wiring, { op: 'view', view: 'orbit' }];
  const updated = applyLiveEdit(NEW_BENCH, 0, { revision: 0, actions });
  assert.equal(updated.response.acceptedActions, 28);
  assert.equal(updated.response.snapshot.view, 'orbit');
  assert.equal(updated.response.snapshot.wires.filter(({ ends }) => ends.every(Boolean)).length, 12);
  assert.equal(updated.response.snapshot.parts.find(({ id }) => id === 'bulb-1')?.reading?.state, 'powered');
  const tooMany = applyLiveEdit(NEW_BENCH, 0, {
    revision: 0, actions: Array.from({ length: MAX_LIVE_ACTIONS + 1 }, () => ({ op: 'view', view: 'pov' })),
  });
  assert.equal(tooMany.response.acceptedActions, 0);
  assert.equal(tooMany.bench, NEW_BENCH);
});

test('voice edits against a stale cursor revision preserve the most recent bench', () => {
  const bench = editBench(NEW_BENCH, { type: 'add', items: ['bulb'] }).bench;
  const stale = applyLiveEdit(bench, 4, { revision: 3, actions: [add('fan')] });
  assert.equal(stale.response.status, 'stale_bench');
  assert.equal(stale.bench, bench);
  assert.deepEqual(stale.response.snapshot, liveSnapshot(bench, 4));
});

test('shorting and restoring a battery reports the actual circuit protection state', () => {
  const added = applyLiveEdit(NEW_BENCH, 0, { revision: 0, actions: [add('battery'), add('wire')] });
  const shorted = applyLiveEdit(added.bench, 1,
    { revision: 1, actions: [attach(1, 0, 'battery-1', 0), attach(1, 1, 'battery-1', 1)] });
  assert.deepEqual(shorted.response.snapshot.shortedBatteries, ['battery-1']);
  assert.match(shorted.response.message, /protection/);
  const fixed = applyLiveEdit(shorted.bench, 2, { revision: 2, actions: [{ op: 'detach', wireId: 'wire-1', end: 1 }] });
  assert.deepEqual(fixed.response.snapshot.shortedBatteries, []);
  assert.equal(fixed.response.snapshot.wires[0].ends[1], null);
});

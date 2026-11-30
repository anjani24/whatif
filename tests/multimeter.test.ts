import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyLiveEdit } from '../src/circuit/liveActions.ts';
import { editBench, NEW_BENCH, readMeter, type PlayableBench, type Probe } from '../src/circuit/playableBench.ts';
import { solveCircuit } from '../src/circuit/sandbox.ts';

const type = (bench: PlayableBench, text: string) => editBench(bench, { type: 'command', text }).bench;
const read = (bench: PlayableBench) => readMeter(bench.meter, solveCircuit(bench.circuit).voltageBetween);
const place = (bench: PlayableBench, probe: Probe, partId: string, terminal: 0 | 1) => {
  const selected = editBench(bench, { type: 'select_probe', probe }).bench;
  return editBench(selected, { type: 'attach', contact: { partId, terminal } }).bench;
};
const add = (kind: string, count = 1) => ({ op: 'add', kind, count });
const attach = (wire: number, end: number, partId: string, terminal: number) =>
  ({ op: 'attach', wireId: `wire-${wire}`, end, partId, terminal });

test('cursor probes report signed voltage and do not change the circuit', () => {
  let bench = type(type(NEW_BENCH, 'Add a battery.'), 'Add a multimeter.');
  const originalCircuit = bench.circuit;
  bench = place(bench, 'red', 'battery-1', 0);
  assert.equal(read(bench).display, 'Place both probes');
  bench = place(bench, 'black', 'battery-1', 1);
  assert.deepEqual(read(bench), { status: 'reading', voltageV: 6, display: '+6.00 V' });
  bench = place(bench, 'red', 'battery-1', 1);
  assert.equal(read(bench).display, '0.00 V');
  bench = place(bench, 'black', 'battery-1', 0);
  assert.deepEqual(read(bench), { status: 'reading', voltageV: -6, display: '−6.00 V' });
  assert.equal(bench.circuit, originalCircuit);
});

test('two isolated circuits have no reference and removing a contacted part releases its probe', () => {
  let bench = type(type(NEW_BENCH, 'Add two batteries.'), 'Measure voltage across Battery 1.');
  bench = type(bench, 'Put the black probe on Battery 2 negative.');
  assert.deepEqual(read(bench), { status: 'floating', voltageV: null, display: 'No shared reference' });
  bench = editBench(bench, { type: 'remove_part', partId: 'battery-1' }).bench;
  assert.equal(bench.meter?.red, null);
  assert.deepEqual(bench.meter?.black, { partId: 'battery-2', terminal: 1 });
  assert.equal(read(bench).status, 'unplaced');
  assert.equal(type(bench, 'Reset the bench.').meter, null);
});

test('voltage follows a switch and is returned by the validated Gemini actions', () => {
  const setup = applyLiveEdit(NEW_BENCH, 0, { revision: 0, actions: [
    add('battery'), add('bulb'), add('switch'), add('wire', 3),
    attach(1, 0, 'battery-1', 0), attach(1, 1, 'switch-1', 0),
    attach(2, 0, 'switch-1', 1), attach(2, 1, 'bulb-1', 0),
    attach(3, 0, 'bulb-1', 1), attach(3, 1, 'battery-1', 1),
    { op: 'measure_voltage', partId: 'bulb-1' },
  ] });
  assert.equal(setup.response.snapshot.meter?.display, '0.00 V');
  const on = applyLiveEdit(setup.bench, 1, { revision: 1, actions: [
    { op: 'set_switch', partId: 'switch-1', closed: true },
  ] });
  assert.equal(on.response.snapshot.meter?.display, '+5.88 V');
  assert.equal(on.response.snapshot.parts.find(({ id }) => id === 'bulb-1')?.reading?.state, 'powered');
  const rejected = applyLiveEdit(on.bench, 2, { revision: 2, actions: [
    { op: 'place_probe', partId: 'bulb-1', terminal: 1, probe: 'blue' },
  ] });
  assert.equal(rejected.response.status, 'invalid_argument');
  assert.equal(rejected.bench, on.bench);
  const off = editBench(on.bench, { type: 'toggle', partId: 'switch-1' }).bench;
  assert.equal(read(off).display, '0.00 V');
});

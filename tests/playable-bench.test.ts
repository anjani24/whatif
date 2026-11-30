import assert from 'node:assert/strict';
import { test } from 'node:test';
import { editBench, NEW_BENCH, wireColor, type PlayableBench } from '../src/circuit/playableBench.ts';
import { solveCircuit } from '../src/circuit/sandbox.ts';

const command = (bench: PlayableBench, text: string) => editBench(bench, { type: 'command', text }).bench;

test('removing parts or wires preserves unrelated connections and never reuses numbers before reset', () => {
  let bench = command(NEW_BENCH, 'Add a battery, two bulbs and two wires.');
  assert.equal(command(bench, 'Remove the bulb.'), bench);
  bench = command(bench, 'Connect the red wire to the battery positive terminal.');
  bench = editBench(bench, { type: 'select', end: { wireId: 'wire-1', end: 1 } }).bench;
  bench = editBench(bench, { type: 'attach', contact: { partId: 'bulb-1', terminal: 0 } }).bench;
  bench = command(bench, 'Remove bulb one.');
  assert.deepEqual(bench.circuit.wires[0].ends, [{ partId: 'battery-1', terminal: 0 }, null]);
  const active = editBench(bench, { type: 'select', end: { wireId: 'wire-1', end: 0 } }).bench;
  bench = command(active, 'Remove wire one.');
  assert.equal(bench.selected, null);
  bench = command(bench, 'Add a bulb and a wire.');
  assert.deepEqual(bench.circuit.parts.map(({ id }) => id), ['battery-1', 'bulb-2', 'bulb-3']);
  assert.deepEqual(bench.circuit.wires.map(({ id }) => id), ['wire-2', 'wire-3']);
  assert.equal(command(bench, 'Reset the bench.').circuit.parts.length, 0);
});

test('repeated and counted additions allocate distinct parts and wire IDs', () => {
  const first = command(NEW_BENCH, 'Add a battery, two bulbs, a switch, and five wires.');
  const next = editBench(first, { type: 'add', items: ['bulb', 'wire'] }).bench;
  assert.deepEqual(next.circuit.parts.map(({ id }) => id), ['battery-1', 'bulb-1', 'bulb-2', 'switch-1', 'bulb-3']);
  assert.equal(next.circuit.wires.length, 6);
  assert.equal(new Set(next.circuit.wires.map(({ id }) => id)).size, 6);
  const rejected = command(next, 'Add eight fans.');
  assert.equal(rejected, next);
});

test('cursor wiring can move an endpoint and camera changes keep the circuit', () => {
  const initial = command(NEW_BENCH, 'Add a battery and a wire.');
  const end = { wireId: 'wire-1', end: 0 } as const;
  const selected = editBench(initial, { type: 'select', end }).bench;
  const first = editBench(selected, { type: 'attach', contact: { partId: 'battery-1', terminal: 0 } }).bench;
  assert.equal(first.selected, null);
  const moved = editBench(editBench(first, { type: 'select', end }).bench,
    { type: 'attach', contact: { partId: 'battery-1', terminal: 1 } }).bench;
  assert.deepEqual(moved.circuit.wires[0].ends, [{ partId: 'battery-1', terminal: 1 }, null]);
  assert.equal(command(moved, 'Show me from above.').circuit, moved.circuit);
  const detached = editBench(editBench(moved, { type: 'select', end }).bench, { type: 'detach' }).bench;
  assert.deepEqual(detached.circuit.wires[0].ends, [null, null]);
});

test('existing named and shortcut commands operate on the new model', () => {
  let bench = command(NEW_BENCH, 'Add a battery, a bulb, and a fan.');
  bench = command(bench, 'Add a black wire.');
  assert.equal(wireColor('wire-1', bench).name, 'black');
  // Explicit colors remain independent of the order in which the wires were added.
  bench = command(bench, 'Add a red wire.');
  assert.equal(wireColor('wire-2', bench).name, 'red');
  bench = command(bench, 'Connect the battery to the bulb.');
  assert.deepEqual(bench.circuit.wires[1].ends[0], { partId: 'battery-1', terminal: 0 });
  assert.equal(solveCircuit(bench.circuit).readings.get('bulb-1')?.state, 'powered');
  bench = command(bench, 'Move the wires from the bulb to the fan.');
  const readings = solveCircuit(bench.circuit).readings;
  assert.equal(readings.get('bulb-1')?.state, 'off');
  assert.equal(readings.get('fan-1')?.state, 'powered');
});

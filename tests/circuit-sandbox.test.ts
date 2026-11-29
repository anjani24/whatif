import assert from 'node:assert/strict';
import { test } from 'node:test';
import { solveCircuit, type Contact, type Part, type Reading, type Wire } from '../src/circuit/sandbox.ts';

const contact = (partId: string, terminal: 0 | 1): Contact => ({ partId, terminal });
const wire = (id: string, a: string, aTerminal: 0 | 1, b: string, bTerminal: 0 | 1): Wire =>
  ({ id, ends: [contact(a, aTerminal), contact(b, bTerminal)] });
const battery: Part = { id: 'battery-1', kind: 'battery' };
const bulb1: Part = { id: 'bulb-1', kind: 'bulb' };
const bulb2: Part = { id: 'bulb-2', kind: 'bulb' };
const fan: Part = { id: 'fan-1', kind: 'fan' };

function reading(result: ReturnType<typeof solveCircuit>, id: string): Reading {
  const reading = result.readings.get(id);
  assert.ok(reading, `Missing reading for ${id}`);
  return reading;
}

function near(actual: number | null, expected: number) {
  assert.notEqual(actual, null);
  assert.ok(Math.abs(actual! - expected) < 1e-9, `Expected ${expected}, received ${actual}`);
}

test('two individually addressable bulbs in series share current and split load voltage', () => {
  const result = solveCircuit({
    parts: [bulb2, battery, bulb1],
    wires: [
      wire('return', bulb2.id, 1, battery.id, 1),
      wire('feed', battery.id, 0, bulb1.id, 0),
      wire('between', bulb1.id, 1, bulb2.id, 0),
    ],
  });
  const current = 6 / 24.25;
  near(reading(result, battery.id).currentA, current);
  for (const bulb of [bulb1, bulb2]) {
    assert.equal(reading(result, bulb.id).state, 'powered');
    near(reading(result, bulb.id).currentA, current);
    near(reading(result, bulb.id).voltageV, current * 12);
  }
});

test('parallel bulbs each receive the same voltage and their currents add at the battery', () => {
  const result = solveCircuit({
    parts: [battery, bulb1, bulb2],
    wires: [
      wire('feed-1', battery.id, 0, bulb1.id, 0),
      wire('feed-2', battery.id, 0, bulb2.id, 0),
      wire('return-1', bulb1.id, 1, battery.id, 1),
      wire('return-2', bulb2.id, 1, battery.id, 1),
    ],
  });
  for (const bulb of [bulb1, bulb2]) {
    near(reading(result, bulb.id).voltageV, 5.76);
    near(reading(result, bulb.id).currentA, 0.48);
  }
  near(reading(result, battery.id).currentA, 0.96);
});

test('a switch controls only the fan in a two-branch bulb and fan circuit', () => {
  const wires = [
    wire('bulb-feed', battery.id, 0, bulb1.id, 0),
    wire('bulb-return', bulb1.id, 1, battery.id, 1),
    wire('switch-feed', battery.id, 0, 'switch-1', 0),
    wire('switched-fan-feed', 'switch-1', 1, fan.id, 0),
    wire('fan-return', fan.id, 1, battery.id, 1),
  ];
  const simulate = (closed: boolean) => solveCircuit({
    parts: [battery, bulb1, fan, { id: 'switch-1', kind: 'switch', closed }],
    wires,
  });

  const opened = simulate(false);
  assert.equal(reading(opened, bulb1.id).state, 'powered');
  assert.equal(reading(opened, fan.id).state, 'off');
  near(reading(opened, bulb1.id).currentA, 6 / 12.25);
  assert.equal(reading(opened, fan.id).currentA, 0);
  near(reading(opened, 'switch-1').voltageV, 6 * 12 / 12.25);

  const closed = simulate(true);
  assert.equal(reading(closed, bulb1.id).state, 'powered');
  assert.equal(reading(closed, fan.id).state, 'powered');
  const branchVoltage = 6 * 8 / 8.25;
  near(reading(closed, 'switch-1').voltageV, 0);
  near(reading(closed, bulb1.id).currentA, branchVoltage / 12);
  near(reading(closed, fan.id).currentA, branchVoltage / 24);
  near(reading(closed, battery.id).currentA, branchVoltage / 12 + branchVoltage / 24);
});

test('loose wire ends and an open circuit pass no current', () => {
  const result = solveCircuit({
    parts: [battery, bulb1, fan, { id: 'switch-1', kind: 'switch', closed: false }],
    wires: [
      wire('feed', battery.id, 0, bulb1.id, 0),
      { id: 'hanging', ends: [contact(bulb1.id, 1), null] },
      { id: 'on-mat', ends: [null, null] },
    ],
  });
  assert.deepEqual(reading(result, battery.id), { state: 'idle', voltageV: 6, currentA: 0 });
  assert.deepEqual(reading(result, bulb1.id), { state: 'off', voltageV: 0, currentA: 0 });
  assert.deepEqual(reading(result, fan.id), { state: 'off', voltageV: 0, currentA: 0 });
  assert.deepEqual(reading(result, 'switch-1'), { state: 'open', voltageV: null, currentA: 0 });
});

test('direct shorts cut a battery out and removing the short restores its load', () => {
  const parts = [battery, bulb1, fan];
  const loadWires = [
    wire('send', battery.id, 0, bulb1.id, 0),
    wire('return', bulb1.id, 1, battery.id, 1),
  ];
  const shorted = solveCircuit({
    parts,
    wires: [...loadWires, wire('short', battery.id, 0, battery.id, 1)],
  });
  assert.deepEqual(shorted.shortedBatteries, [battery.id]);
  assert.deepEqual(reading(shorted, battery.id), { state: 'short-protected', voltageV: 0, currentA: 0 });
  assert.equal(reading(shorted, bulb1.id).state, 'off');
  assert.equal(reading(solveCircuit({ parts, wires: loadWires }), bulb1.id).state, 'powered');
});

test('a closed switch can short a battery without cutting power to a separate circuit', () => {
  const parts: Part[] = [battery, { id: 'battery-2', kind: 'battery' }, fan,
    { id: 'short-switch', kind: 'switch', closed: true }];
  const result = solveCircuit({
    parts,
    wires: [
      wire('short-in', battery.id, 0, 'short-switch', 0),
      wire('short-out', 'short-switch', 1, battery.id, 1),
      wire('fan-in', 'battery-2', 0, fan.id, 0),
      wire('fan-out', fan.id, 1, 'battery-2', 1),
    ],
  });
  assert.deepEqual(result.shortedBatteries, [battery.id]);
  assert.equal(reading(result, fan.id).state, 'powered');
  near(reading(result, fan.id).currentA, 6 / 24.25);
});

test('a second battery in series adds its voltage and internal resistance', () => {
  const result = solveCircuit({
    parts: [battery, { id: 'battery-2', kind: 'battery' }, bulb1],
    wires: [
      wire('batteries', battery.id, 1, 'battery-2', 0),
      wire('feed', battery.id, 0, bulb1.id, 0),
      wire('return', bulb1.id, 1, 'battery-2', 1),
    ],
  });
  near(reading(result, bulb1.id).currentA, 12 / 12.5);
  near(reading(result, bulb1.id).voltageV, 11.52);
  assert.deepEqual(result.shortedBatteries, []);
});

test('empty circuits and invalid IDs or terminals have predictable results', () => {
  assert.equal(solveCircuit({ parts: [], wires: [] }).readings.size, 0);
  assert.throws(() => solveCircuit({ parts: [bulb1, bulb1], wires: [] }), /duplicate part ID/);
  const loose: Wire = { id: 'duplicate', ends: [null, null] };
  assert.throws(() => solveCircuit({ parts: [], wires: [loose, loose] }), /duplicate wire ID/);
  assert.throws(() => solveCircuit({ parts: [battery], wires: [wire('dangling', battery.id, 0, 'missing', 0)] }), /Unknown part/);
  const malformed = { partId: battery.id, terminal: 2 } as unknown as Contact;
  assert.throws(() => solveCircuit({ parts: [battery], wires: [{ id: 'bad', ends: [malformed, null] }] }), /Invalid terminal/);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCommand, circuitStatus, EMPTY_BENCH, parseCommand, type Bench } from '../src/circuit/bench.ts';

function act(bench: Bench, input: string) {
  const command = parseCommand(input);
  assert.ok(command, `Expected a supported command: "${input}"`);
  return applyCommand(bench, command);
}

function loadBench() {
  return act(EMPTY_BENCH, 'Add a battery, a bulb, a fan, and two wires.').bench;
}

test('a spoken add command places each part and the two loose leads', () => {
  const bench = loadBench();
  assert.deepEqual(bench.devices, ['battery', 'bulb', 'fan']);
  assert.deepEqual(bench.wires, [
    { color: 'red', ends: [null, null] },
    { color: 'black', ends: [null, null] },
  ]);
  assert.deepEqual(circuitStatus(bench), { bulb: false, fan: false, shorted: false });
  assert.equal(act(bench, 'Add a light bulb.').bench, bench);
});

test('the quick connection lights the bulb and rewiring moves power to the fan', () => {
  let result = act(loadBench(), 'Connect the battery to the bulb.');
  assert.equal(circuitStatus(result.bench).bulb, true);
  assert.equal(circuitStatus(result.bench).fan, false);
  assert.match(result.message, /lights up/);
  result = act(result.bench, 'Move the wires from the bulb to the fan.');
  assert.equal(circuitStatus(result.bench).bulb, false);
  assert.equal(circuitStatus(result.bench).fan, true);
  assert.match(result.message, /starts spinning/);
  assert.equal(circuitStatus(act(result.bench, 'Disconnect the red wire.').bench).fan, false);
});

test('connecting one wire end at a time only powers a complete circuit', () => {
  let bench = loadBench();
  for (const command of [
    'Connect the red wire to the battery’s positive terminal.',
    'Attach the red wire to the positive terminal on the bulb.',
    'Plug the black wire into the battery minus post.',
  ]) {
    bench = act(bench, command).bench;
    assert.equal(circuitStatus(bench).bulb, false);
  }
  bench = act(bench, 'Connect the black wire to the bulb negative terminal.').bench;
  assert.equal(circuitStatus(bench).bulb, true);
});

test('missing parts and unsupported commands leave the bench intact', () => {
  const bench = act(EMPTY_BENCH, 'Give me a battery and a fan.').bench;
  assert.match(act(bench, 'Connect the battery to the fan').message, /Add two wires/);
  assert.match(act(bench, 'Connect the battery to the bulb').message, /Add the bulb/);
  assert.match(act(bench, 'Connect the red wire to the battery positive').message, /Add a red wire/);
  assert.equal(act(bench, 'Connect the battery to the fan').bench, bench);
  assert.equal(parseCommand('Add a battery and an Arduino.'), null);
  assert.equal(parseCommand('Make the fan faster.'), null);
});

test('a direct or two-wire short is rejected without changing the last valid circuit', () => {
  const fromBattery = act(loadBench(), 'Connect the red wire to the battery positive terminal').bench;
  const direct = act(fromBattery, 'Connect the red wire to the battery negative terminal');
  assert.match(direct.message, /short the battery/);
  assert.equal(direct.bench, fromBattery);

  let bench = act(fromBattery, 'Connect the red wire to the bulb positive terminal').bench;
  bench = act(bench, 'Connect the black wire to the bulb positive terminal').bench;
  const linked = act(bench, 'Connect the black wire to the battery negative terminal');
  assert.equal(linked.bench, bench);
  assert.match(linked.message, /short the battery/);
});

test('camera commands preserve parts and connections, and reset leaves the current view', () => {
  const powered = act(loadBench(), 'Power the fan').bench;
  const overhead = act(powered, 'Show me from above.').bench;
  assert.equal(overhead.view, 'overhead');
  assert.equal(overhead.wires, powered.wires);
  assert.equal(overhead.devices, powered.devices);
  const orbit = act(overhead, 'Switch to orbit view.').bench;
  assert.equal(orbit.view, 'orbit');
  const pov = act(orbit, 'Back to my view.').bench;
  assert.equal(pov.view, 'pov');
  assert.equal(circuitStatus(pov).fan, true);
  assert.deepEqual(act(orbit, 'Clear the bench.').bench, { devices: [], wires: [], view: 'orbit' });
});

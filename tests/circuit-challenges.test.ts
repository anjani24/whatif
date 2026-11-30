import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHALLENGES, challengeToolAction, parseChallengeCommand } from '../src/circuit/challenges.ts';
import { controlChallenge, createBenchSession, readChallengeScores, totalScore, updateBenchSession, type BenchSession } from '../src/circuit/challengeSession.ts';
import { editBench, type PlayableBench } from '../src/circuit/playableBench.ts';
import { solveCircuit } from '../src/circuit/sandbox.ts';

const fixtures: string[][] = [
  ['Battery 1 positive|Switch 1 A', 'Switch 1 B|Bulb 1 A', 'Bulb 1 B|Battery 1 negative',
    'Battery 1 positive|Switch 2 A', 'Switch 2 B|Fan 1 A', 'Fan 1 B|Battery 1 negative'],
  ['Battery 1 positive|Resistor 1 A', 'Resistor 1 B|LED 1 anode', 'LED 1 cathode|Battery 1 negative'],
  ['Battery 1 positive|Bulb 1 A', 'Bulb 1 B|Bulb 2 A', 'Bulb 1 B|Bulb 3 A',
    'Bulb 2 B|Battery 1 negative', 'Bulb 3 B|Battery 1 negative'],
  ['Battery 1 positive|Bulb 1 A', 'Bulb 1 B|Resistor 1 A', 'Resistor 1 B|Battery 1 negative',
    'Bulb 1 B|Switch 1 A', 'Switch 1 B|Battery 1 negative'],
];

function benchCommand(state: BenchSession, text: string) {
  const edited = editBench(state.bench, { type: 'command', text });
  assert.doesNotMatch(edited.message, /didn’t recognize|not on the bench|choose|which/i, text);
  return updateBenchSession(state, edited.bench, state.revision + Number(edited.bench !== state.bench), edited.message, text);
}

function applyFixture(state: BenchSession, fixture: string[]) {
  return fixture.reduce((current, line, index) => {
    const [a, b] = line.split('|');
    return benchCommand(benchCommand(current, `Connect wire ${index + 1} end A to ${a}`), `Connect wire ${index + 1} end B to ${b}`);
  }, state);
}

function read(bench: PlayableBench, id: string) {
  return solveCircuit(bench.circuit).readings.get(id)!;
}

test('all five challenge objectives and design bonuses pass through typed bench actions', () => {
  let state = benchCommand(createBenchSession(readChallengeScores(null)), 'Add a bulb');
  const freePlay = state.bench;
  for (let index = 0; index < CHALLENGES.length; index += 1) {
    state = controlChallenge(state, { type: 'start', index });
    const unfinished = controlChallenge(state, { type: 'check' });
    assert.equal(unfinished.run?.result?.passed, false, CHALLENGES[index].title);
    if (index < fixtures.length) state = applyFixture(state, fixtures[index]);
    if (index === 1) state = benchCommand(state, 'Set Battery 1 to four volts.');
    if (index === 3) state = benchCommand(state, 'Set Resistor 1 to 22 ohms.');
    if (index === 4) {
      state = benchCommand(benchCommand(state, 'Place red probe on Fan 1 terminal B'), 'Place black probe on Battery 1 negative');
      state = controlChallenge(state, { type: 'record' });
      assert.ok((state.run?.diagnostic ?? 0) > 5);
      state = benchCommand(state, 'Connect wire five end B to Battery 1 negative');
    }
    state = controlChallenge(state, { type: 'check' });
    assert.equal(state.run?.result?.total, 100, state.message);
  }
  assert.equal(totalScore(state.scores), 500);
  state = controlChallenge(state, { type: 'exit' });
  assert.equal(state.bench, freePlay);
  assert.deepEqual(readChallengeScores(JSON.stringify(state.scores)), [100, 100, 100, 100, 100]);
});

test('independent switches and split currents catch plausible wrong layouts', () => {
  let state = controlChallenge(createBenchSession(readChallengeScores(null)), { type: 'start', index: 0 });
  state = applyFixture(state, fixtures[0]);
  state = benchCommand(state, 'Connect wire 4 end B to Switch 1 A');
  state = benchCommand(state, 'Connect wire 5 end A to Switch 1 B');
  assert.equal(controlChallenge(state, { type: 'check' }).run?.result?.passed, false);
  state = controlChallenge(state, { type: 'start', index: 2 });
  state = applyFixture(state, fixtures[2]);
  state = benchCommand(benchCommand(state, 'Connect wire 2 end A to Battery 1 positive'), 'Connect wire 3 end A to Battery 1 positive');
  assert.equal(controlChallenge(state, { type: 'check' }).run?.result?.passed, false);
});

test('the LED solver distinguishes reverse, targeted, and excessive current', () => {
  const starting = controlChallenge(createBenchSession(readChallengeScores(null)), { type: 'start', index: 1 });
  const forward = benchCommand(applyFixture(starting, fixtures[1]), 'Set Battery 1 to 4 volts');
  assert.ok(Math.abs(read(forward.bench, 'led-1').currentA! - 2 / 225.25) < 0.0000001);
  const reversed = benchCommand(benchCommand(forward, 'Connect wire 2 end B to LED 1 cathode'), 'Connect wire 3 end A to LED 1 anode');
  assert.equal(read(reversed.bench, 'led-1').currentA, 0);
  assert.equal(controlChallenge(reversed, { type: 'check' }).run?.result?.passed, false);
  const overloaded = benchCommand(forward, 'Set resistor 1 to 10 ohms');
  assert.equal(read(overloaded.bench, 'led-1').state, 'overloaded');
  assert.equal(controlChallenge(overloaded, { type: 'check' }).run?.result?.passed, false);
});

test('a dimmer must stay lit and a repair requires evidence from before the fix', () => {
  let state = controlChallenge(createBenchSession(readChallengeScores(null)), { type: 'start', index: 3 });
  state = applyFixture(state, fixtures[3].slice(0, 3));
  assert.equal(controlChallenge(state, { type: 'check' }).run?.result?.passed, false);
  state = controlChallenge(state, { type: 'start', index: 4 });
  const repaired = benchCommand(state, 'Connect wire 5 end B to Battery 1 negative');
  assert.match(controlChallenge(repaired, { type: 'check' }).message, /Record the diagnostic/);
  assert.equal(controlChallenge(repaired, { type: 'record' }).run?.diagnostic, null);
});

test('hints reduce the attempt score without lowering a previous best', () => {
  let state = controlChallenge(createBenchSession(readChallengeScores('[100,0,0,0,0]')), { type: 'start', index: 0 });
  state = controlChallenge(state, { type: 'hint' });
  state = controlChallenge(state, { type: 'hint' });
  state = controlChallenge(applyFixture(state, fixtures[0]), { type: 'check' });
  assert.deepEqual([state.run?.result?.total, state.run?.result?.hintPoints, state.scores[0]], [90, 5, 100]);
  assert.deepEqual(parseChallengeCommand('Start challenge four.'), { type: 'start', index: 3 });
  assert.deepEqual(parseChallengeCommand('Why did I lose points?'), { type: 'score' });
  assert.equal(challengeToolAction({ action: 'start', challenge: 6 }), null);
});

test('challenge voice commands accept individual wire edits and block automatic wiring', () => {
  const session = controlChallenge(createBenchSession(readChallengeScores(null)), { type: 'start', index: 0 });
  const bench = session.bench;
  const command = (text: string) => editBench(bench, { type: 'command', text, challenge: true });
  assert.equal(command('Connect the battery to the bulb.').bench, bench);
  assert.match(command('Power the bulb.').message, /Build the connections yourself/);
  assert.equal(command('Why is the fan off?').unrecognized, true);
  const individual = command('Connect wire 1 end A to Battery 1 positive.');
  assert.deepEqual(individual.bench.circuit.wires[0].ends, [{ partId: 'battery-1', terminal: 0 }, null]);
  assert.equal(individual.bench.circuit.wires.slice(1).every(({ ends }) => ends.every((end) => end === null)), true);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptySandbox, parseSandboxCommand, reagents, updateSandbox } from './sandbox.ts';

const run = (bench, command) => updateSandbox(bench, parseSandboxCommand(command));

test('starts with a stocked shelf and empty room-temperature vessel', () => {
  assert.equal(reagents.length, 12);
  assert.deepEqual(emptySandbox.contents, {});
  assert.equal(emptySandbox.condition, null);
});

test('nitrogen and oxygen remain mixed until a linked virtual spark is applied', () => {
  let bench = run(emptySandbox, 'add oxygen with nitrogen');
  assert.deepEqual(bench.contents, { O2: 1, N2: 1 });
  assert.match(bench.results[0].observation, /remain mixed/);
  bench = run(bench, 'link switch to spark');
  assert.equal(bench.condition, null);
  bench = run(bench, 'toggle switch');
  assert.deepEqual(bench.contents, { NO: 2 });
  assert.equal(bench.condition, 'spark');
  assert.equal(bench.results[0].equation, 'N₂ + O₂ ⇌ 2 NO');
  bench = run(bench, 'toggle switch');
  assert.equal(bench.condition, null);
  assert.equal(run(bench, 'reset'), emptySandbox);
});

test('a second addition completes precipitation and retains the products', () => {
  let bench = run(emptySandbox, 'mix CuSO4 + NaOH');
  assert.deepEqual(bench.contents, { CuSO4: 1, NaOH: 1 });
  bench = run(bench, 'add sodium hydroxide');
  assert.deepEqual(bench.contents, { 'Cu(OH)2': 1, Na2SO4: 1 });
  assert.equal(bench.results[0].effect, 'precipitate');
  assert.equal(run(bench, 'add NaCl with unknown').contents, bench.contents);
});

test('typed formulas outside the shelf stay on the bench with an explicit model limit', () => {
  const bench = run(emptySandbox, 'Add C6H12O6 AND water');
  assert.deepEqual(bench.contents, { C6H12O6: 1, H2O: 1 });
  assert.match(bench.results[0].observation, /no reaction data/);
  assert.equal(parseSandboxCommand('add Xx2'), undefined);
  assert.deepEqual(run(emptySandbox, 'add CO with Co').contents, { CO: 1, Co: 1 });
});

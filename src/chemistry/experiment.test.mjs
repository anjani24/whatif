import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialBench, parseCommand, reduceBench, samples } from './experiment.ts';

test('adding bottles leaves results hidden until indicator is applied', () => {
  const added = reduceBench(initialBench, { type: 'add', sample: 'lemon juice' });
  assert.deepEqual(initialBench.cups, {});
  assert.deepEqual(added.cups, { 'lemon juice': 'untested' });
  assert.equal(reduceBench(added, { type: 'add', sample: 'lemon juice' }).cups, added.cups);
  assert.equal(reduceBench(added, { type: 'test', sample: 'distilled water' }).cups, added.cups);
});

test('typed commands compare acidic, neutral and basic results and reset', () => {
  let bench = initialBench;
  const fixtures = [
    ['lemon juice', 'pH 2 (acidic)', 'red'],
    ['distilled water', 'pH 7 (neutral)', 'green'],
    ['baking soda solution', 'pH 9 (basic)', 'blue'],
  ];
  for (const [sample, reading, color] of fixtures) {
    bench = reduceBench(bench, parseCommand(`  ADD   ${sample}  `));
    bench = reduceBench(bench, parseCommand(`apply indicator to ${sample}`));
    assert.ok(bench.message.includes(reading));
    assert.ok(bench.message.includes(color));
  }
  assert.deepEqual(bench.cups, {
    'lemon juice': 'tested', 'distilled water': 'tested', 'baking soda solution': 'tested',
  });
  assert.equal(reduceBench(bench, parseCommand('add bleach')).cups, bench.cups);
  assert.deepEqual(reduceBench(bench, parseCommand('reset')).cups, {});
  assert.equal(Object.keys(samples).length, 3);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentText, flowDirection, voltageText } from '../src/circuit/inspection.ts';
import { applyLiveEdit } from '../src/circuit/liveActions.ts';
import { editBench, NEW_BENCH } from '../src/circuit/playableBench.ts';

test('inspection and overlay commands leave wiring and probe selection intact', () => {
  const added = editBench(NEW_BENCH, { type: 'add', items: ['fan', 'fan', 'wire'] }).bench;
  const selected = editBench(added, { type: 'select', end: { wireId: 'wire-1', end: 0 } }).bench;
  const command = (text: string, bench = selected) => editBench(bench, { type: 'command', text });
  assert.match(command('Inspect the fan.').message, /Which fan/);
  assert.equal(command('Inspect fan zero.').bench, selected);
  const inspected = command('Inspect Fan two.').bench;
  assert.equal(inspected.inspectedPartId, 'fan-2');
  assert.equal(inspected.selected, selected.selected);
  const shown = command('Show current.', inspected).bench;
  assert.deepEqual(shown.overlays, ['current']);
  assert.equal(shown.circuit, selected.circuit);
  assert.equal(command('Show current.', shown).bench, shown);
  assert.deepEqual(command('Hide overlays.', shown).bench.overlays, []);
  assert.equal(command('Close inspector.', shown).bench.inspectedPartId, null);
  assert.equal(editBench(shown, { type: 'remove_part', partId: 'fan-2' }).bench.inspectedPartId, null);
  const reset = editBench(shown, { type: 'reset' }).bench;
  assert.equal(reset.inspectedPartId, null);
  assert.deepEqual(reset.overlays, ['current']);
});

test('Gemini uses the same inspected component and overlays and rejects invalid batches', () => {
  const result = applyLiveEdit(NEW_BENCH, 0, { revision: 0, actions: [
    { op: 'add', kind: 'fan', count: 1 },
    { op: 'overlay', layer: 'voltage', visible: true },
    { op: 'inspect', partId: 'fan-1' },
  ] });
  assert.equal(result.response.snapshot.inspectedPartId, 'fan-1');
  assert.deepEqual(result.response.snapshot.overlays, ['voltage']);
  const invalid = applyLiveEdit(result.bench, 1, { revision: 1, actions: [
    { op: 'close_inspector' },
    { op: 'overlay', layer: 'current', visible: 'true' },
  ] });
  assert.equal(invalid.response.status, 'invalid_argument');
  assert.equal(invalid.bench, result.bench);
});

test('electrical formatting distinguishes zero, unknown, and reversed direction', () => {
  assert.equal(currentText(0), '0.000 A');
  assert.equal(currentText(null), 'Not measured');
  assert.equal(voltageText(null), 'No shared reference');
  assert.equal(voltageText(-5.818), '-5.82 V');
  assert.equal(flowDirection({ id: 'fan-1', kind: 'fan' }, -0.242).label, 'B to A');
  assert.equal(flowDirection({ id: 'battery-1', kind: 'battery' }, 0.727).label, 'Negative to positive');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentLab, spokenDestination } from '../src/labs/routes.ts';

test('clean paths and earlier shared bookmarks resolve to the intended labs', () => {
  assert.equal(currentLab('/'), 'lobby');
  assert.equal(currentLab('/circuit/'), 'circuit');
  assert.equal(currentLab('/chemistry'), 'chemistry');
  assert.equal(currentLab('/physics/'), 'physics');
  assert.equal(currentLab('/junior/'), 'junior');
  assert.equal(currentLab('/src/junior/'), 'junior');
  assert.equal(currentLab('/src/chemistry/index.html'), 'chemistry');
  assert.equal(currentLab('/', '#bench'), 'circuit');
  assert.equal(currentLab('/', '#cricket'), 'physics');
});

test('voice can select each lab or return to the lobby', () => {
  assert.equal(spokenDestination('Please open the Circuit Bench.  '), 'circuit');
  assert.equal(spokenDestination('Take me to the chemistry lab'), 'chemistry');
  assert.equal(spokenDestination('Open Earth–Moon Cricket'), 'physics');
  assert.equal(spokenDestination('Open Kids Lab'), 'junior');
  assert.equal(spokenDestination('Take me back to the lobby.'), 'lobby');
  assert.equal(spokenDestination('Go home.'), 'lobby');
  assert.equal(spokenDestination('physics lab kholo'), 'physics');
  assert.equal(spokenDestination('केमिस्ट्री लैब खोलो।'), 'chemistry');
});

test('navigation ignores circuit edits and camera commands', () => {
  for (const command of ['Close the switch', 'Open the switch', 'Launch', 'Show me the shelf', 'Back to the bench',
    'Measure voltage across the bulb', 'What is a physics lab?']) {
    assert.equal(spokenDestination(command), null, command);
  }
});

import { editBench, PART_LIMIT, WIRE_LIMIT, partName, wireColor, type ItemKind, type PlayableBench } from './playableBench.ts';
import { solveCircuit } from './sandbox.ts';

const kinds: readonly ItemKind[] = ['battery', 'bulb', 'fan', 'switch', 'wire'];
const maxActions = 24;

export function liveSnapshot(bench: PlayableBench, revision: number) {
  const { readings, shortedBatteries } = solveCircuit(bench.circuit);
  return {
    revision,
    view: bench.view,
    limits: { parts: PART_LIMIT, wires: WIRE_LIMIT },
    parts: bench.circuit.parts.map((part) => ({
      ...part, label: partName(part), reading: readings.get(part.id),
      terminals: part.kind === 'battery' ? ['positive', 'negative'] : ['A', 'B'],
    })),
    wires: bench.circuit.wires.map((wire) => ({ ...wire, color: wireColor(wire.id, bench).name })),
    selected: bench.selected,
    shortedBatteries,
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function numberEnd(value: unknown): value is 0 | 1 {
  return value === 0 || value === 1;
}

function validationError(message: string): never {
  throw new Error(message);
}

/** The voice gateway can request actions. Only this code can apply them to a bench. */
export function applyLiveEdit(bench: PlayableBench, revision: number, request: unknown) {
  const failed = (status: string, message: string) => ({
    bench,
    revision,
    response: { status, retryable: false, message, snapshot: liveSnapshot(bench, revision) },
  });
  if (!record(request) || !Number.isSafeInteger(request.revision) || !Array.isArray(request.actions)
    || request.actions.length < 1 || request.actions.length > maxActions) {
    return failed('invalid_argument', 'Send a bench revision and 1–24 actions.');
  }
  if (request.revision !== revision) {
    return failed('stale_bench', 'The bench changed. Ask the student to repeat the command using the current bench.');
  }

  let next = bench;
  for (const [index, action] of request.actions.entries()) {
    if (!record(action)) return failed('invalid_argument', `Action ${index + 1} is missing an operation.`);
    try {
      switch (action.op) {
        case 'add': {
          const { kind, count } = action;
          if (typeof kind !== 'string' || !kinds.includes(kind as ItemKind)
            || typeof count !== 'number' || !Number.isSafeInteger(count) || count < 1 || count > WIRE_LIMIT) {
            validationError('Choose a supported part and a positive whole-number count.');
          }
          const result = editBench(next, { type: 'add', items: new Array<ItemKind>(count).fill(kind as ItemKind) });
          if (result.bench === next) validationError(result.message);
          next = result.bench;
          break;
        }
        case 'attach':
        case 'detach': {
          const { wireId, end } = action;
          if (typeof wireId !== 'string' || !numberEnd(end)
            || !next.circuit.wires.some((wire) => wire.id === wireId)) {
            validationError('Choose a wire from the bench and end 0 (A) or 1 (B).');
          }
          const targeting = { ...next, selected: { wireId, end } };
          if (action.op === 'detach') {
            next = editBench(targeting, { type: 'detach' }).bench;
            break;
          }
          const { partId, terminal } = action;
          if (typeof partId !== 'string' || !numberEnd(terminal)
            || !next.circuit.parts.some((part) => part.id === partId)) {
            validationError('Choose an existing part and terminal 0 or 1.');
          }
          next = editBench(targeting, { type: 'attach', contact: { partId, terminal } }).bench;
          break;
        }
        case 'set_switch': {
          const { partId, closed } = action;
          const part = next.circuit.parts.find((item) => item.id === partId);
          if (part?.kind !== 'switch' || typeof closed !== 'boolean') validationError('Choose an existing switch and an explicit open or closed state.');
          if (part.closed !== closed) next = editBench(next, { type: 'toggle', partId: part.id }).bench;
          break;
        }
        case 'view':
          if (action.view !== 'pov' && action.view !== 'orbit' && action.view !== 'overhead') validationError('Choose POV, Orbit, or Overhead.');
          if (next.view !== action.view) next = { ...next, view: action.view };
          break;
        default:
          validationError('That operation is not available. Inspect the bench or ask a question.');
      }
    } catch (error) {
      return failed('invalid_argument', `Action ${index + 1}: ${error instanceof Error ? error.message : 'Invalid operation.'} No changes applied.`);
    }
  }

  const nextRevision = revision + Number(next !== bench);
  const snapshot = liveSnapshot(next, nextRevision);
  return {
    bench: next,
    revision: nextRevision,
    response: {
      status: 'ok', retryable: false,
      message: snapshot.shortedBatteries.length
        ? 'Bench updated. Battery protection is active because the battery is shorted.'
        : next === bench ? 'The bench already matches the requested settings.' : 'Bench updated.',
      snapshot,
    },
  };
}

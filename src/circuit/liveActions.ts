import { BENCH_ITEMS, editBench, OVERLAY_LAYERS, PART_LIMIT, WIRE_LIMIT, partName, readMeter, terminalName, wireColor, type ItemKind, type PlayableBench } from './playableBench.ts';
import { BATTERY_RANGE, RESISTOR_PRESETS, batteryVoltage, solveCircuit } from './sandbox.ts';

export const MAX_LIVE_ACTIONS = 48;

export function liveSnapshot(bench: PlayableBench, revision: number) {
  const { readings, shortedBatteries, voltageBetween } = solveCircuit(bench.circuit);
  return {
    revision,
    view: bench.view,
    location: bench.location,
    overlays: bench.overlays,
    inspectedPartId: bench.inspectedPartId,
    limits: { parts: PART_LIMIT, wires: WIRE_LIMIT },
    nextNumbers: bench.nextNumbers,
    parts: bench.circuit.parts.map((part) => ({
      ...part, ...(part.kind === 'battery' ? { voltage: batteryVoltage(part) } : {}),
      label: partName(part), reading: readings.get(part.id), terminals: [terminalName(part, 0), terminalName(part, 1)],
    })),
    wires: bench.circuit.wires.map((wire) => ({ ...wire, color: wireColor(wire.id, bench).name })),
    selected: bench.selected,
    meter: bench.meter && { ...bench.meter, ...readMeter(bench.meter, voltageBetween) },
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
    response: { status, retryable: false, message, acceptedActions: 0, snapshot: liveSnapshot(bench, revision) },
  });
  if (!record(request) || !Number.isSafeInteger(request.revision) || !Array.isArray(request.actions)
    || request.actions.length < 1 || request.actions.length > MAX_LIVE_ACTIONS) {
    return failed('invalid_argument', `Send a bench revision and 1–${MAX_LIVE_ACTIONS} actions.`);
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
          if (typeof kind !== 'string' || !BENCH_ITEMS.includes(kind as ItemKind)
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
        case 'remove_part':
        case 'remove_wire': {
          const isPart = action.op === 'remove_part';
          const id = isPart ? action.partId : action.wireId;
          if (typeof id !== 'string') validationError('Choose the exact part or wire ID to remove.');
          const result = editBench(next, isPart
            ? { type: 'remove_part', partId: id } : { type: 'remove_wire', wireId: id });
          if (result.bench === next) validationError(result.message);
          next = result.bench;
          break;
        }
        case 'reset':
          next = editBench(next, { type: 'reset' }).bench;
          break;
        case 'set_voltage':
        case 'set_resistance': {
          const { partId, value } = action;
          if (typeof partId !== 'string' || typeof value !== 'number' || !Number.isFinite(value)) {
            validationError('Choose an exact part ID and a numeric setting.');
          }
          const part = next.circuit.parts.find(({ id }) => id === partId);
          if (action.op === 'set_voltage') {
            if (part?.kind !== 'battery' || value < BATTERY_RANGE.min || value > BATTERY_RANGE.max || value % BATTERY_RANGE.step !== 0) {
              validationError('Set an existing battery to 1–12 V in half-volt steps.');
            }
          } else if (part?.kind !== 'resistor' || !RESISTOR_PRESETS.some((ohms) => ohms === value)) {
            validationError('Choose an existing resistor and a supported resistance preset.');
          }
          next = editBench(next, { type: action.op, partId, value }).bench;
          break;
        }
        case 'add_meter':
        case 'remove_meter':
          next = editBench(next, { type: action.op }).bench;
          break;
        case 'measure_voltage':
        case 'place_probe': {
          const { partId } = action;
          if (typeof partId !== 'string') validationError('Choose the exact part ID for the voltage measurement.');
          let request;
          if (action.op === 'measure_voltage') {
            request = { type: 'measure_voltage', partId } as const;
          } else {
            const { probe, terminal } = action;
            if ((probe !== 'red' && probe !== 'black') || !numberEnd(terminal)) {
              validationError('Choose a red or black probe and terminal 0 or 1.');
            }
            request = { type: 'place_probe', probe, contact: { partId, terminal } } as const;
          }
          const result = editBench(next, request);
          if (result.bench === next) validationError(result.message);
          next = result.bench;
          break;
        }
        case 'location':
          if (action.location !== 'bench' && action.location !== 'shelf') validationError('Choose the bench or the tool shelf.');
          next = editBench(next, { type: 'location', location: action.location }).bench;
          break;
        case 'overlay': {
          const layer = action.layer === 'all' ? 'all' : OVERLAY_LAYERS.find((candidate) => candidate === action.layer);
          if (!layer || typeof action.visible !== 'boolean') validationError('Choose an overlay and whether to show it.');
          next = editBench(next, { type: 'overlay', layer, visible: action.visible }).bench;
          break;
        }
        case 'inspect':
          if (typeof action.partId !== 'string' || !next.circuit.parts.some(({ id }) => id === action.partId)) {
            validationError('Choose an existing part to inspect.');
          }
          next = editBench(next, { type: 'inspect', partId: action.partId }).bench;
          break;
        case 'close_inspector':
          next = editBench(next, { type: 'inspect', partId: null }).bench;
          break;
        case 'view':
          if (action.view !== 'pov' && action.view !== 'orbit' && action.view !== 'overhead') validationError('Choose POV, Orbit, or Overhead.');
          if (next.view !== action.view || next.location !== 'bench') next = { ...next, view: action.view, location: 'bench' };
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
      acceptedActions: request.actions.length,
      message: snapshot.shortedBatteries.length
        ? 'Bench updated. Battery protection is active because the battery is shorted.'
        : next === bench ? 'The bench already matches the requested settings.'
          : request.actions.length === 1 ? 'Bench updated.' : `Bench updated. ${request.actions.length} actions accepted.`,
      snapshot,
    },
  };
}

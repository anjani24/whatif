import { editBench, NEW_BENCH, readMeter, type ItemKind, type PlayableBench } from './playableBench.ts';
import { solveCircuit, type Circuit, type Contact } from './sandbox.ts';

export const CHALLENGES = [
  {
    title: 'Independent controls',
    goal: 'Give the bulb and fan their own switches. Each must work independently in all four switch combinations.',
    bonus: 'Use only the five starter parts and six fully connected wires.',
    hints: ['Give each device its own path between the battery terminals.', 'Put one switch in series with each device.', 'Each path needs three wires: battery to switch, switch to device, and device back to the battery.'],
    items: ['battery', 'bulb', 'fan', 'switch', 'switch'], wires: 6,
  },
  {
    title: 'Protect the LED',
    goal: 'Make the LED conduct between 8 and 12 mA using a resistor in series.',
    bonus: 'Use only the three starter parts and three fully connected wires.',
    hints: ['The LED’s anode should face the positive side of the circuit.', 'Put the LED and resistor in the same loop. Changing the resistor or battery changes the current.', 'Try 4 V with the 220 Ω resistor. The LED has a forward drop of about 2 V.'],
    items: ['battery', 'led', 'resistor'], wires: 3,
  },
  {
    title: 'Split the current',
    goal: 'Light all three bulbs. One bulb must carry twice the current of each of the other two, within 5%.',
    bonus: 'Use only the four starter parts and five fully connected wires.',
    hints: ['Two identical bulbs divide current equally when they are in parallel.', 'The third bulb needs to be upstream or downstream of both parallel paths.', 'Build a split after one bulb. The two branches reunite at the other battery terminal.'],
    items: ['battery', 'bulb', 'bulb', 'bulb'], wires: 5,
  },
  {
    title: 'Two-level dimmer',
    goal: 'Use one switch to make the bulb current at least 30% higher in one position than the other. Keep the bulb lit in both positions at the same battery setting.',
    bonus: 'Use only the four starter parts and five fully connected wires.',
    hints: ['Build a path that still conducts when the switch is open.', 'Put a resistor in series with the bulb. The switch can provide another path around the resistor.', 'Bridge the resistor’s two terminals with the switch, keeping the switch out of the direct path across the battery.'],
    items: ['battery', 'bulb', 'switch', 'resistor'], wires: 5,
  },
  {
    title: 'Diagnose the fault',
    goal: 'With the switch closed and the fan stopped, record the voltage between Fan 1 terminal B and battery negative. Repair the fan so its switch controls only the fan.',
    bonus: 'Reuse all four original parts and all five original wires.',
    hints: ['A bulb that lights tells you the battery can supply current.', 'Measure from the fan’s return terminal to battery negative. A working return wire should have almost no voltage across it.', 'Trace Wire 5 from Fan 1 terminal B. Check which battery terminal it reaches.'],
    items: ['battery', 'bulb', 'switch', 'fan'], wires: 5,
  },
] as const satisfies readonly { title: string; goal: string; bonus: string; hints: readonly string[]; items: readonly ItemKind[]; wires: number }[];

export type ChallengeAction =
  | { type: 'start'; index: number }
  | { type: 'catalog' | 'close' | 'goal' | 'hint' | 'check' | 'score' | 'record' | 'restart' | 'next' | 'exit' };
const challengeControls = ['catalog', 'close', 'goal', 'hint', 'check', 'score', 'record', 'restart', 'next', 'exit'] as const;

export function challengeToolAction(input: unknown): ChallengeAction | null {
  if (!input || typeof input !== 'object' || !('action' in input)) return null;
  if (input.action === 'start' && 'challenge' in input && typeof input.challenge === 'number'
    && Number.isInteger(input.challenge) && input.challenge >= 1 && input.challenge <= CHALLENGES.length) {
    return { type: 'start', index: input.challenge - 1 };
  }
  const type = challengeControls.find((item) => item === input.action);
  return type ? { type } : null;
}

export type ChallengeScore = {
  passed: boolean; objectivePoints: number; designPoints: number; hintPoints: number; total: number; feedback: string;
};
export type ChallengeRun = { index: number; hintsUsed: number; diagnostic: number | null; reusedOriginalParts: boolean; result: ChallengeScore | null };
const contact = (partId: string, terminal: 0 | 1): Contact => ({ partId, terminal });

export function startChallenge(index: number, previous: PlayableBench) {
  const challenge = CHALLENGES[index];
  const bench = editBench({ ...NEW_BENCH, view: previous.view, overlays: previous.overlays }, {
    type: 'add', items: [...challenge.items, ...Array<ItemKind>(challenge.wires).fill('wire')],
  }).bench;
  if (index !== 4) return bench;
  const positive = contact('battery-1', 0);
  const negative = contact('battery-1', 1);
  const ends = [
    [positive, contact('bulb-1', 0)], [contact('bulb-1', 1), negative],
    [positive, contact('switch-1', 0)], [contact('switch-1', 1), contact('fan-1', 0)],
    [contact('fan-1', 1), positive],
  ] as const;
  const closed = editBench(bench, { type: 'toggle', partId: 'switch-1' }).bench;
  return editBench({ ...closed, circuit: {
    ...closed.circuit, wires: closed.circuit.wires.map((wire, wireIndex) => ({ ...wire, ends: ends[wireIndex] })),
  } }, { type: 'add_meter' }).bench;
}

type Solved = ReturnType<typeof solveCircuit>;
const current = (result: Solved, id: string) => Math.abs(result.readings.get(id)?.currentA ?? 0);
const powered = (result: Solved, id: string) => result.readings.get(id)?.state === 'powered';
const safe = (result: Solved) => result.shortedBatteries.length === 0 &&
  ![...result.readings.values()].some(({ state }) => state === 'overloaded');

function switches(circuit: Circuit, first: boolean, second = false) {
  return solveCircuit({ ...circuit, parts: circuit.parts.map((part) =>
    part.kind === 'switch' && part.id === 'switch-1' ? { ...part, closed: first }
      : part.kind === 'switch' && part.id === 'switch-2' ? { ...part, closed: second } : part) });
}

function seriesResistor(circuit: Circuit, result: Solved) {
  const ledAmps = current(result, 'led-1');
  return circuit.parts.some((part) => {
    if (part.kind !== 'resistor' || Math.abs(current(result, part.id) - ledAmps) > 0.00001) return false;
    const opened = solveCircuit({
      parts: circuit.parts.filter(({ id }) => id !== part.id),
      wires: circuit.wires.filter(({ ends }) => ends.every((end) => end?.partId !== part.id)),
    });
    return !powered(opened, 'led-1') && current(opened, 'led-1') < 0.000001;
  });
}

export function recordDiagnosis(bench: PlayableBench) {
  const { parts } = bench.circuit;
  const on = parts.some((part) => part.kind === 'switch' && part.id === 'switch-1' && part.closed);
  if (!on || !parts.some(({ id }) => id === 'fan-1') || !parts.some(({ id }) => id === 'battery-1')) return null;
  const result = solveCircuit(bench.circuit);
  const meter = bench.meter;
  if (!meter?.red || !meter.black || !safe(result) || powered(result, 'fan-1')) return null;
  const fanReturn = contact('fan-1', 1);
  const batteryNegative = contact('battery-1', 1);
  const isDiagnosticPair = (red: Contact, black: Contact) =>
    result.sameNode(red, fanReturn) && result.sameNode(black, batteryNegative);
  if (!isDiagnosticPair(meter.red, meter.black) && !isDiagnosticPair(meter.black, meter.red)) return null;
  const { voltageV } = readMeter(meter, result.voltageBetween);
  return voltageV !== null && Math.abs(voltageV) >= 1 ? voltageV : null;
}

function objective(run: ChallengeRun, circuit: Circuit, result: Solved): string | null {
  if (!safe(result)) return 'Clear battery shorts and LED overloads before checking the circuit.';
  switch (run.index) {
    case 0: {
      const states = [[false, false], [true, false], [false, true], [true, true]] as const;
      const tested = states.map(([a, b]) => switches(circuit, a, b));
      if (!tested.every(safe)) return 'One switch combination causes a short or overload.';
      const [off, first, second, both] = tested.map((state) => Number(powered(state, 'bulb-1')) + 2 * Number(powered(state, 'fan-1')));
      return off === 0 && both === 3 && (first === 1 && second === 2 || first === 2 && second === 1)
        ? null : 'Each switch must control exactly one device, with both devices off when both switches are open.';
    }
    case 1: {
      const milliamps = current(result, 'led-1') * 1000;
      if (milliamps < 8 || milliamps > 12) return `LED 1 is at ${milliamps.toFixed(1)} mA. Aim for 8–12 mA in the forward direction.`;
      return seriesResistor(circuit, result) ? null : 'LED 1 needs a resistor carrying the same current in its series path.';
    }
    case 2: {
      const amps = ['bulb-1', 'bulb-2', 'bulb-3'].map((id) => current(result, id)).sort((a, b) => a - b);
      const [first, second, high] = amps;
      return first > 0.001 && [first, second].every((amp) => Math.abs(high / (2 * amp) - 1) <= 0.05)
        ? null : 'All three bulbs must light, with one carrying twice the current of each of the other two.';
    }
    case 3: {
      const off = switches(circuit, false);
      const on = switches(circuit, true);
      if (!safe(off) || !safe(on)) return 'Make both switch positions safe from shorts and overloads.';
      const [dim, bright] = [current(off, 'bulb-1'), current(on, 'bulb-1')].sort((a, b) => a - b);
      return dim > 0.001 && bright >= dim * 1.3 ? null
        : `The two readings are ${dim.toFixed(3)} A and ${bright.toFixed(3)} A. Keep both lit with at least a 30% increase.`;
    }
    default: {
      if (run.diagnostic === null) return 'Record the diagnostic voltage while the fault is still present. Restart to restore the fault if needed.';
      const off = switches(circuit, false);
      const on = switches(circuit, true);
      return safe(off) && safe(on) && powered(off, 'bulb-1') && powered(on, 'bulb-1')
        && !powered(off, 'fan-1') && powered(on, 'fan-1')
        ? null : 'The bulb must stay lit with the fan switch open or closed. The fan must run only when it is closed.';
    }
  }
}

export function checkChallenge(run: ChallengeRun, bench: PlayableBench): ChallengeScore {
  const { circuit } = bench;
  const challenge = CHALLENGES[run.index];
  const failed = objective(run, circuit, solveCircuit(circuit));
  const passed = failed === null;
  const cleanWiring = circuit.wires.length === challenge.wires && circuit.wires.every(({ ends }) => ends.every(Boolean));
  const starterParts = new Set(startChallenge(run.index, NEW_BENCH).circuit.parts.map(({ id }) => id));
  const usesStarterParts = circuit.parts.length === starterParts.size && circuit.parts.every(({ id }) => starterParts.has(id));
  const usesOriginalWires = run.index !== 4 || run.reusedOriginalParts && circuit.wires.length === 5 &&
    circuit.wires.every(({ id }) => /^wire-[1-5]$/.test(id));
  const objectivePoints = passed ? 60 : 0;
  const designPoints = passed && cleanWiring && usesStarterParts && usesOriginalWires ? 25 : 0;
  const hintPoints = (3 - run.hintsUsed) * 5;
  return { passed, objectivePoints, designPoints, hintPoints, total: objectivePoints + designPoints + hintPoints,
    feedback: failed ?? (designPoints ? 'Objective and design bonus earned.' : `Objective passed. For the design bonus: ${challenge.bonus}`) };
}

export function parseChallengeCommand(raw: string): ChallengeAction | null {
  const text = raw.trim().toLowerCase().replace(/[.!?]+$/, '');
  const start = /^(?:start|play|open) challenge (\d+|one|two|three|four|five)$/.exec(text);
  if (start) return { type: 'start', index: /^\d+$/.test(start[1]) ? Number(start[1]) - 1
    : ['one', 'two', 'three', 'four', 'five'].indexOf(start[1]) };
  const commands: [RegExp, Exclude<ChallengeAction['type'], 'start'>][] = [
    [/^(?:show|open|list) (?:the )?challenges$/, 'catalog'],
    [/^(?:close|hide) (?:the )?challenges$/, 'close'],
    [/^(?:read|repeat|show) (?:the )?goal$/, 'goal'],
    [/^(?:(?:give me|show me) (?:a |the )?)?hint$/, 'hint'],
    [/^(?:check my work|check (?:the )?challenge|grade my circuit)$/, 'check'],
    [/^(?:read (?:my |the )?score|what is my score|why did i lose points|show (?:my |the )?scores?)$/, 'score'],
    [/^record (?:the |my )?(?:voltage|reading)$/, 'record'],
    [/^(?:restart|retry) (?:the )?challenge$/, 'restart'],
    [/^next challenge$/, 'next'],
    [/^(?:free play|exit (?:the )?challenge|(?:back|return) to free play)$/, 'exit'],
  ];
  const match = commands.find(([pattern]) => pattern.test(text));
  return match ? { type: match[1] } : null;
}

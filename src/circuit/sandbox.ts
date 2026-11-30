export type Part =
  | { id: string; kind: 'battery'; voltage?: number }
  | { id: string; kind: 'bulb' | 'fan' | 'led' }
  | { id: string; kind: 'resistor'; ohms: number }
  | { id: string; kind: 'switch'; closed: boolean };

/** Contact 0 is positive on batteries. The other parts have two generic contacts. */
export type Contact = { partId: string; terminal: 0 | 1 };
export type Wire = { id: string; ends: readonly [Contact | null, Contact | null] };
export type Circuit = { parts: readonly Part[]; wires: readonly Wire[] };

export const DC_PRESETS = {
  batteryVoltage: 6,
  batteryResistance: 0.25,
  bulbResistance: 12,
  fanResistance: 24,
  ledForwardVoltage: 2,
  ledOnResistance: 5,
  ledMaxCurrent: 0.020,
} as const;
export const RESISTOR_PRESETS = [10, 22, 47, 100, 220, 330, 1000] as const;
export const BATTERY_RANGE = { min: 1, max: 12, step: 0.5 } as const;
export const batteryVoltage = (part: Extract<Part, { kind: 'battery' }>) => part.voltage ?? DC_PRESETS.batteryVoltage;
const LED_OFF_RESISTANCE = 10_000_000;

export type Reading = {
  state: 'open' | 'closed' | 'off' | 'powered' | 'overloaded' | 'idle' | 'supplying' | 'receiving' | 'short-protected';
  /** Contact 0 minus contact 1, or null if the contacts have no shared voltage reference. */
  voltageV: number | null;
  /** Positive for battery output or load flow from 0 to 1. Null for an ideal closed switch. */
  currentA: number | null;
};

const TOLERANCE = 1e-9;
const belowTolerance = (value: number) => Math.abs(value) < TOLERANCE;
const clean = (value: number) => belowTolerance(value) ? 0 : value;

function disjointSets(size: number) {
  const parents = Array.from({ length: size }, (_, index) => index);
  function find(node: number) {
    while (parents[node] !== node) {
      parents[node] = parents[parents[node]];
      node = parents[node];
    }
    return node;
  }

  return {
    find,
    join(a: number, b: number) {
      parents[find(a)] = find(b);
    },
  };
}

type Branch = {
  a: number;
  b: number;
  resistance: number;
  sourceV: number;
};

function solveMatrix(matrix: number[][]): number[] {
  const size = matrix.length;
  // Eliminate below each pivot. Choose the largest pivot for numerical stability.
  for (let col = 0; col < size; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < size; row += 1) {
      if (Math.abs(matrix[row][col]) > Math.abs(matrix[pivot][col])) pivot = row;
    }
    [matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]];
    if (belowTolerance(matrix[col][col])) throw new Error('Cannot solve a singular circuit.');
    for (let row = col + 1; row < size; row += 1) {
      const factor = matrix[row][col] / matrix[col][col];
      if (factor === 0) continue;
      matrix[row][col] = 0;
      for (let k = col + 1; k <= size; k += 1) matrix[row][k] -= factor * matrix[col][k];
    }
  }

  const values = new Array<number>(size).fill(0);
  for (let row = size - 1; row >= 0; row -= 1) {
    let rhs = matrix[row][size];
    for (let col = row + 1; col < size; col += 1) rhs -= values[col] * matrix[row][col];
    values[row] = rhs / matrix[row][row];
  }
  return values;
}

function solveVoltages(nodeCount: number, branches: Branch[]) {
  const matrix = Array.from({ length: nodeCount }, () => new Array<number>(nodeCount + 1).fill(0));
  const islands = disjointSets(nodeCount);

  // Stamp resistive conductance and the current injection of each finite-resistance battery.
  for (const { a, b, resistance, sourceV } of branches) {
    if (a === b) continue;
    islands.join(a, b);
    const conductance = 1 / resistance;
    matrix[a][a] += conductance;
    matrix[b][b] += conductance;
    matrix[a][b] -= conductance;
    matrix[b][a] -= conductance;
    matrix[a][nodeCount] += sourceV * conductance;
    matrix[b][nodeCount] -= sourceV * conductance;
  }

  // Give each independent island its own zero-voltage reference.
  for (let node = 0; node < nodeCount; node += 1) {
    if (islands.find(node) !== node) continue;
    for (const row of matrix) row[node] = 0;
    matrix[node].fill(0);
    matrix[node][node] = 1;
  }

  return { values: solveMatrix(matrix), islands };
}

function solveWithLeds(nodeCount: number, branches: Branch[], leds: Omit<Branch, 'resistance' | 'sourceV'>[]) {
  // Test the piecewise-linear states of the LEDs. The bench supports at most eight parts.
  // A high off resistance provides a voltage reference for otherwise floating nodes.
  for (let mask = 0; mask < 2 ** leds.length; mask += 1) {
    const active = leds.map((_, index) => Math.floor(mask / 2 ** index) % 2 === 1);
    const result = solveVoltages(nodeCount, [...branches, ...leds.map(({ a, b }, index) => ({
      a, b,
      resistance: active[index] ? DC_PRESETS.ledOnResistance : LED_OFF_RESISTANCE,
      sourceV: active[index] ? DC_PRESETS.ledForwardVoltage : 0,
    }))]);
    if (leds.every(({ a, b }, index) => {
      const bias = result.values[a] - result.values[b] - DC_PRESETS.ledForwardVoltage;
      return active[index] ? bias >= -TOLERANCE : bias <= TOLERANCE;
    })) return result;
  }
  throw new Error('Could not solve the LED circuit.');
}

/**
 * Steady-state DC model. Wires and closed switches are ideal conductors.
 * Bulbs and fans use fixed resistance approximations. A directly shorted
 * battery's protection removes that source until the short is cleared.
 */
export function solveCircuit({ parts, wires }: Circuit) {
  const contacts = disjointSets(parts.length * 2);
  const partIndex = new Map<string, number>();
  parts.forEach((part, index) => {
    if (!part.id.trim() || partIndex.has(part.id)) throw new Error(`Invalid or duplicate part ID: ${part.id}`);
    partIndex.set(part.id, index);
    if (part.kind === 'switch' && part.closed) contacts.join(index * 2, index * 2 + 1);
  });

  function contactIndex(contact: Contact | null): number | null {
    if (!contact) return null;
    const index = partIndex.get(contact.partId);
    if (index === undefined) throw new Error(`Unknown part: ${contact.partId}`);
    if (contact.terminal !== 0 && contact.terminal !== 1) throw new Error('Invalid terminal.');
    return index * 2 + contact.terminal;
  }

  const wireIds = new Set<string>();
  for (const { id, ends: [first, second] } of wires) {
    if (!id.trim() || wireIds.has(id)) throw new Error(`Invalid or duplicate wire ID: ${id}`);
    wireIds.add(id);
    const a = contactIndex(first);
    const b = contactIndex(second);
    if (a !== null && b !== null) contacts.join(a, b);
  }

  const nodeIds = new Map<number, number>();
  function node(contact: number) {
    const representative = contacts.find(contact);
    const existing = nodeIds.get(representative);
    if (existing !== undefined) return existing;
    const index = nodeIds.size;
    nodeIds.set(representative, index);
    return index;
  }

  const terminals = parts.map((_, index) => ({ a: node(index * 2), b: node(index * 2 + 1) }));
  const branches: Branch[] = [];
  const leds: { a: number; b: number }[] = [];
  const shortedBatteries: string[] = [];
  parts.forEach((part, index) => {
    const { a, b } = terminals[index];
    if (part.kind === 'switch') return;
    if (part.kind === 'battery') {
      if (a === b) shortedBatteries.push(part.id);
      else branches.push({ a, b, resistance: DC_PRESETS.batteryResistance, sourceV: batteryVoltage(part) });
      return;
    }
    if (part.kind === 'led') { leds.push({ a, b }); return; }
    const resistance = part.kind === 'resistor' ? part.ohms
      : part.kind === 'bulb' ? DC_PRESETS.bulbResistance : DC_PRESETS.fanResistance;
    branches.push({ a, b, resistance, sourceV: 0 });
  });

  const { values, islands } = solveWithLeds(nodeIds.size, branches, leds);
  const readings = new Map<string, Reading>();
  parts.forEach((part, index) => {
    const { a, b } = terminals[index];
    const voltageV = islands.find(a) === islands.find(b) ? clean(values[a] - values[b]) : null;
    if (part.kind === 'switch') {
      readings.set(part.id, { state: part.closed ? 'closed' : 'open', voltageV, currentA: part.closed ? null : 0 });
    } else if (part.kind === 'battery') {
      const currentA = a === b ? 0 : clean((batteryVoltage(part) - (voltageV ?? 0)) / DC_PRESETS.batteryResistance);
      const state = a === b ? 'short-protected' : currentA > 0 ? 'supplying' : currentA < 0 ? 'receiving' : 'idle';
      readings.set(part.id, { state, voltageV, currentA });
    } else if (part.kind === 'led') {
      const currentA = clean(Math.max(0, ((voltageV ?? 0) - DC_PRESETS.ledForwardVoltage) / DC_PRESETS.ledOnResistance));
      readings.set(part.id, { state: currentA > DC_PRESETS.ledMaxCurrent ? 'overloaded' : currentA > 0 ? 'powered' : 'off', voltageV, currentA });
    } else {
      const resistance = part.kind === 'resistor' ? part.ohms
        : part.kind === 'bulb' ? DC_PRESETS.bulbResistance : DC_PRESETS.fanResistance;
      const currentA = clean((voltageV ?? 0) / resistance);
      readings.set(part.id, { state: currentA === 0 ? 'off' : 'powered', voltageV, currentA });
    }
  });

  function voltageBetween(red: Contact, black: Contact): number | null {
    const a = node(contactIndex(red)!);
    const b = node(contactIndex(black)!);
    return islands.find(a) === islands.find(b) ? clean(values[a] - values[b]) : null;
  }

  function sameNode(first: Contact, second: Contact) {
    return node(contactIndex(first)!) === node(contactIndex(second)!);
  }

  return { readings, shortedBatteries, voltageBetween, sameNode };
}

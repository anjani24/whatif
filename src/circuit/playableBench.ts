import { parseCommand, type View } from './bench.ts';
import type { Circuit, Contact, Part, Wire } from './sandbox.ts';

export const PART_NAMES = { battery: 'Battery', bulb: 'Bulb', fan: 'Fan', switch: 'Switch' } as const;
export type ItemKind = Part['kind'] | 'wire';
export const PART_LIMIT = 8;
export const WIRE_LIMIT = 12;
export const WIRE_COLORS = [
  { name: 'red', hex: '#dc4846' }, { name: 'black', hex: '#263842' },
  { name: 'yellow', hex: '#edbb46' }, { name: 'blue', hex: '#418ad7' },
  { name: 'green', hex: '#42aa7a' }, { name: 'violet', hex: '#a273d9' },
] as const;

export type WireEnd = { wireId: string; end: 0 | 1 };
export type Probe = 'red' | 'black';
export type Meter = { red: Contact | null; black: Contact | null; selected: Probe | null };
export const PROBES = ['red', 'black'] as const;
const emptyMeter: Meter = { red: null, black: null, selected: null };
type WireColorName = typeof WIRE_COLORS[number]['name'];
export type PlayableBench = {
  circuit: Circuit; view: View; selected: WireEnd | null;
  wireColors: Readonly<Record<string, WireColorName>>;
  nextNumbers: Readonly<Record<ItemKind, number>>;
  meter: Meter | null;
};
export const NEW_BENCH: PlayableBench = {
  circuit: { parts: [], wires: [] }, view: 'pov', selected: null, wireColors: {},
  nextNumbers: { battery: 1, bulb: 1, fan: 1, switch: 1, wire: 1 }, meter: null,
};

export type BenchAction =
  | { type: 'add'; items: ItemKind[]; colors?: WireColorName[] }
  | { type: 'select'; end: WireEnd | null }
  | { type: 'attach'; contact: Contact }
  | { type: 'detach' }
  | { type: 'toggle'; partId: string }
  | { type: 'remove_part'; partId: string }
  | { type: 'remove_wire'; wireId: string }
  | { type: 'reset' }
  | { type: 'add_meter' | 'remove_meter' }
  | { type: 'select_probe'; probe: Probe | null }
  | { type: 'place_probe'; probe: Probe; contact: Contact }
  | { type: 'measure_voltage'; partId: string }
  | { type: 'command'; text: string };

export const partName = (part: Part) => `${PART_NAMES[part.kind]} ${part.id.split('-').at(-1)}`;
export const wireNumber = (id: string) => Number(id.split('-').at(-1));
export const wireColor = (id: string, bench: PlayableBench) =>
  WIRE_COLORS.find(({ name }) => name === bench.wireColors[id]) ?? WIRE_COLORS[(wireNumber(id) - 1) % WIRE_COLORS.length];
export const endName = (end: 0 | 1) => end === 0 ? 'A' : 'B';
export const terminalName = (part: Part, terminal: 0 | 1) =>
  part.kind === 'battery' ? (terminal === 0 ? 'positive' : 'negative') : endName(terminal);

export function readMeter(meter: Meter | null, voltageBetween: (red: Contact, black: Contact) => number | null) {
  if (!meter?.red || !meter.black) return { status: 'unplaced', voltageV: null, display: 'Place both probes' } as const;
  const voltageV = voltageBetween(meter.red, meter.black);
  if (voltageV === null) return { status: 'floating', voltageV, display: 'No shared reference' } as const;
  const rounded = Number(voltageV.toFixed(2));
  return { status: 'reading', voltageV,
    display: `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded).toFixed(2)} V` } as const;
}

export function sameEnd(a: WireEnd | null, b: WireEnd) {
  return a?.wireId === b.wireId && a.end === b.end;
}

function attach(wire: Wire, end: 0 | 1, contact: Contact | null): Wire {
  return { ...wire, ends: end === 0 ? [contact, wire.ends[1]] : [wire.ends[0], contact] };
}

function replaceWire(bench: PlayableBench, wire: Wire): PlayableBench {
  return { ...bench, selected: null, circuit: { ...bench.circuit,
    wires: bench.circuit.wires.map((item) => item.id === wire.id ? wire : item) } };
}

function parseInventory(text: string): ItemKind[] | null {
  const list = /^(?:please )?(?:add|give me|spawn|put)\s+(.+?)(?: on the bench| in front of me)?[.!?]*$/i.exec(text.trim());
  if (!list) return null;
  const items: ItemKind[] = [];
  const amounts: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
  for (const entry of list[1].toLowerCase().split(/,\s*(?:and\s+)?|\s+and\s+/)) {
    const match = /^(?:(a|an|one|two|three|four|five|six|\d{1,2}) )?(battery|batteries|(?:light )?bulbs?|fans?|switch(?:es)?|wires?)$/.exec(entry.trim());
    if (!match) return null;
    const name = match[2].replace('light ', '');
    const kinds: Record<string, ItemKind> = {
      battery: 'battery', batteries: 'battery', bulb: 'bulb', bulbs: 'bulb',
      fan: 'fan', fans: 'fan', switch: 'switch', switches: 'switch', wire: 'wire', wires: 'wire',
    };
    const count = match[1] ? amounts[match[1]] ?? Number(match[1]) : Number(name === 'wires') + 1;
    if (count < 1 || count > Math.max(PART_LIMIT, WIRE_LIMIT)) return null;
    for (let i = 0; i < count; i += 1) items.push(kinds[name]);
  }
  return items;
}

export function editBench(bench: PlayableBench, action: BenchAction): { bench: PlayableBench; message: string } {
  const finish = (message: string, next = bench) => ({ bench: next, message });
  const { parts, wires } = bench.circuit;

  switch (action.type) {
    case 'add': {
      const wireCount = action.items.filter((item) => item === 'wire').length;
      if (wires.length + wireCount > WIRE_LIMIT || parts.length + action.items.length - wireCount > PART_LIMIT) {
        return finish(`This bench fits ${PART_LIMIT} parts and ${WIRE_LIMIT} wires. Remove an item to make room.`);
      }
      const nextParts = [...parts];
      const nextWires = [...wires];
      const wireColors = { ...bench.wireColors };
      const nextNumbers = { ...bench.nextNumbers };
      for (const kind of action.items) {
        const id = `${kind}-${nextNumbers[kind]++}`;
        if (kind === 'wire') {
          const color = action.colors?.[nextWires.length - wires.length];
          if (color) wireColors[id] = color;
          nextWires.push({ id, ends: [null, null] });
        } else {
          nextParts.push(kind === 'switch' ? { id, kind, closed: false } : { id, kind });
        }
      }
      return finish('Added to bench.', { ...bench, wireColors, nextNumbers, circuit: { parts: nextParts, wires: nextWires } });
    }
    case 'select': {
      const selected = action.end;
      if (!selected || sameEnd(bench.selected, selected)) return finish('', { ...bench, selected: null });
      if (!wires.some((wire) => wire.id === selected.wireId)) return finish('That wire is no longer on the bench.');
      return finish('', { ...bench, selected, meter: bench.meter ? { ...bench.meter, selected: null } : null });
    }
    case 'attach':
    case 'detach': {
      const selected = bench.selected;
      if (!selected) {
        if (action.type === 'attach' && bench.meter?.selected) {
          return editBench(bench, { type: 'place_probe', probe: bench.meter.selected, contact: action.contact });
        }
        return finish('Choose a wire end or a meter probe first.');
      }
      const wire = wires.find(({ id }) => id === selected.wireId);
      if (!wire) return finish('That wire is no longer on the bench.', { ...bench, selected: null });
      if (action.type === 'detach') {
        return finish('Wire end detached.', replaceWire(bench, attach(wire, selected.end, null)));
      }
      const target = parts.find(({ id }) => id === action.contact.partId);
      if (!target) return finish('That terminal is no longer on the bench.');
      return finish(`Wire ${wireNumber(wire.id)} connected to ${partName(target)} ${terminalName(target, action.contact.terminal)}.`,
        replaceWire(bench, attach(wire, selected.end, action.contact)));
    }
    case 'toggle': {
      const part = parts.find(({ id }) => id === action.partId);
      if (part?.kind !== 'switch') return finish('Choose a switch on the bench.');
      return finish(`${partName(part)} ${part.closed ? 'opened' : 'closed'}.`, { ...bench,
        circuit: { ...bench.circuit, parts: parts.map((item) =>
          item === part ? { ...part, closed: !part.closed } : item) } });
    }
    case 'remove_part': {
      const part = parts.find(({ id }) => id === action.partId);
      if (!part) return finish('That part is no longer on the bench.');
      let disconnected = false;
      const nextWires = wires.map((wire): Wire => {
        const [first, second] = wire.ends;
        const a = first?.partId === part.id ? null : first;
        const b = second?.partId === part.id ? null : second;
        if (a === first && b === second) return wire;
        disconnected = true;
        return { ...wire, ends: [a, b] };
      });
      const meter = bench.meter && {
        ...bench.meter,
        red: bench.meter.red?.partId === part.id ? null : bench.meter.red,
        black: bench.meter.black?.partId === part.id ? null : bench.meter.black,
      };
      return finish(`Removed ${partName(part)}.${disconnected ? ' Its wire ends are now loose.' : ''}`, {
        ...bench, meter, circuit: { parts: parts.filter((item) => item !== part), wires: nextWires },
      });
    }
    case 'remove_wire': {
      if (!wires.some(({ id }) => id === action.wireId)) return finish('That wire is no longer on the bench.');
      const wireColors = { ...bench.wireColors };
      delete wireColors[action.wireId];
      return finish(`Removed wire ${wireNumber(action.wireId)}.`, {
        ...bench, wireColors,
        selected: bench.selected?.wireId === action.wireId ? null : bench.selected,
        circuit: { parts, wires: wires.filter(({ id }) => id !== action.wireId) },
      });
    }
    case 'reset':
      return finish('Bench cleared.', { ...NEW_BENCH, view: bench.view });
    case 'add_meter':
      return bench.meter ? finish('The DC multimeter is already on the bench.')
        : finish('DC multimeter added. Select a probe and click a terminal.', { ...bench, meter: emptyMeter });
    case 'remove_meter':
      return bench.meter ? finish('Multimeter removed.', { ...bench, meter: null }) : finish('There’s no multimeter on the bench.');
    case 'select_probe':
      if (!bench.meter) return finish('Add the multimeter first.');
      return finish('', { ...bench, selected: null, meter: { ...bench.meter,
        selected: bench.meter.selected === action.probe ? null : action.probe } });
    case 'place_probe': {
      if (!bench.meter) return finish('Add the multimeter first.');
      const part = parts.find(({ id }) => id === action.contact.partId);
      if (!part) return finish('That terminal is no longer on the bench.');
      return finish(`The ${action.probe} probe is on ${partName(part)} ${terminalName(part, action.contact.terminal)}.`, {
        ...bench, selected: null, meter: { ...bench.meter, [action.probe]: action.contact, selected: null },
      });
    }
    case 'measure_voltage': {
      const part = parts.find(({ id }) => id === action.partId);
      if (!part) return finish('That part is no longer on the bench.');
      return finish(`Measuring voltage across ${partName(part)}.`, { ...bench, selected: null, meter: {
        red: { partId: part.id, terminal: 0 }, black: { partId: part.id, terminal: 1 }, selected: null,
      } });
    }
    case 'command': {
      const plain = action.text.trim().toLowerCase().replace(/[.!?]+$/, '');
      if (/^(?:add|remove)(?: a| the)?(?: dc)? (?:multimeter|voltmeter)$/.test(plain)) {
        return editBench(bench, { type: plain.startsWith('add') ? 'add_meter' : 'remove_meter' });
      }
      const measure = /^measure(?: the)? voltage across (?:the )?(battery|bulb|fan|switch)(?: (\d+|one|two|three|four|five|six|seven|eight))?$/.exec(plain);
      const place = /^(?:put|place|move) (?:the )?(red|black) probe (?:on|to) (?:the )?(battery|bulb|fan|switch)(?: (\d+|one|two|three|four|five|six|seven|eight))? (?:terminal )?(positive|negative|a|b)(?: terminal)?$/.exec(plain);
      if (measure || place) {
        const kind = measure?.[1] ?? place?.[2];
        const number = measure?.[2] ?? place?.[3];
        const matching = parts.filter((part) => part.kind === kind);
        const index = number && (Number(number) || ['one','two','three','four','five','six','seven','eight'].indexOf(number) + 1);
        const part = index ? matching.find(({ id }) => id === `${kind}-${index}`) : matching.length === 1 ? matching[0] : undefined;
        if (!part) return finish(matching.length > 1 && !number ? `Which ${kind}? Use its number.` : 'That part is not on the bench.');
        if (measure) return editBench(bench, { type: 'measure_voltage', partId: part.id });
        if (place) return editBench(bench, { type: 'place_probe', probe: place[1] as Probe, contact: {
          partId: part.id, terminal: /^(a|positive)$/.test(place[4]) ? 0 : 1,
        } });
      }
      const inventory = parseInventory(action.text);
      if (inventory) return editBench(bench, { type: 'add', items: inventory });
      const removal = /^(?:remove|take away) (?:the )?(battery|bulb|fan|switch|wire)(?: (\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve))?[.!?]*$/i.exec(action.text.trim());
      if (removal) {
        const kind = removal[1].toLowerCase() as ItemKind;
        const number = removal[2]?.toLowerCase();
        const words = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
        const items = kind === 'wire' ? wires : parts.filter((part) => part.kind === kind);
        const id = number ? `${kind}-${Number(number) || words.indexOf(number) + 1}`
          : items.length === 1 ? items[0].id : undefined;
        if (!id) return finish(items.length ? `Which ${kind}? Use its number.` : `There’s no ${kind} on the bench.`);
        return editBench(bench, kind === 'wire' ? { type: 'remove_wire', wireId: id } : { type: 'remove_part', partId: id });
      }
      const switchCall = /^(?:turn (?:the )?switch (on|off)|(?:open|close) (?:the )?switch)[.!?]*$/i.exec(action.text.trim());
      if (switchCall) {
        const switches = parts.filter((part) => part.kind === 'switch');
        if (switches.length !== 1) return finish(switches.length ? 'Choose which switch to use on the bench.' : 'Add a switch first.');
        const closed = switchCall[1] ? switchCall[1].toLowerCase() === 'on' : /^close/i.test(switchCall[0]);
        if (switches[0].closed === closed) return finish(`The switch is already ${closed ? 'closed' : 'open'}.`);
        return editBench(bench, { type: 'toggle', partId: switches[0].id });
      }
      const command = parseCommand(action.text);
      if (!command) return finish('I didn’t recognize that command. Try an example or use the bench controls.');
      if (command.type === 'view') return finish({ pov: 'Back at the bench.', overhead: 'Overhead view.',
        orbit: 'Orbit view. Drag to look around.' }[command.view], { ...bench, view: command.view });
      if (command.type === 'reset') return editBench(bench, { type: 'reset' });
      if (command.type === 'add') {
        return editBench(bench, { type: 'add', colors: command.wires,
          items: [...command.devices, ...command.wires.map(() => 'wire' as const)] });
      }
      if (command.type === 'disconnect') {
        const matching = wires.filter((wire) => !command.wire || wireColor(wire.id, bench).name === command.wire);
        if (!matching.length) return finish('No matching wires are on the bench.');
        if (command.wire && matching.length > 1) return finish('There’s more than one wire of that color. Choose its end on the bench.');
        return finish('Disconnected the wires.', { ...bench, selected: null,
          circuit: { parts, wires: wires.map((wire) => matching.includes(wire) ? { ...wire, ends: [null, null] } : wire) } });
      }
      if (command.type === 'wire') {
        const matching = wires.filter((wire) => wireColor(wire.id, bench).name === command.wire);
        const devices = parts.filter((part) => part.kind === command.terminal.device);
        if (matching.length !== 1 || devices.length !== 1) return finish('Use the bench controls to choose the exact wire and terminal.');
        const [wire] = matching;
        const contact: Contact = { partId: devices[0].id, terminal: command.terminal.polarity === 'positive' ? 0 : 1 };
        if (wire.ends.some((end) => end?.partId === contact.partId && end.terminal === contact.terminal)) {
          return finish('That wire is already on that terminal.');
        }
        if (wire.ends.every(Boolean)) return finish('Choose which end of the attached wire to move.');
        return editBench({ ...bench, selected: { wireId: wire.id, end: wire.ends[0] ? 1 : 0 } }, { type: 'attach', contact });
      }
      const batteries = parts.filter((part) => part.kind === 'battery');
      const loads = parts.filter((part) => part.kind === command.load);
      if (batteries.length !== 1 || loads.length !== 1) return finish('Use the bench controls to choose the battery and load.');
      const [battery] = batteries;
      const [load] = loads;
      const candidates = wires.filter((wire) => command.from
        ? wire.ends.some((end) => parts.some((part) => part.id === end?.partId && part.kind === command.from))
        : wire.ends.every((end) => end === null));
      if (candidates.length !== 2) return finish('This shortcut needs exactly two matching wires. To choose the wires, use the bench controls.');
      const positive = candidates.find((wire) => wireColor(wire.id, bench).name === 'red') ?? candidates[0];
      return finish(`Connected the battery to ${partName(load)}.`, { ...bench, selected: null, circuit: {
        parts,
        wires: wires.map((wire): Wire => {
          if (!candidates.includes(wire)) return wire;
          const terminal = wire === positive ? 0 : 1;
          return { ...wire, ends: [{ partId: battery.id, terminal }, { partId: load.id, terminal }] };
        }),
      } });
    }
  }
}

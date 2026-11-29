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
type WireColorName = typeof WIRE_COLORS[number]['name'];
export type PlayableBench = {
  circuit: Circuit; view: View; selected: WireEnd | null;
  wireColors: Readonly<Record<string, WireColorName>>;
};
export const NEW_BENCH: PlayableBench = {
  circuit: { parts: [], wires: [] }, view: 'pov', selected: null, wireColors: {},
};

export type BenchAction =
  | { type: 'add'; items: ItemKind[]; colors?: WireColorName[] }
  | { type: 'select'; end: WireEnd | null }
  | { type: 'attach'; contact: Contact }
  | { type: 'detach' }
  | { type: 'toggle'; partId: string }
  | { type: 'command'; text: string };

export const partName = (part: Part) => `${PART_NAMES[part.kind]} ${part.id.split('-').at(-1)}`;
export const wireNumber = (id: string) => Number(id.split('-').at(-1));
export const wireColor = (id: string, bench: PlayableBench) =>
  WIRE_COLORS.find(({ name }) => name === bench.wireColors[id]) ?? WIRE_COLORS[(wireNumber(id) - 1) % WIRE_COLORS.length];
export const endName = (end: 0 | 1) => end === 0 ? 'A' : 'B';
export const terminalName = (part: Part, terminal: 0 | 1) =>
  part.kind === 'battery' ? (terminal === 0 ? 'positive' : 'negative') : endName(terminal);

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
        return finish(`This bench fits ${PART_LIMIT} parts and ${WIRE_LIMIT} wires. Reset the bench to start again.`);
      }
      const nextParts = [...parts];
      const nextWires = [...wires];
      const wireColors = { ...bench.wireColors };
      for (const kind of action.items) {
        if (kind === 'wire') {
          const id = `wire-${nextWires.length + 1}`;
          const color = action.colors?.[nextWires.length - wires.length];
          if (color) wireColors[id] = color;
          nextWires.push({ id, ends: [null, null] });
        } else {
          const id = `${kind}-${nextParts.filter((part) => part.kind === kind).length + 1}`;
          nextParts.push(kind === 'switch' ? { id, kind, closed: false } : { id, kind });
        }
      }
      return finish('Added to bench.', { ...bench, wireColors, circuit: { parts: nextParts, wires: nextWires } });
    }
    case 'select': {
      const selected = action.end;
      if (!selected || sameEnd(bench.selected, selected)) return finish('', { ...bench, selected: null });
      if (!wires.some((wire) => wire.id === selected.wireId)) return finish('That wire is no longer on the bench.');
      return finish('', { ...bench, selected });
    }
    case 'attach':
    case 'detach': {
      const selected = bench.selected;
      if (!selected) return finish('Choose a wire end first.');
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
    case 'command': {
      const inventory = parseInventory(action.text);
      if (inventory) return editBench(bench, { type: 'add', items: inventory });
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
      if (command.type === 'reset') return finish('Bench cleared.', { ...NEW_BENCH, view: bench.view });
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

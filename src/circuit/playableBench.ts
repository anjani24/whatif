import { parseCommand, type View } from './bench.ts';
import { BATTERY_RANGE, RESISTOR_PRESETS, batteryVoltage, type Circuit, type Contact, type Part, type Wire } from './sandbox.ts';

export const PART_NAMES = { battery: 'Battery', bulb: 'Bulb', fan: 'Fan', switch: 'Switch', resistor: 'Resistor', led: 'LED' } as const;
export type ItemKind = Part['kind'] | 'wire';
export const BENCH_ITEMS: readonly ItemKind[] = ['battery', 'bulb', 'fan', 'switch', 'resistor', 'led', 'wire'];
export type BenchLocation = 'bench' | 'shelf';
export const OVERLAY_LAYERS = ['current', 'voltage', 'connections'] as const;
export type OverlayLayer = typeof OVERLAY_LAYERS[number];
export const OVERLAY_NAMES: Record<OverlayLayer, string> = {
  current: 'Current', voltage: 'Voltage', connections: 'Connections',
};
const PART_NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const numberPattern = '(\\d+|' + PART_NUMBERS.join('|') + ')';
const partPattern = `(battery|bulb|fan|switch|resistor|led)(?: ${numberPattern})?`;
const terminalPattern = '(positive|negative|anode|cathode|a|b|k)';
const namedNumber = (text: string) => /^\d+$/.test(text) ? Number(text) : PART_NUMBERS.indexOf(text) + 1;
const terminalIndex = (terminal: string): 0 | 1 => /^(?:positive|anode|a)$/.test(terminal) ? 0 : 1;
const spokenResistorValues: Readonly<Record<string, number>> = {
  'twenty two': 22, 'forty seven': 47, 'one hundred': 100, 'a hundred': 100,
  'two hundred twenty': 220, 'three hundred thirty': 330, 'one thousand': 1000, 'a thousand': 1000,
};

function settingNumber(text: string) {
  const normalized = text.replaceAll(',', '').replaceAll('-', ' ').replace(' hundred and ', ' hundred ');
  if (/^\d+(?:\.\d+)?$/.test(normalized)) return Number(normalized);
  const half = /^(.*?) (?:point five|and a half)$/.exec(normalized);
  if (half) return namedNumber(half[1]) + 0.5;
  return spokenResistorValues[normalized] ?? namedNumber(normalized);
}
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
  circuit: Circuit; view: View; location: BenchLocation; selected: WireEnd | null;
  wireColors: Readonly<Record<string, WireColorName>>;
  nextNumbers: Readonly<Record<ItemKind, number>>;
  meter: Meter | null;
  overlays: readonly OverlayLayer[];
  inspectedPartId: string | null;
};
export const NEW_BENCH: PlayableBench = {
  circuit: { parts: [], wires: [] }, view: 'pov', location: 'bench', selected: null, wireColors: {},
  nextNumbers: { battery: 1, bulb: 1, fan: 1, switch: 1, resistor: 1, led: 1, wire: 1 }, meter: null,
  overlays: [], inspectedPartId: null,
};

export type BenchAction =
  | { type: 'add'; items: ItemKind[]; colors?: WireColorName[] }
  | { type: 'select'; end: WireEnd | null }
  | { type: 'attach'; contact: Contact }
  | { type: 'detach' }
  | { type: 'toggle'; partId: string }
  | { type: 'set_voltage' | 'set_resistance'; partId: string; value: number }
  | { type: 'remove_part'; partId: string }
  | { type: 'remove_wire'; wireId: string }
  | { type: 'reset' }
  | { type: 'location'; location: BenchLocation }
  | { type: 'overlay'; layer: OverlayLayer | 'all'; visible: boolean }
  | { type: 'inspect'; partId: string | null }
  | { type: 'add_meter' | 'remove_meter' }
  | { type: 'select_probe'; probe: Probe | null }
  | { type: 'place_probe'; probe: Probe; contact: Contact }
  | { type: 'measure_voltage'; partId: string }
  | { type: 'command'; text: string; challenge?: boolean };

export const partName = (part: Part) => `${PART_NAMES[part.kind]} ${part.id.split('-').at(-1)}`;
export const wireNumber = (id: string) => Number(id.split('-').at(-1));
export const wireColor = (id: string, bench: PlayableBench) =>
  WIRE_COLORS.find(({ name }) => name === bench.wireColors[id]) ?? WIRE_COLORS[(wireNumber(id) - 1) % WIRE_COLORS.length];
export const endName = (end: 0 | 1) => end === 0 ? 'A' : 'B';
export const terminalName = (part: Part, terminal: 0 | 1) =>
  part.kind === 'battery' ? (terminal === 0 ? 'positive' : 'negative')
    : part.kind === 'led' ? (terminal === 0 ? 'anode' : 'cathode') : endName(terminal);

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
    const match = /^(?:(a|an|one|two|three|four|five|six|\d{1,2}) )?((?:adjustable )?(?:battery|batteries)|(?:light )?bulbs?|fans?|switch(?:es)?|wires?|resistors?|leds?)$/.exec(entry.trim());
    if (!match) return null;
    const name = match[2].replace(/^(?:light|adjustable) /, '');
    const kinds: Record<string, ItemKind> = {
      battery: 'battery', batteries: 'battery', bulb: 'bulb', bulbs: 'bulb',
      fan: 'fan', fans: 'fan', switch: 'switch', switches: 'switch', wire: 'wire', wires: 'wire',
      resistor: 'resistor', resistors: 'resistor', led: 'led', leds: 'led',
    };
    const count = match[1] ? amounts[match[1]] ?? Number(match[1]) : Number(name === 'wires') + 1;
    if (count < 1 || count > Math.max(PART_LIMIT, WIRE_LIMIT)) return null;
    for (let i = 0; i < count; i += 1) items.push(kinds[name]);
  }
  return items;
}

export function editBench(bench: PlayableBench, action: BenchAction): { bench: PlayableBench; message: string; unrecognized?: true } {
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
          nextParts.push(kind === 'switch' ? { id, kind, closed: false }
            : kind === 'resistor' ? { id, kind, ohms: 220 } : { id, kind });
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
    case 'set_voltage':
    case 'set_resistance': {
      const part = parts.find(({ id }) => id === action.partId);
      const { value } = action;
      const replace = (updated: Part, unit: string) => finish(`${partName(updated)} set to ${value} ${unit}.`, {
        ...bench, circuit: { ...bench.circuit, parts: parts.map((item) => item === part ? updated : item) },
      });
      if (action.type === 'set_voltage') {
        if (part?.kind !== 'battery') return finish('Choose a battery on the bench.');
        if (!Number.isFinite(value) || value < BATTERY_RANGE.min || value > BATTERY_RANGE.max || value % BATTERY_RANGE.step !== 0) {
          return finish('Choose 1 to 12 volts in half-volt steps.');
        }
        return batteryVoltage(part) === value ? finish(`${partName(part)} is already set to ${value} V.`) : replace({ ...part, voltage: value }, 'V');
      }
      if (part?.kind !== 'resistor') return finish('Choose a resistor on the bench.');
      if (!RESISTOR_PRESETS.some((ohms) => ohms === value)) return finish(`Choose a resistor preset of ${RESISTOR_PRESETS.join(', ')} ohms.`);
      return part.ohms === value ? finish(`${partName(part)} is already set to ${value} Ω.`) : replace({ ...part, ohms: value }, 'Ω');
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
        ...bench, meter, inspectedPartId: bench.inspectedPartId === part.id ? null : bench.inspectedPartId,
        circuit: { parts: parts.filter((item) => item !== part), wires: nextWires },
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
      return finish('Bench cleared.', { ...NEW_BENCH, view: bench.view, location: bench.location, overlays: bench.overlays });
    case 'location':
      return finish(action.location === 'shelf' ? 'Pick a tool to add it to your bench.' : 'Back at the bench.',
        bench.location === action.location ? bench : { ...bench, location: action.location });
    case 'overlay': {
      const overlays = OVERLAY_LAYERS.filter((layer) => (
        action.layer === 'all' || action.layer === layer ? action.visible : bench.overlays.includes(layer)
      ));
      const message = `${action.layer === 'all' ? 'Overlays' : `${OVERLAY_NAMES[action.layer]} overlay`} ${action.visible ? 'on' : 'off'}.`;
      return finish(message, overlays.join() === bench.overlays.join() ? bench : { ...bench, overlays });
    }
    case 'inspect': {
      if (action.partId === null) return finish('Inspector closed.',
        bench.inspectedPartId ? { ...bench, inspectedPartId: null } : bench);
      const part = parts.find(({ id }) => id === action.partId);
      if (!part) return finish('That part is no longer on the bench.');
      return finish(`Inspecting ${partName(part)}.`, bench.inspectedPartId === part.id && bench.location === 'bench'
        ? bench : { ...bench, inspectedPartId: part.id, location: 'bench' });
    }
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
      if (/^(?:close|hide) (?:the )?(?:part )?inspector$/.test(plain)) {
        return editBench(bench, { type: 'inspect', partId: null });
      }
      const layer = /^(show|hide) (?:the )?(?:(current|voltage|connections)(?: overlays?)?|(all )?overlays)$/.exec(plain);
      if (layer) {
        return editBench(bench, { type: 'overlay', layer: (layer[2] as OverlayLayer | undefined) ?? 'all', visible: layer[1] === 'show' });
      }
      function findPart(kind: string, number?: string) {
        const matching = parts.filter((part) => part.kind === kind);
        return { part: number ? matching.find(({ id }) => id === `${kind}-${namedNumber(number)}`)
          : matching.length === 1 ? matching[0] : undefined,
          error: matching.length > 1 && !number ? `Which ${kind}? Use its number.` : 'That part is not on the bench.' };
      }
      const inspect = new RegExp(`^inspect (?:the )?${partPattern}$`).exec(plain);
      if (/^(?:add|remove)(?: a| the)?(?: dc)? (?:multimeter|voltmeter)$/.test(plain)) {
        return editBench(bench, { type: plain.startsWith('add') ? 'add_meter' : 'remove_meter' });
      }
      const measure = new RegExp(`^measure(?: the)? voltage across (?:the )?${partPattern}$`).exec(plain);
      const place = new RegExp(`^(?:put|place|move) (?:the )?(red|black) probe (?:on|to) (?:the )?${partPattern} (?:terminal )?${terminalPattern}(?: terminal)?$`).exec(plain);
      if (inspect || measure || place) {
        const kind = (inspect?.[1] ?? measure?.[1] ?? place?.[2])!;
        const number = inspect?.[2] ?? measure?.[2] ?? place?.[3];
        const { part, error } = findPart(kind, number);
        if (!part) return finish(error);
        if (inspect) return editBench(bench, { type: 'inspect', partId: part.id });
        if (measure) return editBench(bench, { type: 'measure_voltage', partId: part.id });
        if (place) return editBench(bench, { type: 'place_probe', probe: place[1] as Probe, contact: {
          partId: part.id, terminal: terminalIndex(place[4]),
        } });
      }
      const setting = new RegExp(`^set (?:the )?${partPattern}(?: voltage| resistance)? to (.+?) (v|volts?|ohms?|ω)$`).exec(plain);
      if (setting && (setting[1] === 'battery' || setting[1] === 'resistor')) {
        if ((setting[1] === 'battery') !== setting[4].startsWith('v')) return finish('Use volts for a battery and ohms for a resistor.');
        const { part, error } = findPart(setting[1], setting[2]);
        if (!part) return finish(error);
        return editBench(bench, { type: setting[1] === 'battery' ? 'set_voltage' : 'set_resistance',
          partId: part.id, value: settingNumber(setting[3]) });
      }
      const wireTarget = new RegExp(`^(?:connect|attach|move) (?:the )?wire ${numberPattern} (?:end )?([ab]) (?:to|on) (?:the )?${partPattern} (?:terminal )?${terminalPattern}(?: terminal)?$`).exec(plain);
      const looseEnd = new RegExp(`^(?:disconnect|detach) (?:the )?wire ${numberPattern} (?:end )?([ab])$`).exec(plain);
      if (wireTarget || looseEnd) {
        const [, number, end] = wireTarget ?? looseEnd!;
        const selected: WireEnd = { wireId: `wire-${namedNumber(number)}`, end: terminalIndex(end) };
        if (!wires.some(({ id }) => id === selected.wireId)) return finish('That wire is not on the bench.');
        if (!wireTarget) return editBench({ ...bench, selected }, { type: 'detach' });
        const { part, error } = findPart(wireTarget[3], wireTarget[4]);
        if (!part) return finish(error);
        return editBench({ ...bench, selected }, { type: 'attach', contact: { partId: part.id, terminal: terminalIndex(wireTarget[5]) } });
      }
      const navigation = action.text.trim().toLowerCase().replace(/[.!?]+$/, '');
      if (/^(?:(?:take me|go|move) to |(?:show|open) )?(?:the )?(?:tool )?shelf$/.test(navigation)) {
        return editBench(bench, { type: 'location', location: 'shelf' });
      }
      if (/^(?:(?:take me|go|move|return)(?: back)? to |back to )(?:the )?bench$/.test(navigation)) {
        return editBench(bench, { type: 'location', location: 'bench' });
      }
      const inventory = parseInventory(action.text);
      if (inventory) return editBench(bench, { type: 'add', items: inventory });
      const removal = new RegExp(`^(?:remove|take away) (?:the )?(battery|bulb|fan|switch|wire|resistor|led)(?: ${numberPattern})?$`).exec(plain);
      if (removal) {
        const kind = removal[1].toLowerCase() as ItemKind;
        const number = removal[2]?.toLowerCase();
        const items = kind === 'wire' ? wires : parts.filter((part) => part.kind === kind);
        const id = number ? `${kind}-${namedNumber(number)}`
          : items.length === 1 ? items[0].id : undefined;
        if (!id) return finish(items.length ? `Which ${kind}? Use its number.` : `There’s no ${kind} on the bench.`);
        return editBench(bench, kind === 'wire' ? { type: 'remove_wire', wireId: id } : { type: 'remove_part', partId: id });
      }
      const switchCall = new RegExp(`^(?:(turn|open|close) (?:the )?switch)(?: ${numberPattern})?(?: (on|off))?$`).exec(plain);
      if (switchCall) {
        const [, verb, number, direction] = switchCall;
        if ((verb === 'turn') !== Boolean(direction)) return finish('Say “open switch 1” or “turn switch 1 on.”');
        const { part, error } = findPart('switch', number);
        if (part?.kind !== 'switch') return finish(error);
        const closed = verb === 'close' || direction === 'on';
        if (part.closed === closed) return finish(`The switch is already ${closed ? 'closed' : 'open'}.`);
        return editBench(bench, { type: 'toggle', partId: part.id });
      }
      const command = parseCommand(action.text);
      if (!command) return { ...finish(action.challenge
        ? 'Name a specific bench action, or say “Give me a hint.”'
        : 'I didn’t recognize that command. Try an example or use the bench controls.'), unrecognized: true };
      if (command.type === 'view') return finish({ pov: 'Back at the bench.', overhead: 'Overhead view.',
        orbit: 'Orbit view. Drag to look around.' }[command.view], { ...bench, view: command.view, location: 'bench' });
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
      if (action.challenge) {
        return finish('Build the connections yourself. Say “Connect wire 1 end A to Battery 1 positive” or use the terminals.');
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

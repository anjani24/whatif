export const DEVICES = ['battery', 'bulb', 'fan'] as const;
export const WIRE_COLORS = ['red', 'black'] as const;
export const VIEWS = ['pov', 'overhead', 'orbit'] as const;
export type Device = typeof DEVICES[number];
export type WireColor = typeof WIRE_COLORS[number];
export type View = typeof VIEWS[number];
export type Terminal = { device: Device; polarity: 'positive' | 'negative' };
export type Wire = { color: WireColor; ends: [Terminal | null, Terminal | null] };
export type Load = Exclude<Device, 'battery'>;

export type Bench = {
  devices: Device[];
  wires: Wire[];
  view: View;
};

export type Command =
  | { type: 'add'; devices: Device[]; wires: WireColor[] }
  | { type: 'wire'; wire: WireColor; terminal: Terminal }
  | { type: 'power'; load: Load; from?: Load }
  | { type: 'disconnect'; wire?: WireColor }
  | { type: 'view'; view: View }
  | { type: 'reset' };

export const EMPTY_BENCH: Bench = { devices: [], wires: [], view: 'pov' };
const terminals = (device: Device, polarity: Terminal['polarity']): Terminal => ({ device, polarity });
const terminalKey = ({ device, polarity }: Terminal) => `${device}:${polarity}`;
const looseWire = (color: WireColor): Wire => ({ color, ends: [null, null] });

export function parseCommand(input: string): Command | null {
  const speech = input.toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[-–—]/g, ' ')
    .replace(/[.,!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:please |can you |could you )+/, '')
    .replace(/ please$/, '');

  if (/^(?:(?:back to|switch to|show me|return to) )?(?:my view|first person(?: view)?|pov|p o v)$/.test(speech)) {
    return { type: 'view', view: 'pov' };
  }
  if (/^(?:(?:switch to|show me|look) )?(?:from above|overhead(?: view)?|top down(?: view)?)$/.test(speech)) {
    return { type: 'view', view: 'overhead' };
  }
  if (/^(?:(?:switch to|show me) )?orbit(?: view)?$/.test(speech)) return { type: 'view', view: 'orbit' };
  if (/^(?:reset|clear)(?: the)? bench$/.test(speech)) return { type: 'reset' };

  const add = /^(?:add|give me|spawn|put) (.+)$/.exec(speech);
  if (add) {
    const objects = add[1].replace(/ (?:on the bench|in front of me)$/, '')
      .replace(/\blight bulb\b/g, 'bulb').split(' ').filter((word) => word !== 'and');
    const allowed = /^(?:a|an|the|one|two|1|2|red|black|battery|bulb|fan|wire|wires)$/;
    if (objects.some((word) => !allowed.test(word))) return null;
    const devices = DEVICES.filter((device) => objects.includes(device));
    const requestedWires = /\bwires?\b/.test(add[1]);
    const explicitlyColored = WIRE_COLORS.filter((color) => objects.includes(color));
    let wires: WireColor[] = [];
    if (requestedWires) {
      wires = explicitlyColored;
      if (!wires.length) wires = objects.includes('wires') ? [...WIRE_COLORS] : ['red'];
    }
    if (devices.length || wires.length) return { type: 'add', devices, wires };
  }

  const deviceFirst = /^(?:connect|attach|plug) (?:the )?(red|black) wire (?:to|into) (?:the )?(battery|bulb|fan)(?:s)? (?:the )?(positive|negative|plus|minus)(?: terminal| post)?$/.exec(speech);
  const terminalFirst = /^(?:connect|attach|plug) (?:the )?(red|black) wire (?:to|into) (?:the )?(positive|negative|plus|minus)(?: terminal| post)? (?:of|on) (?:the )?(battery|bulb|fan)$/.exec(speech);
  if (deviceFirst || terminalFirst) {
    const color = deviceFirst?.[1] ?? terminalFirst?.[1];
    const device = deviceFirst?.[2] ?? terminalFirst?.[3];
    const polarity = deviceFirst?.[3] ?? terminalFirst?.[2];
    return {
      type: 'wire', wire: color as WireColor,
      terminal: terminals(device as Device, polarity === 'positive' || polarity === 'plus' ? 'positive' : 'negative'),
    };
  }

  const power = /^(?:connect|hook up) (?:the )?battery to (?:the )?(?:light )?(bulb|fan)$/.exec(speech)
    ?? /^power (?:the )?(?:light )?(bulb|fan)$/.exec(speech);
  if (power) return { type: 'power', load: power[1] as Load };
  const move = /^(?:move|switch|swap) (?:both |the )?wires from (?:the )?(?:light )?(bulb|fan) to (?:the )?(?:light )?(bulb|fan)$/.exec(speech);
  if (move) return { type: 'power', load: move[2] as Load, from: move[1] as Load };

  const disconnect = /^(?:disconnect|unplug) (?:both |the )?(?:(red|black) wire|(?:all )?wires)$/.exec(speech);
  if (disconnect) return { type: 'disconnect', wire: disconnect[1] as WireColor | undefined };
  return null;
}

export function circuitStatus(bench: Bench) {
  function reachable(polarity: Terminal['polarity']) {
    const found = new Set([terminalKey(terminals('battery', polarity))]);
    for (const _ of bench.wires) {
      for (const { ends: [a, b] } of bench.wires) {
        if (!a || !b) continue;
        const left = terminalKey(a);
        const right = terminalKey(b);
        if (found.has(left)) found.add(right);
        if (found.has(right)) found.add(left);
      }
    }
    return found;
  }

  const positive = reachable('positive');
  const negative = reachable('negative');
  const shorted = positive.has('battery:negative');
  function isPowered(device: Load) {
    if (shorted || !bench.devices.includes('battery') || !bench.devices.includes(device)) return false;
    const a = terminalKey(terminals(device, 'positive'));
    const b = terminalKey(terminals(device, 'negative'));
    return (positive.has(a) && negative.has(b)) || (positive.has(b) && negative.has(a));
  }

  return { bulb: isPowered('bulb'), fan: isPowered('fan'), shorted };
}

export function applyCommand(bench: Bench, command: Command): { bench: Bench; message: string } {
  const unchanged = (message: string) => ({ bench, message });
  const update = (next: Bench, message: string) => ({ bench: next, message });
  const withWires = (wires: Wire[], message: string) => {
    const next = { ...bench, wires };
    const status = circuitStatus(next);
    if (status.shorted) return unchanged('That would short the battery. Connect through the bulb or fan.');
    if (status.bulb) return update(next, `${message} The bulb lights up.`);
    if (status.fan) return update(next, `${message} The fan starts spinning.`);
    return update(next, `${message} The circuit is open.`);
  };

  switch (command.type) {
    case 'add': {
      const devices = [...new Set([...bench.devices, ...command.devices])];
      const wires = [...bench.wires, ...command.wires
        .filter((color) => !bench.wires.some((wire) => wire.color === color)).map(looseWire)];
      if (devices.length === bench.devices.length && wires.length === bench.wires.length) {
        return unchanged('Those parts are already on the bench.');
      }
      return update({ ...bench, devices, wires }, 'Added to bench.');
    }
    case 'wire': {
      const wire = bench.wires.find(({ color }) => color === command.wire);
      if (!wire) return unchanged(`Add a ${command.wire} wire first.`);
      if (!bench.devices.includes(command.terminal.device)) {
        return unchanged(`Add the ${command.terminal.device} first.`);
      }
      if (wire.ends.some((end) => end && terminalKey(end) === terminalKey(command.terminal))) {
        return unchanged('That wire is already attached to that terminal.');
      }
      const [first, second] = wire.ends;
      if (first && second) return unchanged(`Disconnect the ${wire.color} wire first to move it.`);
      const ends: Wire['ends'] = first ? [first, command.terminal] : [command.terminal, null];
      const { device, polarity } = command.terminal;
      return withWires(bench.wires.map((other) => other === wire ? { ...wire, ends } : other),
        `Attached the ${wire.color} wire to the ${device}’s ${polarity} terminal.`);
    }
    case 'power': {
      if (!bench.devices.includes('battery')) return unchanged('Add a battery first.');
      if (!bench.devices.includes(command.load)) return unchanged(`Add the ${command.load} first.`);
      if (bench.wires.length < 2) return unchanged('Add two wires to complete the circuit.');
      if (command.from && !circuitStatus(bench)[command.from]) {
        return unchanged(`The ${command.from} isn’t connected to the battery yet.`);
      }
      const wires = bench.wires.map(({ color }): Wire => {
        const polarity = color === 'red' ? 'positive' : 'negative';
        return { color, ends: [terminals('battery', polarity), terminals(command.load, polarity)] };
      });
      return withWires(wires, `Connected the battery to the ${command.load}.`);
    }
    case 'disconnect': {
      if (command.wire && !bench.wires.some((wire) => wire.color === command.wire)) {
        return unchanged(`The ${command.wire} wire isn’t on the bench.`);
      }
      const wires = bench.wires.map((wire) => !command.wire || command.wire === wire.color
        ? looseWire(wire.color) : wire);
      return withWires(wires, command.wire ? `Disconnected the ${command.wire} wire.` : 'Disconnected the wires.');
    }
    case 'view':
      return update({ ...bench, view: command.view }, {
        pov: 'Back at the bench.', overhead: 'Overhead view.', orbit: 'Orbit view. Drag to look around.',
      }[command.view]);
    case 'reset':
      return update({ ...EMPTY_BENCH, view: bench.view }, 'Bench cleared.');
  }
}

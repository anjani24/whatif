import type { Part, Reading } from './sandbox.ts';

export function voltageText(voltage: number | null) {
  return voltage === null ? 'No shared reference' : `${voltage.toFixed(2)} V`;
}

export function currentText(current: number | null) {
  return current === null ? 'Not measured' : `${Math.abs(current).toFixed(3)} A`;
}

export function flowDirection(part: Part, current: number) {
  const fromA = part.kind === 'battery' ? current < 0 : current > 0;
  return {
    fromA,
    label: part.kind === 'battery' ? (fromA ? 'Positive to negative' : 'Negative to positive')
      : part.kind === 'led' ? 'Anode to cathode' : (fromA ? 'A to B' : 'B to A'),
  };
}

export function circuitWarning(part: Part, reading?: Reading) {
  if (reading?.state === 'short-protected') return 'Short protection';
  if (reading?.state === 'overloaded') return 'LED overload';
  if (part.kind === 'switch' && !part.closed) return 'Open switch';
  return null;
}

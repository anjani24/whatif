import { useEffect, useRef } from 'react';
import type { LabControls, LabVoiceHandler } from './contract';

export function useLabVoiceHandler(navigation: LabControls | undefined, handler: LabVoiceHandler) {
  const latest = useRef(handler);
  latest.current = handler;
  const register = navigation?.registerLabVoice;
  useEffect(() => register?.({
    command: (text) => latest.current.command(text),
    inspect: () => latest.current.inspect(),
    apply: (operation) => latest.current.apply(operation),
  }), [register]);
}

export function cleanVoice(text: string) {
  return text.toLowerCase().trim().replace(/[.!?।]+$/, '').replace(/^(?:please )/, '').replace(/\s+/g, ' ');
}

export function voiceNumber(text: string) {
  const clean = text.trim().replaceAll('-', ' ');
  if (/^\d+(?:\.\d+)?$/.test(clean)) return Number(clean);
  const units = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  if (/^(?:a )?half(?: speed)?$/.test(clean)) return 0.5;
  if (/^(?:a )?quarter(?: speed)?$/.test(clean)) return 0.25;
  if (/^(?:twice|double)(?: speed)?$/.test(clean)) return 2;
  if (units.includes(clean)) return units.indexOf(clean);
  const [first, second, ...rest] = clean.split(' ');
  if (!rest.length && tens.includes(first) && (!second || units.slice(1, 10).includes(second))) {
    return (tens.indexOf(first) + 2) * 10 + (second ? units.indexOf(second) : 0);
  }
}

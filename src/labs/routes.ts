export const labPaths = {
  lobby: '/',
  circuit: '/circuit/',
  chemistry: '/chemistry/',
  physics: '/physics/',
  junior: '/junior/',
} as const;

export type Destination = keyof typeof labPaths;

export function currentLab(pathname: string, hash = ''): Destination {
  const path = pathname.replace(/\/+$/, '');
  if (path === '/circuit' || path === '/chemistry' || path === '/physics' || path === '/junior') return path.slice(1) as Destination;
  if (/^\/src\/chemistry(?:\/index\.html)?$/.test(path)) return 'chemistry';
  if (/^\/src\/junior(?:\/index\.html)?$/.test(path)) return 'junior';
  if (!path && hash === '#bench') return 'circuit';
  if (!path && hash === '#cricket') return 'physics';
  return 'lobby';
}

const destinations = {
  lobby: /^(?:home|lobby|lab lobby|labs|all labs|main menu|होम|लॉबी)$/,
  circuit: /^(?:circuit(?: bench| lab)?|circuits|electronics(?: lab)?|सर्किट(?: बेंच| लैब)?)$/,
  chemistry: /^(?:chemistry(?: lab)?|chemical lab|केमिस्ट्री(?: लैब)?|रसायन(?: विज्ञान| लैब)?)$/,
  physics: /^(?:physics(?: lab)?|(?:earth moon )?cricket(?: lab)?|फिजिक्स(?: लैब)?|भौतिकी(?: लैब)?)$/,
  junior: /^(?:kids(?: lab)?|junior(?: lab)?|what ?if junior|किड्स लैब)$/,
} satisfies Record<Destination, RegExp>;

export function spokenDestination(command: string): Destination | null {
  const text = command.trim().toLowerCase().replace(/[।.!?,]+$/u, '').trim()
    .replace(/[–—-]/g, ' ').replace(/\s+/g, ' ')
    .replace(/^(?:please )?/, '')
    .replace(/^(?:(?:go|take me|return|move)(?: back)? to|back to|take me back to|switch to|open|enter|launch|show me|visit) /, '')
    .replace(/^(?:the )/, '')
    .replace(/ (?:please|chalo|kholo|open karo|jao|le chalo|चलो|खोलो|जाओ|ले चलो)$/u, '')
    .trim();
  if (/^(?:go back|take me back|go home|return home|back home|back|wapas|वापस)$/.test(text)) return 'lobby';
  for (const destination of Object.keys(labPaths) as Destination[]) {
    if (destinations[destination].test(text)) return destination;
  }
  return null;
}

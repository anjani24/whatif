export const toys = [
  { name: 'Apple', icon: '🍎', theme: 'berry' },
  { name: 'Star', icon: '⭐', theme: 'gold' },
  { name: 'Duck', icon: '🦆', theme: 'mint' },
  { name: 'Block', icon: '🧱', theme: 'sky' },
] as const;

export const numbers = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
export const balanceTargets = [4, 6, 3, 5, 8, 10, 2, 7, 9, 1];

export const alphabet = [
  ['A', 'a', 'Apple', '🍎'], ['B', 'buh', 'Ball', '⚽'], ['C', 'kuh', 'Cat', '🐱'],
  ['D', 'duh', 'Dog', '🐶'], ['E', 'eh', 'Egg', '🥚'], ['F', 'fff', 'Fish', '🐟'],
  ['G', 'guh', 'Goat', '🐐'], ['H', 'hhh', 'Hat', '🎩'], ['I', 'ih', 'Igloo', '🧊'],
  ['J', 'juh', 'Juice', '🧃'], ['K', 'kuh', 'Kite', '🪁'], ['L', 'lll', 'Lion', '🦁'],
  ['M', 'mmm', 'Moon', '🌙'], ['N', 'nnn', 'Nest', '🪺'], ['O', 'o', 'Octopus', '🐙'],
  ['P', 'puh', 'Penguin', '🐧'], ['Q', 'kwuh', 'Queen', '👑'], ['R', 'rrr', 'Rabbit', '🐇'],
  ['S', 'sss', 'Sun', '☀️'], ['T', 'tuh', 'Turtle', '🐢'], ['U', 'uh', 'Umbrella', '☂️'],
  ['V', 'vvv', 'Violin', '🎻'], ['W', 'wuh', 'Whale', '🐳'], ['X', 'zzz', 'Xylophone', '🎶'],
  ['Y', 'yuh', 'Yo-yo', '🪀'], ['Z', 'zzz', 'Zebra', '🦓'],
] as const;

export const paints = {
  Red: '#ee5256',
  Yellow: '#ffd642',
  Blue: '#4779e9',
  White: '#fff9e9',
} as const;

export type Paint = keyof typeof paints;

const mixtures: Record<string, { name: string; hex: string }> = {
  'Red+Yellow': { name: 'Orange', hex: '#ff9a3e' },
  'Blue+Yellow': { name: 'Green', hex: '#55c57d' },
  'Blue+Red': { name: 'Purple', hex: '#9f67d4' },
  'Red+White': { name: 'Pink', hex: '#f892b0' },
  'Blue+White': { name: 'Light blue', hex: '#9dcfff' },
  'White+Yellow': { name: 'Light yellow', hex: '#ffeca7' },
};

export function mixPaint(first: Paint, second: Paint) {
  if (first === second) return { name: first, hex: paints[first] };
  return mixtures[[first, second].sort().join('+')];
}

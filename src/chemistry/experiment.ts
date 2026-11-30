export const samples = {
  'lemon juice': { name: 'Lemon juice', ph: 2, classification: 'Acidic', color: '#e95748', colorName: 'red' },
  'distilled water': { name: 'Distilled water', ph: 7, classification: 'Neutral', color: '#55ac62', colorName: 'green' },
  'baking soda solution': { name: 'Baking soda solution', ph: 9, classification: 'Basic', color: '#477ed6', colorName: 'blue' },
} as const;

export type Sample = keyof typeof samples;
export const sampleIds = Object.keys(samples) as Sample[];

export type Action =
  | { type: 'add' | 'test'; sample: Sample }
  | { type: 'reset' };

export type Bench = {
  cups: Partial<Record<Sample, 'untested' | 'tested'>>;
  message: string;
};

export const initialBench: Bench = {
  cups: {},
  message: 'Choose a sample bottle to add a cup to the bench.',
};

export function parseCommand(input: string): Action | undefined {
  const command = input.trim().toLowerCase().replace(/\s+/g, ' ');
  if (command === 'reset') return { type: 'reset' };
  for (const sample of sampleIds) {
    if (command === `add ${sample}`) return { type: 'add', sample };
    if (command === `apply indicator to ${sample}`) return { type: 'test', sample };
  }
}

export function reduceBench(bench: Bench, action: Action | undefined): Bench {
  if (!action) {
    return { ...bench, message: 'Try “add lemon juice”, “apply indicator to lemon juice”, or “reset”.' };
  }
  if (action.type === 'reset') return { ...initialBench, message: 'Bench reset. Choose a sample to start again.' };

  const { sample } = action;
  const { name, ph, classification, colorName } = samples[sample];
  const cup = bench.cups[sample];
  if (action.type === 'add') {
    if (cup) return { ...bench, message: `${name} already has a cup on the bench.` };
    return {
      cups: { ...bench.cups, [sample]: 'untested' },
      message: `${name} added. Choose the indicator, then select this cup.`,
    };
  }
  if (!cup) return { ...bench, message: `Add ${name.toLowerCase()} before applying indicator.` };
  return {
    cups: { ...bench.cups, [sample]: 'tested' },
    message: `${name}: ${colorName}, simulated pH ${ph} (${classification.toLowerCase()}).`,
  };
}

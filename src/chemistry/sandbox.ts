export const shelf = {
  H2O: 'Water',
  O2: 'Oxygen',
  N2: 'Nitrogen',
  H2: 'Hydrogen',
  CO2: 'Carbon dioxide',
  NaCl: 'Sodium chloride',
  HCl: 'Hydrochloric acid',
  NaOH: 'Sodium hydroxide',
  CuSO4: 'Copper(II) sulfate',
  NaHCO3: 'Sodium bicarbonate',
  C2H5OH: 'Ethanol',
  Mg: 'Magnesium',
} as const;

export type Reagent = keyof typeof shelf;
export type Input = 'heat' | 'spark' | 'flame' | 'catalyst' | 'circuit';
type Contents = Record<string, number>;
type Reaction = {
  reactants: Contents;
  products: Contents;
  inputs?: Input[];
  waiting?: string;
  equation: string;
  observation: string;
  reason: string;
  safety: string;
  effect?: 'gas' | 'heat' | 'precipitate' | 'flame';
};

export const inputs: Input[] = ['heat', 'spark', 'flame', 'catalyst', 'circuit'];
export const reagents = Object.keys(shelf) as Reagent[];

const reactions: Reaction[] = [
  {
    reactants: { HCl: 1, NaHCO3: 1 }, products: { NaCl: 1, CO2: 1, H2O: 1 },
    equation: 'HCl + NaHCO₃ → NaCl + CO₂ + H₂O',
    observation: 'Colorless gas bubbles through the liquid.',
    reason: 'Acid protonates bicarbonate, which releases carbon dioxide.',
    safety: 'Hydrochloric acid is corrosive. Gas production can pressurize a sealed vessel.',
    effect: 'gas',
  },
  {
    reactants: { HCl: 1, NaOH: 1 }, products: { NaCl: 1, H2O: 1 },
    equation: 'HCl + NaOH → NaCl + H₂O',
    observation: 'The solution stays clear and warms.',
    reason: 'Hydrogen ions and hydroxide ions form water, releasing heat.',
    safety: 'The acid and base are both corrosive.',
    effect: 'heat',
  },
  {
    reactants: { CuSO4: 1, NaOH: 2 }, products: { 'Cu(OH)2': 1, Na2SO4: 1 },
    equation: 'CuSO₄ + 2 NaOH → Cu(OH)₂ ↓ + Na₂SO₄',
    observation: 'A pale blue solid appears in the solution.',
    reason: 'Copper(II) ions and hydroxide ions form insoluble copper(II) hydroxide.',
    safety: 'Sodium hydroxide is corrosive. Copper-containing waste needs proper disposal.',
    effect: 'precipitate',
  },
  {
    reactants: { CO2: 1, NaOH: 1 }, products: { NaHCO3: 1 },
    equation: 'CO₂ + NaOH → NaHCO₃',
    observation: 'Some gas is absorbed by the alkaline solution.',
    reason: 'The model shows bicarbonate formation. The carbonate-to-bicarbonate balance depends on pH.',
    safety: 'Sodium hydroxide is corrosive.',
  },
  {
    reactants: { N2: 1, O2: 1 }, products: { NO: 2 },
    inputs: ['heat', 'spark'],
    waiting: 'The gases mostly remain mixed.',
    equation: 'N₂ + O₂ ⇌ 2 NO',
    observation: 'The mixture stays colorless as some nitric oxide forms.',
    reason: 'Intense heat or an arc can overcome the high activation barrier. The equation represents one simplified reaction event.',
    safety: 'Nitric oxide is toxic and can oxidize to nitrogen dioxide.',
    effect: 'heat',
  },
  {
    reactants: { Mg: 2, O2: 1 }, products: { MgO: 2 },
    inputs: ['flame', 'heat'],
    equation: '2 Mg + O₂ → 2 MgO',
    observation: 'A bright white light is followed by a white solid.',
    reason: 'Ignited magnesium reacts with oxygen to form magnesium oxide.',
    safety: 'Burning magnesium gives off intense light and heat.',
    effect: 'flame',
  },
];

type Action =
  | { type: 'add'; reagents: string[] }
  | { type: 'input'; input: Input }
  | { type: 'link'; input: Input }
  | { type: 'switch' | 'reset' };

type Result = {
  observation: string;
  equation?: string;
  reason?: string;
  safety?: string;
  effect?: Reaction['effect'];
};

export type Sandbox = {
  contents: Contents;
  condition: Input | null;
  link: Input | null;
  switchOn: boolean;
  results: Result[];
};

export const emptySandbox: Sandbox = {
  contents: {}, condition: null, link: null, switchOn: false,
  results: [{ observation: 'Choose a reagent or type a command to begin.' }],
};

const knownSpecies = new Set([...reagents, ...reactions.flatMap(({ products }) => Object.keys(products))]);
const elementSymbols = new Set(
  ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr ' +
    'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm ' +
    'Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No ' +
    'Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og').split(' '),
);

function reagentFor(term: string) {
  const formula = term.trim();
  const name = formula.toLowerCase();
  const namedReagent = reagents.find((id) => shelf[id].toLowerCase() === name);
  if (namedReagent) return namedReagent;
  if (formula.length <= 64 && /^(?:[A-Z][a-z]?\d*|\((?:[A-Z][a-z]?\d*)+\)\d*)+$/.test(formula)) {
    const symbols = formula.match(/[A-Z][a-z]?/g);
    return symbols?.every((symbol) => elementSymbols.has(symbol)) ? formula : undefined;
  }
  return reagents.find((id) => id.toLowerCase() === name);
}

export function parseSandboxCommand(raw: string): Action | undefined {
  const text = raw.trim().replace(/\s+/g, ' ');
  const command = text.toLowerCase();
  if (command === 'reset') return { type: 'reset' };
  if (command === 'toggle switch') return { type: 'switch' };
  for (const input of inputs) {
    if (command === input || command === `apply ${input}`) return { type: 'input', input };
    if (command === `link switch to ${input}`) return { type: 'link', input };
  }
  const match = /^(?:add|mix) (.+)$/i.exec(text);
  if (!match) return;
  const added = match[1].split(/\s+(?:with|and)\s+|\s*\+\s*/i).map(reagentFor);
  if (added.every((item): item is string => item !== undefined)) return { type: 'add', reagents: added };
}

function evaluate(state: Sandbox): Sandbox {
  const contents = { ...state.contents };
  const unmodeled = Object.keys(contents).filter((formula) => !knownSpecies.has(formula));
  if (unmodeled.length) {
    return {
      ...state,
      results: [{ observation: `The vessel contains ${unmodeled.join(', ')}. There is no reaction data for that mixture in this lab.` }],
    };
  }
  const results: Result[] = [];
  for (const reaction of reactions) {
    const reactants = Object.entries(reaction.reactants);
    if (!reactants.every(([id]) => contents[id] > 0)) continue;
    const extent = Math.min(...reactants.map(([id, count]) => Math.floor(contents[id] / count)));
    if (!extent) {
      results.push({ observation: 'More reagent is needed for the modeled reaction.', equation: reaction.equation });
      continue;
    }
    if (reaction.inputs && !reaction.inputs.some((input) => input === state.condition)) {
      results.push({
        observation: reaction.waiting ?? 'No visible reaction under the current conditions.',
        equation: reaction.equation,
        reason: `Model requires ${reaction.inputs.join(' or ')}. ${reaction.reason}`,
        safety: reaction.safety,
      });
      continue;
    }
    for (const [id, count] of reactants) {
      contents[id] -= count * extent;
      if (!contents[id]) delete contents[id];
    }
    for (const [id, count] of Object.entries(reaction.products)) {
      contents[id] = (contents[id] ?? 0) + count * extent;
    }
    results.push(reaction);
  }
  if (!results.length) {
    results.push({ observation: Object.keys(contents).length
      ? 'No reaction predicted by this bench model for the current contents and conditions.'
      : 'The vessel is empty.' });
  }
  return { ...state, contents, results };
}

export function updateSandbox(state: Sandbox, action: Action | undefined): Sandbox {
  if (!action) return { ...state, results: [{ observation: 'Unknown command. Try “mix oxygen with nitrogen” or use the bench controls.' }] };
  switch (action.type) {
    case 'reset': return emptySandbox;
    case 'link': return {
      ...state, link: action.input, switchOn: false, condition: state.switchOn ? null : state.condition,
      results: [{ observation: `Bench switch linked to ${action.input}. Toggle the switch to apply it.` }],
    };
    case 'switch':
      return state.link
        ? evaluate({ ...state, switchOn: !state.switchOn, condition: state.switchOn ? null : state.link })
        : { ...state, results: [{ observation: 'Link the bench switch to an input first.' }] };
    case 'input': return evaluate({ ...state, condition: action.input, switchOn: false });
    case 'add': {
      const contents = { ...state.contents };
      for (const id of action.reagents) contents[id] = (contents[id] ?? 0) + 1;
      return evaluate({ ...state, contents });
    }
  }
}

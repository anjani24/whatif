import { useState } from 'react';
import { ChemistryLab } from './ChemistryLab';
import { StarterBench } from './StarterBench';

export default function ChemistryWorkshop() {
  const [indicator, setIndicator] = useState(false);
  return indicator
    ? <ChemistryLab openStarter={() => setIndicator(false)} />
    : <StarterBench openIndicator={() => setIndicator(true)} />;
}

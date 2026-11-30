import { useState } from 'react';
import type { LabControls } from '../labs/contract';
import { ChemistryLab } from './ChemistryLab';
import { StarterBench } from './StarterBench';

export default function ChemistryWorkshop({ navigation }: { navigation?: LabControls } = {}) {
  const [indicator, setIndicator] = useState(false);
  return indicator
    ? <ChemistryLab openStarter={() => setIndicator(false)} navigation={navigation} />
    : <StarterBench openIndicator={() => setIndicator(true)} navigation={navigation} />;
}

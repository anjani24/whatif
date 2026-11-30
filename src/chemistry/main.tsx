import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChemistryLab } from './ChemistryLab';
import { StarterBench } from './StarterBench';

function ChemistryPreview() {
  const [indicator, setIndicator] = useState(false);
  return indicator
    ? <ChemistryLab openStarter={() => setIndicator(false)} />
    : <StarterBench openIndicator={() => setIndicator(true)} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ChemistryPreview />
  </StrictMode>,
);

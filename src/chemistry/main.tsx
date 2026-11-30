import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import ChemistryWorkshop from './ChemistryWorkshop';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ChemistryWorkshop />
  </StrictMode>,
);

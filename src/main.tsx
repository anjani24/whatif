import { lazy, StrictMode, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { CircuitBench } from './circuit/CircuitBench';

const CricketLab = lazy(() => import('./App').then(({ App }) => ({ default: App })));

function WhatIf() {
  const [destination, setDestination] = useState(() => window.location.hash);
  useEffect(() => {
    const navigate = () => setDestination(window.location.hash);
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  if (destination !== '#cricket') return <CircuitBench />;
  return (
    <>
      <a className="circuit-destination cricket-return" href="#bench">Circuit Bench</a>
      <Suspense fallback={<p className="cricket-return">Opening Earth–Moon Cricket…</p>}>
        <CricketLab />
      </Suspense>
    </>
  );
}

const root = document.getElementById('root');

if (!root) {
  throw new Error('WhatIf is missing its app root.');
}

createRoot(root).render(
  <StrictMode>
    <WhatIf />
  </StrictMode>,
);

import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LabLobby, LabNavigationBar } from './labs/Lobby';
import { LabLink, LabNavigation, useLabNavigation } from './labs/Navigation';
import { labModules } from './labs/labModules';
import type { LabId, LabModule } from './labs/contract';
import './styles.css';

const titles = { lobby: 'Lab Lobby', circuit: 'Circuit Bench', chemistry: 'Chemistry Lab', physics: 'Physics Lab', junior: 'Kids Lab' };

function LabPage({ id }: { id: LabId }) {
  const navigation = useLabNavigation();
  const [result, setResult] = useState<LabModule | 'unavailable' | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void labModules[id]().then(
      (module) => { if (active) setResult(module); },
      () => { if (active) setResult('unavailable'); },
    );
    return () => { active = false; };
  }, [id, attempt]);

  const Lab = result && result !== 'unavailable' ? result.default : null;
  return (
    <div className={id === 'chemistry' ? 'chemistry-page' : id === 'junior' ? 'junior-page' : undefined}>
      {(id !== 'circuit' || !Lab) && <LabNavigationBar />}
      {Lab ? <Lab navigation={navigation} Link={LabLink} />
        : result === 'unavailable' ? (
          <main className="lab">
            <h1>{titles[id]} is unavailable</h1>
            <p>Try again or return to the lobby to choose another lab.</p>
            <button type="button" onClick={() => { setResult(null); setAttempt(attempt + 1); }}>Try again</button>
          </main>
        ) : <p className="lab" role="status">Opening {titles[id]}…</p>}
    </div>
  );
}

function WhatIf() {
  const { destination } = useLabNavigation();
  const previous = useRef(destination);
  const page = useRef<HTMLDivElement>(null);
  const title = titles[destination];

  useEffect(() => {
    document.title = `WhatIf | ${title}`;
    if (previous.current === destination) return;
    previous.current = destination;
    window.scrollTo(0, 0);
    page.current?.focus({ preventScroll: true });
  }, [destination, title]);

  return (
    <div ref={page} className="lab-route" role="region" aria-label={title} tabIndex={-1}>
      {destination === 'lobby' ? <LabLobby /> : <LabPage key={destination} id={destination} />}
    </div>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('WhatIf is missing its app root.');

createRoot(root).render(
  <StrictMode>
    <LabNavigation><WhatIf /></LabNavigation>
  </StrictMode>,
);

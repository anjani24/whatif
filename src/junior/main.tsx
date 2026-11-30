import { StrictMode, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { AlphabetToyBox, ColorBowl, CountingBench } from './Stations';
import { useJuniorAudio } from './useJuniorAudio';
import './junior.css';

const stations = [
  { id: 'count', label: 'Counting', spoken: 'Counting bench. Pick a toy.', icon: '🔢', Component: CountingBench },
  { id: 'letters', label: 'Letters', spoken: 'Alphabet toy box. Pick a letter.', icon: '🧸', Component: AlphabetToyBox },
  { id: 'colors', label: 'Colors', spoken: 'Color mixing bowl. Pick two paints.', icon: '🎨', Component: ColorBowl },
] as const;

type StationId = typeof stations[number]['id'];

function JuniorLab() {
  const [active, setActive] = useState<StationId>('count');
  const [resets, setResets] = useState({ count: 0, letters: 0, colors: 0 });
  const [sweep, setSweep] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const audio = useJuniorAudio();

  function choose(index: number) {
    const station = stations[index];
    audio.stopSpeaking();
    audio.say(station.spoken);
    setActive(station.id);
  }

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = stations.length - 1;
    const next = event.key === 'ArrowRight' ? (index + 1) % stations.length
      : event.key === 'ArrowLeft' ? (index + last) % stations.length
        : event.key === 'Home' ? 0 : event.key === 'End' ? last : undefined;
    if (next === undefined) return;
    event.preventDefault();
    choose(next);
    tabs.current[next]?.focus();
  }

  function clear() {
    audio.stopSpeaking();
    audio.say('Sweep, sweep! A clean bench.');
    setResets((previous) => ({ ...previous, [active]: previous[active] + 1 }));
    setSweep((previous) => previous + 1);
  }

  return (
    <main className="junior-lab">
      <header className="junior-header">
        <h1><span>WhatIf</span> Junior</h1>
        <div className="junior-header-actions">
          <button type="button" aria-label="Sound" aria-pressed={audio.soundOn} onClick={audio.toggle}>
            <span aria-hidden="true">{audio.soundOn ? '🔊' : '🔇'}</span> Sound
          </button>
          <button type="button" className="junior-clear" onClick={clear}><span aria-hidden="true">🧹</span> Clear bench</button>
        </div>
      </header>
      <div className="junior-tabs" role="tablist" aria-label="Learning stations">
        {stations.map(({ id, label, icon }, index) => (
          <button key={id} id={`junior-tab-${id}`} type="button" role="tab" aria-selected={id === active}
            aria-controls={`junior-panel-${id}`} tabIndex={id === active ? 0 : -1}
            ref={(button) => { tabs.current[index] = button; }}
            onClick={() => choose(index)} onKeyDown={(event) => moveTab(event, index)}>
            <span aria-hidden="true">{icon}</span>{label}
          </button>
        ))}
      </div>
      <div className="junior-workbench">
        {sweep > 0 && <span className="junior-broom" key={sweep} aria-hidden="true">🧹</span>}
        {stations.map(({ id, Component }) => (
          <section key={id} hidden={id !== active} id={`junior-panel-${id}`} role="tabpanel" aria-labelledby={`junior-tab-${id}`}>
            <Component audio={audio} key={resets[id]} />
          </section>
        ))}
      </div>
    </main>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<StrictMode><JuniorLab /></StrictMode>);

import { useRef, useState, type KeyboardEvent } from 'react';
import { AlphabetToyBox, ColorBowl, CountingBench } from './Stations';
import { useJuniorAudio } from './useJuniorAudio';
import { BonusStation } from './BonusStations';
import { ToyButton } from './ToyButton';
import type { LabControls, LabOperation } from '../labs/contract';
import { cleanVoice, useLabVoiceHandler } from '../labs/useLabVoiceHandler';
import './junior.css';

const stations = [
  { id: 'count', label: 'Counting', spoken: 'Counting bench. Pick a toy.', icon: '🔢', Component: CountingBench },
  { id: 'letters', label: 'Letters', spoken: 'Alphabet toy box. Pick a letter.', icon: '🧸', Component: AlphabetToyBox },
  { id: 'colors', label: 'Colors', spoken: 'Color mixing bowl. Pick two paints.', icon: '🎨', Component: ColorBowl },
  { id: 'shapes', label: 'Shapes', spoken: 'Build a picture with shapes.', icon: '🔺' },
  { id: 'water', label: 'Water', spoken: 'Which toys sink or float?', icon: '💧' },
  { id: 'music', label: 'Music', spoken: 'Tap a bar to play music.', icon: '🎵' },
  { id: 'monster', label: 'Monster', spoken: 'Feed me four apples!', icon: '👾' },
  { id: 'train', label: 'Train', spoken: 'Find the missing train car.', icon: '🚂' },
  { id: 'pattern', label: 'Patterns', spoken: 'Pick the next piece.', icon: '🐛' },
] as const;

type StationId = typeof stations[number]['id'];

export default function JuniorLab({ navigation }: { navigation?: LabControls } = {}) {
  const [active, setActive] = useState<StationId>('count');
  const [resets, setResets] = useState<Partial<Record<StationId, number>>>({});
  const [sweep, setSweep] = useState(0);
  const [stars, setStars] = useState(() => {
    try { return Number(localStorage.getItem('whatif-junior-stars')) || 0; } catch { return 0; }
  });
  const [stickers, setStickers] = useState<string[]>([]);
  const stickerBench = useRef<HTMLDivElement>(null);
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
    setResets((previous) => ({ ...previous, [active]: (previous[active] ?? 0) + 1 }));
    setStickers([]);
    setSweep((previous) => previous + 1);
  }

  function reward() {
    const next = stars + 1;
    setStars(next);
    try { localStorage.setItem('whatif-junior-stars', String(next)); } catch { /* Session stars still work. */ }
  }

  function stationIndex(target: string) {
    const name = cleanVoice(target);
    return stations.findIndex(({ id, label }) => id === name || label.toLowerCase() === name
      || `${label.toLowerCase()} station` === name
      || (id === 'letters' && ['alphabet', 'alphabet toy box', 'alphabet station'].includes(name))
      || (id === 'colors' && ['color', 'color mixing', 'color mixing bowl'].includes(name))
      || (id === 'count' && ['count', 'counting bench'].includes(name)));
  }

  function summary() {
    const station = stations.find(({ id }) => id === active);
    return `${station?.label ?? 'Learning'} station is open. ${stars} ${stars === 1 ? 'star' : 'stars'} earned. ${stickers.length} ${stickers.length === 1 ? 'sticker' : 'stickers'} on the bench. Sound is ${audio.soundOn ? 'on' : 'off'}.`;
  }

  function apply({ action, target }: LabOperation) {
    const option = target?.trim().toLowerCase();
    if (action === 'read') return summary();
    if (action === 'station' && option) {
      const index = stationIndex(option);
      if (index < 0) return undefined;
      choose(index);
      return `Opened the ${stations[index].label} station.`;
    }
    if (action === 'play') {
      const station = stations.find(({ id }) => id === active);
      if (!station) return undefined;
      audio.stopSpeaking();
      audio.say(station.spoken);
      return `Read the ${station.label} station instructions.`;
    }
    if (action === 'clear') {
      clear();
      return 'Cleared the bench and reset the current activity.';
    }
    if (action === 'sound') {
      if (option && !['on', 'off', 'toggle'].includes(option)) return undefined;
      const next = option === 'on' ? true : option === 'off' ? false : !audio.soundOn;
      if (next !== audio.soundOn) audio.toggle();
      return `Sound ${next ? 'on' : 'off'}.`;
    }
    if (action === 'sticker' && option) {
      const stickersToPlace = [
        ['unicorn', '🦄'], ['dinosaur', '🦕'], ['astronaut', '🧑‍🚀'], ['puppy', '🐶'],
      ] as const;
      const choice = stickersToPlace.find(([name]) => name === cleanVoice(option).replace(/ sticker$/, ''));
      if (!choice) return undefined;
      const index = stickersToPlace.indexOf(choice);
      if (stars < (index + 1) * 2) return `${choice[0]} sticker unlocks at ${(index + 1) * 2} stars.`;
      setStickers((items) => [...items, choice[1]]);
      audio.pop();
      return `Placed the ${choice[0]} sticker on the bench.`;
    }
    return undefined;
  }

  function command(raw: string) {
    const text = cleanVoice(raw);
    const open = /^(?:open|switch to|go to|choose) (?:the )?(.+?)(?: station)?$/.exec(text);
    if (open) return apply({ action: 'station', target: open[1] });
    if (/^(?:clear|reset) (?:the )?(?:play )?bench$/.test(text)) return apply({ action: 'clear' });
    if (/^(?:turn|switch) (?:the )?sound (on|off)$/.test(text)) {
      return apply({ action: 'sound', target: text.endsWith('on') ? 'on' : 'off' });
    }
    const sticker = /^(?:place|add) (?:the )?(.+?)(?: sticker)?$/.exec(text);
    if (sticker && ['unicorn', 'dinosaur', 'astronaut', 'puppy'].includes(sticker[1])) {
      return apply({ action: 'sticker', target: sticker[1] });
    }
    if (/^(?:read|tell me) (?:my )?(?:stars|star count|progress)$/.test(text)) return summary();
    if (/^(?:play|start|repeat|help|read the instructions)$/.test(text)) return apply({ action: 'play' });
  }

  useLabVoiceHandler(navigation, {
    inspect: () => ({ activeStation: active, stations: stations.map(({ id, label }) => ({ id, label })),
      stars, stickers: stickers.length, soundOn: audio.soundOn }),
    command,
    apply,
  });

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
      <div className="junior-workbench" ref={stickerBench}>
        {sweep > 0 && <span className="junior-broom" key={sweep} aria-hidden="true">🧹</span>}
        {stations.map((station) => {
          const { id } = station;
          return (
          <section key={id} hidden={id !== active} id={`junior-panel-${id}`} role="tabpanel" aria-labelledby={`junior-tab-${id}`}>
            {'Component' in station
              ? <station.Component audio={audio} reward={reward} key={resets[id]} />
              : <BonusStation kind={station.id} audio={audio} reward={reward} active={active === id} key={resets[id]} />}
          </section>
          );
        })}
        <div className="junior-placed-stickers" aria-label="Stickers on the bench">
          {stickers.map((icon, index) => <span key={index}>{icon}</span>)}
        </div>
      </div>
      <aside className="junior-jar-shelf" aria-label="Star jar and stickers">
        <div className="junior-jar" aria-live="polite"><span aria-hidden="true" key={stars}>⭐</span> {stars} {stars === 1 ? 'star' : 'stars'}</div>
        {[['Unicorn', '🦄'], ['Dinosaur', '🦕'], ['Astronaut', '🧑‍🚀'], ['Puppy', '🐶']].map(([name, icon], index) =>
          stars >= (index + 1) * 2
            ? <ToyButton key={name} label={`Place ${name} sticker`} className="junior-sticker" dropZone={stickerBench}
                add={() => { setStickers((items) => [...items, icon]); audio.pop(); }}>{icon}</ToyButton>
            : <span key={name} className="junior-locked" aria-label={`${name} unlocks at ${(index + 1) * 2} stars`}>🔒 {(index + 1) * 2} ⭐</span>)}
      </aside>
    </main>
  );
}

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ToyButton } from './ToyButton';
import type { JuniorAudio } from './useJuniorAudio';

export type GameKind = 'shapes' | 'water' | 'music' | 'monster' | 'train' | 'pattern';
type Choice = { name: string; icon: string; color?: string };
const blocks = [
  { name: 'Circle', icon: '●', color: '#f679a0' }, { name: 'Square', icon: '■', color: '#ffc84e' },
  { name: 'Triangle', icon: '▲', color: '#72d1a0' }, { name: 'Rectangle', icon: '▬', color: '#83acff' },
];
const pictures = [
  { name: 'Rocket', icon: '🚀', slots: [2, 3, 0, 1] },
  { name: 'House', icon: '🏠', slots: [2, 1, 0, 3] },
  { name: 'Train', icon: '🚂', slots: [1, 3, 0, 0] },
  { name: 'Ice cream cone', icon: '🍦', slots: [0, 0, 2] },
];
const water = [
  { name: 'Rubber duck', icon: '🦆', floats: true, why: 'It has air inside and is light for its size.' },
  { name: 'Heavy rock', icon: '🪨', floats: false, why: 'It is heavier than the same size piece of water.' },
  { name: 'Wooden block', icon: '🪵', floats: true, why: 'This wood is lighter than the same size piece of water.' },
  { name: 'Metal spoon', icon: '🥄', floats: false, why: 'The metal is heavy for its size.' },
  { name: 'Beach ball', icon: '🏐', floats: true, why: 'It is full of air, so it is light for its size.' },
];
const notes = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'High C'];
const tones = [262, 294, 330, 349, 392, 440, 494, 523];
const rainbow = ['#ff8888', '#ffb460', '#ffdb61', '#92dc83', '#76cce9', '#95a4ff', '#c0a0f1', '#ffa5cf'];
const tunes = [[0, 0, 4, 4, 5, 5, 4], [2, 1, 0, 1, 2, 2, 2]];
const foods = [{ name: 'Apple', icon: '🍎' }, { name: 'Banana', icon: '🍌' }, { name: 'Carrot', icon: '🥕' }];
const trains = [
  { cars: ['1', '2', '?', '4'], choices: ['5', '3', '2'], answer: 1 },
  { cars: ['A', '?', 'C'], choices: ['B', 'D', 'A'], answer: 0 },
  { cars: ['6', '?', '8', '9'], choices: ['5', '9', '7'], answer: 2 },
  { cars: ['D', 'E', '?'], choices: ['G', 'F', 'E'], answer: 1 },
];
const patterns = [
  { tiles: [{ name: 'Red', icon: '●', color: '#ef5968' }, { name: 'Blue', icon: '●', color: '#557fec' }, { name: 'Yellow', icon: '●', color: '#f5c145' }], sequence: [0, 1, 0], answer: 1 },
  { tiles: blocks, sequence: [2, 0, 2], answer: 0 },
  { tiles: blocks, sequence: [1, 0, 3, 1, 0], answer: 3 },
];
const titles = { shapes: 'Shape and Shadow Builder', water: 'Sink or Float Water Tub', music: 'Musical Rainbow Xylophone', monster: 'Feed the Hungry Monster', train: 'Missing Letter and Number Train', pattern: 'Pattern Caterpillar' };

export function BonusStation({ kind, audio, reward, active }: {
  kind: GameKind; audio: JuniorAudio; reward: () => void; active: boolean;
}) {
  const [round, setRound] = useState(0);
  const [step, setStep] = useState(0);
  const [placed, setPlaced] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const [guided, setGuided] = useState(false);
  const [hint, setHint] = useState(false);
  const [activity, setActivity] = useState(0);
  const [motion, setMotion] = useState('');
  const [message, setMessage] = useState('');
  const [countdown, setCountdown] = useState<number>();
  const [last, setLast] = useState<number>();
  const [tested, setTested] = useState<number[]>([]);
  const zone = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const picture = pictures[round % pictures.length];
  const train = trains[round % trains.length];
  const pattern = patterns[round % patterns.length];
  const tune = tunes[round % tunes.length];
  const letters = round % 2 === 1;
  const target = round % 4 === 2 ? 3 : 4;
  const request = letters ? 'Feed me something starting with B!' : `Feed me ${target} apples!`;
  const nextChoice = { shapes: picture.slots.find((_, index) => !placed.includes(index)), water: undefined,
    music: guided ? tune[step] : undefined, monster: letters ? 1 : 0, train: train.answer, pattern: pattern.answer }[kind];

  useEffect(() => {
    if (!active || done || nextChoice === undefined) return;
    const timer = setTimeout(() => setHint(true), 8000);
    return () => clearTimeout(timer);
  }, [active, activity, done, nextChoice]);
  useEffect(() => {
    if (active) return;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setCountdown(undefined);
    setHint(false);
  }, [active]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  function complete(line: string) {
    setDone(true);
    setMessage(line);
    audio.say(line);
    audio.chime();
    reward();
  }

  function next() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setRound(round + 1);
    setStep(0);
    setPlaced([]);
    setTested([]);
    setDone(false);
    setHint(false);
    setCountdown(undefined);
    setMessage('');
    setMotion('');
    if (kind === 'monster') audio.say(!letters ? 'Feed me something starting with B!' : `Feed me ${(round + 1) % 4 === 2 ? 3 : 4} apples!`);
  }

  function play(index: number) {
    setActivity(activity + 1);
    setHint(false);
    setLast(index);
    if (kind === 'water') {
      const item = water[index];
      setPlaced((items) => [...items.slice(-7), index]);
      setMotion('splash');
      const line = `${item.name} ${item.floats ? 'floats' : 'sinks'}. ${item.why}`;
      setMessage(line);
      audio.say(line);
      audio.play([350, 215]);
      const explored = [...new Set([...tested, index])];
      setTested(explored);
      if (!done && explored.length === water.length) {
        complete('You tested all five toys!');
        setMessage(line + ' You tested all five toys!');
      }
      return;
    }
    if (kind === 'music') {
      audio.play([tones[index]]);
      setMotion('wave');
      if (guided && !done && index === tune[step]) {
        setStep(step + 1);
        if (step + 1 === tune.length) complete('You played the tune!');
      }
      return;
    }
    if (done) {
      if (kind === 'monster' && !letters && index === 0) {
        setMotion('burp');
        setStep(0);
        setDone(false);
        setMessage('Oops! Let’s count again.');
        audio.play([130, 86]);
        audio.say('Burp! That was one too many. Let’s count again.');
      }
      return;
    }
    if (kind === 'shapes') {
      const slot = picture.slots.findIndex((shape, position) => shape === index && !placed.includes(position));
      audio.say(blocks[index].name);
      if (slot < 0) { setMessage('Try another shape.'); return; }
      setPlaced([...placed, slot]);
      if (placed.length + 1 === picture.slots.length) {
        complete(picture.name + ' complete!');
        if (round % pictures.length === 0) {
          setCountdown(3);
          audio.say('Three');
          [2, 1, 0].forEach((number, i) => timers.current.push(setTimeout(() => {
            setCountdown(number);
            audio.say(number === 0 ? 'Blast off!' : String(number));
          }, (i + 1) * 850)));
        }
      }
      return;
    }
    if (index !== nextChoice) {
      setMessage('Try another one!');
      audio.say('Try another one!');
      return;
    }
    if (kind === 'monster') {
      setMotion('chomp');
      setStep(step + 1);
      if (letters || step + 1 === target) complete('Yum! You fed the monster!');
      else { setMessage(String(step + 1)); audio.say(String(step + 1)); audio.pop(); }
    } else if (kind === 'train') {
      audio.play([880, 1175]);
      complete('All aboard!');
    } else {
      complete('You finished the pattern!');
    }
  }

  const choices: Choice[] = { shapes: blocks, water, music: notes.map((name, i) => ({ name, icon: '♪', color: rainbow[i] })),
    monster: foods, train: train.choices.map((name) => ({ name, icon: '' })), pattern: pattern.tiles }[kind];
  let scene: ReactNode;
  if (kind === 'shapes') scene = <><div className={`junior-picture ${countdown === 0 ? 'junior-launch' : ''}`} aria-hidden="true">{picture.icon}</div>
    <strong>{picture.name}{countdown !== undefined && countdown > 0 ? ` · ${countdown}` : ''}</strong>
    <div className={`junior-cargo junior-shape-board junior-shape-${round % pictures.length}`}>{picture.slots.map((shape, i) => <span key={i} className={placed.includes(i) ? 'filled' : 'shadow'}
      style={{ color: placed.includes(i) ? blocks[shape].color : undefined }}>{blocks[shape].icon}</span>)}</div></>;
  if (kind === 'water') scene = <div className="junior-water" aria-label="Water tank">{placed.map((index, i) => <span key={activity - placed.length + i}
    className={water[index].floats ? 'float' : 'sink'} style={{ left: `${6 + (i * 17 % 80)}%` }}>{water[index].icon}</span>)}
    {motion && <span key={activity} className="junior-splash" aria-hidden="true">{last !== undefined && !water[last].floats ? '🫧' : '💦'}</span>}</div>;
  if (kind === 'music') scene = <><span className="junior-picture" aria-hidden="true">🎵</span>
    <strong>{guided ? `Follow the glow · ${step} / ${tune.length}` : 'Make music!'}</strong>
    {motion && <span key={activity} className="junior-wave" aria-hidden="true">♪ ♫ ♪</span>}</>;
  if (kind === 'monster') scene = <><span key={activity} className={`junior-picture junior-${motion}`} aria-hidden="true">{motion === 'burp' ? '😮' : '👾'}</span>
    <button type="button" onClick={() => audio.say(request)}>{request} 🔊</button><strong>{letters ? '' : `${step} / ${target}`}</strong></>;
  if (kind === 'train') scene = <div className={`junior-cargo ${done ? 'junior-drive' : ''}`} aria-label="Train cargo"><span>🚂</span>
    {train.cars.map((car, i) => <span key={i}>{done && car === '?' ? train.choices[train.answer] : car}</span>)}</div>;
  if (kind === 'pattern') scene = <div className={`junior-cargo junior-caterpillar ${done ? 'junior-wiggle' : ''}`} aria-label="Caterpillar pattern">
    <span>🐛</span>{[...pattern.sequence, done ? pattern.answer : -1].map((tile, i) => <span key={i}
      aria-label={tile === -1 ? 'Missing piece' : pattern.tiles[tile].name} style={{ color: pattern.tiles[tile]?.color }}>{pattern.tiles[tile]?.icon ?? '?'}</span>)}</div>;

  return <div className="junior-station">
    <div className="junior-station-heading"><h2>{titles[kind]}</h2>
      {kind === 'music' && <button className="junior-next" type="button" aria-pressed={guided} onClick={() => {
        setGuided(!guided); setDone(false); setStep(0); setHint(false); setActivity(activity + 1); setMessage('');
        if (!guided) audio.say('Follow the glowing bar.');
      }}>Follow the glow</button>}
    </div>
    <div className="junior-station-grid">
      <div className={`junior-shelf junior-bonus-choices junior-${kind}-choices`}>
        {choices.map(({ name, icon, color }, index) => <ToyButton key={name} label={name} dropZone={zone}
          className={`junior-toy-card junior-${index % 2 ? 'gold' : 'sky'} ${(hint || (guided && kind === 'music')) && !done && index === nextChoice ? 'junior-hint' : ''}`}
          style={{ '--piece': color } as CSSProperties} add={() => play(index)}>
          {icon && <span className="junior-toy-icon" aria-hidden="true">{icon}</span>}{name}
        </ToyButton>)}
      </div>
      <div ref={zone} className="junior-playmat junior-bonus-mat" role="region" aria-label={titles[kind]}>
        {scene}
        {message && <p aria-live="polite">{message}</p>}
        {done && <><span className="junior-reward-star" aria-hidden="true">⭐</span>
          <button className="junior-next" type="button" onClick={next}>Play again →</button></>}
      </div>
    </div>
  </div>;
}

import { useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { alphabet, balanceTargets, mixPaint, numbers, paints, toys } from './activities';
import type { Paint } from './activities';
import { ToyButton } from './ToyButton';
import type { JuniorAudio } from './useJuniorAudio';

function Stars() {
  return <div className="junior-stars" aria-hidden="true"><span>✦</span><span>★</span><span>✧</span><span>★</span><span>✦</span></div>;
}

function Dots({ amount }: { amount: number }) {
  return (
    <div className="junior-dots" aria-label={`${amount} dots`}>
      {Array.from({ length: amount }, (_, index) => <span key={index} />)}
    </div>
  );
}

export function CountingBench({ audio, reward: earnStar }: { audio: JuniorAudio; reward: () => void }) {
  const [items, setItems] = useState<(typeof toys)[number][]>([]);
  const [balance, setBalance] = useState(false);
  const [challenge, setChallenge] = useState(0);
  const [reward, setReward] = useState(0);
  const dropZone = useRef<HTMLDivElement>(null);
  const count = items.length;
  const target = balanceTargets[challenge];
  const balanced = balance && count === target;
  const placedToys = count > 0 && (
    <div className="junior-counted-items" aria-label="Toys on the bench">
      {items.map((item, index) => <span key={index} aria-label={item.name} role="img">{item.icon}</span>)}
    </div>
  );

  function add(toy: (typeof toys)[number]) {
    if (count === 10) {
      audio.say('Ten toys. Take one away or clear the bench.');
      return;
    }
    const next = count + 1;
    setItems([...items, toy]);
    if ((balance && next === target) || (!balance && next === 10)) {
      audio.say(balance ? `${numbers[next]}! You balanced it!` : 'Ten! You counted all ten. Great job!');
      audio.chime(); earnStar();
      setReward(reward + 1);
    } else {
      audio.say(numbers[next]);
    }
  }

  function changeMode(next: boolean) {
    if (balance === next) return;
    audio.stopSpeaking();
    setBalance(next);
    setItems([]);
    setReward(0);
    audio.say(next ? `Balance the scale. Add ${numbers[target]} toys.` : 'Count the toys. Add a toy to start.');
  }

  function nextChallenge() {
    const next = (challenge + 1) % balanceTargets.length;
    setChallenge(next);
    setItems([]);
    setReward(0);
    audio.say(`Add ${numbers[balanceTargets[next]]} toys.`);
  }

  return (
    <div className="junior-station junior-counting">
      <div className="junior-station-heading">
        <h2>Counting Bench</h2>
        <div className="junior-mode" role="group" aria-label="Counting game">
          <button type="button" aria-pressed={!balance} onClick={() => changeMode(false)}>Count toys</button>
          <button type="button" aria-pressed={balance} onClick={() => changeMode(true)}>⚖️ Balance challenge</button>
        </div>
      </div>
      <div className="junior-station-grid">
        <div className="junior-shelf junior-count-shelf">
          <h3>Pick a toy</h3>
          <div className="junior-toys-grid">
            {toys.map((toy) => (
              <ToyButton key={toy.name} label={`Add ${toy.name}`} className={`junior-toy-card junior-${toy.theme}`}
                dropZone={dropZone} add={() => add(toy)}>
                <span className="junior-toy-icon" aria-hidden="true">{toy.icon}</span>{toy.name}
              </ToyButton>
            ))}
          </div>
        </div>
        <div className="junior-playmat" ref={dropZone} role="region" aria-label="Counting playmat">
          {reward > 0 && <Stars key={reward} />}
          {balance ? (
            <div className="junior-scale">
              <div className="junior-scale-pan">
                <span>Target</span><strong>{target}</strong><Dots amount={target} />
              </div>
              <div className="junior-scale-pan">
                <span>Your toys</span><strong aria-live="polite">{count}</strong><Dots amount={count} />
                {placedToys}
              </div>
              <div className="junior-scale-beam" data-lean={Math.sign(count - target)} aria-hidden="true"><span /></div>
              <p className="junior-feedback">{balanced ? 'Balanced!' : count > target ? 'Take one away!' : `Add ${target - count} ${target - count === 1 ? 'toy' : 'toys'}`}</p>
            </div>
          ) : (
            <div className="junior-count-result">
              <strong aria-label={`Toy count ${count}`} aria-live="polite">{count}</strong>
              <Dots amount={count} />
              {!count && <p>Drop toys here</p>}
              {count === 10 && <p>You counted to 10!</p>}
            </div>
          )}
          {!balance && placedToys}
          <div className="junior-bench-actions">
            {!!count && <button type="button" onClick={() => {
              setItems(items.slice(0, -1));
              audio.say(balance && count - 1 === target ? `${numbers[target]}. You balanced it!` : numbers[count - 1]);
              if (balance && count - 1 === target) { audio.chime(); earnStar(); setReward(reward + 1); }
            }}>Take one away</button>}
            {balanced && <button type="button" onClick={nextChallenge}>Next target →</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AlphabetToyBox({ audio, reward: earnStar }: { audio: JuniorAudio; reward: () => void }) {
  const [matched, setMatched] = useState<(typeof alphabet)[number]>();
  const [turn, setTurn] = useState(0);
  const [bounce, setBounce] = useState(0);
  const dropZone = useRef<HTMLDivElement>(null);

  function match(entry: (typeof alphabet)[number]) {
    const [letter, sound, word] = entry;
    setMatched(entry);
    setTurn(turn + 1);
    audio.say(`Letter ${letter}. ${sound}, ${sound}, ${word}. Great match!`);
    audio.chime(); earnStar();
  }

  return (
    <div className="junior-station junior-alphabet">
      <div className="junior-station-heading"><h2>Alphabet Toy Box</h2></div>
      <div className="junior-station-grid">
        <div className="junior-shelf">
          <h3>Pick a letter</h3>
          <div className="junior-letter-grid">
            {alphabet.map((entry, index) => (
              <ToyButton key={entry[0]} label={`Letter ${entry[0]}`}
                className={`junior-letter junior-${toys[index % toys.length].theme}`} dropZone={dropZone}
                add={() => match(entry)}>{entry[0]}</ToyButton>
            ))}
          </div>
        </div>
        <div className="junior-playmat junior-letter-mat" ref={dropZone} role="region" aria-label="Alphabet playmat">
          {matched ? (
            <>
              <Stars key={turn} />
              <div className="junior-match" key={turn} aria-live="polite">
                <strong>{matched[0]}</strong>
                <button type="button" aria-label={`Play with ${matched[2]}`} onClick={() => {
                  setBounce(bounce + 1);
                  audio.pop();
                  audio.say(matched[2]);
                }}><span key={bounce} aria-hidden="true">{matched[3]}</span></button>
                <p>{matched[0]} for {matched[2]}</p>
              </div>
            </>
          ) : <><span className="junior-placeholder-icon" aria-hidden="true">🧸</span><p>Drop a letter here</p></>}
        </div>
      </div>
    </div>
  );
}

export function ColorBowl({ audio, reward: earnStar }: { audio: JuniorAudio; reward: () => void }) {
  const [first, setFirst] = useState<Paint>();
  const [second, setSecond] = useState<Paint>();
  const [turn, setTurn] = useState(0);
  const dropZone = useRef<HTMLDivElement>(null);
  const mixture = first && second ? mixPaint(first, second) : undefined;
  const bowlColor = mixture?.hex ?? (first ? paints[first] : '#f4e9ff');

  function add(color: Paint) {
    setTurn(turn + 1);
    if (!first || second) {
      setFirst(color);
      setSecond(undefined);
      audio.say(`${color}. Pick one more color.`);
      return;
    }
    setSecond(color); earnStar();
    audio.say(`${color}. ${first} and ${color} make ${mixPaint(first, color).name}!`);
  }

  return (
    <div className="junior-station junior-colors">
      <div className="junior-station-heading"><h2>Color Mixing Bowl</h2></div>
      <div className="junior-station-grid">
        <div className="junior-shelf">
          <h3>Pick two paints</h3>
          <div className="junior-toys-grid">
            {(Object.keys(paints) as Paint[]).map((color) => (
              <ToyButton key={color} label={`Add ${color} paint`} className="junior-paint-card"
                style={{ '--paint': paints[color] } as CSSProperties} dropZone={dropZone} add={() => add(color)}>
                <span className="junior-paint-jar" aria-hidden="true" />{color}
              </ToyButton>
            ))}
          </div>
        </div>
        <div className="junior-playmat junior-color-mat" ref={dropZone} role="region" aria-label="Color mixing bowl">
          <div className="junior-bowl" aria-hidden="true">
            <div className="junior-bowl-paint" style={{ backgroundColor: bowlColor }}>
              {first && <span className="junior-swirl" key={turn} />}
            </div>
          </div>
          <div className="junior-color-result" aria-live="polite">
            {mixture ? <><strong>{mixture.name}</strong><span>{first} + {second}</span></>
              : first ? <><strong>{first}</strong><span>Pick one more</span></>
              : <strong>Drop paint here</strong>}
          </div>
        </div>
      </div>
    </div>
  );
}

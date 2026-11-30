import { useState, type FormEvent } from 'react';
import { useVoiceCommand } from '../circuit/useVoiceCommand';
import { LabLink, useLabNavigation } from './Navigation';
import type { Destination } from './routes';
import './lobby.css';

const labs = [
  { to: 'circuit', title: 'Circuit Bench', description: 'Wire a circuit, power a bulb, and test it with a multimeter.' },
  { to: 'chemistry', title: 'Chemistry Lab', description: 'Explore the starter workbench or compare samples with a pH indicator.' },
  { to: 'physics', title: 'Physics Lab', description: 'Play cricket on Earth and the Moon. See what gravity changes.' },
] satisfies { to: Exclude<Destination, 'lobby'>; title: string; description: string }[];

function VoiceNavigation() {
  const { destination, wake, routeCommand, voiceMessage } = useLabNavigation();
  const [text, setText] = useState('');
  const [hint, setHint] = useState('');
  const voice = useVoiceCommand(run);
  const enabled = wake.phase !== 'off';
  const example = destination === 'lobby' ? 'open Circuit Bench' : 'go home';

  function run(command: string) {
    setHint(routeCommand(command) ? '' : 'Try “Open Circuit Bench,” “Open Chemistry Lab,” “Open Physics Lab,” “Open Kids Lab,” or “Go home.”');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) return;
    voice.clearMessage();
    run(text.trim());
    setText('');
  }

  return (
    <section className="lab-voice" aria-label="Voice navigation">
      <div className="lab-voice-state" role="status">
        <span className="lab-voice-indicator" aria-hidden="true" data-phase={wake.phase} />
        <div>
          <strong>{wake.phase === 'starting' ? 'Setting up hands-free…'
            : wake.phase === 'listening' || voice.listening ? 'Listening…'
              : enabled ? 'Waiting for “Hey WhatIf”' : 'Voice navigation'}</strong>
          <p>{wake.notice || voice.voiceMessage || hint || voiceMessage || `Say “Hey WhatIf, ${example}.”`}</p>
        </div>
      </div>
      <button type="button" className="lab-voice-toggle" aria-pressed={enabled}
        disabled={!enabled && voice.listening}
        onClick={() => {
          setHint('');
          voice.clearMessage();
          if (enabled) wake.disable();
          else void wake.enable();
        }}>{enabled ? 'Turn mic off' : 'Enable hands-free'}</button>
      <button type="button" className="lab-voice-speak" disabled={enabled || !voice.supported} onClick={() => {
        setHint('');
        voice.toggle();
      }}>{voice.listening ? 'Stop listening' : 'Speak'}</button>
      <details className="lab-voice-type">
        <summary>Type a command</summary>
        <form onSubmit={submit}>
          <label className="lab-visually-hidden" htmlFor="lab-navigation-command">Navigation command</label>
          <input id="lab-navigation-command" placeholder={`Try “${example}”`} value={text} maxLength={120}
            onChange={(event) => setText(event.currentTarget.value)} />
          <button type="submit" disabled={!text.trim()}>Go</button>
        </form>
      </details>
    </section>
  );
}

export function LabLobby() {
  return (
    <main className="lobby">
      <header className="lobby-header">
        <div className="lobby-brand" aria-label="WhatIf"><span aria-hidden="true" className="lobby-brand-mark">?</span>WhatIf</div>
        <LabLink to="junior" className="lab-home-link">Kids Lab</LabLink>
      </header>
      <div className="lobby-intro">
        <h1>What will you<br className="lobby-break" /> <em>experiment</em> with today?</h1>
        <p>Pick a lab and try an experiment.</p>
      </div>
      <VoiceNavigation />
      <nav className="lobby-labs" aria-label="Choose a lab">
        {labs.map(({ to, title, description }) => (
          <LabLink key={to} to={to} className={`lobby-card lobby-card-${to}`} aria-label={`Open ${title}`}>
            <span className="lobby-card-art" aria-hidden="true" />
            <span className="lobby-card-body">
              <span className="lobby-card-title">{title}</span>
              <span className="lobby-card-description">{description}</span>
              <span className="lobby-card-action">Enter lab</span>
            </span>
          </LabLink>
        ))}
      </nav>
    </main>
  );
}

export function LabNavigationBar() {
  return (
    <div className="lab-navigation-bar">
      <LabLink to="lobby" className="lab-home-link">Back to labs</LabLink>
      <VoiceNavigation />
    </div>
  );
}

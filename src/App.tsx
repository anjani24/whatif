import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  advancePlayback, BALL_PRESETS, compareWorlds, type BallId,
} from './simulation/experiment';
import type { ProjectileFlight } from './physics/projectile';
import type { LabOperation, LabPageProps } from './labs/contract';
import { cleanVoice, useLabVoiceHandler, voiceNumber } from './labs/useLabVoiceHandler';

const TrajectoryScene = lazy(() => import('./simulation/TrajectoryScene')
  .then(({ TrajectoryScene }) => ({ default: TrajectoryScene })));

type Phase = 'ready' | 'running' | 'paused' | 'finished';
type Playback = { phase: Phase; time: number };

const ready: Playback = { phase: 'ready', time: 0 };
const rates = [0.25, 0.5, 1, 2];

function shotStatus(flight: ProjectileFlight, playback: Playback) {
  if (playback.phase === 'ready') return 'Ready';
  return playback.time >= flight.flightTime ? 'Landed' : 'In flight';
}

export function App({ navigation }: Partial<LabPageProps> = {}) {
  const [speed, setSpeed] = useState(20);
  const [angle, setAngle] = useState(45);
  const [ball, setBall] = useState<BallId>('cricket');
  const [rate, setRate] = useState(1);
  const [playback, setPlayback] = useState(ready);
  const [vrSession, setVRSession] = useState<XRSession | null>(null);
  const [view, setView] = useState<'terrain' | 'side'>('terrain');
  const worlds = useMemo(() => compareWorlds(speed, angle, ball), [speed, angle, ball]);
  const [earth, moon] = worlds;
  const duration = moon.flight.flightTime;
  const running = playback.phase === 'running';

  useEffect(() => {
    if (!running) return;

    let previous: number | undefined;
    let frame: number;
    const source = vrSession ?? window;
    const tick = (now: number) => {
      const seconds = Math.max(0, now - (previous ?? now)) / 1000;
      previous = now;
      setPlayback((current) => {
        if (current.phase !== 'running') return current;
        const time = advancePlayback(current.time, seconds, rate, duration);
        return { time, phase: time >= duration ? 'finished' : 'running' };
      });
      frame = source.requestAnimationFrame(tick);
    };
    frame = source.requestAnimationFrame(tick);
    return () => source.cancelAnimationFrame(frame);
  }, [duration, rate, running, vrSession]);

  const replay = useCallback(() => {
    setPlayback({ time: 0, phase: duration > 0 ? 'running' : 'finished' });
  }, [duration]);

  function togglePlayback() {
    setPlayback((current) => {
      if (current.phase === 'running') return { ...current, phase: 'paused' };
      const time = current.phase === 'paused' ? current.time : 0;
      return { time, phase: duration > 0 ? 'running' : 'finished' };
    });
  }

  function apply({ action, target, value }: LabOperation) {
    switch (action) {
      case 'launch': replay(); return 'Launched the shot.';
      case 'pause':
        if (playback.phase !== 'running') return 'The shot isn’t running.';
        togglePlayback();
        return 'Shot paused.';
      case 'resume':
        if (playback.phase !== 'paused') return 'There’s no paused shot.';
        togglePlayback();
        return 'Shot resumed.';
      case 'reset': setPlayback(ready); return 'Shot reset.';
      case 'speed':
        if (value !== undefined && Number.isInteger(value) && value >= 5 && value <= 40) {
          setSpeed(value); setPlayback(ready); return `Launch speed set to ${value} meters per second.`;
        }
        return undefined;
      case 'angle':
        if (value !== undefined && Number.isInteger(value) && value >= 0 && value <= 90) {
          setAngle(value); setPlayback(ready); return `Launch angle set to ${value} degrees.`;
        }
        return undefined;
      case 'ball':
        if (target === 'tennis' || target === 'cricket' || target === 'football') {
          setBall(target); return `Selected ${BALL_PRESETS[target].name}.`;
        }
        return undefined;
      case 'rate':
        if (value !== undefined && rates.includes(value)) { setRate(value); return `Playback speed set to ${value}×.`; }
        return undefined;
      case 'view':
        if (target === 'side' || target === 'terrain') { setView(target); return `Opened ${target} view.`; }
        return undefined;
      case 'exit_vr':
        if (!vrSession) return 'There is no active VR session.';
        void vrSession.end().catch(() => undefined);
        return 'Closing the VR session.';
      case 'read':
        return [earth, moon].map(({ name, flight }) => `${name}: ${flight.range.toFixed(2)} meters, ${flight.flightTime.toFixed(2)} seconds in the air.`).join(' ');
    }
  }

  useLabVoiceHandler(navigation, {
    inspect: () => ({ speed, angle, ball, rate, view, phase: playback.phase, speedRange: [5, 40],
      angleRange: [0, 90], balls: Object.keys(BALL_PRESETS), rates, views: ['side', 'terrain'], measurements: apply({ action: 'read' }) }),
    apply,
    command: (raw) => {
      const text = cleanVoice(raw);
      if (/^(?:launch|throw|shoot|replay|start)(?: (?:the )?(?:ball|shot|simulation))?$/.test(text)) return apply({ action: 'launch' });
      if (/^(pause|resume|reset)(?: (?:the )?(?:shot|simulation))?$/.test(text)) return apply({ action: text.split(' ')[0] });
      if (/^(?:read|compare|show) (?:the )?(?:results|shots|distances)$/.test(text)) return apply({ action: 'read' });
      if (text === 'exit vr') return apply({ action: 'exit_vr' });
      if (text === 'enter vr') return 'Use Enter VR on a supported headset to start the browser’s VR session.';
      const camera = /^(?:(?:show|open|switch to) (?:the )?)?(side|terrain) view$/.exec(text);
      if (camera) return apply({ action: 'view', target: camera[1] });
      const nextBall = /^(?:(?:use|choose|select) (?:a |the )?|set (?:the )?ball to )(tennis|cricket|football)(?: ball)?$/.exec(text);
      if (nextBall) return apply({ action: 'ball', target: nextBall[1] });
      const setting = /^(?:set|change) (?:the )?(?:launch )?(playback speed|playback rate|speed|angle) to (.+?)(?: (?:meters per second|m\/s|degrees?|times|x))?$/.exec(text);
      if (setting) {
        const action = setting[1].startsWith('playback') ? 'rate' : setting[1];
        return apply({ action, value: voiceNumber(setting[2].replace(/[×x]$/, '')) })
          ?? 'Use 5–40 m/s for launch speed, 0–90 degrees for angle, or 0.25×, 0.5×, 1×, or 2× for playback.';
      }
    },
  });

  const playbackLabel = {
    ready: 'Launch', running: 'Pause', paused: 'Resume', finished: 'Replay',
  }[playback.phase];

  return (
    <main className="lab">
      <header className="lab-header">
        <p className="lab-name">WhatIf <span>Physics Lab</span></p>
        <h1>What if you played cricket on the Moon?</h1>
        <p>Launch the same shot on Earth and the Moon. See what changes when only gravity changes.</p>
      </header>

      <div className="workbench">
        <section className="visualizer" aria-labelledby="scene-heading">
          <div className="scene-header">
            <h2 id="scene-heading">Earth &amp; Moon range</h2>
            <div className="legend" aria-label="Trajectory key">
              <span><i className="earth-line" />Earth</span>
              <span><i className="moon-line" />Moon</span>
            </div>
          </div>
          <Suspense fallback={<div className="scene"><p className="scene-fallback">Loading 3D view…</p></div>}>
            <TrajectoryScene worlds={worlds} ball={ball} time={playback.time}
              onVRSession={setVRSession} onReplay={replay} view={view} onView={setView} />
          </Suspense>
          <div className="playback">
            <div className="playback-buttons">
              <button className="primary" onClick={togglePlayback}>{playbackLabel}</button>
              <button onClick={() => setPlayback(ready)}>Reset</button>
            </div>
            <div className="clock">
              <span>Simulated time</span>
              <output aria-live="off" aria-label="Simulated time">
                {playback.time.toFixed(2)} / {duration.toFixed(2)} s
              </output>
            </div>
          </div>
        </section>

        <section className="controls" aria-labelledby="controls-heading">
          <h2 id="controls-heading">Set up your shot</h2>
          <div className="setting">
            <label htmlFor="shot-speed">Launch speed <span>{speed} m/s</span></label>
            <input id="shot-speed" type="range" min="5" max="40" value={speed}
              aria-valuetext={`${speed} meters per second`} onChange={(event) => {
                setSpeed(event.currentTarget.valueAsNumber);
                setPlayback(ready);
              }} />
          </div>
          <div className="setting">
            <label htmlFor="shot-angle">Launch angle <span>{angle}°</span></label>
            <input id="shot-angle" type="range" min="0" max="90" value={angle}
              aria-valuetext={`${angle} degrees`} onChange={(event) => {
                setAngle(event.currentTarget.valueAsNumber);
                setPlayback(ready);
              }} />
          </div>
          <div className="setting">
            <label htmlFor="ball-type">Ball type</label>
            <select id="ball-type" value={ball} onChange={(event) => setBall(event.currentTarget.value as BallId)}>
              {Object.entries(BALL_PRESETS).map(([id, preset]) => (
                <option key={id} value={id}>{preset.name} · {preset.massGrams} g</option>
              ))}
            </select>
          </div>
          <div className="setting">
            <label htmlFor="playback-rate">Playback speed</label>
            <select id="playback-rate" value={rate} onChange={(event) => setRate(Number(event.currentTarget.value))}>
              {rates.map((value) => <option key={value} value={value}>{value}×</option>)}
            </select>
          </div>
          <p className="model-note">Ball type changes weight and appearance. Without air resistance, mass doesn’t change the flight path.</p>
        </section>
      </div>

      <section className="results" aria-labelledby="results-heading">
        <div className="results-header">
          <h2 id="results-heading">Compare the shots</h2>
          <p>Level ground · Equal launch and landing heights · No air resistance</p>
        </div>
        <div className="worlds">
          {[earth, moon].map(({ name, flight, gravity, weightNewtons, dashed }) => (
            <article className={dashed ? 'world moon' : 'world earth'} key={name}>
              <header>
                <h3>{name} <span>{gravity.toFixed(2)} m/s²</span></h3>
                <span role="status">{shotStatus(flight, playback)}</span>
              </header>
              <dl>
                <div><dt>Distance</dt><dd>{flight.range.toFixed(2)} m</dd></div>
                <div><dt>Time in air</dt><dd>{flight.flightTime.toFixed(2)} s</dd></div>
                <div><dt>Peak height</dt><dd>{flight.peakHeight.toFixed(2)} m</dd></div>
                <div><dt>Ball weight</dt><dd>{weightNewtons.toFixed(2)} N</dd></div>
              </dl>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

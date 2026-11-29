import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  advancePlayback, BALL_PRESETS, compareWorlds, type BallId,
} from './simulation/experiment';
import type { ProjectileFlight } from './physics/projectile';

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

export function App() {
  const [speed, setSpeed] = useState(20);
  const [angle, setAngle] = useState(45);
  const [ball, setBall] = useState<BallId>('cricket');
  const [rate, setRate] = useState(1);
  const [playback, setPlayback] = useState(ready);
  const [vrSession, setVRSession] = useState<XRSession | null>(null);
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
              onVRSession={setVRSession} onReplay={replay} />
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

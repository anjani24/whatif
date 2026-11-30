import { Canvas } from '@react-three/fiber';
import { Component, Suspense, useReducer, useState } from 'react';
import type { CSSProperties, FormEvent, ReactNode } from 'react';
import { initialBench, parseCommand, reduceBench, sampleIds, samples } from './experiment';
import type { Action, Sample } from './experiment';
import type { LabControls, LabOperation } from '../labs/contract';
import { cleanVoice, useLabVoiceHandler } from '../labs/useLabVoiceHandler';
import '../circuit/circuit.css';
import './chemistry.css';

const bottleColors = ['#e3ae46', '#66a9cf', '#98a47d'];

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function LabScene() {
  return (
    <Canvas
      camera={{ position: [0, 1.75, 4], fov: 46 }}
      dpr={[1, 1.5]}
      frameloop="demand"
      fallback={null}
    >
      <color attach="background" args={['#313e40']} />
      <ambientLight intensity={1.25} />
      <directionalLight position={[-3, 5, 4]} intensity={2} />
      <mesh position={[0, 0.85, -1.7]}>
        <boxGeometry args={[16, 5, 0.25]} />
        <meshStandardMaterial color="#294043" />
      </mesh>
      <mesh position={[0, 0.62, -1]}>
        <boxGeometry args={[7, 0.12, 0.75]} />
        <meshStandardMaterial color="#45615f" />
      </mesh>
      <mesh position={[0, -0.42, 1]}>
        <boxGeometry args={[15, 0.2, 4.5]} />
        <meshStandardMaterial color="#6b7770" roughness={0.85} />
      </mesh>
    </Canvas>
  );
}

export function ChemistryLab({ openStarter, navigation }: { openStarter: () => void; navigation?: LabControls }) {
  const [bench, dispatch] = useReducer(reduceBench, initialBench);
  const [indicatorSelected, setIndicatorSelected] = useState(false);
  const [command, setCommand] = useState('');
  const presentSamples = sampleIds.filter((sample) => bench.cups[sample]);

  function act(action: Action | undefined) {
    dispatch(action);
    if (action?.type === 'test' || action?.type === 'reset') setIndicatorSelected(false);
  }

  function summary() {
    const readings = presentSamples.map((sample) => {
      const { name, ph, classification } = samples[sample];
      return `${name}: ${bench.cups[sample] === 'tested' ? `pH ${ph}, ${classification.toLowerCase()}` : 'not tested'}.`;
    });
    return `pH indicator experiment. ${readings.length ? readings.join(' ') : 'No samples are on the bench.'} Indicator ${indicatorSelected ? 'selected' : 'not selected'}.`;
  }

  function apply({ action, target }: LabOperation) {
    const option = target?.trim().toLowerCase();
    if (action === 'experiment' || action === 'move') {
      if (option === 'starter' || option === 'starter bench') {
        openStarter();
        return 'Opened the starter bench.';
      }
      if (option === 'indicator' || option === 'ph indicator') return 'The pH indicator experiment is already open.';
      return undefined;
    }
    if (action === 'read' || action === 'look') return summary();
    if (action === 'reset') {
      const next = reduceBench(bench, { type: 'reset' });
      act({ type: 'reset' });
      return next.message;
    }
    if (action === 'indicator') {
      if (option && !['on', 'off', 'toggle'].includes(option)) return undefined;
      const next = option === 'on' ? true : option === 'off' ? false : !indicatorSelected;
      if (next && !presentSamples.some((sample) => bench.cups[sample] === 'untested')) {
        return 'Add an untested sample before selecting the indicator.';
      }
      setIndicatorSelected(next);
      return `Universal indicator ${next ? 'selected' : 'put away'}.`;
    }
    if ((action === 'add_sample' || action === 'test_sample') && target) {
      const sample = sampleIds.find((candidate) => candidate === option);
      if (!sample) return undefined;
      if (action === 'test_sample' && !indicatorSelected) return 'Select the universal indicator before testing a sample.';
      const next = reduceBench(bench, { type: action === 'add_sample' ? 'add' : 'test', sample });
      act({ type: action === 'add_sample' ? 'add' : 'test', sample });
      return next.message;
    }
    return undefined;
  }

  function runVoiceCommand(raw: string) {
    const text = cleanVoice(raw);
    if (/^(?:open|switch to|move to) (?:the )?starter(?: bench)?$/.test(text)) {
      return apply({ action: 'experiment', target: 'starter' });
    }
    if (/^(?:open|switch to|move to) (?:the )?(?:p h|ph) indicator(?: experiment)?$/.test(text)) {
      return 'The pH indicator experiment is already open.';
    }
    if (/^(?:select|use|apply) (?:the )?(?:universal )?indicator$/.test(text)) return apply({ action: 'indicator', target: 'on' });
    if (/^(?:put away|deselect) (?:the )?(?:universal )?indicator$/.test(text)) return apply({ action: 'indicator', target: 'off' });
    if (/^(?:read|look at) (?:the )?(?:results|bench|samples)$/.test(text)) return summary();
    const parsed = parseCommand(text);
    if (parsed) {
      const next = reduceBench(bench, parsed);
      act(parsed);
      return next.message;
    }
    const test = /^(?:test|check) (.+)$/.exec(text);
    if (test) {
      const sample = sampleIds.find((candidate) => candidate === test[1]);
      if (sample) {
        const next = reduceBench(bench, { type: 'test', sample });
        act({ type: 'test', sample });
        return next.message;
      }
    }
    return undefined;
  }

  useLabVoiceHandler(navigation, {
    inspect: () => ({ experiment: 'pH indicator', cups: bench.cups, indicatorSelected, samples }),
    command: runVoiceCommand,
    apply,
  });

  function submitCommand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    act(parseCommand(command));
    setCommand('');
  }

  function renderCup(sample: Sample) {
    const reagent = samples[sample];
    const tested = bench.cups[sample] === 'tested';
    return (
      <li className="chem-cup" key={sample} style={{ '--cup-slot': sampleIds.indexOf(sample) + 1 } as CSSProperties}>
        <button
          type="button"
          className="chem-cup-button"
          aria-label={`Apply indicator to ${reagent.name}`}
          disabled={!indicatorSelected || tested}
          onClick={() => act({ type: 'test', sample })}
        >
          <span className="chem-glass" aria-hidden="true">
            <span className="chem-liquid" style={{ backgroundColor: tested ? reagent.color : '#dbe6ce' }} />
          </span>
        </button>
        <strong>{reagent.name}</strong>
        {tested ? (
          <span className="chem-reading">pH {reagent.ph} · {reagent.classification} · {reagent.colorName}</span>
        ) : <span className="chem-reading">Awaiting indicator</span>}
      </li>
    );
  }

  return (
    <main className="circuit-game chem-lab">
      <div className="bench-scene chem-scene" aria-hidden="true">
        <SceneBoundary>
          <Suspense fallback={null}><LabScene /></Suspense>
        </SceneBoundary>
      </div>
      <header className="circuit-top">
        <div className="circuit-title">
          <p>WhatIf</p>
          <h1>Chemistry Lab</h1>
        </div>
        <nav className="circuit-top-controls" aria-label="Chemistry experiments">
          <button type="button" className="circuit-destination" onClick={openStarter}>Starter bench</button>
        </nav>
      </header>

      <section className="chem-shelf" aria-labelledby="chem-shelf-heading">
        <h2 id="chem-shelf-heading">Reagent shelf</h2>
        <div className="chem-bottles">
          {sampleIds.map((sample, index) => (
            <button key={sample} type="button" aria-label={`Add ${samples[sample].name}`}
              onClick={() => act({ type: 'add', sample })}>
              <span className="chem-bottle" style={{ backgroundColor: bottleColors[index] }} aria-hidden="true" />
              {samples[sample].name}
            </button>
          ))}
          <button type="button" aria-pressed={indicatorSelected}
            disabled={!presentSamples.some((sample) => bench.cups[sample] === 'untested')}
            onClick={() => setIndicatorSelected((selected) => !selected)}>
            <span className="chem-bottle chem-indicator" aria-hidden="true" />
            Universal indicator
          </button>
          <button className="bench-reset" type="button" disabled={!presentSamples.length}
            onClick={() => act({ type: 'reset' })}>Reset bench</button>
        </div>
      </section>

      <section className="chem-bench" aria-labelledby="chem-bench-heading">
        <h2 id="chem-bench-heading">pH indicator experiment</h2>
        {presentSamples.length ? (
          <ul className="chem-cups">{presentSamples.map(renderCup)}</ul>
        ) : <p className="chem-empty">Your sample cups will appear here.</p>}
      </section>
      <footer className="circuit-hud chem-hud">
        <div className="voice-console">
          <p className="voice-caption" role="status">
            {indicatorSelected ? 'Indicator selected. Choose an untested cup.' : bench.message}
          </p>
          <form className="voice-command chem-command" onSubmit={submitCommand}>
            <label className="sr-only" htmlFor="chem-command">Typed command</label>
            <input id="chem-command" value={command} onChange={(event) => setCommand(event.target.value)}
              placeholder="add lemon juice" autoComplete="off" required />
            <button className="run-command" type="submit" disabled={!command.trim()}>Run</button>
          </form>
          <details className="circuit-examples">
            <summary>Example commands</summary>
            <div className="circuit-example-list">
              {['add lemon juice', 'apply indicator to lemon juice', 'reset'].map((example) => (
                <button type="button" key={example} onClick={() => setCommand(example)}>{example}</button>
              ))}
            </div>
          </details>
        </div>
      </footer>
    </main>
  );
}

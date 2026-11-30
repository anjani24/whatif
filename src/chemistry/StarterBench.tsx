import { useReducer, useState } from 'react';
import { emptySandbox, inputs, parseSandboxCommand, shelf, updateSandbox } from './sandbox';
import type { Input, Reagent } from './sandbox';
import type { LabControls, LabOperation } from '../labs/contract';
import { cleanVoice, useLabVoiceHandler } from '../labs/useLabVoiceHandler';
import { formula, StarterScene } from './StarterScene';
import { useLabNarration } from './useLabNarration';
import '../circuit/circuit.css';
import './chemistry.css';

export function StarterBench({ openIndicator, navigation }: { openIndicator: () => void; navigation?: LabControls }) {
  const [bench, dispatch] = useReducer(updateSandbox, emptySandbox);
  const narration = useLabNarration(bench.results);
  const [command, setCommand] = useState('');
  const [held, setHeld] = useState<Reagent>();
  const contents = Object.entries(bench.contents);

  function addReagent(reagent: Reagent) {
    dispatch({ type: 'add', reagents: [reagent] });
  }

  function resetBench() {
    setHeld(undefined);
    dispatch({ type: 'reset' });
  }

  function summary() {
    const inventory = contents.length
      ? contents.map(([id, count]) => `${formula(id)}: ${count}`).join(', ')
      : 'the vessel is empty';
    const condition = bench.condition ? ` Input: ${bench.condition}.` : ' No input is active.';
    return `Starter bench: ${inventory}.${condition} ${bench.results.map(({ observation }) => observation).join(' ')}`;
  }

  function apply({ action, target }: LabOperation) {
    const option = target?.trim().toLowerCase();
    if (action === 'experiment' || action === 'move') {
      if (option === 'indicator' || option === 'ph indicator' || option === 'starter' || option === 'starter bench') {
        const toIndicator = option === 'indicator' || option === 'ph indicator';
        if (toIndicator) openIndicator();
        return `Opened the ${toIndicator ? 'pH indicator' : 'starter'} experiment.`;
      }
      return undefined;
    }
    if (action === 'read' || action === 'look') return summary();
    if (action === 'voice_guide') {
      if (option && !['on', 'off', 'toggle'].includes(option)) return undefined;
      const enabled = option === 'on' ? true : option === 'off' ? false : !narration.enabled;
      if (enabled && !narration.ready) return 'No local speech voice is available; experiment results remain visible.';
      narration.setEnabled(enabled);
      return `Voice guide ${enabled ? 'on' : 'off'}.`;
    }
    if (action === 'hold') {
      if (!target) return undefined;
      const candidate = target.trim().toLowerCase();
      const reagent = (Object.keys(shelf) as Reagent[]).find((id) =>
        id.toLowerCase() === candidate || shelf[id].toLowerCase() === candidate);
      if (!reagent) return undefined;
      setHeld(reagent);
      return `Picked up ${shelf[reagent]}. Say deposit to add it to the vessel.`;
    }
    if (action === 'deposit') {
      if (!held) return 'Pick up a reagent before depositing it.';
      addReagent(held);
      setHeld(undefined);
      return `Added ${shelf[held]} to the vessel.`;
    }
    if (action === 'reset') {
      resetBench();
      return 'Starter bench reset.';
    }
    if (action === 'switch') {
      if (option && !['on', 'off', 'toggle'].includes(option)) return undefined;
      if (option && option !== 'toggle') {
        if (bench.switchOn === (option === 'on')) return `The switch is already ${option}.`;
        const next = updateSandbox(bench, { type: 'switch' });
        dispatch({ type: 'switch' });
        return next.results[0]?.observation ?? `Switch turned ${option}.`;
      }
    }

    const inputCommand = action === 'input' && option ? option
      : action === 'link' && option ? `link switch to ${option}`
        : action === 'switch' ? 'toggle switch'
          : action === 'add_reagent' && target ? `add ${target}` : undefined;
    if (!inputCommand) return undefined;
    const parsed = parseSandboxCommand(inputCommand);
    if (!parsed) return undefined;
    const next = updateSandbox(bench, parsed);
    dispatch(parsed);
    return next.results[0]?.observation ?? 'Bench updated.';
  }

  function handleVoiceCommand(raw: string) {
    const text = cleanVoice(raw);
    if (/^(?:open|switch to|move to) (?:the )?(?:p h indicator|ph indicator|indicator experiment)$/.test(text)) {
      return apply({ action: 'experiment', target: 'indicator' });
    }
    if (/^(?:open|switch to|move to) (?:the )?(?:starter bench|starter experiment)$/.test(text)) {
      return 'You are already at the starter bench.';
    }
    if (/^(?:turn|switch) (?:the )?voice guide (on|off)$/.test(text)) return apply({ action: 'voice_guide', target: text.endsWith('on') ? 'on' : 'off' });
    if (/^(?:turn|switch) (?:the )?bench switch (on|off)$/.test(text)) return apply({ action: 'switch', target: text.endsWith('on') ? 'on' : 'off' });
    if (/^(?:pick up|hold) (.+)$/.test(text)) return apply({ action: 'hold', target: text.replace(/^(?:pick up|hold) /, '') });
    if (/^(?:deposit|add it)$/.test(text)) return apply({ action: 'deposit' });
    if (text === 'toggle switch' || text === 'reset') {
      return apply({ action: text === 'reset' ? 'reset' : 'switch' });
    }
    if (/^(?:read|look at) (?:the )?(?:bench|results|vessel)$/.test(text)) return summary();
    const parsed = parseSandboxCommand(text);
    if (!parsed) return undefined;
    const next = updateSandbox(bench, parsed);
    dispatch(parsed);
    return next.results[0]?.observation ?? 'Bench updated.';
  }

  useLabVoiceHandler(navigation, {
    inspect: () => ({ experiment: 'starter', contents: bench.contents, condition: bench.condition,
      switchOn: bench.switchOn, linkedInput: bench.link, held, voiceGuide: narration.enabled, results: bench.results }),
    command: handleVoiceCommand,
    apply,
  });

  return (
    <main className="circuit-game chem-lab chem-sandbox">
      <header className="circuit-top">
        <div className="circuit-title"><p>WhatIf</p><h1>Chemistry Lab</h1></div>
        <div className="circuit-top-controls">
          <nav className="circuit-views" aria-label="Chemistry experiments">
            <button onClick={openIndicator} type="button">pH indicator</button>
          </nav>
        </div>
      </header>
      <section className="chem-shelf" aria-labelledby="starter-shelf">
        <h2 id="starter-shelf">Basic Chemicals Starter Shelf</h2>
        <StarterScene bench={bench} held={held} setHeld={setHeld} onDeposit={addReagent} />
      </section>
      <section className="chem-vessel-panel" aria-labelledby="starter-bench">
        <div>
          <h2 id="starter-bench">{contents.length ? 'Lab Bench' : 'Empty Lab Bench'}</h2>
          <p>{bench.condition ? `Virtual input · ${bench.condition}` : 'Room temperature · No input'}</p>
          {contents.length > 0 && (
            <ul className="circuit-inventory" aria-label="Bench contents">
              {contents.map(([id, count]) => (
                <li key={id}>{formula(id)} <span>× {count}</span></li>
              ))}
            </ul>
          )}
          <div className="chem-bottles chem-inputs" role="group" aria-label="Virtual reaction inputs">
            {inputs.map((input) => (
              <button key={input} type="button" onClick={() => dispatch({ type: 'input', input })}>{input}</button>
            ))}
          </div>
          <div className="chem-switch">
            <label htmlFor="chem-switch-link">Link vessel switch</label>
            <select id="chem-switch-link" value={bench.link ?? ''} onChange={(event) => {
              dispatch({ type: 'link', input: event.target.value as Input });
            }}>
              <option value="" disabled>Choose input</option>
              {inputs.map((input) => <option key={input}>{input}</option>)}
            </select>
            <button type="button" disabled={!bench.link} aria-pressed={bench.switchOn}
              onClick={() => dispatch({ type: 'switch' })}>Switch {bench.switchOn ? 'on' : 'off'}</button>
            <button type="button" onClick={resetBench}>Reset bench</button>
          </div>
        </div>
      </section>
      <footer className="circuit-hud chem-hud">
        <div className="voice-console">
          <div className="voice-modes">
            <button type="button" aria-pressed={narration.enabled} disabled={!narration.ready}
              onClick={() => narration.setEnabled(!narration.enabled)}>Voice guide</button>
            {!narration.ready && <small>No local speech voice available</small>}
          </div>
          <div className="chem-results" role="status">
            {bench.results.map((result, index) => (
              <div key={index}>
                <strong>{result.observation}</strong>
                {result.equation && <p className="chem-formula">{result.equation}</p>}
                {result.reason && <p>{result.reason}</p>}
                {result.safety && <small>Safety · {result.safety}</small>}
              </div>
            ))}
          </div>
          <form className="voice-command chem-command" onSubmit={(event) => {
            event.preventDefault();
            const action = parseSandboxCommand(command);
            if (action?.type === 'reset') resetBench();
            else dispatch(action);
            setCommand('');
          }}>
            <label className="sr-only" htmlFor="chem-starter-command">Typed command</label>
            <input id="chem-starter-command" value={command} onChange={(event) => setCommand(event.target.value)}
              placeholder="add oxygen with nitrogen" autoComplete="off" required />
            <button className="run-command" type="submit" disabled={!command.trim()}>Run</button>
          </form>
          <details className="circuit-examples">
            <summary>Example commands</summary>
            <p>add oxygen with nitrogen · link switch to spark · toggle switch · reset</p>
            <p>Use a name from the shelf or type a formula such as <code>add C6H12O6</code>. The lab reports when it lacks a reaction model.</p>
            <p>Counts are simulated reaction units. The switch controls this virtual vessel.</p>
          </details>
        </div>
      </footer>
    </main>
  );
}

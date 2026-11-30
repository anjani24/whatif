import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { VIEWS } from './bench';
import { editBench, endName, NEW_BENCH, partName, sameEnd, terminalName, wireNumber, wireColor, PART_NAMES, PROBES, readMeter,
  type BenchAction, type ItemKind, type PlayableBench } from './playableBench';
import { solveCircuit, type Part, type Reading } from './sandbox';
import { useVoiceCommand } from './useVoiceCommand';
import { useGeminiLive } from './useGeminiLive';
import { applyLiveEdit, liveSnapshot } from './liveActions';
import './circuit.css';

const BenchScene = lazy(() => import('./BenchScene').then(({ BenchScene }) => ({ default: BenchScene })));
const labels = { pov: 'POV', overhead: 'Overhead', orbit: 'Orbit' } as const;
const pieces: ItemKind[] = ['battery', 'bulb', 'fan', 'switch', 'wire'];
const terminals = [0, 1] as const;
const commands = {
  add: 'Add a battery, a bulb, a fan, and two wires.',
  connect: 'Connect the battery to the bulb.',
  move: 'Move the wires from the bulb to the fan.',
  manual: 'Connect the red wire to the battery’s positive terminal.',
  remove: 'Remove bulb one.',
  measure: 'Measure voltage across Battery 1.',
  overhead: 'Show me from above.',
  reset: 'Reset the bench.',
};

function readingLabel(part: Part, reading: Reading | undefined) {
  if (reading?.state === 'short-protected') return 'Protected';
  if (part.kind === 'battery') return reading?.state === 'supplying' ? 'Supplying' : reading?.state === 'receiving' ? 'Receiving current' : 'Ready';
  if (part.kind === 'switch') return part.closed ? 'Closed' : 'Open';
  if (reading?.state !== 'powered') return 'Off';
  return part.kind === 'fan' ? 'Spinning' : 'On';
}

function WiringControls({ bench, dispatch }: { bench: PlayableBench; dispatch: (action: BenchAction) => void }) {
  if (!bench.circuit.wires.length && !bench.meter) return null;
  return (
    <details className="circuit-examples wiring-controls">
      <summary>Wiring controls</summary>
      <div className="wiring-panel">
        <p>Select a wire end or a meter probe, then choose its terminal.</p>
        <div className="wiring-row" role="group" aria-label="Wire ends">
          {bench.circuit.wires.flatMap((wire) => terminals.map((end) => {
            const contact = wire.ends[end];
            const part = contact && bench.circuit.parts.find(({ id }) => id === contact.partId);
            const attachedTo = part && contact ? `${partName(part)} ${terminalName(part, contact.terminal)}` : 'loose';
            return (
              <button key={`${wire.id}-${end}`} type="button"
                aria-pressed={sameEnd(bench.selected, { wireId: wire.id, end })}
                onClick={() => dispatch({ type: 'select', end: { wireId: wire.id, end } })}>
                <i style={{ background: wireColor(wire.id, bench).hex }} aria-hidden="true" /> W{wireNumber(wire.id)}{endName(end)} · {attachedTo}
              </button>
            );
          }))}
        </div>
        <div className="wiring-row" role="group" aria-label="Terminals and switches">
          {bench.circuit.parts.flatMap((part) => [
            ...terminals.map((terminal) => (
              <button key={`${part.id}-${terminal}`} type="button" disabled={!bench.selected && !bench.meter?.selected}
                onClick={() => dispatch({ type: 'attach', contact: { partId: part.id, terminal } })}>
                {partName(part)} {terminalName(part, terminal)}
              </button>
            )),
            part.kind === 'switch' && (
              <button key={`${part.id}-toggle`} type="button" aria-pressed={part.closed}
                onClick={() => dispatch({ type: 'toggle', partId: part.id })}>
                {part.closed ? 'Open' : 'Close'} {partName(part)}
              </button>
            ),
          ])}
        </div>
        <button type="button" disabled={!bench.selected} onClick={() => dispatch({ type: 'detach' })}>Detach selected end</button>
      </div>
    </details>
  );
}

function MeterControls({ bench, display, dispatch }: {
  bench: PlayableBench; display: string; dispatch: (action: BenchAction) => void;
}) {
  const meter = bench.meter;
  if (!meter) return null;
  return (
    <section className="dc-meter" aria-label="DC multimeter">
      <div className="dc-meter-heading">
        <span>DC voltage</span>
        <output className="dc-meter-reading" aria-label="DC voltage reading">{display}</output>
      </div>
      <div className="dc-meter-probes">
        {PROBES.map((probe) => {
          const contact = meter[probe];
          const part = contact && bench.circuit.parts.find(({ id }) => id === contact.partId);
          return (
            <button key={probe} type="button" className={`dc-probe ${probe}`}
              aria-label={`Select ${probe} probe`} aria-pressed={meter.selected === probe}
              onClick={() => dispatch({ type: 'select_probe', probe })}>
              <strong>{probe === 'red' ? 'Red +' : 'Black −'}</strong>
              <span>{part && contact ? `${partName(part)} ${terminalName(part, contact.terminal)}` : 'Loose'}</span>
            </button>
          );
        })}
      </div>
      {meter.selected && <p className="dc-meter-hint">Click a terminal for the {meter.selected} probe.</p>}
    </section>
  );
}

export function CircuitBench() {
  const [state, setState] = useState({
    bench: NEW_BENCH,
    revision: 0,
    transcript: '',
    message: '',
  });
  const latest = useRef(state);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'local' | 'live'>('local');
  const { bench, transcript, message } = state;
  const { readings, shortedBatteries, voltageBetween } = useMemo(() => solveCircuit(bench.circuit), [bench.circuit]);
  const meterReading = readMeter(bench.meter, voltageBetween);

  const dispatch = useCallback((action: BenchAction) => {
    const current = latest.current;
    const result = editBench(current.bench, action);
    const next = {
      ...result,
      revision: current.revision + Number(result.bench !== current.bench),
      transcript: action.type === 'command' ? action.text : '',
    };
    latest.current = next;
    setState(next);
  }, []);

  const handleLiveTool = useCallback((name: string, args: unknown) => {
    const { bench, revision } = latest.current;
    if (name === 'inspect_bench') {
      return { status: 'ok', retryable: false, message: 'Current bench.', snapshot: liveSnapshot(bench, revision) };
    }
    if (name !== 'edit_bench') return { status: 'invalid_argument', retryable: false, message: 'Unknown bench action.' };
    const result = applyLiveEdit(bench, revision, args);
    const next = { bench: result.bench, revision: result.revision, transcript: '', message: result.response.message };
    latest.current = next;
    setState(next);
    return result.response;
  }, []);

  const runCommand = useCallback((raw: string) => {
    const text = raw.trim();
    if (text) dispatch({ type: 'command', text });
  }, [dispatch]);
  const voice = useVoiceCommand(runCommand);
  const live = useGeminiLive(handleLiveTool);
  const usingLive = mode === 'live';
  const recording = usingLive ? live.phase === 'listening' : voice.listening;
  const liveBusy = usingLive && (live.phase === 'connecting' || live.phase === 'thinking');

  function changeMode(next: 'local' | 'live') {
    if (mode === next) return;
    if (voice.listening) voice.toggle();
    if (next === 'local') live.close();
    setMode(next);
  }

  useEffect(() => {
    const cancelSelection = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (bench.meter?.selected) dispatch({ type: 'select_probe', probe: null });
      else if (bench.selected) dispatch({ type: 'select', end: null });
    };
    window.addEventListener('keydown', cancelSelection);
    return () => window.removeEventListener('keydown', cancelSelection);
  }, [bench.selected, bench.meter?.selected, dispatch]);

  function runBenchAction(action: BenchAction) {
    voice.clearMessage();
    dispatch(action);
  }

  function runManualCommand(text: string) {
    voice.clearMessage();
    runCommand(text);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runManualCommand(input);
    setInput('');
  }

  return (
    <main className="circuit-game">
      <Suspense fallback={<div className="bench-fallback">Opening the workshop…</div>}>
        <BenchScene bench={bench} readings={readings} meterDisplay={meterReading.display} dispatch={runBenchAction} />
      </Suspense>

      <header className="circuit-top">
        <div className="circuit-title">
          <p>WhatIf</p>
          <h1>Circuit Bench</h1>
        </div>
        <div className="circuit-top-controls">
          <nav className="circuit-views" aria-label="Camera view">
            {VIEWS.map((view) => (
              <button key={view} type="button" aria-pressed={bench.view === view}
                onClick={() => runManualCommand(view)}>{labels[view]}</button>
            ))}
          </nav>
          <a className="circuit-destination" href="#cricket">Earth–Moon Cricket</a>
        </div>
      </header>

      <div className="bench-palette" role="group" aria-label="Bench items">
        {pieces.map((kind) => (
          <button key={kind} type="button" aria-label={`Add ${kind}`}
            onClick={() => runBenchAction({ type: 'add', items: [kind] })}>
            <span aria-hidden="true">+</span> {kind === 'wire' ? 'Wire' : PART_NAMES[kind]}
          </button>
        ))}
        <button type="button" disabled={Boolean(bench.meter)} aria-label="Add multimeter"
          onClick={() => runBenchAction({ type: 'add_meter' })}><span aria-hidden="true">+</span> Multimeter</button>
        {(bench.circuit.parts.length > 0 || bench.circuit.wires.length > 0 || bench.meter) && (
          <details className="bench-remove">
            <summary>Remove items</summary>
            <div className="bench-remove-list">
              {bench.circuit.parts.map((part) => (
                <button key={part.id} type="button"
                  onClick={() => runBenchAction({ type: 'remove_part', partId: part.id })}>
                  Remove {partName(part)}
                </button>
              ))}
              {bench.circuit.wires.map((wire) => (
                <button key={wire.id} type="button"
                  onClick={() => runBenchAction({ type: 'remove_wire', wireId: wire.id })}>
                  Remove wire {wireNumber(wire.id)}
                </button>
              ))}
              {bench.meter && <button type="button" onClick={() => runBenchAction({ type: 'remove_meter' })}>Remove multimeter</button>}
            </div>
          </details>
        )}
        <button type="button" className="bench-reset" disabled={!bench.circuit.parts.length && !bench.circuit.wires.length && !bench.meter}
          onClick={() => runBenchAction({ type: 'reset' })}>Reset bench</button>
      </div>
      {bench.view === 'orbit' && <p className="orbit-hint">Drag to orbit the bench</p>}

      <footer className="circuit-hud">
        <MeterControls bench={bench} display={meterReading.display} dispatch={runBenchAction} />
        {shortedBatteries.length > 0 && (
          <p className="bench-short" role="alert">Short circuit · Battery protection engaged. Move or detach a wire to restore power.</p>
        )}
        <ul className="circuit-inventory" aria-label="Component status">
          {bench.circuit.parts.map((part) => {
            const reading = readings.get(part.id);
            return (
              <li key={part.id} data-part={part.id} title={reading?.voltageV == null ? undefined
                : `${Math.abs(reading.voltageV).toFixed(2)} V${reading.currentA === null ? '' : ` · ${Math.abs(reading.currentA).toFixed(3)} A`}`}>
                {partName(part)} <span className={reading?.state === 'powered' ? 'powered' : ''}>{readingLabel(part, reading)}</span>
              </li>
            );
          })}
          {bench.circuit.wires.length > 0 && <li>Wires <span>{bench.circuit.wires.length} on bench</span></li>}
        </ul>

        <div className="voice-console">
          <div className="voice-modes" role="group" aria-label="Voice mode">
            <button type="button" aria-pressed={!usingLive} onClick={() => changeMode('local')}>Basic voice</button>
            <button type="button" aria-pressed={usingLive} onClick={() => changeMode('live')}>Gemini Live</button>
          </div>
          <div className="voice-caption" role="status" aria-live="polite" aria-atomic="true">
            {usingLive ? (
              <><strong>{live.phase === 'connecting' ? 'Connecting to Gemini…' : recording ? 'Listening live…'
                : live.heard || (liveBusy ? 'Gemini is checking the bench…' : transcript || 'Ask Gemini about your circuit')}</strong>
                <small>{live.error || live.reply || (recording ? 'Speak in English, Hindi or Hinglish. Press Stop when done.'
                  : liveBusy ? 'Checking the latest parts and connections.'
                    : live.heard ? message || 'Ready for your next command.'
                      : 'Audio goes to Google when you press Speak. Cursor and typed controls still work.')}</small>
                {!live.error && live.actionResult && <small className="live-action-result">Bench · {live.actionResult}</small>}</>
            ) : voice.listening
              ? <><strong>Listening…</strong><small>{voice.voiceMessage || 'Say what to add, connect, or view.'}</small></>
              : bench.selected
                ? <><strong>Wire {wireNumber(bench.selected.wireId)} · End {endName(bench.selected.end)} selected</strong>
                  <small>Click a terminal to connect, or press Esc to cancel.</small></>
                : <><strong>{transcript || 'Build a circuit'}</strong>
                  <small>{voice.voiceMessage || message || 'Add parts, then click a wire end and a terminal.'}</small></>}
          </div>

          <form className="voice-command" onSubmit={submit}>
            <button type="button" className={recording ? 'mic-button recording' : 'mic-button'}
              aria-label={recording ? 'Stop listening' : 'Speak a command'}
              disabled={usingLive ? liveBusy : !voice.supported} onClick={usingLive ? live.toggle : voice.toggle}>
              <span className="mic-icon" aria-hidden="true" />
              {recording ? 'Stop' : 'Speak'}
            </button>
            <label className="sr-only" htmlFor="bench-command">Bench command</label>
            <input id="bench-command" value={input} onChange={(event) => setInput(event.currentTarget.value)}
              placeholder={voice.supported ? 'Or type a command' : 'Type a command'}
              autoComplete="off" maxLength={240} />
            <button type="submit" className="run-command" disabled={!input.trim()}>Run</button>
          </form>
          <div className="bench-help">
            <details className="circuit-examples">
              <summary>Example commands</summary>
              <div className="circuit-example-list">
                {Object.values(commands).map((command) => (
                  <button key={command} type="button" onClick={() => runManualCommand(command)}>{command}</button>
                ))}
              </div>
            </details>
            <WiringControls bench={bench} dispatch={runBenchAction} />
            {bench.selected && <button type="button" className="cancel-wire" onClick={() => runBenchAction({ type: 'select', end: null })}>Cancel wire</button>}
          </div>
        </div>
      </footer>
    </main>
  );
}

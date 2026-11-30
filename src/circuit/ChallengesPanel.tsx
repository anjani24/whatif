import { CHALLENGES, type ChallengeAction } from './challenges';
import { maxChallengeScore, totalScore, type BenchSession } from './challengeSession';

export function ChallengesPanel({ session, dispatch }: {
  session: BenchSession;
  dispatch: (action: ChallengeAction) => void;
}) {
  const { run, panel, scores } = session;
  if (panel === 'closed') return null;
  const active = run && panel === 'run' ? CHALLENGES[run.index] : null;
  const score = totalScore(scores);

  return (
    <section className="challenge-panel" aria-label="Circuit challenges">
      <header>
        <div><p>{active && run ? `Challenge ${run.index + 1} of ${CHALLENGES.length}` : 'Circuit challenges'}</p>
          <h2>{active?.title ?? 'Choose a challenge'}</h2></div>
        <button type="button" className="challenge-close" aria-label="Close challenges" onClick={() => dispatch({ type: 'close' })}>×</button>
      </header>
      <div className="challenge-total">
        <label htmlFor="challenge-total-score">Best scores</label>
        <output id="challenge-total-score" aria-label="Total challenge score">{score} / {maxChallengeScore}</output>
        <progress max={maxChallengeScore} value={score} aria-label="Total challenge progress" />
      </div>
      {active && run ? (
        <>
          <p className="challenge-goal">{active.goal}</p>
          <p className="challenge-design"><strong>Design bonus</strong> {active.bonus}</p>
          {run.hintsUsed > 0 && <p className="challenge-hint"><strong>Hint {run.hintsUsed}</strong> {active.hints[run.hintsUsed - 1]}</p>}
          {run.diagnostic !== null && <p className="challenge-hint">Recorded {Math.abs(run.diagnostic).toFixed(2)} V.</p>}
          {run.result && (
            <div className="challenge-result" data-passed={run.result.passed} role="status">
              <strong>{run.result.passed ? 'Passed' : 'Keep working'}</strong>
              <output aria-label="Attempt score">{run.result.total} / 100</output>
              <p>{run.result.feedback}</p>
              <small>Objective {run.result.objectivePoints} · Design {run.result.designPoints} · Hints {run.result.hintPoints}</small>
            </div>
          )}
          <div className="challenge-actions">
            <button type="button" className="challenge-primary" onClick={() => dispatch({ type: 'check' })}>Check my work</button>
            <button type="button" onClick={() => dispatch({ type: 'hint' })} disabled={run.hintsUsed >= active.hints.length}>Hint ({run.hintsUsed}/{active.hints.length})</button>
            {run.index === 4 && <button type="button" onClick={() => dispatch({ type: 'record' })}>Record reading</button>}
            <button type="button" onClick={() => dispatch({ type: 'goal' })}>Read goal</button>
            <button type="button" onClick={() => dispatch({ type: 'score' })}>Read score</button>
            <button type="button" onClick={() => dispatch({ type: 'restart' })}>Restart</button>
            <button type="button" disabled={run.index + 1 === CHALLENGES.length} onClick={() => dispatch({ type: 'next' })}>Next challenge</button>
            <button type="button" onClick={() => dispatch({ type: 'catalog' })}>All challenges</button>
            <button type="button" onClick={() => dispatch({ type: 'exit' })}>Free play</button>
          </div>
        </>
      ) : (
        <>
          <ol className="challenge-list">
            {CHALLENGES.map((challenge, index) => (
              <li key={challenge.title}>
                <button type="button" aria-label={`Start challenge ${index + 1}, ${challenge.title}`}
                  onClick={() => dispatch({ type: 'start', index })}>
                  <span>{challenge.title}</span><small>{scores[index] || 0} / 100</small>
                </button>
              </li>
            ))}
          </ol>
          <p className="challenge-design">60 objective · 25 design · 15 hints. Each hint costs 5 points.</p>
          {run && <button type="button" onClick={() => dispatch({ type: 'goal' })}>Resume challenge</button>}
        </>
      )}
      <p className="challenge-voice">Say <q>{active ? 'Check my work' : 'Start challenge one'}</q>.</p>
    </section>
  );
}

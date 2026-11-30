import { CHALLENGES, checkChallenge, recordDiagnosis, startChallenge, type ChallengeAction, type ChallengeRun } from './challenges.ts';
import { NEW_BENCH, type PlayableBench } from './playableBench.ts';

export const SCORE_STORAGE = 'whatif.circuit.challengeScores.v1';
export const maxChallengeScore = CHALLENGES.length * 100;
export const totalScore = (scores: readonly number[]) => scores.reduce((sum, best) => sum + best, 0);

export function readChallengeScores(raw: string | null) {
  let parsed: unknown;
  try { parsed = raw && JSON.parse(raw); } catch { /* A damaged score file starts at zero. */ }
  return CHALLENGES.map((_, index) => {
    const score: unknown = Array.isArray(parsed) ? parsed[index] : undefined;
    return typeof score === 'number' && Number.isInteger(score) && score >= 60 && score <= 100 ? score : 0;
  });
}

export type BenchSession = {
  bench: PlayableBench;
  freePlay: PlayableBench | null;
  run: ChallengeRun | null;
  panel: 'closed' | 'catalog' | 'run';
  scores: readonly number[];
  revision: number;
  transcript: string;
  message: string;
};

export function createBenchSession(scores: readonly number[]): BenchSession {
  return { bench: NEW_BENCH, freePlay: null, run: null, panel: 'closed', scores, revision: 0, transcript: '', message: '' };
}

export function updateBenchSession(current: BenchSession, bench: PlayableBench, revision: number, message: string, transcript = '') {
  let run = current.run;
  if (run && current.bench.circuit !== bench.circuit) {
    const keptFaultParts = run.index !== 4 || CHALLENGES[4].items.every((kind) =>
      bench.circuit.parts.some(({ id }) => id === `${kind}-1`))
      && Array.from({ length: CHALLENGES[4].wires }, (_, index) => index + 1)
        .every((number) => bench.circuit.wires.some(({ id }) => id === `wire-${number}`));
    run = { ...run, result: null, reusedOriginalParts: run.reusedOriginalParts && keptFaultParts };
  }
  return { ...current, bench, run, revision, message, transcript };
}

export function controlChallenge(state: BenchSession, action: ChallengeAction, transcript = ''): BenchSession {
  const { run, scores } = state;
  const reply = (message: string, updates: Partial<BenchSession> = {}) => ({ ...state, message, transcript, ...updates });
  const launch = (index: number) => {
    const challenge = CHALLENGES[index];
    if (!challenge) return reply('Choose a challenge from 1 to 5.', { panel: 'catalog' });
    return reply(`Challenge ${index + 1}. ${challenge.title}. ${challenge.goal}`, {
      bench: startChallenge(index, state.bench),
      freePlay: state.freePlay ?? state.bench,
      run: { index, hintsUsed: 0, diagnostic: null, reusedOriginalParts: true, result: null },
      panel: 'run',
      revision: state.revision + 1,
    });
  };
  if (action.type === 'catalog') return reply('Choose one of five circuit challenges.', { panel: 'catalog' });
  if (action.type === 'close') return reply('Challenge panel closed.', { panel: 'closed' });
  if (action.type === 'start') return launch(action.index);
  if (action.type === 'exit') return reply(run ? 'Back to your free-play bench.' : 'You’re already in free play.', {
    panel: 'closed', bench: state.freePlay ?? state.bench, freePlay: null, run: null,
    revision: state.revision + Number(!!run),
  });
  if (action.type === 'score') {
    const result = run?.result;
    const summary = `Your best scores total ${totalScore(scores)} out of ${maxChallengeScore}.`;
    return reply(result ? `Last check: ${result.total} out of 100. Objective ${result.objectivePoints}, design ${result.designPoints}, hints ${result.hintPoints}. ${result.feedback} ${summary}`
      : summary, { panel: run ? 'run' : 'catalog' });
  }
  if (!run) return reply('Start a challenge first.', { panel: 'catalog' });
  const challenge = CHALLENGES[run.index];
  switch (action.type) {
    case 'goal':
      return reply(challenge.goal, { panel: 'run' });
    case 'restart':
      return launch(run.index);
    case 'next':
      return run.index + 1 < CHALLENGES.length ? launch(run.index + 1)
        : reply('This is the last challenge. Choose another challenge or return to free play.', { panel: 'catalog' });
    case 'hint': {
      if (run.hintsUsed >= challenge.hints.length) {
        return reply(challenge.hints.at(-1)!, { panel: 'run' });
      }
      return reply(challenge.hints[run.hintsUsed], {
        run: { ...run, hintsUsed: run.hintsUsed + 1, result: null }, panel: 'run', revision: state.revision + 1,
      });
    }
    case 'record': {
      if (run.index !== 4) return reply('Recording a diagnostic reading is available in Challenge 5.');
      const diagnostic = recordDiagnosis(state.bench);
      if (diagnostic === null) return reply('Place the probes on Fan 1 terminal B and battery negative while the switch is closed and the fault is present.', { panel: 'run' });
      return reply(`Recorded ${Math.abs(diagnostic).toFixed(2)} volts. Now repair the fault.`, {
        run: { ...run, diagnostic, result: null }, panel: 'run', revision: state.revision + 1,
      });
    }
    case 'check': {
      const result = checkChallenge(run, state.bench);
      return reply(`${result.passed ? 'Challenge passed.' : 'Keep working.'} ${result.total} out of 100. ${result.feedback}`, {
        run: { ...run, result }, panel: 'run',
        scores: result.passed && result.total > scores[run.index]
          ? scores.map((score, index) => index === run.index ? result.total : score) : scores,
        revision: state.revision + 1,
      });
    }
  }
}

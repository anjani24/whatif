const phrase = /^hey[\s,]+what[\s,–—-]*if\b[\s,.:;!?–—-]*/iu;

export function afterWakePhrase(transcript: string): string | null {
  const text = transcript.trim();
  const match = phrase.exec(text);
  return match ? text.slice(match[0].length).trim() : null;
}

import { useEffect, useState } from 'react';
import type { Sandbox } from './sandbox';

export function useLabNarration(results: Sandbox['results']) {
  const synthesis = typeof window === 'undefined' ? undefined : window.speechSynthesis;
  const [enabled, setEnabled] = useState(false);
  const [voice, setVoice] = useState<SpeechSynthesisVoice>();

  useEffect(() => {
    if (!synthesis) return;
    function refresh() {
      const localVoices = synthesis?.getVoices().filter((candidate) => candidate.localService) ?? [];
      setVoice(localVoices.find((candidate) => /^en\b/i.test(candidate.lang)) ?? localVoices[0]);
    }
    refresh();
    synthesis.addEventListener('voiceschanged', refresh);
    return () => synthesis.removeEventListener('voiceschanged', refresh);
  }, [synthesis]);

  useEffect(() => {
    if (!enabled || !voice || !synthesis) return;
    const explanation = results
      .map(({ observation, reason, safety }) => [observation, reason, safety].filter(Boolean).join(' '))
      .join(' ');
    const utterance = new SpeechSynthesisUtterance(explanation);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.94;
    synthesis.speak(utterance);
    return () => synthesis.cancel();
  }, [enabled, results, synthesis, voice]);

  return { enabled, setEnabled, ready: Boolean(voice) };
}

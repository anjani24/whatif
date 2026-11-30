import { useEffect, useRef, useState } from 'react';

export function useJuniorAudio() {
  const [soundOn, setSoundOn] = useState(true);
  const context = useRef<AudioContext | null>(null);

  function stopSpeaking() {
    window.speechSynthesis?.cancel();
  }

  function say(text: string) {
    if (!soundOn || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const english = voices.find((voice) => voice.localService && /^en\b/i.test(voice.lang))
      ?? voices.find((voice) => /^en\b/i.test(voice.lang));
    if (english) utterance.voice = english;
    utterance.lang = english?.lang ?? 'en-US';
    utterance.rate = 0.82;
    utterance.pitch = 1.08;
    window.speechSynthesis.speak(utterance);
  }

  function play(notes: number[]) {
    if (!soundOn || typeof AudioContext === 'undefined') return;
    try {
      const audio = context.current ??= new AudioContext();
      if (audio.state === 'suspended') void audio.resume().catch(() => undefined);
      notes.forEach((pitch, index) => {
        const start = audio.currentTime + index * 0.1;
        const oscillator = audio.createOscillator();
        const volume = audio.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = pitch;
        volume.gain.setValueAtTime(0.001, start);
        volume.gain.exponentialRampToValueAtTime(0.06, start + 0.025);
        volume.gain.exponentialRampToValueAtTime(0.001, start + 0.19);
        oscillator.connect(volume).connect(audio.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.2);
      });
    } catch {
      // Speech and visual rewards still work without Web Audio.
    }
  }

  function toggle() {
    if (soundOn) {
      stopSpeaking();
      if (context.current?.state === 'running') void context.current.suspend().catch(() => undefined);
    }
    setSoundOn(!soundOn);
  }

  useEffect(() => () => {
    window.speechSynthesis?.cancel();
    if (context.current) void context.current.close().catch(() => undefined);
  }, []);

  return { soundOn, toggle, say, stopSpeaking, play, chime: () => play([523.25, 659.25, 783.99]), pop: () => play([440, 587.33]) };
}

export type JuniorAudio = ReturnType<typeof useJuniorAudio>;


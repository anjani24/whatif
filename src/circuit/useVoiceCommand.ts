import { useEffect, useRef, useState } from 'react';

type Transcript = { isFinal: boolean; 0?: { transcript: string } };
type BrowserRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<Transcript> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};
type VoiceWindow = Window & {
  SpeechRecognition?: new () => BrowserRecognition;
  webkitSpeechRecognition?: new () => BrowserRecognition;
};

const errorMessages: Record<string, string> = {
  'not-allowed': 'Microphone access was denied. Allow it in your browser or type a command.',
  'service-not-allowed': 'Voice recognition is blocked in this browser. You can type a command.',
  'audio-capture': 'No microphone was found. You can type a command.',
  'no-speech': 'I didn’t hear a command. Try speaking again or type it below.',
  network: 'The browser’s speech service couldn’t connect. You can type a command.',
};

export function useVoiceCommand(onCommand: (transcript: string) => void) {
  const [listening, setListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState('');
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const recognitionWindow = window as VoiceWindow;
  const Recognition = recognitionWindow.SpeechRecognition ?? recognitionWindow.webkitSpeechRecognition;

  useEffect(() => () => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    recognition.onend = recognition.onerror = recognition.onresult = null;
    recognition.abort();
    recognitionRef.current = null;
  }, []);

  function toggle() {
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      return;
    }
    if (!Recognition) return;

    setVoiceMessage('');
    const recognition = new Recognition();
    let handledFinal = false;
    let endedWithError = false;
    recognition.lang = 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onresult = ({ resultIndex, results }) => {
      const result = results[resultIndex];
      const transcript = result?.[0]?.transcript.trim();
      if (!transcript) return;
      if (result.isFinal && !handledFinal) {
        handledFinal = true;
        setVoiceMessage('');
        onCommand(transcript);
      } else if (!handledFinal) {
        setVoiceMessage(transcript);
      }
    };
    recognition.onerror = ({ error }) => {
      endedWithError = true;
      setVoiceMessage(error === 'aborted' ? '' : errorMessages[error]
        ?? 'Voice recognition couldn’t finish. Try again or type a command.');
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
      if (!handledFinal && !endedWithError) setVoiceMessage(errorMessages['no-speech']);
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setVoiceMessage('Voice recognition couldn’t start. You can type a command.');
    }
  }

  return { supported: Boolean(Recognition), listening, voiceMessage, toggle, clearMessage: () => setVoiceMessage('') };
}

import { useEffect, useRef, useState } from 'react';
import { browserRecognition, type BrowserRecognition } from './useVoiceCommand';
import { afterWakePhrase } from './wakePhrase';

type Phase = 'off' | 'starting' | 'waiting' | 'listening';
const options = { langs: ['en-US'], processLocally: true } as const;
const commandWindowMs = 10_000;
const transcriptQuietMs = 650;

export function useHandsFree(onCommand: (text: string) => void) {
  const [phase, setPhase] = useState<Phase>('off');
  const [notice, setNotice] = useState('');
  const session = useRef<{ stop: () => void } | null>(null);
  const command = useRef(onCommand);
  command.current = onCommand;

  useEffect(() => () => session.current?.stop(), []);

  function disable() {
    session.current?.stop();
    setNotice('');
    setPhase('off');
  }

  async function enable() {
    if (session.current) return;
    const Recognition = browserRecognition();
    if (!Recognition?.available) {
      setNotice('Hands-free needs on-device speech recognition in your browser. You can still use Speak or type.');
      return;
    }
    const recognition: BrowserRecognition = new Recognition();
    if (!('processLocally' in recognition)) {
      setNotice('This browser cannot listen for the wake phrase on device. You can still use Speak or type.');
      return;
    }

    let restart: number | undefined;
    let followUp: number | undefined;
    let settleTranscript: number | undefined;
    let finalText = '';
    let interimText = '';
    let emptyRuns = 0;
    let started = false;
    let startedAt = 0;
    const current = {
      stop() {
        session.current = null;
        window.clearTimeout(restart);
        window.clearTimeout(followUp);
        window.clearTimeout(settleTranscript);
        recognition.onstart = recognition.onend = recognition.onresult = recognition.onerror = null;
        if (started) recognition.abort();
      },
    };
    session.current = current;
    setNotice('Checking on-device speech…');
    setPhase('starting');

    function fail(message: string) {
      if (session.current !== current) return;
      current.stop();
      setPhase('off');
      setNotice(message);
    }

    function start() {
      try {
        recognition.start();
        started = true;
      } catch {
        fail('Hands-free voice could not start. Try again or type a command.');
      }
    }

    function finish(message = '') {
      window.clearTimeout(followUp);
      window.clearTimeout(settleTranscript);
      const text = !message && !interimText ? finalText : '';
      followUp = undefined;
      settleTranscript = undefined;
      finalText = interimText = '';
      setPhase('waiting');
      setNotice(message);
      if (text.length > 240) setNotice('That command was too long. Try it as two shorter commands.');
      else if (text) command.current(text);
    }

    recognition.lang = options.langs[0];
    recognition.processLocally = true;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onstart = () => {
      startedAt = Date.now();
      if (followUp !== undefined) setNotice(finalText || interimText);
      setPhase(followUp === undefined ? 'waiting' : 'listening');
    };
    recognition.onresult = ({ resultIndex, results }) => {
      emptyRuns = 0;
      interimText = '';
      for (let index = resultIndex; index < results.length; index += 1) {
        const result = results[index];
        const spoken = result?.[0]?.transcript.trim();
        if (!spoken) continue;
        const tail = afterWakePhrase(spoken);
        if (tail === null && followUp === undefined) continue;
        if (!result.isFinal) {
          if (followUp !== undefined) interimText = [interimText, tail ?? spoken].filter(Boolean).join(' ');
          continue;
        }
        if (followUp === undefined) {
          setPhase('listening');
          followUp = window.setTimeout(() => {
            if (finalText && !interimText) finish();
            else finish('I didn’t hear a complete command. Say “Hey WhatIf” and try again.');
          }, commandWindowMs);
        }
        const text = tail ?? spoken;
        if (text) finalText = [finalText, text].filter(Boolean).join(' ');
      }
      if (followUp === undefined) return;
      window.clearTimeout(settleTranscript);
      setNotice([finalText, interimText].filter(Boolean).join(' ') || 'Say a command.');
      if (finalText && !interimText) settleTranscript = window.setTimeout(finish, transcriptQuietMs);
    };
    recognition.onerror = ({ error }) => {
      if (error === 'no-speech') return;
      fail(error === 'not-allowed' || error === 'service-not-allowed'
        ? 'Allow microphone access to use hands-free voice.'
        : 'On-device speech stopped. Try enabling hands-free again or type a command.');
    };
    recognition.onend = () => {
      started = false;
      if (session.current !== current) return;
      if (finalText && !interimText) finish();
      else if (interimText) {
        finalText = interimText = '';
        setNotice('Speech ended before Chrome finished transcribing. Try the command again.');
      }
      emptyRuns = Date.now() - startedAt < 3000 ? emptyRuns + 1 : 0;
      if (emptyRuns > 8) {
        fail('Hands-free listening stopped. Enable it again when you’re ready.');
        return;
      }
      restart = window.setTimeout(start, Math.min(1200, (emptyRuns + 1) * 200));
    };

    try {
      const localOptions = { ...options, langs: [...options.langs] };
      const availability = await Recognition.available(localOptions);
      if (session.current !== current) return;
      if (availability !== 'available') {
        if ((availability !== 'downloadable' && availability !== 'downloading') || !Recognition.install) {
          fail('This browser does not have on-device English speech for hands-free use.');
          return;
        }
        setNotice('Installing the browser’s on-device English speech pack…');
        const installed = await Recognition.install(localOptions);
        if (session.current !== current) return;
        if (!installed) {
          fail('The on-device speech pack could not be installed. You can still use Speak or type.');
          return;
        }
      }
      setNotice('');
      start();
    } catch {
      fail('On-device speech is unavailable. You can still use Speak or type.');
    }
  }

  return { phase, notice, enable, disable };
}

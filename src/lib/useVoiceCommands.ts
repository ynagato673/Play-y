import { useCallback, useEffect, useRef, useState } from 'react';
import type { CustomVoiceCommand, VoiceActionId } from '../types';

interface SpeechRecognitionResultItem {
  transcript: string;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<SpeechRecognitionResultItem>>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

interface UseVoiceCommandsOptions {
  commands: CustomVoiceCommand[];
  lang: 'es-ES' | 'en-US';
  onAction: (action: VoiceActionId, matchedPhrase: string) => void;
}

export function useVoiceCommands({ commands, lang, onAction }: UseVoiceCommandsOptions) {
  const [isListening, setIsListening] = useState(false);
  const [lastTranscript, setLastTranscript] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [supported, setSupported] = useState(true);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const commandsRef = useRef(commands);
  const onActionRef = useRef(onAction);
  const listeningRef = useRef(false);

  commandsRef.current = commands;
  onActionRef.current = onAction;

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    if (!win.SpeechRecognition && !win.webkitSpeechRecognition) {
      setSupported(false);
    }
    return () => {
      listeningRef.current = false;
      recognitionRef.current?.abort();
    };
  }, []);

  const matchTranscript = useCallback((raw: string): CustomVoiceCommand | null => {
    const normalized = raw
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

    if (!normalized) return null;

    // Sort longest phrase first so "más refracción" matches before shorter phrases
    const sorted = [...commandsRef.current].sort((a, b) => b.phrase.length - a.phrase.length);
    for (const cmd of sorted) {
      const target = cmd.phrase
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
      if (target && normalized.includes(target)) {
        return cmd;
      }
    }
    return null;
  }, []);

  const stopListening = useCallback(() => {
    listeningRef.current = false;
    setIsListening(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setStatusMessage('Escucha en pausa');
  }, []);

  const startListening = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setSupported(false);
      setStatusMessage('Tu navegador no admite reconocimiento de voz nativo.');
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = false;

      rec.onresult = (event) => {
        const idx = event.results.length - 1;
        const transcript = event.results[idx]?.[0]?.transcript || '';
        setLastTranscript(transcript);
        const match = matchTranscript(transcript);
        if (match) {
          setStatusMessage(`Comando reconocido: "${match.phrase}"`);
          onActionRef.current(match.action, match.phrase);
        } else {
          setStatusMessage(`Escuchado: "${transcript}" (sin coincidencia)`);
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          listeningRef.current = false;
          setIsListening(false);
          setStatusMessage('Permiso de micrófono denegado.');
        } else if (ev.error !== 'no-speech') {
          setStatusMessage(`Aviso de voz: ${ev.error}`);
        }
      };

      rec.onend = () => {
        if (listeningRef.current) {
          try {
            rec.start();
          } catch {
            setIsListening(false);
            listeningRef.current = false;
          }
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = rec;
      listeningRef.current = true;
      rec.start();
      setIsListening(true);
      setStatusMessage(`Escuchando en ${lang === 'es-ES' ? 'español' : 'inglés'}...`);
    } catch {
      setStatusMessage('No se pudo iniciar el micrófono.');
      setIsListening(false);
      listeningRef.current = false;
    }
  }, [lang, matchTranscript]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  return {
    supported,
    isListening,
    lastTranscript,
    statusMessage,
    toggleListening,
    stopListening,
    matchTranscript,
  };
}

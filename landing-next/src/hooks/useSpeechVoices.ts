'use client';

import { useState, useEffect, useCallback } from 'react';

export interface VoiceOption {
  name: string;
  lang: string;
  voice: SpeechSynthesisVoice;
}

export function useSpeechVoices() {
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedVoice, setSelectedVoice] = useState<string | null>(null);

  // Cargar voces disponibles
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      setIsLoading(false);
      return;
    }

    const loadVoices = () => {
      const availableVoices = window.speechSynthesis.getVoices();
      const voiceOptions: VoiceOption[] = availableVoices.map((voice) => ({
        name: voice.name,
        lang: voice.lang,
        voice,
      }));

      setVoices(voiceOptions);
      setIsLoading(false);

      // Priorizar voces humanas y naturales (Google, Neural, Natural, Online, Premium)
      const humanVoices = voiceOptions.filter(
        (v) =>
          v.lang.startsWith('es') &&
          /natural|neural|online|google|premium|alegre|paulina|monica|helena|sabina|laura/i.test(
            v.name
          )
      );
      const spanishVoice = humanVoices[0] || voiceOptions.find((v) => v.lang.startsWith('es'));
      if (spanishVoice && !selectedVoice) {
        setSelectedVoice(spanishVoice.name);
      }
    };

    // Cargar voces iniciales
    loadVoices();

    // Listener para cuando cambian las voces (carga asíncrona)
    const handleVoicesChanged = () => {
      loadVoices();
    };

    window.speechSynthesis.onvoiceschanged = handleVoicesChanged;

    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [selectedVoice]);

  // Resolver voz con fallback
  const resolveVoice = useCallback(
    (voiceName: string | null): SpeechSynthesisVoice | null => {
      if (!voiceName) {
        // Fallback a primera voz del idioma del navegador
        const browserLang = navigator.language || 'en-US';
        const fallbackVoice = voices.find((v) => v.lang === browserLang);
        return fallbackVoice?.voice || voices[0]?.voice || null;
      }

      const selected = voices.find((v) => v.name === voiceName);
      if (selected) return selected.voice;

      // Fallback si la voz seleccionada no existe
      const browserLang = navigator.language || 'en-US';
      const fallbackVoice = voices.find((v) => v.lang === browserLang);
      return fallbackVoice?.voice || voices[0]?.voice || null;
    },
    [voices]
  );

  // Función para hablar con retry
  const speak = useCallback(
    async (
      text: string,
      voiceName: string | null = null,
      options: { rate?: number; pitch?: number } = {}
    ) => {
      if (typeof window === 'undefined' || !window.speechSynthesis) {
        console.warn('Speech synthesis not available');
        return false;
      }

      const voice = resolveVoice(voiceName);
      if (!voice) {
        console.warn('No voice available');
        return false;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.rate = options.rate || 1.0;
      utterance.pitch = options.pitch || 1.0;
      utterance.volume = 1.0;

      // Retry logic con error handling
      let retries = 0;
      const maxRetries = 2;

      const attemptSpeak = (): Promise<boolean> => {
        return new Promise((resolve) => {
          utterance.onend = () => resolve(true);
          utterance.onerror = (e) => {
            console.warn('Speech synthesis error:', e);
            if (retries < maxRetries) {
              retries++;
              setTimeout(() => {
                window.speechSynthesis.cancel();
                window.speechSynthesis.speak(utterance);
              }, 500);
            } else {
              resolve(false);
            }
          };

          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(utterance);
        });
      };

      return attemptSpeak();
    },
    [resolveVoice]
  );

  return {
    voices,
    isLoading,
    selectedVoice,
    setSelectedVoice,
    resolveVoice,
    speak,
  };
}

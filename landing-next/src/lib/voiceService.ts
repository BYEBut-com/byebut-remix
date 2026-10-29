/**
 * Web Speech API Transcription & Speech Synthesis Client
 *
 * Provides real-time speech-to-text and text-to-speech for Andrés
 * interacting with ByeBut autonomous agent orchestrator.
 */

export interface SpeechRecognitionResultPayload {
  transcript: string;
  confidence: number;
  isFinal: boolean;
}

export type TranscriptionCallback = (result: SpeechRecognitionResultPayload) => void;
export type ErrorCallback = (error: string) => void;

interface IWindow extends Window {
  webkitSpeechRecognition?: any;
  SpeechRecognition?: any;
}

export class VoiceTranscriptionService {
  private recognition: any = null;
  private isListening = false;
  private onResultCallback: TranscriptionCallback | null = null;
  private onErrorCallback: ErrorCallback | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      const win = window as IWindow;
      const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (SpeechRecognitionClass) {
        this.recognition = new SpeechRecognitionClass();
        this.recognition.continuous = true;
        this.recognition.interimResults = true;
        this.recognition.lang = 'es-ES'; // Spanish by default for Andrés

        this.recognition.onresult = (event: any) => {
          let interimTranscript = '';
          let finalTranscript = '';
          let confidence = 0.9;

          for (let i = event.resultIndex; i < event.results.length; ++i) {
            const piece = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalTranscript += piece;
              confidence = event.results[i][0].confidence || 0.95;
            } else {
              interimTranscript += piece;
            }
          }

          if (this.onResultCallback) {
            const text = finalTranscript || interimTranscript;
            if (text.trim()) {
              this.onResultCallback({
                transcript: text.trim(),
                confidence,
                isFinal: Boolean(finalTranscript),
              });
            }
          }
        };

        this.recognition.onerror = (event: any) => {
          if (this.onErrorCallback) {
            this.onErrorCallback(event.error || 'Speech recognition error');
          }
        };

        this.recognition.onend = () => {
          this.isListening = false;
        };
      }
    }
  }

  public isSupported(): boolean {
    return Boolean(this.recognition);
  }

  public startListening(onResult: TranscriptionCallback, onError?: ErrorCallback): void {
    if (!this.recognition) {
      if (onError) onError('SpeechRecognition API is not supported in this browser');
      return;
    }

    if (this.isListening) return;

    this.onResultCallback = onResult;
    this.onErrorCallback = onError || null;

    try {
      this.recognition.start();
      this.isListening = true;
    } catch (err: any) {
      if (onError) onError(err.message || 'Failed to start recording');
    }
  }

  public stopListening(): void {
    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch (e) {
        // Ignored
      }
      this.isListening = false;
    }
  }

  public speak(text: string, onEnd?: () => void): void {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    // Cancel current speech if any
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'es-ES';
    utterance.rate = 1.05; // Slightly faster for agile interaction
    utterance.pitch = 1.0;

    // Pick Spanish voice if available
    const voices = window.speechSynthesis.getVoices();
    const esVoice = voices.find((v) => v.lang.startsWith('es'));
    if (esVoice) utterance.voice = esVoice;

    if (onEnd) {
      utterance.onend = () => onEnd();
    }

    window.speechSynthesis.speak(utterance);
  }
}

export const voiceService = new VoiceTranscriptionService();

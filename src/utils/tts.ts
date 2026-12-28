import * as Speech from 'expo-speech';

import type { Article } from '@/src/types';

export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onDone?: () => void;
  onError?: () => void;
}

export function formatSpokenGerman(word: string, article: Article): string {
  const trimmed = word.trim();
  if (!trimmed) return '';
  if (article === 'none') return trimmed;
  return `${article} ${trimmed}`;
}

export function stopSpeaking(): void {
  try {
    void Speech.stop();
  } catch {
    // Ignore stop errors when no utterance is active.
  }
}

export function speakGerman(text: string, options: SpeakOptions = {}): void {
  const cleanText = text.trim();
  if (!cleanText) {
    options.onDone?.();
    return;
  }

  stopSpeaking();
  options.onStart?.();

  try {
    Speech.speak(cleanText, {
      language: 'de-DE',
      rate: options.rate ?? 0.92,
      pitch: options.pitch ?? 1.0,
      onDone: () => options.onDone?.(),
      onStopped: () => options.onDone?.(),
      onError: () => {
        options.onError?.();
        options.onDone?.();
      },
    });
  } catch {
    options.onError?.();
    options.onDone?.();
  }
}

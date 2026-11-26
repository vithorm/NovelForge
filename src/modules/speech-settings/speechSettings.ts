import type { SpeechScope } from '../../types/novelforge';

export const SPEECH_RATE_PRESETS = [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0] as const;

export const SPEECH_SCOPE_OPTIONS: Array<{ id: SpeechScope; label: string }> = [
  { id: 'selection', label: 'Seleção' },
  { id: 'paragraph', label: 'Parágrafo' },
  { id: 'page', label: 'Página atual' },
  { id: 'chapter', label: 'Capítulo' },
  { id: 'volume', label: 'Volume' },
  { id: 'book', label: 'Livro' },
];

export interface SystemVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  isDefault: boolean;
  localService: boolean;
}

/**
 * Returns ONLY the real speech synthesis voices actually reported by the host OS/browser.
 * Never fabricates synthetic voices when none are installed.
 */
export function getAvailableSystemVoices(): SystemVoiceOption[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  const raw = window.speechSynthesis.getVoices();
  if (!Array.isArray(raw) || raw.length === 0) {
    return [];
  }
  return raw
    .map((v) => ({
      voiceURI: v.voiceURI,
      name: v.name,
      lang: v.lang,
      isDefault: v.default,
      localService: v.localService,
    }))
    .sort((a, b) => {
      const aPt = a.lang.toLowerCase().startsWith('pt') ? 0 : 1;
      const bPt = b.lang.toLowerCase().startsWith('pt') ? 0 : 1;
      if (aPt !== bPt) return aPt - bPt;
      const aBr = a.lang.toLowerCase() === 'pt-br' ? 0 : 1;
      const bBr = b.lang.toLowerCase() === 'pt-br' ? 0 : 1;
      if (aBr !== bBr) return aBr - bBr;
      return a.name.localeCompare(b.name);
    });
}

export function resolveSpeechSynthesisVoice(voiceURI: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;
  if (voiceURI) {
    const exact = voices.find((v) => v.voiceURI === voiceURI || v.name === voiceURI);
    if (exact) return exact;
  }
  return (
    voices.find((v) => v.lang.toLowerCase() === 'pt-br') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('pt')) ??
    voices[0] ??
    null
  );
}

export function previewSystemVoice(params: {
  voiceURI: string;
  rate: number;
  volume: number;
  sampleText?: string;
}): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return false;
  window.speechSynthesis.cancel();
  const utt = new SpeechSynthesisUtterance(
    params.sampleText || 'Esta é uma prévia da leitura narrativa no NovelForge.'
  );
  const resolved = resolveSpeechSynthesisVoice(params.voiceURI);
  if (resolved) {
    utt.voice = resolved;
    utt.lang = resolved.lang;
  } else {
    utt.lang = 'pt-BR';
  }
  utt.rate = Math.max(0.4, Math.min(2.5, params.rate));
  utt.volume = Math.max(0, Math.min(1, params.volume));
  window.speechSynthesis.speak(utt);
  return true;
}

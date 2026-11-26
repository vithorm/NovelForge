import type { SpeechScope } from '../../types/novelforge';

export interface SpeechSentenceUnit {
  index: number;
  text: string;
  from: number;
  to: number;
  paragraphIndex: number;
  paraFrom: number;
  paraTo: number;
  page: number;
  isDialogue: boolean;
  pauseMsAfter: number;
}

export interface SpeechAdapter {
  speak: (
    text: string,
    opts: { rate: number; volume: number; voiceURI: string; lang: string },
    callbacks: { onEnd: () => void; onError: () => void }
  ) => void;
  cancel: () => void;
  pause: () => void;
  resume: () => void;
}

/**
 * Splits manuscript text into sentence-level narration units with paragraph offsets,
 * page estimates, dialogue detection, and natural inter-sentence/paragraph pauses.
 * Works safely even on 200,000+ word chapters because units are streamed individually.
 */
export function buildSpeechUnits(params: {
  text: string;
  scope: SpeechScope;
  cursorOffset: number;
  selectionRange?: { from: number; to: number } | null;
  wordsPerPage?: number;
}): { units: SpeechSentenceUnit[]; startUnitIndex: number } {
  const { text, scope, cursorOffset, selectionRange } = params;
  const wordsPerPage = params.wordsPerPage ?? 280;
  if (!text.trim()) {
    return { units: [], startUnitIndex: 0 };
  }

  let rangeMin = 0;
  let rangeMax = text.length;

  if (scope === 'selection' && selectionRange && selectionRange.to > selectionRange.from) {
    rangeMin = selectionRange.from;
    rangeMax = selectionRange.to;
  }

  const lines = text.split('\n');
  const allUnits: SpeechSentenceUnit[] = [];
  let cursor = 0;
  let runningWords = 0;

  // Determine target paragraph / page if scoped
  let cursorParagraphIdx = 0;
  let cursorPage = 1;
  {
    let c = 0;
    let rw = 0;
    for (let i = 0; i < lines.length; i++) {
      const len = lines[i].length;
      const wc = lines[i].trim() ? lines[i].trim().split(/\s+/).length : 0;
      const page = Math.floor(rw / wordsPerPage) + 1;
      if (cursorOffset >= c && cursorOffset <= c + len) {
        cursorParagraphIdx = i;
        cursorPage = page;
      }
      rw += wc;
      c += len + 1;
    }
  }

  for (let pIdx = 0; pIdx < lines.length; pIdx++) {
    const line = lines[pIdx];
    const paraFrom = cursor;
    const paraTo = cursor + line.length;
    const wc = line.trim() ? line.trim().split(/\s+/).length : 0;
    const page = Math.floor(runningWords / wordsPerPage) + 1;

    const includePara =
      scope === 'paragraph'
        ? pIdx === cursorParagraphIdx
        : scope === 'page'
        ? page === cursorPage
        : true;

    if (includePara && line.trim().length > 0 && paraTo > rangeMin && paraFrom < rangeMax) {
      const isDialogue = /^\s*[—\-–"«]/.test(line);
      const sentRe = /[^.!?]+[.!?…]*/g;
      let sm: RegExpExecArray | null;
      while ((sm = sentRe.exec(line)) !== null) {
        const rawSent = sm[0];
        const trimmed = rawSent.trim();
        if (!trimmed) continue;
        const leadSpaces = rawSent.length - rawSent.trimStart().length;
        const absFrom = paraFrom + sm.index + leadSpaces;
        const absTo = absFrom + trimmed.length;
        if (absTo <= rangeMin || absFrom >= rangeMax) continue;

        const clippedFrom = Math.max(absFrom, rangeMin);
        const clippedTo = Math.min(absTo, rangeMax);
        const spokenText = text.slice(clippedFrom, clippedTo).trim();
        if (!spokenText) continue;

        const isLastInPara = absTo >= paraTo - 1;
        allUnits.push({
          index: allUnits.length,
          text: spokenText,
          from: clippedFrom,
          to: clippedTo,
          paragraphIndex: pIdx,
          paraFrom,
          paraTo,
          page,
          isDialogue,
          pauseMsAfter: isLastInPara ? 320 : isDialogue ? 220 : 120,
        });
      }
    }

    runningWords += wc;
    cursor += line.length + 1;
  }

  if (allUnits.length === 0) {
    return { units: [], startUnitIndex: 0 };
  }

  if (scope === 'selection' || scope === 'paragraph' || scope === 'page') {
    if (scope === 'page') {
      const idx = allUnits.findIndex((u) => u.to >= cursorOffset);
      return { units: allUnits, startUnitIndex: idx >= 0 ? idx : 0 };
    }
    return { units: allUnits, startUnitIndex: 0 };
  }

  // Exact cursor-position start for chapter/volume/book
  let startUnitIndex = allUnits.findIndex((u) => cursorOffset >= u.from && cursorOffset <= u.to);
  if (startUnitIndex === -1) {
    startUnitIndex = allUnits.findIndex((u) => u.from >= cursorOffset);
  }
  if (startUnitIndex === -1) startUnitIndex = 0;

  return { units: allUnits, startUnitIndex };
}

export function createBrowserSpeechAdapter(
  resolveVoice: (uri: string) => SpeechSynthesisVoice | null
): SpeechAdapter {
  return {
    speak: (text, opts, callbacks) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        callbacks.onError();
        return;
      }
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      const voice = resolveVoice(opts.voiceURI);
      if (voice) {
        utt.voice = voice;
        utt.lang = voice.lang;
      } else {
        utt.lang = opts.lang || 'pt-BR';
      }
      utt.rate = Math.max(0.4, Math.min(2.5, opts.rate));
      utt.volume = Math.max(0, Math.min(1, opts.volume));
      utt.onend = () => callbacks.onEnd();
      utt.onerror = () => callbacks.onError();
      window.speechSynthesis.speak(utt);
    },
    cancel: () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    },
    pause: () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.pause();
      }
    },
    resume: () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.resume();
      }
    },
  };
}

export interface NarrativePlayerSnapshot {
  status: 'idle' | 'playing' | 'paused' | 'completed';
  currentIndex: number;
  totalUnits: number;
  currentUnit: SpeechSentenceUnit | null;
  rate: number;
  volume: number;
  voiceURI: string;
}

export class NarrativeReaderController {
  private units: SpeechSentenceUnit[] = [];
  private currentIndex = 0;
  private startIndex = 0;
  private status: NarrativePlayerSnapshot['status'] = 'idle';
  private rate = 1.0;
  private volume = 1.0;
  private voiceURI = '';
  private lang = 'pt-BR';
  private sessionSeq = 0;
  private pauseTimer: ReturnType<typeof setTimeout> | null = null;
  private adapter: SpeechAdapter;
  private onStateChange: (snap: NarrativePlayerSnapshot) => void;
  private onScopeFinished?: () => void;

  constructor(params: {
    adapter: SpeechAdapter;
    onStateChange: (snap: NarrativePlayerSnapshot) => void;
    onScopeFinished?: () => void;
  }) {
    this.adapter = params.adapter;
    this.onStateChange = params.onStateChange;
    this.onScopeFinished = params.onScopeFinished;
  }

  public getSnapshot(): NarrativePlayerSnapshot {
    return {
      status: this.status,
      currentIndex: this.currentIndex,
      totalUnits: this.units.length,
      currentUnit: this.units[this.currentIndex] ?? null,
      rate: this.rate,
      volume: this.volume,
      voiceURI: this.voiceURI,
    };
  }

  private emit(): void {
    this.onStateChange(this.getSnapshot());
  }

  private clearPauseTimer(): void {
    if (this.pauseTimer !== null) {
      clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }
  }

  public start(params: {
    units: SpeechSentenceUnit[];
    startUnitIndex: number;
    rate: number;
    volume: number;
    voiceURI: string;
    lang: string;
  }): void {
    this.clearPauseTimer();
    this.adapter.cancel();
    this.units = params.units;
    this.startIndex = Math.max(0, Math.min(params.startUnitIndex, Math.max(0, params.units.length - 1)));
    this.currentIndex = this.startIndex;
    this.rate = params.rate;
    this.volume = params.volume;
    this.voiceURI = params.voiceURI;
    this.lang = params.lang;

    if (this.units.length === 0) {
      this.status = 'idle';
      this.emit();
      return;
    }
    this.status = 'playing';
    this.playCurrent();
  }

  private playCurrent(): void {
    this.clearPauseTimer();
    const unit = this.units[this.currentIndex];
    if (!unit) {
      this.status = 'completed';
      this.emit();
      this.onScopeFinished?.();
      return;
    }

    const seq = ++this.sessionSeq;
    this.status = 'playing';
    this.emit();

    this.adapter.speak(
      unit.text,
      { rate: this.rate, volume: this.volume, voiceURI: this.voiceURI, lang: this.lang },
      {
        onEnd: () => {
          if (seq !== this.sessionSeq || this.status !== 'playing') return;
          if (this.currentIndex + 1 >= this.units.length) {
            this.status = 'completed';
            this.emit();
            this.onScopeFinished?.();
            return;
          }
          this.pauseTimer = setTimeout(() => {
            if (seq !== this.sessionSeq || this.status !== 'playing') return;
            this.currentIndex++;
            this.playCurrent();
          }, unit.pauseMsAfter);
        },
        onError: () => {
          if (seq !== this.sessionSeq) return;
          this.status = 'idle';
          this.emit();
        },
      }
    );
  }

  public pause(): void {
    if (this.status !== 'playing') return;
    this.clearPauseTimer();
    this.status = 'paused';
    this.adapter.pause();
    this.emit();
  }

  public resume(): void {
    if (this.status !== 'paused') return;
    this.status = 'playing';
    this.adapter.resume();
    this.emit();
  }

  public stop(): void {
    this.sessionSeq++;
    this.clearPauseTimer();
    this.adapter.cancel();
    this.status = 'idle';
    this.emit();
  }

  public restart(): void {
    if (this.units.length === 0) return;
    this.sessionSeq++;
    this.clearPauseTimer();
    this.adapter.cancel();
    this.currentIndex = this.startIndex;
    this.playCurrent();
  }

  public nextSentence(): void {
    if (this.units.length === 0) return;
    this.sessionSeq++;
    this.clearPauseTimer();
    this.adapter.cancel();
    this.currentIndex = Math.min(this.units.length - 1, this.currentIndex + 1);
    this.playCurrent();
  }

  public prevSentence(): void {
    if (this.units.length === 0) return;
    this.sessionSeq++;
    this.clearPauseTimer();
    this.adapter.cancel();
    this.currentIndex = Math.max(0, this.currentIndex - 1);
    this.playCurrent();
  }

  public nextParagraph(): void {
    if (this.units.length === 0) return;
    const curPara = this.units[this.currentIndex]?.paragraphIndex ?? 0;
    const nextIdx = this.units.findIndex((u, i) => i > this.currentIndex && u.paragraphIndex > curPara);
    if (nextIdx >= 0) {
      this.sessionSeq++;
      this.clearPauseTimer();
      this.adapter.cancel();
      this.currentIndex = nextIdx;
      this.playCurrent();
    }
  }

  public prevParagraph(): void {
    if (this.units.length === 0) return;
    const curPara = this.units[this.currentIndex]?.paragraphIndex ?? 0;
    const prevParaUnits = this.units.filter((u) => u.paragraphIndex < curPara);
    const targetPara = prevParaUnits.length > 0 ? prevParaUnits[prevParaUnits.length - 1].paragraphIndex : curPara;
    const targetIdx = this.units.findIndex((u) => u.paragraphIndex === targetPara);
    if (targetIdx >= 0) {
      this.sessionSeq++;
      this.clearPauseTimer();
      this.adapter.cancel();
      this.currentIndex = targetIdx;
      this.playCurrent();
    }
  }

  public jumpToUnitAtOffset(offset: number): void {
    if (this.units.length === 0) return;
    let idx = this.units.findIndex((u) => offset >= u.from && offset <= u.to);
    if (idx === -1) idx = this.units.findIndex((u) => u.from >= offset);
    if (idx === -1) return;
    this.sessionSeq++;
    this.clearPauseTimer();
    this.adapter.cancel();
    this.currentIndex = idx;
    this.playCurrent();
  }

  /**
   * Changes reading rate dynamically during active playback.
   */
  public setRate(rate: number): void {
    this.rate = Math.max(0.4, Math.min(2.5, rate));
    if (this.status === 'playing') {
      this.sessionSeq++;
      this.clearPauseTimer();
      this.adapter.cancel();
      this.playCurrent();
    } else {
      this.emit();
    }
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.status === 'playing') {
      this.sessionSeq++;
      this.clearPauseTimer();
      this.adapter.cancel();
      this.playCurrent();
    } else {
      this.emit();
    }
  }

  public setVoiceURI(voiceURI: string): void {
    this.voiceURI = voiceURI;
    if (this.status === 'playing') {
      this.sessionSeq++;
      this.clearPauseTimer();
      this.adapter.cancel();
      this.playCurrent();
    } else {
      this.emit();
    }
  }
}

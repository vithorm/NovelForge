import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  StepBack,
  StepForward,
  Volume2,
  X,
} from 'lucide-react';
import type { SpeechScope } from '../../types/novelforge';
import {
  getAvailableSystemVoices,
  previewSystemVoice,
  SPEECH_RATE_PRESETS,
  SPEECH_SCOPE_OPTIONS,
  type SystemVoiceOption,
} from '../speech-settings/speechSettings';
import type { NarrativePlayerSnapshot } from './narrativeReaderEngine';

interface NarrativeReaderBarProps {
  snapshot: NarrativePlayerSnapshot;
  scope: SpeechScope;
  hasNextChapter: boolean;
  onChangeScope: (scope: SpeechScope) => void;
  onPlayFromCursor: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onRestart: () => void;
  onPrevSentence: () => void;
  onNextSentence: () => void;
  onPrevParagraph: () => void;
  onNextParagraph: () => void;
  onChangeRate: (rate: number) => void;
  onChangeVolume: (volume: number) => void;
  onChangeVoice: (voiceURI: string) => void;
  onAdvanceNextChapter?: () => void;
  onClose: () => void;
}

export const NarrativeReaderBar: React.FC<NarrativeReaderBarProps> = ({
  snapshot,
  scope,
  hasNextChapter,
  onChangeScope,
  onPlayFromCursor,
  onPause,
  onResume,
  onStop,
  onRestart,
  onPrevSentence,
  onNextSentence,
  onPrevParagraph,
  onNextParagraph,
  onChangeRate,
  onChangeVolume,
  onChangeVoice,
  onAdvanceNextChapter,
  onClose,
}) => {
  const [voices, setVoices] = useState<SystemVoiceOption[]>(() => getAvailableSystemVoices());

  useEffect(() => {
    const refresh = () => setVoices(getAvailableSystemVoices());
    refresh();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
      return () => window.speechSynthesis.removeEventListener?.('voiceschanged', refresh);
    }
    return undefined;
  }, []);

  const isPlaying = snapshot.status === 'playing';
  const isPaused = snapshot.status === 'paused';
  const isCompleted = snapshot.status === 'completed';

  return (
    <div className="nf-surface-alt nf-border no-print flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-xs">
      {/* Playback Controls */}
      <div className="flex flex-wrap items-center gap-1">
        <span className="nf-accent-text mr-1 flex items-center gap-1 font-semibold">
          <Volume2 className="h-3.5 w-3.5" />
          Leitor Narrativo
        </span>

        {!isPlaying && !isPaused ? (
          <button
            type="button"
            title="Iniciar leitura a partir do cursor"
            onClick={onPlayFromCursor}
            className="nf-btn-primary inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold"
          >
            <Play className="h-3 w-3" />
            Ler do cursor
          </button>
        ) : isPlaying ? (
          <button
            type="button"
            title="Pausar"
            onClick={onPause}
            className="nf-btn-primary inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold"
          >
            <Pause className="h-3 w-3" />
            Pausar
          </button>
        ) : (
          <button
            type="button"
            title="Continuar"
            onClick={onResume}
            className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
          >
            <Play className="h-3 w-3" />
            Continuar
          </button>
        )}

        <button
          type="button"
          title="Parar leitura"
          disabled={snapshot.status === 'idle'}
          onClick={onStop}
          className="rounded border border-stone-300 bg-white p-1 text-stone-700 hover:bg-stone-100 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
        >
          <Square className="h-3 w-3" />
        </button>

        <button
          type="button"
          title="Voltar um parágrafo"
          disabled={snapshot.totalUnits === 0}
          onClick={onPrevParagraph}
          className="rounded border border-stone-300 bg-white p-1 text-stone-700 hover:bg-stone-100 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
        >
          <SkipBack className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Voltar uma frase"
          disabled={snapshot.totalUnits === 0}
          onClick={onPrevSentence}
          className="rounded border border-stone-300 bg-white p-1 text-stone-700 hover:bg-stone-100 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
        >
          <StepBack className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Avançar uma frase"
          disabled={snapshot.totalUnits === 0}
          onClick={onNextSentence}
          className="rounded border border-stone-300 bg-white p-1 text-stone-700 hover:bg-stone-100 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
        >
          <StepForward className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Avançar um parágrafo"
          disabled={snapshot.totalUnits === 0}
          onClick={onNextParagraph}
          className="rounded border border-stone-300 bg-white p-1 text-stone-700 hover:bg-stone-100 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
        >
          <SkipForward className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Reiniciar leitura do ponto inicial"
          disabled={snapshot.totalUnits === 0}
          onClick={onRestart}
          className="rounded border border-stone-300 bg-white p-1 text-stone-700 hover:bg-stone-100 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
        >
          <RotateCcw className="h-3 w-3" />
        </button>

        {snapshot.totalUnits > 0 && (
          <span className="ml-1 font-mono-tabular text-[11px] text-stone-600 dark:text-stone-300">
            Frase {snapshot.currentIndex + 1}/{snapshot.totalUnits}
          </span>
        )}
      </div>

      {/* Scope, Rate, Volume & Real System Voices */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Escopo de leitura"
          value={scope}
          onChange={(e) => onChangeScope(e.target.value as SpeechScope)}
          className="h-6 rounded border border-stone-300 bg-white px-1.5 text-[11px] dark:border-stone-700 dark:bg-stone-900"
        >
          {SPEECH_SCOPE_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              Escopo: {opt.label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1">
          <select
            aria-label="Velocidade da narração"
            value={SPEECH_RATE_PRESETS.includes(snapshot.rate as (typeof SPEECH_RATE_PRESETS)[number]) ? String(snapshot.rate) : 'custom'}
            onChange={(e) => {
              if (e.target.value !== 'custom') onChangeRate(Number(e.target.value));
            }}
            className="h-6 rounded border border-stone-300 bg-white px-1 text-[11px] font-mono-tabular dark:border-stone-700 dark:bg-stone-900"
          >
            {SPEECH_RATE_PRESETS.map((r) => (
              <option key={r} value={String(r)}>
                {r.toFixed(2).replace(/\.00$/, '.0')}x
              </option>
            ))}
            {!SPEECH_RATE_PRESETS.includes(snapshot.rate as (typeof SPEECH_RATE_PRESETS)[number]) && (
              <option value="custom">{snapshot.rate.toFixed(2)}x</option>
            )}
          </select>
          <input
            type="range"
            title={`Velocidade personalizada: ${snapshot.rate.toFixed(2)}x`}
            min={0.5}
            max={2.2}
            step={0.05}
            value={snapshot.rate}
            onChange={(e) => onChangeRate(Number(e.target.value))}
            className="w-16"
          />
        </div>

        <label className="flex items-center gap-1 text-[11px]" title={`Volume: ${Math.round(snapshot.volume * 100)}%`}>
          <span>Vol.</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={snapshot.volume}
            onChange={(e) => onChangeVolume(Number(e.target.value))}
            className="w-14"
          />
        </label>

        <div className="flex items-center gap-1">
          <select
            aria-label="Voz do sistema"
            value={snapshot.voiceURI}
            onChange={(e) => onChangeVoice(e.target.value)}
            className="h-6 max-w-[175px] rounded border border-stone-300 bg-white px-1.5 text-[11px] dark:border-stone-700 dark:bg-stone-900"
          >
            {voices.length === 0 ? (
              <option value="">Sem vozes no sistema</option>
            ) : (
              <>
                <option value="">Padrão do sistema ({voices[0]?.lang})</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </>
            )}
          </select>
          <button
            type="button"
            disabled={voices.length === 0}
            title="Prévia da voz selecionada"
            onClick={() =>
              previewSystemVoice({
                voiceURI: snapshot.voiceURI,
                rate: snapshot.rate,
                volume: snapshot.volume,
              })
            }
            className="h-6 rounded border border-stone-300 bg-white px-2 text-[11px] hover:bg-stone-100 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-900"
          >
            Prévia
          </button>
        </div>

        {isCompleted && hasNextChapter && onAdvanceNextChapter && (
          <button
            type="button"
            onClick={onAdvanceNextChapter}
            className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-emerald-800"
          >
            Próximo capítulo
            <ChevronRight className="h-3 w-3" />
          </button>
        )}

        <button
          type="button"
          title="Fechar leitor narrativo"
          onClick={() => {
            onStop();
            onClose();
          }}
          className="rounded p-1 text-stone-500 hover:bg-stone-200 dark:hover:bg-stone-800"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

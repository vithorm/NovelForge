import React, { useEffect, useState } from 'react';
import { Check, Lock, Sparkles } from 'lucide-react';
import type { AiActionType, LiteraryRecommendation, NovelForgeSettings } from '../../types/novelforge';

interface AiSuggestionsTabProps {
  recommendations: LiteraryRecommendation[];
  settings: NovelForgeSettings;
  initialExcerpt: string;
  onUpdateConsent: (granted: boolean) => void;
  onGetSelection: () => { text: string; contextBefore: string; contextAfter: string };
  onApplySuggestion: (newText: string) => void;
  onJumpToOffset: (from: number, to?: number) => void;
}

const AI_ACTIONS: Array<{ id: AiActionType; label: string }> = [
  { id: 'improve_fluidity', label: 'Melhorar fluidez' },
  { id: 'rewrite_natural', label: 'Reescrever de forma mais natural' },
  { id: 'enhance_dialogue', label: 'Aprimorar diálogo' },
  { id: 'reduce_redundancy', label: 'Reduzir redundância' },
  { id: 'review_rhythm', label: 'Revisar ritmo da cena' },
  { id: 'keep_author_voice', label: 'Preservar voz autoral (cirúrgico)' },
];

export const AiSuggestionsTab: React.FC<AiSuggestionsTabProps> = ({
  recommendations,
  settings,
  initialExcerpt,
  onUpdateConsent,
  onGetSelection,
  onApplySuggestion,
  onJumpToOffset,
}) => {
  const [excerpt, setExcerpt] = useState(initialExcerpt);
  const [action, setAction] = useState<AiActionType>('improve_fluidity');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{ revisedText: string; explanation: string; notes: string[] } | null>(null);
  const [editableRevision, setEditableRevision] = useState('');

  useEffect(() => {
    if (initialExcerpt) setExcerpt(initialExcerpt);
  }, [initialExcerpt]);

  const handleCaptureSelection = () => {
    const sel = onGetSelection();
    if (!sel.text.trim()) {
      setErrorMsg('Selecione primeiro um trecho no editor para analisá-lo.');
      return;
    }
    setErrorMsg(null);
    setExcerpt(sel.text);
  };

  const handleRunAi = async () => {
    if (!settings.aiConsentGranted) return;
    if (!excerpt.trim()) {
      setErrorMsg('Capture ou cole um trecho selecionado antes de enviar.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const sel = onGetSelection();
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          excerpt,
          contextBefore: sel.contextBefore,
          contextAfter: sel.contextAfter,
          language: settings.language,
          consentGranted: settings.aiConsentGranted,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao consultar assistente de IA.');
      setResult(data);
      setEditableRevision(data.revisedText);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <div>
        <h4 className="mb-2 font-semibold text-stone-900 dark:text-stone-100">
          Análise Literária Local ({recommendations.length})
        </h4>
        {recommendations.length === 0 ? (
          <p className="text-stone-500">Nenhuma observação estrutural crítica neste capítulo.</p>
        ) : (
          <div className="space-y-2">
            {recommendations.map((rec) => (
              <div key={rec.id} className="rounded-lg border border-stone-200 p-2.5 dark:border-stone-800">
                <div className="flex items-center justify-between text-[10px] font-medium nf-accent-text">
                  <span>{rec.category}</span>
                  {rec.from !== undefined && (
                    <button
                      type="button"
                      onClick={() => onJumpToOffset(rec.from!, rec.to)}
                      className="underline"
                    >
                      Ver trecho
                    </button>
                  )}
                </div>
                <div className="mt-0.5 font-semibold text-stone-900 dark:text-stone-100">{rec.title}</div>
                <p className="mt-1 text-[11px] text-stone-600 dark:text-stone-400">{rec.observation}</p>
                <p className="mt-1 text-[11px] text-stone-700 dark:text-stone-300">{rec.suggestion}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-stone-200 pt-4 dark:border-stone-800">
        <div className="flex items-center gap-1.5 font-semibold text-stone-900 dark:text-stone-100">
          <Sparkles className="h-3.5 w-3.5 nf-accent-text" />
          Assistente de IA Opcional (Apenas Trechos)
        </div>
        <p className="mt-1 text-[11px] text-stone-500">
          Por padrão, o manuscrito inteiro permanece 100% offline. A IA só analisa o trecho selecionado quando você autoriza abaixo.
        </p>

        <label className="mt-3 flex items-start gap-2 rounded-lg border border-stone-200 bg-stone-50 p-2.5 dark:border-stone-800 dark:bg-stone-900/50">
          <input
            type="checkbox"
            checked={settings.aiConsentGranted}
            onChange={(e) => onUpdateConsent(e.target.checked)}
            className="mt-0.5"
          />
          <span className="text-[11px] text-stone-700 dark:text-stone-300">
            Autorizo enviar exclusivamente o trecho selecionado abaixo para revisão editorial externa.
          </span>
        </label>

        {!settings.aiConsentGranted ? (
          <div className="mt-2 flex items-center gap-2 text-[11px] text-stone-500">
            <Lock className="h-3.5 w-3.5" />
            Envio externo bloqueado. Marque a autorização acima se quiser consultar sugestões de estilo.
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-medium">Trecho selecionado</span>
              <button
                type="button"
                onClick={handleCaptureSelection}
                className="rounded border border-stone-200 px-2 py-0.5 text-[11px] hover:bg-stone-100 dark:border-stone-700"
              >
                Capturar seleção do editor
              </button>
            </div>
            <textarea
              rows={4}
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              placeholder="Selecione uma passagem no editor e clique em 'Capturar seleção'..."
              className="w-full rounded border border-stone-300 p-2 text-xs dark:border-stone-700 dark:bg-stone-900"
            />

            <select
              value={action}
              onChange={(e) => setAction(e.target.value as AiActionType)}
              className="w-full rounded border border-stone-300 px-2 py-1.5 text-xs dark:border-stone-700 dark:bg-stone-900"
            >
              {AI_ACTIONS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={busy || !excerpt.trim()}
              onClick={handleRunAi}
              className="nf-btn-primary w-full rounded py-2 font-semibold disabled:opacity-50"
            >
              {busy ? 'Analisando trecho...' : 'Gerar sugestão comparativa'}
            </button>

            {errorMsg && <div className="rounded bg-red-50 p-2 text-[11px] text-red-700 dark:bg-red-950/50 dark:text-red-300">{errorMsg}</div>}

            {result && (
              <div className="space-y-2 rounded-lg border border-sky-400/40 bg-sky-500/10 p-2.5 dark:border-sky-500/40 dark:bg-sky-950/25">
                <div className="font-semibold">Comparação lado a lado (editável antes de aplicar)</div>
                <div className="text-[11px] text-stone-600 dark:text-stone-400">{result.explanation}</div>
                <textarea
                  rows={4}
                  value={editableRevision}
                  onChange={(e) => setEditableRevision(e.target.value)}
                  className="w-full rounded border border-stone-300 bg-white p-2 text-xs dark:border-stone-700 dark:bg-stone-900"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setResult(null)} className="px-2 py-1 text-stone-500">
                    Descartar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onApplySuggestion(editableRevision);
                      setResult(null);
                    }}
                    className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 font-medium text-white"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Aplicar na seleção
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

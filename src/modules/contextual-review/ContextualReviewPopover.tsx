import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  BookPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Loader2,
  Scissors,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  NamedEntityCategory,
  SynonymLookupResult,
  WordReviewIssue,
  WordReviewSummary,
} from '../../types/novelforge';
import { NAMED_ENTITY_CATEGORIES } from '../named-entities/namedEntities';
import { applyReplacementPreservingCase, lookupSynonymsAsync } from '../synonyms/synonymsPt';

export interface ContextualPopoverState {
  x: number;
  y: number;
  anchorRect?: { left: number; right: number; top: number; bottom: number };
  summary: WordReviewSummary;
  mode: 'issues' | 'tools';
}

export interface RegisterProperNameResult {
  ok: boolean;
  error?: string;
}

interface ContextualReviewPopoverProps {
  popover: ContextualPopoverState;
  totalIssueCount: number;
  onClose: () => void;
  onReplaceText: (from: number, to: number, replacement: string, expectedText?: string) => void;
  onRemoveWord: (from: number, to: number) => void;
  onJumpToOffset: (from: number, to: number) => void;
  onNavigateIssue: (direction: 'prev' | 'next', currentFrom: number) => void;
  onIgnoreOccurrence: (ruleKey: string, excerpt?: string) => void;
  onIgnoreWord: (word: string) => void;
  onIgnoreCategory: (ruleKey: string) => void;
  onAddToDictionary: (word: string) => void;
  onRegisterProperName: (term: string, category: NamedEntityCategory) => Promise<RegisterProperNameResult>;
  onAddAvoidWord: (word: string) => void;
}

function getIssueCategoryColorVar(kind: WordReviewIssue['kind']): { color: string; rgb: string } {
  if (kind === 'spell' || kind === 'entity_typo') {
    return { color: 'var(--nf-cat-spell)', rgb: 'var(--nf-cat-spell-rgb)' };
  }
  if (kind === 'grammar') {
    return { color: 'var(--nf-cat-grammar)', rgb: 'var(--nf-cat-grammar-rgb)' };
  }
  if (kind === 'repetition') {
    return { color: 'var(--nf-cat-repetition)', rgb: 'var(--nf-cat-repetition-rgb)' };
  }
  if (kind === 'adverb') {
    return { color: 'var(--nf-cat-adverb)', rgb: 'var(--nf-cat-adverb-rgb)' };
  }
  if (kind === 'vice') {
    return { color: 'var(--nf-cat-vice)', rgb: 'var(--nf-cat-vice-rgb)' };
  }
  return { color: 'var(--nf-cat-style)', rgb: 'var(--nf-cat-style-rgb)' };
}

export const ContextualReviewPopover: React.FC<ContextualReviewPopoverProps> = ({
  popover,
  totalIssueCount,
  onClose,
  onReplaceText,
  onRemoveWord,
  onJumpToOffset,
  onNavigateIssue,
  onIgnoreOccurrence,
  onIgnoreWord,
  onIgnoreCategory,
  onAddToDictionary,
  onRegisterProperName,
  onAddAvoidWord,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const { summary } = popover;
  const [selectedEntityCat, setSelectedEntityCat] = useState<NamedEntityCategory>('Personagem');
  const [entityTermDraft, setEntityTermDraft] = useState<string>(summary.word);
  const [showProperPicker, setShowProperPicker] = useState(false);
  const [savingProper, setSavingProper] = useState(false);
  const [properError, setProperError] = useState<string | null>(null);

  // Universal synonyms state (local instant + remote universal lookup)
  const [synResult, setSynResult] = useState<SynonymLookupResult | null>(() =>
    summary.synonymsContextual.length > 0 ||
    summary.synonymsNarrative.length > 0 ||
    summary.synonymsFormal.length > 0
      ? {
          word: summary.word,
          grammarClass: summary.grammarClass,
          definition: summary.definition,
          contextual: summary.synonymsContextual,
          narrative: summary.synonymsNarrative,
          formal: summary.synonymsFormal,
          simple: [],
          antonyms: summary.antonyms,
        }
      : null
  );
  const [synLoading, setSynLoading] = useState(false);
  const [synMessage, setSynMessage] = useState<string | null>(null);
  const [pendingSynReplacement, setPendingSynReplacement] = useState<string | null>(null);

  const [viewportSize, setViewportSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1200,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    setEntityTermDraft(summary.word);
    setShowProperPicker(false);
    setProperError(null);
    setPendingSynReplacement(null);

    let cancelled = false;
    setSynLoading(true);
    setSynMessage(null);
    lookupSynonymsAsync(summary.word, summary.sentenceContext)
      .then((res) => {
        if (cancelled) return;
        setSynResult(res.result);
        setSynMessage(res.result ? null : res.message || `Nenhum sinônimo confiável encontrado para "${summary.word}".`);
      })
      .finally(() => {
        if (!cancelled) setSynLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [summary.word, summary.from, summary.to, summary.sentenceContext]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onResize = () => {
      setViewportSize({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onEsc);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onEsc);
      window.removeEventListener('resize', onResize);
    };
  }, [onClose]);

  const isMobileSheet = viewportSize.w < 768;
  const popoverWidth = 368;
  const popoverMaxH = 470;
  const anchorRight = popover.anchorRect?.right ?? popover.x;
  const anchorLeft = popover.anchorRect?.left ?? popover.x;
  const anchorTop = popover.anchorRect?.top ?? popover.y;
  const rightSpace = viewportSize.w - anchorRight - 14;
  const left =
    rightSpace >= popoverWidth
      ? anchorRight + 14
      : anchorLeft - popoverWidth - 14 >= 12
      ? anchorLeft - popoverWidth - 14
      : Math.min(Math.max(12, anchorRight + 14), Math.max(12, viewportSize.w - popoverWidth - 12));
  const top = Math.min(Math.max(12, anchorTop - 16), Math.max(12, viewportSize.h - popoverMaxH - 12));

  const hasIssues = summary.issues.length > 0;
  const repIssue = summary.issues.find((i) => i.kind === 'repetition');
  const occList = repIssue?.extraMeta?.occurrences ?? [];

  const handleSaveProperName = async () => {
    const cleanTerm = entityTermDraft.trim();
    if (!cleanTerm) {
      setProperError('Informe o nome próprio para cadastrar.');
      return;
    }
    setSavingProper(true);
    setProperError(null);
    try {
      const result = await onRegisterProperName(cleanTerm, selectedEntityCat);
      if (result.ok) {
        onClose();
      } else {
        setProperError(result.error || 'Não foi possível salvar o nome próprio. Tente novamente.');
      }
    } catch (err) {
      setProperError((err as Error).message || 'Erro de comunicação ao salvar o nome próprio.');
    } finally {
      setSavingProper(false);
    }
  };

  const synGroups = synResult
    ? [
        { label: 'Contextuais', items: synResult.contextual },
        { label: 'Narrativos', items: synResult.narrative },
        { label: 'Formais', items: synResult.formal },
        { label: 'Simples', items: synResult.simple },
      ].filter((g) => g.items.length > 0)
    : [];

  return (
    <div
      ref={ref}
      style={isMobileSheet ? undefined : { left: `${left}px`, top: `${top}px` }}
      className={
        isMobileSheet
          ? 'nf-modal-glass fixed inset-x-0 bottom-0 z-50 max-h-[72dvh] w-full overflow-y-auto rounded-t-2xl border-x-0 border-b-0 p-4 text-xs shadow-2xl nf-pb-safe'
          : 'nf-modal-glass fixed z-50 max-h-[470px] w-[368px] overflow-y-auto rounded-xl p-3 text-xs'
      }
    >
      {isMobileSheet && (
        <div className="mb-2 flex justify-center">
          <div className="h-1 w-10 rounded-full bg-[var(--nf-border)]" aria-hidden="true" />
        </div>
      )}
      {/* Header */}
      <div className="nf-border flex items-start justify-between gap-2 border-b pb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-display text-sm font-bold">
              {summary.compoundEntityMatch ? summary.compoundEntityMatch.matchedText : summary.word}
            </span>
            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300">
              {synResult?.grammarClass || summary.grammarClass}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] nf-muted-text">
            Pág. {summary.page} · {summary.occurrenceCountInDoc} ocorrência(s) neste capítulo
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {totalIssueCount > 1 && (
            <>
              <button
                type="button"
                title="Problema anterior"
                onClick={() => onNavigateIssue('prev', summary.from)}
                className="nf-border rounded border p-1 hover:bg-sky-500/15"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Próximo problema"
                onClick={() => onNavigateIssue('next', summary.from)}
                className="nf-border rounded border p-1 hover:bg-sky-500/15"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 nf-muted-text hover:bg-sky-500/15"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Named Entity badge */}
      {summary.entityMatch && (
        <div className="mt-2 flex items-center justify-between rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] text-emerald-300">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>
              Nome próprio: <strong>{summary.entityMatch.officialSpelling || summary.entityMatch.term}</strong> ({summary.entityMatch.category})
            </span>
          </div>
        </div>
      )}

      {/* Overlapping Review Issues — unified category colors matching Literary Assistant */}
      {hasIssues && (
        <div className="mt-2.5 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide nf-muted-text">
            Problemas encontrados ({summary.issues.length})
          </div>
          {summary.issues.map((issue) => {
            const tone = getIssueCategoryColorVar(issue.kind);
            return (
              <div
                key={issue.id}
                style={{
                  borderColor: `rgba(${tone.rgb}, 0.42)`,
                  backgroundColor: `rgba(${tone.rgb}, 0.10)`,
                }}
                className="rounded-lg border p-2.5"
              >
                <div className="flex items-start gap-1.5 font-semibold">
                  <AlertCircle style={{ color: tone.color }} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{issue.title}</span>
                </div>
                <p className="mt-1 text-[11px] opacity-90">{issue.description}</p>

                {/* Suggestions */}
                {issue.suggestions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {issue.suggestions.map((sug) => (
                      <button
                        key={sug.label}
                        type="button"
                        onClick={() => {
                          onReplaceText(
                            issue.from,
                            issue.to,
                            applyReplacementPreservingCase(summary.word, sug.replacement),
                            issue.expectedText ?? summary.word
                          );
                          onClose();
                        }}
                        className="nf-elevated nf-border inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium hover:border-sky-400 hover:bg-sky-500/20"
                      >
                        <Check className="h-3 w-3 text-emerald-400" />
                        {sug.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Other repetition occurrences quick jump */}
                {issue.kind === 'repetition' && occList.length > 1 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    <span className="text-[10px] nf-muted-text">Ocorrências:</span>
                    {occList.slice(0, 6).map((occ, idx) => (
                      <button
                        key={`${occ.from}-${idx}`}
                        type="button"
                        onClick={() => onJumpToOffset(occ.from, occ.to)}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-mono-tabular ${
                          occ.from === issue.from
                            ? 'nf-btn-primary'
                            : 'nf-surface-alt nf-border border hover:bg-sky-500/15'
                        }`}
                      >
                        #{idx + 1} (p.{occ.page})
                      </button>
                    ))}
                  </div>
                )}

                {/* Contextual Actions per Issue */}
                <div className="nf-border mt-2 flex flex-wrap gap-1 border-t pt-1.5 text-[10px]">
                  {issue.kind === 'adverb' && (
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveWord(issue.from, issue.to);
                        onClose();
                      }}
                      className="nf-surface-alt nf-border inline-flex items-center gap-1 rounded border px-1.5 py-0.5 hover:bg-rose-500/15"
                    >
                      <Scissors className="h-3 w-3 text-rose-400" />
                      Remover palavra
                    </button>
                  )}
                  {issue.ruleKey && (
                    <button
                      type="button"
                      onClick={() => {
                        onIgnoreOccurrence(issue.ruleKey!, summary.sentenceContext);
                        onClose();
                      }}
                      className="nf-surface-alt nf-border inline-flex items-center gap-1 rounded border px-1.5 py-0.5 hover:bg-sky-500/15"
                    >
                      <EyeOff className="h-3 w-3 nf-muted-text" />
                      Ignorar esta ocorrência
                    </button>
                  )}
                  {issue.ignoreAllWord && (
                    <button
                      type="button"
                      onClick={() => {
                        onIgnoreWord(issue.ignoreAllWord!);
                        onClose();
                      }}
                      className="nf-surface-alt nf-border inline-flex items-center gap-1 rounded border px-1.5 py-0.5 hover:bg-sky-500/15"
                    >
                      Manter no texto
                    </button>
                  )}
                  {issue.ignoreCategoryKey && (
                    <button
                      type="button"
                      onClick={() => {
                        onIgnoreCategory(issue.ignoreCategoryKey!);
                        onClose();
                      }}
                      className="nf-surface-alt nf-border inline-flex items-center gap-1 rounded border px-1.5 py-0.5 hover:bg-sky-500/15"
                    >
                      Ignorar categoria
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Universal Synonyms & Definition */}
      <div className="nf-border mt-2.5 space-y-2 border-t pt-2">
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <span className="flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-sky-400" />
            Definição & Sinônimos
          </span>
          {synLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />}
        </div>

        {synResult?.definition ? (
          <p className="text-[11px] nf-muted-text">{synResult.definition}</p>
        ) : !synLoading && synMessage ? (
          <p className="text-[11px] nf-muted-text">{synMessage}</p>
        ) : null}

        {synGroups.length > 0 && (
          <div className="space-y-1.5">
            {synGroups.map((grp) => (
              <div key={grp.label}>
                <div className="mb-0.5 text-[9px] font-semibold uppercase tracking-wide nf-muted-text">
                  {grp.label}
                </div>
                <div className="flex flex-wrap gap-1">
                  {grp.items.slice(0, 6).map((s) => {
                    const preview = applyReplacementPreservingCase(summary.word, s);
                    const isSelected = pendingSynReplacement === preview;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setPendingSynReplacement(isSelected ? null : preview)}
                        className={`rounded border px-2 py-0.5 text-[11px] transition-colors ${
                          isSelected
                            ? 'border-sky-400 bg-sky-500/25 font-semibold text-sky-100'
                            : 'nf-border hover:border-sky-400 hover:bg-sky-500/15'
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {pendingSynReplacement && (
          <div className="nf-surface-alt nf-border flex items-center justify-between gap-2 rounded-md border px-2 py-1.5">
            <span className="truncate text-[11px]">
              Substituir por <strong className="text-sky-300">"{pendingSynReplacement}"</strong>?
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setPendingSynReplacement(null)}
                className="nf-muted-text rounded px-1.5 py-0.5 text-[10px] hover:text-[var(--nf-text)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onReplaceText(summary.from, summary.to, pendingSynReplacement, summary.word);
                  onClose();
                }}
                className="nf-btn-primary inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold"
              >
                <Check className="h-3 w-3" />
                Confirmar
              </button>
            </div>
          </div>
        )}

        {synResult && synResult.antonyms.length > 0 && (
          <div className="text-[11px] nf-muted-text">
            Antônimos: <span className="text-[var(--nf-text)]">{synResult.antonyms.join(', ')}</span>
          </div>
        )}
      </div>

      {/* Dictionary & Named Entity Actions */}
      <div className="nf-border mt-2.5 flex flex-col gap-1 border-t pt-2">
        {!summary.entityMatch && (
          <>
            {!showProperPicker ? (
              <button
                type="button"
                onClick={() => {
                  setProperError(null);
                  setShowProperPicker(true);
                }}
                className="flex items-center gap-2 rounded px-2 py-1 text-left hover:bg-sky-500/15"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Cadastrar "{summary.word}" como nome próprio...
              </button>
            ) : (
              <div className="nf-surface-alt nf-border space-y-1.5 rounded border p-2">
                <input
                  type="text"
                  value={entityTermDraft}
                  onChange={(e) => setEntityTermDraft(e.target.value)}
                  placeholder="Nome próprio ou expressão composta..."
                  className="nf-input w-full rounded px-2 py-1 text-[11px]"
                />
                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedEntityCat}
                    onChange={(e) => setSelectedEntityCat(e.target.value as NamedEntityCategory)}
                    className="nf-input flex-1 rounded px-1.5 py-1 text-[11px]"
                  >
                    {NAMED_ENTITY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={savingProper}
                    onClick={handleSaveProperName}
                    className="nf-btn-primary inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold disabled:opacity-60"
                  >
                    {savingProper ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                    {savingProper ? 'Salvando...' : 'Salvar'}
                  </button>
                </div>
                {properError && (
                  <p className="text-[10px] text-rose-400">{properError}</p>
                )}
              </div>
            )}
          </>
        )}

        <button
          type="button"
          onClick={() => {
            onAddToDictionary(summary.word);
            onClose();
          }}
          className="flex items-center gap-2 rounded px-2 py-1 text-left hover:bg-sky-500/15"
        >
          <BookPlus className="h-3.5 w-3.5 text-sky-400" />
          Adicionar ao dicionário pessoal
        </button>

        <button
          type="button"
          onClick={() => {
            onAddAvoidWord(summary.word);
            onClose();
          }}
          className="flex items-center gap-2 rounded px-2 py-1 text-left hover:bg-sky-500/15"
        >
          <EyeOff className="h-3.5 w-3.5 text-rose-400" />
          Adicionar à lista de palavras a evitar
        </button>
      </div>
    </div>
  );
};

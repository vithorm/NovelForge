import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  BookPlus,
  Bookmark,
  Check,
  EyeOff,
  FileSearch,
  Loader2,
  MessageSquarePlus,
  Repeat,
  ShieldCheck,
  Tag,
  Volume2,
} from 'lucide-react';
import type {
  GrammarIssue,
  NamedEntity,
  NamedEntityCategory,
  SpellIssue,
  SynonymLookupResult,
  WordReviewSummary,
} from '../../types/novelforge';
import { NAMED_ENTITY_CATEGORIES } from '../named-entities/namedEntities';
import { applyReplacementPreservingCase, lookupSynonymsAsync } from '../synonyms/synonymsPt';

export interface ContextMenuState {
  x: number;
  y: number;
  anchorRect?: { left: number; right: number; top: number; bottom: number };
  word: string;
  selectedText: string;
  sentenceContext: string;
  from: number;
  to: number;
  spellIssue: SpellIssue | null;
  grammarIssue: GrammarIssue | null;
  synonyms: SynonymLookupResult | null;
  summary: WordReviewSummary | null;
  entityMatch: NamedEntity | null;
}

interface EditorContextMenuProps {
  menu: ContextMenuState;
  onClose: () => void;
  onReplaceText: (from: number, to: number, replacement: string, expectedText?: string) => void;
  onAddToDictionary: (word: string) => void;
  onRegisterProperName: (term: string, category: NamedEntityCategory) => Promise<{ ok: boolean; error?: string }>;
  onAddAvoidWord: (word: string) => void;
  onIgnoreOnce: (ruleKey: string) => void;
  onIgnoreAll: (word: string) => void;
  onJumpToOffset: (from: number, to: number) => void;
  onQueryOccurrencesInDoc: (term: string) => void;
  onSpeakSelection: (offset: number, selected?: string) => void;
  onAddNote: (excerpt: string) => void;
  onAddBookmark: (excerpt: string, offset: number) => void;
}

export const EditorContextMenu: React.FC<EditorContextMenuProps> = ({
  menu,
  onClose,
  onReplaceText,
  onAddToDictionary,
  onRegisterProperName,
  onAddAvoidWord,
  onIgnoreOnce,
  onIgnoreAll,
  onJumpToOffset,
  onQueryOccurrencesInDoc,
  onSpeakSelection,
  onAddNote,
  onAddBookmark,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const targetTerm = (menu.selectedText || menu.word).trim();
  const [sectionOpen, setSectionOpen] = useState<'none' | 'synonyms' | 'antonyms' | 'definition' | 'repetition'>(() =>
    targetTerm ? 'synonyms' : 'none'
  );
  const [showProperPicker, setShowProperPicker] = useState(false);
  const [entityCat, setEntityCat] = useState<NamedEntityCategory>('Personagem');
  const [entityTermDraft, setEntityTermDraft] = useState(targetTerm);
  const [savingProper, setSavingProper] = useState(false);
  const [properError, setProperError] = useState<string | null>(null);

  const [synResult, setSynResult] = useState<SynonymLookupResult | null>(menu.synonyms);
  const [synLoading, setSynLoading] = useState(false);
  const [synMessage, setSynMessage] = useState<string | null>(null);
  const [pendingReplacement, setPendingReplacement] = useState<string | null>(null);

  useEffect(() => {
    setEntityTermDraft(targetTerm);
    setSynResult(menu.synonyms);
    setSynMessage(null);
    setPendingReplacement(null);
    setSectionOpen(targetTerm ? 'synonyms' : 'none');
    if (!targetTerm || menu.synonyms) {
      setSynLoading(false);
      return;
    }
    let cancelled = false;
    setSynLoading(true);
    lookupSynonymsAsync(targetTerm, menu.sentenceContext)
      .then((res) => {
        if (cancelled) return;
        setSynResult(res.result);
        if (!res.result) {
          setSynMessage(res.message || `Nenhum sinônimo confiável encontrado para "${targetTerm}".`);
        }
      })
      .finally(() => {
        if (!cancelled) setSynLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [targetTerm, menu.synonyms, menu.sentenceContext]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onEsc);
    };
  }, [onClose]);

  const ensureSynonymsLoaded = async () => {
    if (synResult || synLoading || !targetTerm) return;
    setSynLoading(true);
    setSynMessage(null);
    try {
      const res = await lookupSynonymsAsync(targetTerm, menu.sentenceContext);
      setSynResult(res.result);
      if (!res.result) {
        setSynMessage(res.message || `Nenhum sinônimo confiável encontrado para "${targetTerm}".`);
      }
    } finally {
      setSynLoading(false);
    }
  };

  const handleToggleSection = (next: 'synonyms' | 'antonyms' | 'definition' | 'repetition') => {
    const willOpen = sectionOpen !== next;
    setSectionOpen(willOpen ? next : 'none');
    setPendingReplacement(null);
    if (willOpen && (next === 'synonyms' || next === 'antonyms' || next === 'definition')) {
      void ensureSynonymsLoaded();
    }
  };

  const handleSaveProper = async () => {
    const clean = entityTermDraft.trim();
    if (!clean) {
      setProperError('Informe o nome próprio para cadastrar.');
      return;
    }
    setSavingProper(true);
    setProperError(null);
    try {
      const result = await onRegisterProperName(clean, entityCat);
      if (result.ok) {
        onClose();
      } else {
        setProperError(result.error || 'Erro ao salvar nome próprio.');
      }
    } catch (err) {
      setProperError((err as Error).message || 'Erro ao salvar nome próprio.');
    } finally {
      setSavingProper(false);
    }
  };

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const menuWidth = 336;
  const menuMaxH = 470;
  const anchorRight = menu.anchorRect?.right ?? menu.x;
  const anchorLeft = menu.anchorRect?.left ?? menu.x;
  const anchorTop = menu.anchorRect?.top ?? menu.y;
  const rightSpace = vw - anchorRight - 14;
  const left =
    rightSpace >= menuWidth
      ? anchorRight + 14
      : anchorLeft - menuWidth - 14 >= 8
      ? anchorLeft - menuWidth - 14
      : Math.min(Math.max(8, anchorRight + 14), Math.max(8, vw - menuWidth - 8));
  const top = Math.min(Math.max(8, anchorTop - 16), Math.max(8, vh - menuMaxH - 12));

  const repIssue = menu.summary?.issues.find((i) => i.kind === 'repetition') ?? null;
  const repOccurrences = repIssue?.extraMeta?.occurrences ?? [];
  const hasWord = Boolean(targetTerm);
  const syn = synResult;
  const synGroups = syn
    ? [
        { label: 'Contextuais', items: syn.contextual },
        { label: 'Narrativos', items: syn.narrative },
        { label: 'Formais', items: syn.formal },
        { label: 'Simples', items: syn.simple },
      ].filter((g) => g.items.length > 0)
    : [];
  const totalSynCount = syn
    ? new Set([...syn.contextual, ...syn.narrative, ...syn.formal, ...syn.simple]).size
    : 0;

  return (
    <div
      ref={ref}
      style={{ left: `${Math.max(8, left)}px`, top: `${Math.max(8, top)}px` }}
      className="nf-modal-glass fixed z-50 w-84 max-h-[470px] overflow-y-auto rounded-lg p-2 text-xs"
    >
      {/* Orthographic Correction (only shown when spellIssue exists) */}
      {menu.spellIssue && (
        <div className="mb-2 border-b border-stone-100 pb-2 dark:border-stone-800">
          <div className="px-2 py-1 text-[11px] font-semibold" style={{ color: 'var(--nf-cat-spell)' }}>
            Corrigir ortografia · "{menu.spellIssue.word}"
          </div>
          {menu.spellIssue.suggestions.length > 0 ? (
            <div className="flex flex-wrap gap-1 px-2 pt-1">
              {menu.spellIssue.suggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => {
                    onReplaceText(menu.spellIssue!.from, menu.spellIssue!.to, sug, menu.spellIssue!.word);
                    onClose();
                  }}
                  className="rounded bg-red-50 px-2 py-1 font-medium text-red-800 hover:bg-red-100 dark:bg-red-950/60 dark:text-red-200 dark:hover:bg-red-900/60"
                >
                  {sug}
                </button>
              ))}
            </div>
          ) : (
            <div className="px-2 py-1 text-stone-500">Nenhuma sugestão próxima encontrada.</div>
          )}
          <div className="mt-1 flex flex-wrap gap-1 px-2">
            <button
              type="button"
              onClick={() => {
                onIgnoreOnce(`spell:${menu.spellIssue!.word.toLowerCase()}`);
                onClose();
              }}
              className="rounded border border-stone-200 px-1.5 py-0.5 text-[10px] hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800"
            >
              Ignorar no projeto
            </button>
            <button
              type="button"
              onClick={() => {
                onIgnoreAll(menu.spellIssue!.word);
                onClose();
              }}
              className="rounded border border-stone-200 px-1.5 py-0.5 text-[10px] hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800"
            >
              Ignorar todas
            </button>
          </div>
        </div>
      )}

      {/* Grammar Correction (only shown when grammarIssue exists) */}
      {menu.grammarIssue && (
        <div className="mb-2 border-b border-stone-100 pb-2 dark:border-stone-800">
          <div className="px-2 py-1 text-[11px] font-semibold" style={{ color: 'var(--nf-cat-grammar)' }}>
            {menu.grammarIssue.category}
          </div>
          <div className="px-2 pb-1.5 text-[11px] text-stone-600 dark:text-stone-300">
            {menu.grammarIssue.explanation}
          </div>
          <button
            type="button"
            onClick={() => {
              onReplaceText(menu.grammarIssue!.from, menu.grammarIssue!.to, menu.grammarIssue!.suggestion, menu.grammarIssue!.excerpt);
              onClose();
            }}
            className="mx-2 flex items-center gap-1.5 rounded bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
          >
            <Check className="h-3.5 w-3.5" />
            Aplicar: "{menu.grammarIssue.suggestion}"
          </button>
        </div>
      )}

      {/* Word / Expression Lexical & Review Menu */}
      {hasWord && (
        <div className="mb-2 border-b border-stone-100 pb-2 dark:border-stone-800">
          <div className="flex items-center justify-between px-2 py-1">
            <span className="truncate font-semibold text-stone-900 dark:text-stone-100">
              "{targetTerm}"
            </span>
            {(syn?.grammarClass || menu.summary?.grammarClass) && (
              <span className="inline-flex items-center gap-1 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                <Tag className="h-2.5 w-2.5" />
                {syn?.grammarClass || menu.summary?.grammarClass}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-0.5">
            {/* Universal Synonyms — available for ANY selected word or expression */}
            <button
              type="button"
              onClick={() => handleToggleSection('synonyms')}
              className="flex items-center justify-between rounded px-2 py-1.5 text-left hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="nf-accent-text h-3.5 w-3.5" />
                Sinônimos{totalSynCount > 0 ? ` (${totalSynCount})` : ''}
              </span>
              {synLoading && <Loader2 className="h-3 w-3 animate-spin text-sky-400" />}
            </button>
            {sectionOpen === 'synonyms' && (
              <div className="mx-2 mb-1 space-y-1.5 rounded bg-sky-500/10 p-2">
                {synLoading ? (
                  <div className="flex items-center gap-1.5 text-[11px] nf-muted-text">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Consultando sinônimos contextuais...
                  </div>
                ) : synGroups.length > 0 ? (
                  <>
                    {synGroups.map((grp) => (
                      <div key={grp.label}>
                        <div className="mb-0.5 text-[9px] font-semibold uppercase tracking-wide nf-muted-text">
                          {grp.label}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {grp.items.map((s) => {
                            const preview = applyReplacementPreservingCase(targetTerm, s);
                            const active = pendingReplacement === preview;
                            return (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setPendingReplacement(active ? null : preview)}
                                className={`rounded border px-2 py-0.5 text-[11px] ${
                                  active
                                    ? 'border-sky-400 bg-sky-500/30 font-semibold text-sky-100'
                                    : 'nf-border hover:border-sky-400 hover:bg-sky-500/20'
                                }`}
                              >
                                {s}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                    {pendingReplacement && (
                      <div className="nf-border flex items-center justify-between gap-2 border-t pt-1.5">
                        <span className="truncate text-[10px]">
                          Trocar por <strong>"{pendingReplacement}"</strong>?
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onReplaceText(menu.from, menu.to, pendingReplacement, targetTerm);
                            onClose();
                          }}
                          className="nf-btn-primary inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold"
                        >
                          <Check className="h-3 w-3" />
                          Aplicar
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-[11px] nf-muted-text">
                    {synMessage || `Nenhum sinônimo confiável encontrado para "${targetTerm}".`}
                  </div>
                )}
              </div>
            )}

            {syn && syn.antonyms.length > 0 && (
              <button
                type="button"
                onClick={() => handleToggleSection('antonyms')}
                className="flex items-center justify-between rounded px-2 py-1.5 text-left hover:bg-sky-500/15"
              >
                <span className="flex items-center gap-2">
                  <BookOpen className="nf-muted-text h-3.5 w-3.5" />
                  Consultar antônimos ({syn.antonyms.length})
                </span>
              </button>
            )}
            {sectionOpen === 'antonyms' && syn && (
              <div className="mx-2 mb-1 space-y-1.5 rounded bg-sky-500/10 p-2">
                <div className="flex flex-wrap gap-1">
                  {syn.antonyms.map((a) => {
                    const preview = applyReplacementPreservingCase(targetTerm, a);
                    const active = pendingReplacement === preview;
                    return (
                      <button
                        key={a}
                        type="button"
                        onClick={() => setPendingReplacement(active ? null : preview)}
                        className={`rounded border px-2 py-0.5 text-[11px] ${
                          active
                            ? 'border-sky-400 bg-sky-500/30 font-semibold text-sky-100'
                            : 'nf-border hover:border-sky-400 hover:bg-sky-500/20'
                        }`}
                      >
                        {a}
                      </button>
                    );
                  })}
                </div>
                {pendingReplacement && (
                  <div className="nf-border flex items-center justify-between gap-2 border-t pt-1.5">
                    <span className="truncate text-[10px]">
                      Trocar por <strong>"{pendingReplacement}"</strong>?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onReplaceText(menu.from, menu.to, pendingReplacement);
                        onClose();
                      }}
                      className="nf-btn-primary inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold"
                    >
                      <Check className="h-3 w-3" />
                      Aplicar
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => handleToggleSection('definition')}
              className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              <BookOpen className="h-3.5 w-3.5 text-stone-500" />
              Ver definição & classe gramatical
            </button>
            {sectionOpen === 'definition' && (
              <div className="mx-2 mb-1 rounded bg-stone-50 p-2 text-[11px] text-stone-600 dark:bg-stone-900/70 dark:text-stone-300">
                {synLoading ? (
                  <div className="flex items-center gap-1.5">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Consultando definição...
                  </div>
                ) : (
                  <>
                    <div className="font-semibold text-stone-800 dark:text-stone-100">
                      {syn?.grammarClass || menu.summary?.grammarClass || 'Termo lexical'}
                    </div>
                    <p className="mt-0.5">
                      {syn?.definition || synMessage || menu.summary?.definition || 'Sem verbete detalhado disponível.'}
                    </p>
                  </>
                )}
              </div>
            )}

            {(menu.summary?.occurrenceCountInDoc ?? 0) > 1 && (
              <button
                type="button"
                onClick={() => handleToggleSection('repetition')}
                className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <Repeat className="h-3.5 w-3.5" style={{ color: 'var(--nf-cat-repetition)' }} />
                Analisar repetição ({menu.summary?.occurrenceCountInDoc}x neste capítulo)
              </button>
            )}
            {sectionOpen === 'repetition' && (
              <div className="mx-2 mb-1 space-y-1 rounded bg-sky-500/10 p-2 text-[11px]">
                <div>{repIssue ? repIssue.description : `O termo "${menu.word}" ocorre ${menu.summary?.occurrenceCountInDoc} vezes neste capítulo.`}</div>
                {repOccurrences.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {repOccurrences.slice(0, 6).map((occ, idx) => (
                      <button
                        key={`${occ.from}-${idx}`}
                        type="button"
                        onClick={() => {
                          onJumpToOffset(occ.from, occ.to);
                          onClose();
                        }}
                        className="nf-border rounded border px-1.5 py-0.5 font-mono-tabular text-[10px] hover:bg-sky-500/20"
                      >
                        #{idx + 1} p.{occ.page}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onQueryOccurrencesInDoc(targetTerm);
                onClose();
              }}
              className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              <FileSearch className="h-3.5 w-3.5 text-stone-500" />
              Consultar ocorrências no documento
            </button>

            {!menu.entityMatch ? (
              !showProperPicker ? (
                <button
                  type="button"
                  onClick={() => {
                    setProperError(null);
                    setShowProperPicker(true);
                  }}
                  className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Marcar "{targetTerm}" como nome próprio...
                </button>
              ) : (
                <div className="mx-1 my-1 space-y-1.5 rounded bg-stone-50 p-2 dark:bg-stone-900">
                  <input
                    type="text"
                    value={entityTermDraft}
                    onChange={(e) => setEntityTermDraft(e.target.value)}
                    placeholder="Nome próprio ou expressão composta..."
                    className="w-full rounded border border-stone-300 bg-white px-2 py-1 text-[11px] dark:border-stone-700 dark:bg-stone-800"
                  />
                  <div className="flex items-center gap-1">
                    <select
                      value={entityCat}
                      onChange={(e) => setEntityCat(e.target.value as NamedEntityCategory)}
                      className="flex-1 rounded border border-stone-300 bg-white px-1.5 py-1 text-[11px] dark:border-stone-700 dark:bg-stone-800"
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
                      onClick={handleSaveProper}
                      className="nf-btn-primary inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold disabled:opacity-60"
                    >
                      {savingProper ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                      {savingProper ? 'Salvando...' : 'Salvar'}
                    </button>
                  </div>
                  {properError && <div className="text-[10px] text-rose-400">{properError}</div>}
                </div>
              )
            ) : (
              <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                Nome próprio: {menu.entityMatch.officialSpelling || menu.entityMatch.term} ({menu.entityMatch.category})
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onAddToDictionary(menu.spellIssue?.word || targetTerm);
                onClose();
              }}
              className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-sky-500/15"
            >
              <BookPlus className="nf-accent-text h-3.5 w-3.5" />
              Adicionar ao dicionário pessoal
            </button>

            <button
              type="button"
              onClick={() => {
                onAddAvoidWord(targetTerm);
                onClose();
              }}
              className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              <EyeOff className="h-3.5 w-3.5 text-rose-500" />
              Adicionar à lista de palavras a evitar
            </button>
          </div>
        </div>
      )}

      {/* Editorial Workspace Actions */}
      <div className="flex flex-col gap-0.5">
        <button
          type="button"
          onClick={() => {
            onAddNote(menu.selectedText || menu.sentenceContext || menu.word);
            onClose();
          }}
          className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-stone-100 dark:hover:bg-stone-800"
        >
          <MessageSquarePlus className="nf-accent-text h-3.5 w-3.5" />
          Criar anotação privada sobre este trecho
        </button>
        <button
          type="button"
          onClick={() => {
            onAddBookmark(menu.selectedText || menu.sentenceContext || menu.word, menu.from);
            onClose();
          }}
          className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-sky-500/15"
        >
          <Bookmark className="nf-muted-text h-3.5 w-3.5" />
          Marcar trecho (Bookmark)
        </button>
        <button
          type="button"
          onClick={() => {
            onSpeakSelection(menu.from, menu.selectedText || undefined);
            onClose();
          }}
          className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-sky-500/15"
        >
          <Volume2 className="nf-muted-text h-3.5 w-3.5" />
          Ler a partir daqui em voz alta
        </button>
      </div>
    </div>
  );
};

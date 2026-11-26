import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  BookOpenCheck,
  Check,
  Download,
  EyeOff,
  Loader2,
  PanelRightClose,
  Pencil,
  Plus,
  Repeat,
  ShieldAlert,
  Sparkles,
  SpellCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AnalysisResult,
  Chapter,
  NamedEntityCategory,
  NovelForgeSettings,
  RepetitionScope,
  SynonymLookupResult,
  WritingHabitRule,
} from '../../types/novelforge';
import { applyReplacementPreservingCase, lookupSynonymsAsync } from '../synonyms/synonymsPt';
import { AiSuggestionsTab } from './AiSuggestionsTab';
import { ManuscriptXRayTab } from './ManuscriptXRayTab';

export type AssistantTabId =
  | 'overview'
  | 'spelling'
  | 'grammar'
  | 'repetitions'
  | 'adverbs'
  | 'vices'
  | 'synonyms'
  | 'xray'
  | 'suggestions';

interface LiteraryAssistantPanelProps {
  width: number;
  fullWidth?: boolean;
  onResizeWidth: (w: number) => void;
  onCollapse: () => void;
  activeTab: AssistantTabId;
  onChangeTab: (t: AssistantTabId) => void;
  analysis: AnalysisResult | null;
  isAnalyzing: boolean;
  dictReady: boolean;
  chapters: Chapter[];
  activeChapterId: string;
  settings: NovelForgeSettings;
  habits: WritingHabitRule[];
  aiInitialExcerpt: string;
  onUpdateSettings: (partial: Partial<NovelForgeSettings>) => Promise<void>;
  onJumpToOffset: (from: number, to?: number) => void;
  onReplaceOffset: (from: number, to: number, replacement: string, expectedText?: string) => void;
  onAddToDictionary: (word: string) => Promise<void>;
  onRegisterProperName?: (term: string, category: NamedEntityCategory) => Promise<{ ok: boolean; error?: string }>;
  onIgnoreRule: (ruleKey: string, excerpt?: string) => Promise<void>;
  onIgnoreWord: (word: string) => Promise<void>;
  onCreateHabit: (habit: Omit<WritingHabitRule, 'id' | 'projectId' | 'enabled'>) => Promise<void>;
  onUpdateHabit: (habit: WritingHabitRule) => Promise<void>;
  onToggleHabit: (habit: WritingHabitRule) => Promise<void>;
  onDeleteHabit: (id: string) => Promise<void>;
  onImportHabits: (items: Array<Partial<WritingHabitRule>>) => Promise<void>;
  onGetSelection: () => { text: string; contextBefore: string; contextAfter: string };
  onApplyAiSuggestion: (newText: string) => void;
}

export const LiteraryAssistantPanel: React.FC<LiteraryAssistantPanelProps> = ({
  width,
  fullWidth = false,
  onResizeWidth,
  onCollapse,
  activeTab,
  onChangeTab,
  analysis,
  isAnalyzing,
  dictReady,
  chapters,
  activeChapterId,
  settings,
  habits,
  aiInitialExcerpt,
  onUpdateSettings,
  onJumpToOffset,
  onReplaceOffset,
  onAddToDictionary,
  onRegisterProperName,
  onIgnoreRule,
  onIgnoreWord,
  onCreateHabit,
  onUpdateHabit,
  onToggleHabit,
  onDeleteHabit,
  onImportHabits,
  onGetSelection,
  onApplyAiSuggestion,
}) => {
  const [newHabitTerm, setNewHabitTerm] = useState('');
  const [newHabitCat, setNewHabitCat] = useState<WritingHabitRule['category']>('Muleta Narrativa');
  const [newHabitSev, setNewHabitSev] = useState<WritingHabitRule['severity']>('medium');
  const [newHabitSug, setNewHabitSug] = useState('');
  const [newHabitRegex, setNewHabitRegex] = useState(false);
  const [editingHabit, setEditingHabit] = useState<WritingHabitRule | null>(null);

  const [synWord, setSynWord] = useState('olhou');
  const [synContext, setSynContext] = useState('');
  const [synResult, setSynResult] = useState<SynonymLookupResult | null>(null);
  const [synLoading, setSynLoading] = useState(false);
  const [synMessage, setSynMessage] = useState<string | null>(null);
  const [synPendingAlt, setSynPendingAlt] = useState<string | null>(null);
  const [synCopied, setSynCopied] = useState<string | null>(null);
  const [repFilter, setRepFilter] = useState<'all' | 'phrases' | 'words'>('all');
  const [expandedGroupIds, setExpandedGroupIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (activeTab !== 'synonyms') return;
    const clean = synWord.trim();
    if (!clean) {
      setSynResult(null);
      setSynMessage('Digite ou selecione qualquer palavra ou expressão em português.');
      setSynLoading(false);
      return;
    }
    let cancelled = false;
    setSynLoading(true);
    setSynMessage(null);
    setSynPendingAlt(null);
    const timer = window.setTimeout(() => {
      lookupSynonymsAsync(clean, synContext)
        .then((res) => {
          if (cancelled) return;
          setSynResult(res.result);
          setSynMessage(res.result ? null : res.message || `Nenhum sinônimo confiável encontrado para "${clean}".`);
        })
        .finally(() => {
          if (!cancelled) setSynLoading(false);
        });
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeTab, synWord, synContext]);

  const repCount = analysis?.repetitionGroups?.length ?? analysis?.repetitions.length;
  const tabs: Array<{ id: AssistantTabId; label: string; count?: number; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Resumo', icon: Activity },
    { id: 'spelling', label: 'Ortografia', count: analysis?.spellIssues.length, icon: SpellCheck },
    { id: 'grammar', label: 'Gramática', count: analysis?.grammarIssues.length, icon: BookOpenCheck },
    { id: 'repetitions', label: 'Repetições', count: repCount, icon: Repeat },
    { id: 'adverbs', label: 'Advérbios', count: analysis?.adverbs.filter((a) => !a.isEssentialNarrative).length, icon: Sparkles },
    { id: 'vices', label: 'Vícios', count: analysis?.vices.length, icon: ShieldAlert },
    { id: 'synonyms', label: 'Sinônimos', icon: BookOpen },
    { id: 'xray', label: 'Raio-X', icon: BarChart3 },
    { id: 'suggestions', label: 'Estilo & IA', icon: Sparkles },
  ];

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(540, Math.max(280, startW + (startX - ev.clientX)));
      onResizeWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleExportHabitsJson = () => {
    const blob = new Blob([JSON.stringify(habits, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vicios-de-escrita-novelforge.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportHabitsJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      if (Array.isArray(parsed)) await onImportHabits(parsed);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <aside
      style={fullWidth ? undefined : { width: `${width}px` }}
      className={
        fullWidth
          ? 'no-print nf-surface relative flex h-full w-full flex-col'
          : 'no-print nf-surface relative flex shrink-0 flex-col border-l nf-border'
      }
    >
      {!fullWidth && (
        <div
          onMouseDown={startResize}
          title="Arraste para redimensionar"
          className="absolute left-0 top-0 h-full w-1 cursor-col-resize hover:bg-sky-500/50"
        />
      )}

      <div className="flex items-center justify-between border-b nf-border px-3 py-2.5">
        <div>
          <div className="text-xs font-semibold text-[var(--nf-text)]">Assistente Literário</div>
          <div className="nf-muted-text text-[10px]">
            {dictReady ? 'Dicionário pt-BR ativo' : 'Carregando pt-BR...'}
            {isAnalyzing ? ' · Analisando' : analysis ? ` · ${analysis.durationMs}ms` : ''}
          </div>
        </div>
        <button
          type="button"
          title="Recolher painel"
          onClick={onCollapse}
          className="nf-muted-text rounded p-1 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
        >
          <PanelRightClose className="h-4 w-4" />
        </button>
      </div>

      <div className="nf-surface-alt grid grid-cols-3 gap-1 border-b nf-border p-1.5">
        {tabs.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (t.id === 'synonyms') {
                  const sel = onGetSelection();
                  const selectedExpr = sel.text.trim().replace(/\s+/g, ' ');
                  if (selectedExpr && selectedExpr.length >= 2 && selectedExpr.length <= 80) {
                    setSynWord(selectedExpr);
                    setSynContext(`${sel.contextBefore} ${sel.text} ${sel.contextAfter}`);
                  }
                }
                onChangeTab(t.id);
              }}
              className={`flex items-center justify-between rounded px-2 py-1 text-[10px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'nf-elevated nf-accent-text shadow-sm'
                  : 'nf-muted-text hover:opacity-90'
              }`}
            >
              <span className="truncate">{t.label}</span>
              {typeof t.count === 'number' && t.count > 0 && (
                <span className="ml-1 font-mono-tabular text-[9px] text-stone-500">{t.count}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-3 text-xs">
        {!analysis ? (
          <p className="text-stone-500">Aguardando análise inicial do capítulo...</p>
        ) : (
          <>
            {activeTab === 'overview' && (
              <div className="space-y-4">
                <div className="space-y-2 border-b border-stone-200 pb-3 dark:border-stone-800">
                  <div className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                    Diagnóstico Instantâneo
                  </div>
                  {(
                    [
                      { tab: 'spelling' as const, label: 'Erros ortográficos', val: analysis.spellIssues.length, colorVar: 'var(--nf-cat-spell)' },
                      { tab: 'grammar' as const, label: 'Alertas gramaticais', val: analysis.grammarIssues.length, colorVar: 'var(--nf-cat-grammar)' },
                      { tab: 'repetitions' as const, label: 'Repetições próximas/página', val: analysis.repetitions.length, colorVar: 'var(--nf-cat-repetition)' },
                      {
                        tab: 'adverbs' as const,
                        label: 'Advérbios sinalizados',
                        val: analysis.adverbs.filter((a) => !a.isEssentialNarrative).length,
                        colorVar: 'var(--nf-cat-adverb)',
                      },
                      { tab: 'vices' as const, label: 'Vícios de escrita', val: analysis.vices.length, colorVar: 'var(--nf-cat-vice)' },
                    ]
                  ).map((row) => (
                    <button
                      key={row.tab}
                      type="button"
                      onClick={() => onChangeTab(row.tab)}
                      className="flex w-full items-center justify-between rounded px-2 py-1.5 hover:bg-stone-50 dark:hover:bg-stone-800/50"
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: row.colorVar }}
                        />
                        {row.label}
                      </span>
                      <span
                        className="font-mono-tabular font-semibold"
                        style={{ color: row.colorVar }}
                      >
                        {row.val}
                      </span>
                    </button>
                  ))}
                </div>

                <div>
                  <div className="mb-2 text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                    Camadas Visuais no Texto
                  </div>
                  {(
                    [
                      { key: 'spellcheck', label: 'Sublinhado ortográfico' },
                      { key: 'grammar', label: 'Sublinhado gramatical' },
                      { key: 'repetitions', label: 'Destaque de repetições' },
                      { key: 'adverbs', label: 'Destaque de advérbios' },
                      { key: 'vices', label: 'Destaque de vícios' },
                      { key: 'styleRecommendations', label: 'Recomendações de estilo' },
                    ] as const
                  ).map((tog) => (
                    <label key={tog.key} className="flex items-center justify-between py-1">
                      <span className="text-stone-700 dark:text-stone-300">{tog.label}</span>
                      <input
                        type="checkbox"
                        checked={settings.analysisToggles[tog.key]}
                        onChange={(e) =>
                          onUpdateSettings({
                            analysisToggles: {
                              ...settings.analysisToggles,
                              [tog.key]: e.target.checked,
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                </div>

                <div className="nf-border border-t pt-3">
                  <div className="mb-1 text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                    Diálogos (Travessão —)
                  </div>
                  <p className="nf-muted-text mb-2 text-[10px]">
                    Parágrafos iniciados com travessão são reconhecidos automaticamente como falas de diálogo.
                  </p>
                  <label className="flex items-center justify-between py-1">
                    <span className="text-stone-700 dark:text-stone-300">Ignorar repetições em diálogos</span>
                    <input
                      type="checkbox"
                      checked={Boolean(settings.ignoreRepetitionsInDialogue)}
                      onChange={(e) =>
                        onUpdateSettings({ ignoreRepetitionsInDialogue: e.target.checked })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between py-1">
                    <span className="text-stone-700 dark:text-stone-300">Ignorar advérbios em diálogos</span>
                    <input
                      type="checkbox"
                      checked={Boolean(settings.ignoreAdverbsInDialogue)}
                      onChange={(e) =>
                        onUpdateSettings({ ignoreAdverbsInDialogue: e.target.checked })
                      }
                    />
                  </label>
                </div>
              </div>
            )}

            {activeTab === 'spelling' && (
              <div className="space-y-2.5">
                {analysis.spellIssues.length === 0 ? (
                  <p className="text-stone-500">Nenhum erro ortográfico detectado neste capítulo.</p>
                ) : (
                  analysis.spellIssues.map((sp) => (
                    <div key={sp.id} className="rounded-lg border border-stone-200 p-2.5 dark:border-stone-800">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => onJumpToOffset(sp.from, sp.to)}
                          className="font-semibold hover:underline"
                          style={{ color: 'var(--nf-cat-spell)' }}
                        >
                          {sp.word}
                        </button>
                        <span className="font-mono-tabular text-[10px] text-stone-400">Pág. {sp.page}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-stone-500">"...{sp.context}..."</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {sp.suggestions.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => onReplaceOffset(sp.from, sp.to, sug, sp.word)}
                            className="rounded bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-800 hover:bg-red-100 dark:bg-red-950/60 dark:text-red-200"
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] text-stone-500">
                        <button type="button" onClick={() => onAddToDictionary(sp.word)} className="hover:text-sky-400">
                          + Dicionário pessoal
                        </button>
                        {onRegisterProperName && (
                          <button
                            type="button"
                            onClick={() => onRegisterProperName(sp.word, 'Personagem')}
                            className="hover:text-emerald-400"
                          >
                            + Nome próprio
                          </button>
                        )}
                        <button type="button" onClick={() => onIgnoreWord(sp.word)} className="hover:text-stone-900 dark:hover:text-stone-200">
                          Ignorar todas
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'grammar' && (
              <div className="space-y-2.5">
                {analysis.grammarIssues.length === 0 ? (
                  <p className="text-stone-500">Nenhuma inconsistência gramatical detectada.</p>
                ) : (
                  analysis.grammarIssues.map((gr) => (
                    <div key={gr.id} className="rounded-lg border border-stone-200 p-2.5 dark:border-stone-800">
                      <div
                        className="flex items-center justify-between text-[10px] font-semibold"
                        style={{ color: 'var(--nf-cat-grammar)' }}
                      >
                        <span>{gr.category}</span>
                        <span className="font-mono-tabular text-stone-400">Pág. {gr.page}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJumpToOffset(gr.from, gr.to)}
                        className="mt-1 block text-left font-medium text-stone-900 hover:underline dark:text-stone-100"
                      >
                        "{gr.excerpt}"
                      </button>
                      <p className="mt-1 text-[11px] text-stone-500">{gr.explanation}</p>
                      <div className="mt-2 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => onReplaceOffset(gr.from, gr.to, gr.suggestion, gr.excerpt)}
                          className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
                        >
                          <Check className="h-3 w-3" />
                          Aplicar: "{gr.suggestion}"
                        </button>
                        <button
                          type="button"
                          onClick={() => onIgnoreRule(`${gr.ruleId}:${gr.excerpt.toLowerCase()}`, gr.excerpt)}
                          className="text-[10px] text-stone-400 hover:text-stone-700"
                        >
                          Ignorar
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'repetitions' && (() => {
              const groups = analysis.repetitionGroups ?? [];
              const phraseGroupsCount = groups.filter((g) => g.isPhrase).length;
              const wordGroupsCount = groups.filter((g) => !g.isPhrase).length;
              const visibleGroups = groups.filter((g) =>
                repFilter === 'phrases' ? g.isPhrase : repFilter === 'words' ? !g.isPhrase : true
              );
              const currentScope: RepetitionScope = settings.repetitionScope ?? 'page';

              return (
                <div className="space-y-3">
                  {/* Scope & Type Filter Controls */}
                  <div className="nf-surface-alt nf-border space-y-2 rounded-lg border p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="nf-muted-text text-[10px] font-semibold uppercase tracking-wide">
                        Escopo de detecção
                      </span>
                      <select
                        aria-label="Escopo de repetições"
                        value={currentScope}
                        onChange={(e) =>
                          onUpdateSettings({
                            repetitionScope: e.target.value as RepetitionScope,
                            repetitionScopeCustomized: true,
                          }).catch(() => {})
                        }
                        className="nf-input rounded px-1.5 py-0.5 text-[11px]"
                      >
                        <option value="paragraph">Mesmo parágrafo</option>
                        <option value="nearbyParagraphs">Parágrafos próximos</option>
                        <option value="page">Mesma página</option>
                        <option value="wordWindow">Janela de palavras</option>
                        <option value="chapter">Mesmo capítulo</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'all' as const, label: `Todas (${groups.length})` },
                          { id: 'phrases' as const, label: `Expressões (${phraseGroupsCount})` },
                          { id: 'words' as const, label: `Palavras (${wordGroupsCount})` },
                        ]
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setRepFilter(f.id)}
                          className={`rounded px-1.5 py-1 text-[10px] font-medium transition-colors ${
                            repFilter === f.id
                              ? 'bg-[#477DAA] text-[#E8EDF3]'
                              : 'nf-surface nf-muted-text hover:text-[var(--nf-text)]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {visibleGroups.length === 0 ? (
                    <p className="nf-muted-text">
                      Nenhuma expressão ou palavra repetida dentro do escopo configurado.
                    </p>
                  ) : (
                    visibleGroups.map((grp) => {
                      const expanded = expandedGroupIds[grp.id] ?? grp.isPhrase;
                      return (
                        <div
                          key={grp.id}
                          className="nf-surface-alt nf-border rounded-lg border p-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedGroupIds((prev) => ({
                                  ...prev,
                                  [grp.id]: !expanded,
                                }))
                              }
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-[var(--nf-text)]">
                                  "{grp.expression}"
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[9px] font-medium ${
                                    grp.isPhrase
                                      ? 'bg-[#477DAA]/25 text-[#78B5C8]'
                                      : 'nf-elevated nf-muted-text'
                                  }`}
                                >
                                  {grp.isPhrase ? `${grp.ngramSize} palavras` : 'Palavra'}
                                </span>
                              </div>
                              <div className="nf-muted-text mt-1 font-mono-tabular text-[10px]">
                                {grp.count}x · Pág. {grp.pages.join(', ')} · Dist. mín. {grp.minWordDistance} pal.
                              </div>
                            </button>
                            <button
                              type="button"
                              title="Ignorar todo este grupo de repetição"
                              onClick={() => onIgnoreRule(`rep-group:${grp.normalized}`, grp.expression)}
                              className="nf-muted-text shrink-0 rounded p-1 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
                            >
                              <EyeOff className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {expanded && (
                            <div className="nf-border mt-2.5 space-y-2 border-t pt-2">
                              {grp.occurrences.map((occ, idx) => (
                                <div
                                  key={occ.id}
                                  className="nf-surface nf-border rounded border p-2"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[10px]">
                                    <button
                                      type="button"
                                      onClick={() => onJumpToOffset(occ.from, occ.to)}
                                      className="font-medium hover:underline"
                                      style={{ color: 'var(--nf-cat-repetition)' }}
                                    >
                                      Ocorrência {idx + 1} · Pág. {occ.page} · §{occ.paragraphIndex + 1}
                                      {occ.wordDistanceFromPrev !== null
                                        ? ` (+${occ.wordDistanceFromPrev} pal.)`
                                        : ''}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onIgnoreRule(`rep-occ:${grp.normalized}:${occ.from}`, grp.expression)
                                      }
                                      className="nf-muted-text hover:text-[var(--nf-text)]"
                                    >
                                      Ignorar esta
                                    </button>
                                  </div>
                                  <p className="nf-muted-text mt-1 text-[11px] leading-snug">
                                    {occ.context}
                                  </p>
                                  {grp.suggestions.length > 0 && (
                                    <div className="mt-1.5 flex flex-wrap gap-1">
                                      {grp.suggestions.map((sug) => (
                                        <button
                                          key={sug}
                                          type="button"
                                          title="Clique para aplicar esta sugestão nesta ocorrência"
                                          onClick={() => onReplaceOffset(occ.from, occ.to, sug, grp.expression)}
                                          className="nf-border nf-elevated rounded border px-2 py-0.5 text-[10px] hover:border-[#5D91BC]"
                                        >
                                          {sug}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })()}

            {activeTab === 'adverbs' && (
              <div className="space-y-2.5">
                {analysis.adverbs.length === 0 ? (
                  <p className="text-stone-500">Nenhum advérbio suspeito encontrado.</p>
                ) : (
                  analysis.adverbs.map((adv) => (
                    <div key={adv.id} className="rounded-lg border border-stone-200 p-2.5 dark:border-stone-800">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => onJumpToOffset(adv.from, adv.to)}
                          className="font-semibold hover:underline"
                          style={{ color: 'var(--nf-cat-adverb)' }}
                        >
                          {adv.word}
                        </button>
                        <span className="text-[10px] text-stone-500">
                          {adv.isEssentialNarrative ? 'Uso essencial' : 'Avaliar remoção'} · Pág. {adv.page}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-stone-500">{adv.reason}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {!adv.isEssentialNarrative && (
                          <button
                            type="button"
                            onClick={() => onReplaceOffset(adv.from, adv.to, '', adv.word)}
                            className="rounded bg-purple-50 px-2 py-0.5 text-[11px] font-medium text-purple-800 hover:bg-purple-100 dark:bg-purple-950/60 dark:text-purple-200"
                          >
                            Remover advérbio
                          </button>
                        )}
                        {adv.alternatives.slice(0, 3).map((alt) => (
                          <button
                            key={alt}
                            type="button"
                            onClick={() => onReplaceOffset(adv.from, adv.to, alt, adv.word)}
                            className="rounded border border-stone-200 px-2 py-0.5 text-[11px] dark:border-stone-700"
                          >
                            {alt}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => onIgnoreRule(`adverb-word:${adv.word.toLowerCase()}`, adv.word)}
                          className="text-[10px] text-stone-400 hover:text-stone-700"
                        >
                          Manter sempre
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'vices' && (
              <div className="space-y-4">
                <div>
                  <div className="mb-2 font-semibold">Ocorrências no Capítulo ({analysis.vices.length})</div>
                  {analysis.vices.length === 0 ? (
                    <p className="text-stone-500">Nenhum vício da sua lista detectado aqui.</p>
                  ) : (
                    <div className="space-y-2">
                      {analysis.vices.map((v) => (
                        <div key={v.id} className="rounded-lg border border-stone-200 p-2 dark:border-stone-800">
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => onJumpToOffset(v.from, v.to)}
                              className="font-semibold hover:underline"
                              style={{ color: 'var(--nf-cat-vice)' }}
                            >
                              "{v.term}"
                            </button>
                            <span className="text-[10px] text-stone-500">{v.category} · Pág. {v.page}</span>
                          </div>
                          {v.suggestion && <p className="mt-1 text-[11px] text-stone-600 dark:text-stone-400">{v.suggestion}</p>}
                          <div className="mt-1.5 flex items-center gap-3 text-[10px] text-stone-400">
                            <button
                              type="button"
                              onClick={() => onIgnoreRule(`vice-occ:${v.habitId}:${v.from}`, v.term)}
                              className="hover:text-stone-700 dark:hover:text-stone-200"
                            >
                              Ignorar esta ocorrência
                            </button>
                            <button
                              type="button"
                              onClick={() => onIgnoreRule(`vice-word:${v.term.toLowerCase()}`, v.term)}
                              className="inline-flex items-center gap-1 hover:text-stone-700 dark:hover:text-stone-200"
                            >
                              <EyeOff className="h-3 w-3" />
                              Ignorar termo
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border-t border-stone-200 pt-3 dark:border-stone-800">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-semibold">Lista Personalizada ({habits.length})</span>
                    <div className="flex items-center gap-2">
                      <button type="button" title="Exportar lista JSON" onClick={handleExportHabitsJson} className="text-stone-500 hover:text-stone-900">
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <label title="Importar lista JSON" className="cursor-pointer text-stone-500 hover:text-stone-900">
                        <Upload className="h-3.5 w-3.5" />
                        <input type="file" accept=".json" className="hidden" onChange={handleImportHabitsJson} />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1.5 rounded-lg border border-stone-200 p-2 dark:border-stone-800">
                    <input
                      placeholder="Termo ou expressão (ex: por assim dizer)"
                      value={newHabitTerm}
                      onChange={(e) => setNewHabitTerm(e.target.value)}
                      className="w-full rounded border border-stone-300 px-2 py-1 text-[11px] dark:border-stone-700 dark:bg-stone-900"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={newHabitCat}
                        onChange={(e) => setNewHabitCat(e.target.value as WritingHabitRule['category'])}
                        className="rounded border border-stone-300 px-1.5 py-1 text-[11px] dark:border-stone-700 dark:bg-stone-900"
                      >
                        {(['Clichê', 'Muleta Narrativa', 'Excesso', 'Frase Genérica', 'Termo Proibido', 'Personalizado'] as const).map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <select
                        value={newHabitSev}
                        onChange={(e) => setNewHabitSev(e.target.value as WritingHabitRule['severity'])}
                        className="rounded border border-stone-300 px-1.5 py-1 text-[11px] dark:border-stone-700 dark:bg-stone-900"
                      >
                        <option value="low">Gravidade baixa</option>
                        <option value="medium">Gravidade média</option>
                        <option value="high">Gravidade alta</option>
                      </select>
                    </div>
                    <input
                      placeholder="Sugestão ou motivo"
                      value={newHabitSug}
                      onChange={(e) => setNewHabitSug(e.target.value)}
                      className="w-full rounded border border-stone-300 px-2 py-1 text-[11px] dark:border-stone-700 dark:bg-stone-900"
                    />
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1 text-[11px] text-stone-500">
                        <input type="checkbox" checked={newHabitRegex} onChange={(e) => setNewHabitRegex(e.target.checked)} />
                        Usar Regex
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!newHabitTerm.trim()) return;
                          await onCreateHabit({
                            term: newHabitTerm.trim(),
                            category: newHabitCat,
                            severity: newHabitSev,
                            suggestion: newHabitSug.trim(),
                            isRegex: newHabitRegex,
                          });
                          setNewHabitTerm('');
                          setNewHabitSug('');
                        }}
                        className="nf-btn-primary inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium"
                      >
                        <Plus className="h-3 w-3" />
                        Adicionar
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto">
                    {habits.map((h) =>
                      editingHabit?.id === h.id ? (
                        <div key={h.id} className="space-y-1.5 rounded border border-sky-400/50 bg-sky-500/10 p-2 dark:border-sky-500/40 dark:bg-sky-950/25">
                          <input
                            value={editingHabit.term}
                            onChange={(e) => setEditingHabit({ ...editingHabit, term: e.target.value })}
                            className="w-full rounded border border-stone-300 px-2 py-1 text-[11px] dark:border-stone-700 dark:bg-stone-900"
                          />
                          <div className="grid grid-cols-2 gap-1">
                            <select
                              value={editingHabit.category}
                              onChange={(e) => setEditingHabit({ ...editingHabit, category: e.target.value as WritingHabitRule['category'] })}
                              className="rounded border border-stone-300 px-1 py-0.5 text-[11px] dark:border-stone-700 dark:bg-stone-900"
                            >
                              {(['Clichê', 'Muleta Narrativa', 'Excesso', 'Frase Genérica', 'Termo Proibido', 'Personalizado'] as const).map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                            <select
                              value={editingHabit.severity}
                              onChange={(e) => setEditingHabit({ ...editingHabit, severity: e.target.value as WritingHabitRule['severity'] })}
                              className="rounded border border-stone-300 px-1 py-0.5 text-[11px] dark:border-stone-700 dark:bg-stone-900"
                            >
                              <option value="low">Baixa</option>
                              <option value="medium">Média</option>
                              <option value="high">Alta</option>
                            </select>
                          </div>
                          <input
                            placeholder="Sugestão ou motivo"
                            value={editingHabit.suggestion}
                            onChange={(e) => setEditingHabit({ ...editingHabit, suggestion: e.target.value })}
                            className="w-full rounded border border-stone-300 px-2 py-1 text-[11px] dark:border-stone-700 dark:bg-stone-900"
                          />
                          <div className="flex items-center justify-between">
                            <label className="flex items-center gap-1 text-[10px]">
                              <input
                                type="checkbox"
                                checked={editingHabit.isRegex}
                                onChange={(e) => setEditingHabit({ ...editingHabit, isRegex: e.target.checked })}
                              />
                              Regex
                            </label>
                            <div className="flex gap-1.5">
                              <button type="button" onClick={() => setEditingHabit(null)} className="px-2 py-0.5 text-[10px] text-stone-500">
                                Cancelar
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!editingHabit.term.trim()) return;
                                  await onUpdateHabit({ ...editingHabit, term: editingHabit.term.trim() });
                                  setEditingHabit(null);
                                }}
                                className="nf-btn-primary rounded px-2 py-0.5 text-[10px] font-medium"
                              >
                                Salvar
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div key={h.id} className="flex items-center justify-between gap-2 rounded border border-stone-100 px-2 py-1 dark:border-stone-800">
                          <label className="flex items-center gap-1.5 truncate">
                            <input type="checkbox" checked={h.enabled} onChange={() => onToggleHabit(h)} />
                            <span className={h.enabled ? '' : 'line-through text-stone-400'}>{h.term}</span>
                          </label>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              title="Editar regra"
                              onClick={() => setEditingHabit(h)}
                              className="text-stone-400 hover:text-sky-400"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button type="button" title="Excluir regra" onClick={() => onDeleteHabit(h.id)} className="text-stone-400 hover:text-red-600">
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'synonyms' && (() => {
              const selectionText = onGetSelection().text.trim();
              const confirmApplyOrCopy = (alt: string) => {
                if (selectionText) {
                  const formatted = applyReplacementPreservingCase(selectionText, alt);
                  onApplyAiSuggestion(formatted);
                  setSynPendingAlt(null);
                  setSynCopied(`Substituído por "${formatted}"`);
                } else {
                  navigator.clipboard?.writeText(alt).catch(() => {});
                  setSynPendingAlt(null);
                  setSynCopied(`Copiado: "${alt}"`);
                }
                window.setTimeout(() => setSynCopied(null), 2000);
              };
              return (
                <div className="space-y-3">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-semibold">Dicionário Literário de Sinônimos</span>
                      <button
                        type="button"
                        onClick={() => {
                          const sel = onGetSelection();
                          const expr = sel.text.trim().replace(/\s+/g, ' ');
                          if (expr && expr.length <= 80) {
                            setSynWord(expr);
                            setSynContext(`${sel.contextBefore} ${sel.text} ${sel.contextAfter}`);
                          }
                        }}
                        className="nf-accent-text text-[10px] hover:underline"
                      >
                        Capturar seleção
                      </button>
                    </div>
                    <input
                      type="search"
                      value={synWord}
                      onChange={(e) => setSynWord(e.target.value)}
                      placeholder="Digite qualquer palavra ou expressão (ex: olhou, por um momento, melancolia)..."
                      className="w-full rounded border border-stone-300 px-2.5 py-1.5 text-xs dark:border-stone-700 dark:bg-stone-900"
                    />
                  </div>

                  {synCopied && (
                    <div className="rounded bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      {synCopied}
                    </div>
                  )}

                  {synLoading ? (
                    <div className="flex items-center gap-2 rounded-lg border border-stone-200 p-3 text-stone-500 dark:border-stone-800">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                      Consultando sinônimos contextuais para "{synWord.trim()}"...
                    </div>
                  ) : !synResult ? (
                    <p className="text-stone-500">
                      {synMessage || `Nenhum sinônimo confiável encontrado para "${synWord.trim()}".`}
                    </p>
                  ) : (
                    <div className="space-y-3 rounded-lg border border-stone-200 p-3 dark:border-stone-800">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">{synResult.word}</span>
                          <span className="nf-accent-text text-[10px] font-medium">
                            {synResult.grammarClass}
                          </span>
                        </div>
                        {synResult.definition && (
                          <p className="mt-1 text-[11px] text-stone-600 dark:text-stone-400">{synResult.definition}</p>
                        )}
                      </div>

                      {synPendingAlt && (
                        <div className="nf-surface-alt nf-border flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5">
                          <span className="truncate text-[11px]">
                            {selectionText
                              ? `Substituir "${selectionText}" por "${applyReplacementPreservingCase(selectionText, synPendingAlt)}"?`
                              : `Copiar "${synPendingAlt}"?`}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSynPendingAlt(null)}
                              className="nf-muted-text rounded px-1.5 py-0.5 text-[10px]"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => confirmApplyOrCopy(synPendingAlt)}
                              className="nf-btn-primary inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold"
                            >
                              <Check className="h-3 w-3" />
                              Confirmar
                            </button>
                          </div>
                        </div>
                      )}

                      {(
                        [
                          { title: 'Contextuais', items: synResult.contextual },
                          { title: 'Narrativos / Literários', items: synResult.narrative },
                          { title: 'Formais / Cultos', items: synResult.formal },
                          { title: 'Simples / Diretos', items: synResult.simple },
                          { title: 'Antônimos', items: synResult.antonyms },
                        ] as const
                      )
                        .filter((g) => g.items.length > 0)
                        .map((grp) => (
                          <div key={grp.title}>
                            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                              {grp.title}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {grp.items.map((item) => {
                                const isPicked = synPendingAlt === item;
                                return (
                                  <button
                                    key={item}
                                    type="button"
                                    title={selectionText ? 'Clique para pré-visualizar substituição' : 'Clique para copiar'}
                                    onClick={() => {
                                      if (selectionText) {
                                        setSynPendingAlt(isPicked ? null : item);
                                      } else {
                                        confirmApplyOrCopy(item);
                                      }
                                    }}
                                    className={`rounded border px-2 py-0.5 text-[11px] ${
                                      isPicked
                                        ? 'border-sky-400 bg-sky-500/25 font-semibold text-sky-100'
                                        : 'nf-border hover:border-sky-400 hover:bg-sky-500/10'
                                    }`}
                                  >
                                    {item}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {activeTab === 'xray' && (
              <ManuscriptXRayTab
                analysis={analysis}
                chapters={chapters}
                activeChapterId={activeChapterId}
                settings={settings}
                onUpdateSettings={onUpdateSettings}
                onJumpToOffset={(off) => onJumpToOffset(off)}
              />
            )}

            {activeTab === 'suggestions' && (
              <AiSuggestionsTab
                recommendations={analysis.literaryRecommendations}
                settings={settings}
                initialExcerpt={aiInitialExcerpt}
                onUpdateConsent={(granted) => onUpdateSettings({ aiConsentGranted: granted })}
                onGetSelection={onGetSelection}
                onApplySuggestion={onApplyAiSuggestion}
                onJumpToOffset={onJumpToOffset}
              />
            )}
          </>
        )}
      </div>
    </aside>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Replace, Search, X } from 'lucide-react';
import type { Chapter } from '../../types/novelforge';

interface FindReplaceMatch {
  chapterId: string;
  chapterTitle: string;
  fromOffset: number;
  toOffset: number;
}

interface FindReplaceModalProps {
  chapters: Chapter[];
  activeChapterId: string;
  query: string;
  onChangeQuery: (q: string) => void;
  onJumpToMatch: (chapterId: string, fromOffset: number, toOffset: number) => void;
  onReplaceInChapter: (chapterId: string, find: string, replaceWith: string, caseSensitive: boolean) => Promise<number>;
  onClose: () => void;
}

export const FindReplaceModal: React.FC<FindReplaceModalProps> = ({
  chapters,
  activeChapterId,
  query,
  onChangeQuery,
  onJumpToMatch,
  onReplaceInChapter,
  onClose,
}) => {
  const [replaceText, setReplaceText] = useState('');
  const [showReplace, setShowReplace] = useState(false);
  const [scope, setScope] = useState<'chapter' | 'book'>('chapter');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState<number>(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const queryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    queryInputRef.current?.focus();
    queryInputRef.current?.select();
  }, []);

  const matches = useMemo<FindReplaceMatch[]>(() => {
    const q = query.trim();
    if (!q) return [];
    const targets = scope === 'chapter' ? chapters.filter((c) => c.id === activeChapterId) : chapters;
    const flags = caseSensitive ? 'g' : 'gi';
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
    const results: FindReplaceMatch[] = [];
    for (const ch of targets) {
      const content = ch.contentText || '';
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(content)) !== null) {
        results.push({
          chapterId: ch.id,
          chapterTitle: ch.title,
          fromOffset: m.index,
          toOffset: m.index + m[0].length,
        });
        if (m[0].length === 0) break;
      }
    }
    return results;
  }, [query, scope, caseSensitive, chapters, activeChapterId]);

  const matchCount = matches.length;

  useEffect(() => {
    setActiveMatchIdx(0);
    setStatusMsg(null);
  }, [query, scope, caseSensitive]);

  const jumpToIndex = (index: number) => {
    if (matches.length === 0) return;
    const normalized = ((index % matches.length) + matches.length) % matches.length;
    setActiveMatchIdx(normalized);
    const m = matches[normalized];
    onJumpToMatch(m.chapterId, m.fromOffset, m.toOffset);
  };

  const handleNext = () => {
    if (matches.length === 0) return;
    jumpToIndex(activeMatchIdx + 1);
  };

  const handlePrev = () => {
    if (matches.length === 0) return;
    jumpToIndex(activeMatchIdx - 1);
  };

  const handleReplaceAll = async () => {
    const q = query.trim();
    if (!q) return;
    const targets = scope === 'chapter' ? chapters.filter((c) => c.id === activeChapterId) : chapters;
    let total = 0;
    for (const ch of targets) {
      total += await onReplaceInChapter(ch.id, q, replaceText, caseSensitive);
    }
    setStatusMsg(`${total} ocorrência(s) substituída(s) com sucesso.`);
  };

  const currentMatch = matches[activeMatchIdx] ?? null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex justify-end px-4 sm:px-6">
      <div className="nf-modal-glass pointer-events-auto w-full max-w-md rounded-xl p-4 shadow-2xl">
        <div className="nf-border flex items-center justify-between border-b pb-2.5">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Search className="nf-accent-text h-4 w-4" />
            {showReplace ? 'Localizar e Substituir' : 'Localizar no Texto'}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowReplace((v) => !v)}
              className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                showReplace
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'nf-border border nf-muted-text hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
              title="Mostrar/ocultar substituição"
            >
              Substituir
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 space-y-2.5 text-xs">
          <div>
            <label className="mb-1 block font-medium text-stone-700 dark:text-stone-300">Localizar</label>
            <div className="flex items-center gap-1.5">
              <input
                ref={queryInputRef}
                type="text"
                autoFocus
                value={query}
                onChange={(e) => onChangeQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    onClose();
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (e.shiftKey) handlePrev();
                    else if (matchCount > 0) handleNext();
                  }
                }}
                placeholder="Palavra ou expressão..."
                className="nf-input flex-1 rounded px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={matchCount === 0}
                onClick={handlePrev}
                title="Ocorrência anterior (Shift+Enter)"
                aria-label="Anterior"
                className="nf-border rounded border p-1.5 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={matchCount === 0}
                onClick={handleNext}
                title="Próxima ocorrência (Enter)"
                aria-label="Próximo"
                className="nf-border rounded border p-1.5 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {showReplace && (
            <div>
              <label className="mb-1 block font-medium text-stone-700 dark:text-stone-300">Substituir por</label>
              <input
                type="text"
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                placeholder="Novo texto..."
                className="nf-input w-full rounded px-3 py-1.5 text-xs"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setScope('chapter')}
                className={`rounded px-2.5 py-1 font-medium ${
                  scope === 'chapter'
                    ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                    : 'border border-stone-200 text-stone-600 dark:border-stone-700 dark:text-stone-300'
                }`}
              >
                Capítulo atual
              </button>
              <button
                type="button"
                onClick={() => setScope('book')}
                className={`rounded px-2.5 py-1 font-medium ${
                  scope === 'book'
                    ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                    : 'border border-stone-200 text-stone-600 dark:border-stone-700 dark:text-stone-300'
                }`}
              >
                Livro inteiro
              </button>
            </div>

            <label className="flex items-center gap-1.5 text-stone-600 dark:text-stone-300">
              <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
              Diferenciar maiúsculas
            </label>
          </div>

          <div className="flex items-center justify-between pt-1 text-[11px] nf-muted-text">
            <span className="font-mono-tabular">
              {matchCount > 0
                ? `${Math.min(activeMatchIdx + 1, matchCount)} de ${matchCount} ocorrência(s)`
                : query.trim()
                ? 'Nenhuma ocorrência encontrada'
                : 'Digite para localizar'}
              {currentMatch && scope === 'book' ? ` · ${currentMatch.chapterTitle}` : ''}
            </span>
            {statusMsg && <span className="text-emerald-500">{statusMsg}</span>}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={matchCount === 0}
                onClick={handlePrev}
                className="nf-border rounded border px-2.5 py-1 font-medium hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={matchCount === 0}
                onClick={handleNext}
                className="nf-border rounded border px-2.5 py-1 font-medium hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800"
              >
                Próximo
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded border border-stone-200 px-3 py-1 font-medium text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300"
              >
                Fechar
              </button>
              {showReplace && (
                <button
                  type="button"
                  disabled={!query.trim() || matchCount === 0}
                  onClick={handleReplaceAll}
                  className="nf-btn-primary inline-flex items-center gap-1.5 rounded px-3 py-1 font-semibold disabled:opacity-40"
                >
                  <Replace className="h-3.5 w-3.5" />
                  Substituir tudo
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

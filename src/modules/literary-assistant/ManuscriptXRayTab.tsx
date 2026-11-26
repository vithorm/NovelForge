import React, { useMemo, useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import type { AnalysisResult, Chapter, NovelForgeSettings, WordGrammarClass } from '../../types/novelforge';

interface ManuscriptXRayTabProps {
  analysis: AnalysisResult;
  chapters: Chapter[];
  activeChapterId: string;
  settings: NovelForgeSettings;
  onUpdateSettings: (partial: Partial<NovelForgeSettings>) => Promise<void>;
  onJumpToOffset: (offset: number) => void;
}

export const ManuscriptXRayTab: React.FC<ManuscriptXRayTabProps> = ({
  analysis,
  chapters,
  settings,
  onUpdateSettings,
  onJumpToOffset,
}) => {
  const [classFilter, setClassFilter] = useState<'Todas' | WordGrammarClass>('Todas');
  const [searchWord, setSearchWord] = useState('');
  const [sortAsc, setSortAsc] = useState(false);

  const { stats } = analysis;
  const includeFunctional = !settings.ignoreFunctionalWordsInRepetition;

  const grammarSummary = useMemo(() => {
    const counts: Record<WordGrammarClass, { unique: number; total: number }> = {
      Substantivo: { unique: 0, total: 0 },
      Verbo: { unique: 0, total: 0 },
      Adjetivo: { unique: 0, total: 0 },
      Advérbio: { unique: 0, total: 0 },
      Conjunção: { unique: 0, total: 0 },
      Funcional: { unique: 0, total: 0 },
    };
    for (const w of stats.topRepeatedWords) {
      if (!counts[w.category]) continue;
      counts[w.category].unique += 1;
      counts[w.category].total += w.count;
    }
    return counts;
  }, [stats.topRepeatedWords]);

  const filteredWords = useMemo(() => {
    const q = searchWord.trim().toLowerCase();
    const list = stats.topRepeatedWords.filter((w) => {
      if (classFilter !== 'Todas' && w.category !== classFilter) return false;
      if (q && !w.word.includes(q)) return false;
      return true;
    });
    return sortAsc ? [...list].reverse() : list;
  }, [stats.topRepeatedWords, classFilter, searchWord, sortAsc]);

  const maxPageWords = Math.max(1, ...stats.wordsPerPageDistribution.map((p) => p.words));
  const maxChapterWords = Math.max(1, ...chapters.map((c) => c.wordCount));

  return (
    <div className="space-y-5 text-xs">
      <div>
        <h4 className="mb-2 font-semibold text-stone-900 dark:text-stone-100">Métricas Gerais do Capítulo</h4>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-y border-stone-200 py-3 dark:border-stone-800">
          <div>
            <div className="text-[10px] text-stone-500">Palavras</div>
            <div className="font-mono-tabular text-sm font-semibold">{stats.totalWords.toLocaleString('pt-BR')}</div>
          </div>
          <div>
            <div className="text-[10px] text-stone-500">Caracteres (c/ espaços)</div>
            <div className="font-mono-tabular text-sm font-semibold">{stats.totalCharsWithSpaces.toLocaleString('pt-BR')}</div>
          </div>
          <div>
            <div className="text-[10px] text-stone-500">Caracteres (s/ espaços)</div>
            <div className="font-mono-tabular text-sm font-semibold">{stats.totalCharsWithoutSpaces.toLocaleString('pt-BR')}</div>
          </div>
          <div>
            <div className="text-[10px] text-stone-500">Páginas estimadas</div>
            <div className="font-mono-tabular text-sm font-semibold">{stats.totalPages}</div>
          </div>
          <div>
            <div className="text-[10px] text-stone-500">Parágrafos / Frases</div>
            <div className="font-mono-tabular text-sm font-semibold">
              {stats.totalParagraphs} / {stats.totalSentences}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-stone-500">Média palavras/frase</div>
            <div className="font-mono-tabular text-sm font-semibold">{stats.avgWordsPerSentence}</div>
          </div>
          <div>
            <div className="text-[10px] text-stone-500">Média palavras/parágrafo</div>
            <div className="font-mono-tabular text-sm font-semibold">{stats.avgWordsPerParagraph}</div>
          </div>
          <div>
            <div className="text-[10px] text-stone-500">Tempo de leitura</div>
            <div className="font-mono-tabular text-sm font-semibold">~{stats.estimatedReadingMinutes} min</div>
          </div>
          <div className="col-span-2">
            <div className="text-[10px] text-stone-500">Vocabulário único e riqueza lexical</div>
            <div className="font-mono-tabular text-sm font-semibold">
              {stats.uniqueWords.toLocaleString('pt-BR')} ({stats.lexicalRichnessPct}%)
            </div>
          </div>
        </div>
      </div>

      <div>
        <h4 className="mb-2 font-semibold text-stone-900 dark:text-stone-100">Resumo por Classe Gramatical</h4>
        <div className="grid grid-cols-2 gap-1.5">
          {(['Substantivo', 'Verbo', 'Adjetivo', 'Advérbio', 'Conjunção', ...(includeFunctional ? (['Funcional'] as const) : [])] as WordGrammarClass[]).map(
            (cls) => (
              <button
                key={cls}
                type="button"
                onClick={() => setClassFilter((prev) => (prev === cls ? 'Todas' : cls))}
                className={`flex items-center justify-between rounded border px-2 py-1 text-[11px] transition-colors ${
                  classFilter === cls
                    ? 'border-sky-500 bg-sky-500/15 text-sky-800 dark:border-sky-400 dark:bg-sky-500/20 dark:text-sky-200'
                    : 'border-stone-200 hover:bg-stone-50 dark:border-stone-800 dark:hover:bg-stone-800/40'
                }`}
              >
                <span>{cls}</span>
                <span className="font-mono-tabular text-stone-500">
                  {grammarSummary[cls].total} ({grammarSummary[cls].unique})
                </span>
              </button>
            )
          )}
        </div>
      </div>

      <div>
        <h4 className="mb-2 font-semibold text-stone-900 dark:text-stone-100">Densidade por Página</h4>
        <div className="space-y-1.5">
          {stats.wordsPerPageDistribution.slice(0, 12).map((p) => (
            <div key={p.page} className="flex items-center gap-2 text-[11px]">
              <span className="w-10 font-mono-tabular text-stone-500">Pág {p.page}</span>
              <div className="h-2 flex-1 overflow-hidden rounded bg-stone-100 dark:bg-stone-800">
                <div className="h-full bg-sky-500/80" style={{ width: `${(p.words / maxPageWords) * 100}%` }} />
              </div>
              <span className="w-12 text-right font-mono-tabular">{p.words}</span>
              {p.repetitions > 0 && (
                <span
                  className="w-10 text-right font-mono-tabular font-semibold"
                  style={{ color: 'var(--nf-cat-repetition)' }}
                >
                  {p.repetitions}r
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {chapters.length > 1 && (
        <div>
          <h4 className="mb-2 font-semibold text-stone-900 dark:text-stone-100">Comparação entre Capítulos</h4>
          <div className="space-y-1.5">
            {chapters.map((ch) => (
              <div key={ch.id} className="flex items-center gap-2 text-[11px]">
                <span className="w-28 truncate text-stone-600 dark:text-stone-300" title={ch.title}>
                  {ch.title}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded bg-stone-100 dark:bg-stone-800">
                  <div className="h-full bg-stone-600 dark:bg-stone-400" style={{ width: `${(ch.wordCount / maxChapterWords) * 100}%` }} />
                </div>
                <span className="w-12 text-right font-mono-tabular">{ch.wordCount}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h4 className="font-semibold text-stone-900 dark:text-stone-100">Ranking de Palavras</h4>
          <button
            type="button"
            onClick={() => setSortAsc((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-stone-900 dark:hover:text-stone-200"
          >
            <ArrowUpDown className="h-3 w-3" />
            {sortAsc ? 'Menor' : 'Maior'}
          </button>
        </div>

        <label className="mb-2 flex items-center gap-1.5 text-[11px] text-stone-600 dark:text-stone-400">
          <input
            type="checkbox"
            checked={includeFunctional}
            onChange={(e) =>
              onUpdateSettings({
                ignoreFunctionalWordsInRepetition: !e.target.checked,
                functionalRepetitionCustomized: true,
              })
            }
          />
          Incluir palavras funcionais (artigos, preposições, pronomes)
        </label>

        <div className="mb-2 flex gap-1.5">
          <input
            type="search"
            value={searchWord}
            onChange={(e) => setSearchWord(e.target.value)}
            placeholder="Filtrar palavra..."
            className="flex-1 rounded border border-stone-200 px-2 py-1 text-[11px] dark:border-stone-700 dark:bg-stone-900"
          />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value as 'Todas' | WordGrammarClass)}
            className="rounded border border-stone-200 px-1.5 py-1 text-[11px] dark:border-stone-700 dark:bg-stone-900"
          >
            {(['Todas', 'Substantivo', 'Verbo', 'Adjetivo', 'Advérbio', 'Conjunção', ...(includeFunctional ? (['Funcional'] as const) : [])] as const).map(
              (cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              )
            )}
          </select>
        </div>

        <div className="max-h-64 overflow-y-auto border border-stone-200 rounded dark:border-stone-800">
          <table className="w-full text-left text-[11px]">
            <thead className="sticky top-0 bg-stone-50 text-stone-500 dark:bg-stone-900">
              <tr>
                <th className="px-2 py-1.5 font-medium">Palavra</th>
                <th className="px-2 py-1.5 font-medium">Classe</th>
                <th className="px-2 py-1.5 text-right font-medium">Ocorr.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
              {filteredWords.slice(0, 60).map((w) => (
                <tr
                  key={w.word}
                  onClick={() => onJumpToOffset(w.firstOffset)}
                  className="cursor-pointer hover:bg-sky-500/10 dark:hover:bg-sky-500/15"
                >
                  <td className="px-2 py-1 font-medium text-stone-800 dark:text-stone-200">{w.word}</td>
                  <td className="px-2 py-1 text-stone-500">{w.category}</td>
                  <td className="px-2 py-1 text-right font-mono-tabular font-semibold">{w.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};


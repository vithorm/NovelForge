import { IncrementalManuscriptAnalyzer, type SpellCheckerAdapter } from '../modules/nlp/ptAnalyzer';
import { FastPtSpellChecker } from '../modules/nlp/ptSpellChecker';
import type { AnalysisResult, NamedEntity, NovelForgeSettings, WritingHabitRule } from '../types/novelforge';

export type WorkerInMessage =
  | { type: 'INIT_DICTIONARY'; aff: string; dic: string }
  | {
      type: 'ANALYZE';
      requestId: number;
      chapterId: string;
      text: string;
      settings: NovelForgeSettings;
      personalWords: string[];
      ignoredRuleKeys: string[];
      habits: WritingHabitRule[];
      namedEntities?: NamedEntity[];
      pageRanges?: Array<{ from: number; to: number; page: number }>;
    }
  | { type: 'CLEAR_CACHE' };

export type WorkerOutMessage =
  | { type: 'DICTIONARY_READY' }
  | { type: 'ANALYSIS_RESULT'; requestId: number; result: AnalysisResult }
  | { type: 'ERROR'; message: string };

const analyzer = new IncrementalManuscriptAnalyzer();
let spellChecker: SpellCheckerAdapter | null = null;

self.onmessage = (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  try {
    if (msg.type === 'INIT_DICTIONARY') {
      spellChecker = new FastPtSpellChecker(msg.aff, msg.dic);
      analyzer.clearCache();
      self.postMessage({ type: 'DICTIONARY_READY' } satisfies WorkerOutMessage);
      return;
    }

    if (msg.type === 'CLEAR_CACHE') {
      analyzer.clearCache();
      return;
    }

    if (msg.type === 'ANALYZE') {
      const result = analyzer.analyze({
        chapterId: msg.chapterId,
        text: msg.text,
        settings: msg.settings,
        personalWords: msg.personalWords,
        ignoredRuleKeys: msg.ignoredRuleKeys,
        habits: msg.habits,
        namedEntities: msg.namedEntities,
        spellChecker,
        pageRanges: msg.pageRanges,
      });
      self.postMessage({
        type: 'ANALYSIS_RESULT',
        requestId: msg.requestId,
        result,
      } satisfies WorkerOutMessage);
    }
  } catch (err) {
    self.postMessage({
      type: 'ERROR',
      message: (err as Error).message,
    } satisfies WorkerOutMessage);
  }
};

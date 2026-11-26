import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnalysisResult, NamedEntity, NovelForgeSettings, WritingHabitRule } from '../../types/novelforge';
import type { WorkerInMessage, WorkerOutMessage } from '../../workers/analysis.worker';

export function useManuscriptAnalysis(params: {
  chapterId: string | null;
  text: string;
  settings: NovelForgeSettings | null;
  personalWords: string[];
  ignoredRuleKeys: string[];
  habits: WritingHabitRule[];
  namedEntities?: NamedEntity[];
  pageRanges?: Array<{ from: number; to: number; page: number }>;
}) {
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [dictReady, setDictReady] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const latestAppliedIdRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const worker = new Worker(new URL('../../workers/analysis.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
      const msg = event.data;
      if (msg.type === 'DICTIONARY_READY') {
        setDictReady(true);
      } else if (msg.type === 'ANALYSIS_RESULT') {
        if (msg.requestId >= latestAppliedIdRef.current) {
          latestAppliedIdRef.current = msg.requestId;
          setAnalysis(msg.result);
          setIsAnalyzing(false);
        }
      } else if (msg.type === 'ERROR') {
        setIsAnalyzing(false);
      }
    };

    const loadDictionary = async () => {
      try {
        // First try standard API (on Android this routes to localApiBridge -> /dictionaries/pt_BR.*)
        const res = await fetch('/api/dictionary/pt-BR');
        if (res.ok) {
          const data = await res.json();
          if (data?.aff && data?.dic && workerRef.current) {
            workerRef.current.postMessage({
              type: 'INIT_DICTIONARY',
              aff: data.aff,
              dic: data.dic,
            } satisfies WorkerInMessage);
            return;
          }
        }
      } catch {
        // Fallback to direct bundled static assets
      }
      try {
        const [affRes, dicRes] = await Promise.all([
          fetch('/dictionaries/pt_BR.aff'),
          fetch('/dictionaries/pt_BR.dic'),
        ]);
        if (affRes.ok && dicRes.ok && workerRef.current) {
          const [aff, dic] = await Promise.all([affRes.text(), dicRes.text()]);
          workerRef.current.postMessage({
            type: 'INIT_DICTIONARY',
            aff,
            dic,
          } satisfies WorkerInMessage);
        }
      } catch {
        // Offline dictionary unavailable
      }
    };
    loadDictionary();

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  const paramsRef = useRef(params);
  paramsRef.current = params;
  const firstPendingAtRef = useRef<number | null>(null);
  const skipNextAutoAnalyzeRef = useRef(false);
  const lastConfigSigRef = useRef<string>('');
  const pageRangesSig = (params.pageRanges ?? [])
    .map((r) => `${r.from}-${r.to}:${r.page}`)
    .join(',');

  type AnalysisImmediateOverrides = Partial<
    Pick<typeof params, 'text' | 'settings' | 'personalWords' | 'ignoredRuleKeys' | 'habits' | 'namedEntities' | 'pageRanges'>
  >;

  const triggerAnalysis = useCallback((overrides?: AnalysisImmediateOverrides) => {
    const p = overrides ? { ...paramsRef.current, ...overrides } : paramsRef.current;
    if (!workerRef.current || !p.chapterId || !p.settings) return;
    firstPendingAtRef.current = null;
    const reqId = ++requestIdRef.current;
    setIsAnalyzing(true);
    workerRef.current.postMessage({
      type: 'ANALYZE',
      requestId: reqId,
      chapterId: p.chapterId,
      text: p.text,
      settings: p.settings,
      personalWords: p.personalWords,
      ignoredRuleKeys: p.ignoredRuleKeys,
      habits: p.habits,
      namedEntities: p.namedEntities,
      pageRanges: p.pageRanges,
    } satisfies WorkerInMessage);
  }, []);

  useEffect(() => {
    if (!workerRef.current) return;
    const sig = `${params.personalWords.join('|')}#${params.ignoredRuleKeys.join('|')}#${params.habits.length}#${(params.namedEntities ?? []).length}`;
    if (sig === lastConfigSigRef.current) return;
    lastConfigSigRef.current = sig;
    workerRef.current.postMessage({ type: 'CLEAR_CACHE' } satisfies WorkerInMessage);
  }, [params.personalWords, params.ignoredRuleKeys, params.habits, params.namedEntities]);

  useEffect(() => {
    if (!params.chapterId || !params.settings) return;
    if (skipNextAutoAnalyzeRef.current) {
      skipNextAutoAnalyzeRef.current = false;
      return;
    }
    if (timerRef.current) window.clearTimeout(timerRef.current);

    const now = Date.now();
    if (firstPendingAtRef.current === null) {
      firstPendingAtRef.current = now;
    }
    const baseDelay = params.text.length > 400000 ? 520 : params.text.length > 150000 ? 340 : 140;
    const maxWait = params.text.length > 400000 ? 1100 : params.text.length > 150000 ? 750 : 450;
    const elapsed = now - firstPendingAtRef.current;
    const effectiveDelay = elapsed >= maxWait ? 0 : Math.min(baseDelay, maxWait - elapsed);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      triggerAnalysis();
    }, effectiveDelay);

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [
    triggerAnalysis,
    dictReady,
    params.chapterId,
    params.text,
    params.settings,
    params.personalWords,
    params.ignoredRuleKeys,
    params.habits,
    params.namedEntities,
    pageRangesSig,
  ]);

  const clearCacheAndReanalyze = useCallback(
    (overrides?: AnalysisImmediateOverrides) => {
      if (!workerRef.current) return;
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      firstPendingAtRef.current = null;
      skipNextAutoAnalyzeRef.current = true;
      const merged = overrides ? { ...paramsRef.current, ...overrides } : paramsRef.current;
      lastConfigSigRef.current = `${merged.personalWords.join('|')}#${merged.ignoredRuleKeys.join('|')}#${merged.habits.length}#${(merged.namedEntities ?? []).length}`;
      workerRef.current.postMessage({ type: 'CLEAR_CACHE' } satisfies WorkerInMessage);
      triggerAnalysis(overrides);
    },
    [triggerAnalysis]
  );

  // Drop analysis belonging to a different chapter immediately upon switch
  const activeAnalysis = analysis && analysis.chapterId === params.chapterId ? analysis : null;

  return {
    analysis: activeAnalysis,
    dictReady,
    isAnalyzing,
    reanalyzeNow: triggerAnalysis,
    clearCacheAndReanalyze,
  };
}

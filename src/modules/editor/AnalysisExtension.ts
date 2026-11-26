import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { AnalysisResult, WritingMode } from '../../types/novelforge';
import { buildPmTextMapping, computeTextSignature } from './pmTextMapper';

export interface AnalysisOverlayPayload {
  chapterId?: string;
  analysis: AnalysisResult | null;
  mode: WritingMode;
  searchQuery: string;
  showSpell: boolean;
  showGrammar: boolean;
  showRepetitions: boolean;
  showAdverbs: boolean;
  showVices: boolean;
  includeTocText?: boolean;
}

export interface AnalysisPluginState {
  decorations: DecorationSet;
  chapterId: string;
  lastTextHash: string;
  lastTogglesSig: string;
}

export const analysisPluginKey = new PluginKey<AnalysisPluginState>('novelforge-analysis-decorations');

const pmMappingCache = new WeakMap<
  object,
  { includeFalse?: ReturnType<typeof buildPmTextMapping>; includeTrue?: ReturnType<typeof buildPmTextMapping> }
>();

function getCachedMapping(
  doc: Parameters<typeof buildPmTextMapping>[0],
  includeTocText: boolean
): ReturnType<typeof buildPmTextMapping> {
  let entry = pmMappingCache.get(doc as object);
  if (!entry) {
    entry = {};
    pmMappingCache.set(doc as object, entry);
  }
  if (includeTocText) {
    if (!entry.includeTrue) entry.includeTrue = buildPmTextMapping(doc, { includeTocText: true });
    return entry.includeTrue;
  }
  if (!entry.includeFalse) entry.includeFalse = buildPmTextMapping(doc, { includeTocText: false });
  return entry.includeFalse;
}

function buildTogglesSig(payload: AnalysisOverlayPayload): string {
  return [
    payload.mode,
    payload.showSpell ? '1' : '0',
    payload.showGrammar ? '1' : '0',
    payload.showRepetitions ? '1' : '0',
    payload.showAdverbs ? '1' : '0',
    payload.showVices ? '1' : '0',
    payload.includeTocText ? '1' : '0',
    payload.searchQuery.trim().toLowerCase(),
  ].join('|');
}

export const AnalysisDecorationsExtension = Extension.create({
  name: 'analysisDecorations',

  addProseMirrorPlugins() {
    const buildDecorations = (
      doc: Parameters<typeof buildPmTextMapping>[0],
      payload: AnalysisOverlayPayload
    ): {
      decorations: DecorationSet;
      textHash: string;
      usedAnalysis: boolean;
      populateAnalysisDecorations: (source: AnalysisResult) => void;
      rawDecorations: Decoration[];
    } => {
      const mapping = getCachedMapping(doc, Boolean(payload.includeTocText));
      const { text, toPmRange } = mapping;
      const textHash = computeTextSignature(text);

      if (payload.mode === 'reading') {
        return {
          decorations: DecorationSet.empty,
          textHash,
          usedAnalysis: true,
          populateAnalysisDecorations: () => {},
          rawDecorations: [],
        };
      }

      // Collect atomic TOC block PM ranges so inline text decorations never land inside an atomic tocBlock
      const tocRanges: Array<{ from: number; to: number }> = [];
      doc.descendants((n, p) => {
        if (n.type.name === 'tocBlock' || n.type.name === 'tocEntry') {
          tocRanges.push({ from: p, to: p + n.nodeSize });
          return false;
        }
        return true;
      });

      const decorations: Decoration[] = [];
      const seenKeys = new Set<string>();
      const pushRange = (
        fromOffset: number,
        toOffset: number,
        className: string,
        title?: string,
        expectedText?: string
      ) => {
        if (toOffset <= fromOffset) return;
        if (expectedText && text.slice(fromOffset, toOffset) !== expectedText) {
          return;
        }
        const range = toPmRange(fromOffset, toOffset);
        if (!range) return;
        if (tocRanges.some((tr) => range.from >= tr.from && range.to <= tr.to)) {
          return;
        }
        const dedupeKey = `${range.from}:${range.to}:${className}`;
        if (seenKeys.has(dedupeKey)) return;
        seenKeys.add(dedupeKey);
        decorations.push(
          Decoration.inline(range.from, range.to, {
            class: className,
            ...(title ? { 'data-nf-tip': title } : {}),
          })
        );
      };

      const analysis = payload.analysis;
      const chapterMatches =
        !payload.chapterId || !analysis?.chapterId || analysis.chapterId === payload.chapterId;
      const hashMatches = !analysis?.textHash || analysis.textHash === textHash;
      const analysisFresh = Boolean(analysis && chapterMatches && hashMatches);

      const populateAnalysisDecorations = (source: AnalysisResult) => {
        if (payload.showRepetitions) {
          for (const rep of source.repetitions) {
            const cls =
              rep.severity === 'excessive'
                ? 'nf-dec-rep-excessive'
                : rep.severity === 'high'
                ? 'nf-dec-rep-high'
                : 'nf-dec-rep-moderate';
            pushRange(rep.from, rep.to, cls, `Repetição (${rep.countInScope}x)`, rep.word);
          }
        }
        if (payload.showAdverbs) {
          for (const adv of source.adverbs) {
            if (!adv.isEssentialNarrative) {
              pushRange(adv.from, adv.to, 'nf-dec-adverb', adv.reason, adv.word);
            }
          }
        }
        if (payload.showVices) {
          for (const v of source.vices) {
            pushRange(v.from, v.to, 'nf-dec-vice', `${v.category}: ${v.term}`, v.term);
          }
        }
        if (payload.showSpell) {
          for (const sp of source.spellIssues) {
            pushRange(sp.from, sp.to, 'nf-dec-spell', `Ortografia: ${sp.word}`, sp.word);
          }
        }
        if (payload.showGrammar) {
          for (const gr of source.grammarIssues) {
            pushRange(gr.from, gr.to, 'nf-dec-grammar', gr.explanation, gr.excerpt);
          }
        }
      };

      if (analysisFresh && analysis) {
        populateAnalysisDecorations(analysis);
      }

      const q = payload.searchQuery.trim().toLowerCase();
      if (q.length >= 2) {
        const lowerText = text.toLowerCase();
        let idx = lowerText.indexOf(q);
        let hits = 0;
        while (idx !== -1 && hits < 300) {
          pushRange(idx, idx + q.length, 'nf-dec-search');
          idx = lowerText.indexOf(q, idx + q.length);
          hits++;
        }
      }

      return {
        decorations: DecorationSet.create(doc, decorations),
        textHash,
        usedAnalysis: analysisFresh,
        populateAnalysisDecorations,
        rawDecorations: decorations,
      };
    };

    return [
      new Plugin<AnalysisPluginState>({
        key: analysisPluginKey,
        state: {
          init: () => ({
            decorations: DecorationSet.empty,
            chapterId: '',
            lastTextHash: '',
            lastTogglesSig: '',
          }),
          apply: (tr, prev, _oldState, newState) => {
            const meta = tr.getMeta(analysisPluginKey) as AnalysisOverlayPayload | undefined;
            if (meta) {
              const targetChapter = meta.chapterId ?? prev.chapterId;
              const chapterChanged = Boolean(targetChapter && prev.chapterId && targetChapter !== prev.chapterId);
              const nextTogglesSig = buildTogglesSig(meta);
              const togglesChanged = nextTogglesSig !== prev.lastTogglesSig;

              const built = buildDecorations(newState.doc, meta);
              // When visual layer toggles change (e.g., user disables "Destaque de repetições"),
              // NEVER retain stale decorations from the previous toggle state — rebuild strictly
              // for the currently active layers using expectedText-verified spans.
              if (!built.usedAnalysis && !chapterChanged && meta.mode !== 'reading') {
                const chapterMatches =
                  !meta.chapterId || !meta.analysis?.chapterId || meta.analysis.chapterId === meta.chapterId;
                if (togglesChanged) {
                  if (meta.analysis && chapterMatches) {
                    built.populateAnalysisDecorations(meta.analysis);
                    return {
                      decorations: DecorationSet.create(newState.doc, built.rawDecorations),
                      chapterId: targetChapter,
                      lastTextHash: built.textHash,
                      lastTogglesSig: nextTogglesSig,
                    };
                  }
                  return {
                    decorations: built.decorations,
                    chapterId: targetChapter,
                    lastTextHash: built.textHash,
                    lastTogglesSig: nextTogglesSig,
                  };
                }

                const mapped = tr.docChanged ? prev.decorations.map(tr.mapping, tr.doc) : prev.decorations;
                if ((mapped === DecorationSet.empty || mapped.find().length === 0) && meta.analysis && chapterMatches) {
                  built.populateAnalysisDecorations(meta.analysis);
                  return {
                    decorations: DecorationSet.create(newState.doc, built.rawDecorations),
                    chapterId: targetChapter,
                    lastTextHash: built.textHash,
                    lastTogglesSig: nextTogglesSig,
                  };
                }
                return {
                  decorations: mapped,
                  chapterId: targetChapter,
                  lastTextHash: built.textHash,
                  lastTogglesSig: nextTogglesSig,
                };
              }

              return {
                decorations: built.decorations,
                chapterId: targetChapter,
                lastTextHash: built.textHash,
                lastTogglesSig: nextTogglesSig,
              };
            }

            if (tr.docChanged) {
              return {
                ...prev,
                decorations: prev.decorations.map(tr.mapping, tr.doc),
              };
            }
            return prev;
          },
        },
        props: {
          decorations(state) {
            return analysisPluginKey.getState(state)?.decorations ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});

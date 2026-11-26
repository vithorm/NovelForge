import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { HoverHighlightSummary } from '../../types/novelforge';
import { buildPmTextMapping } from '../editor/pmTextMapper';

export const hoverHighlightPluginKey = new PluginKey<HoverPluginState>('nfHoverHighlight');

interface HoverPluginState {
  summary: HoverHighlightSummary | null;
  includeTocText: boolean;
  enabled: boolean;
  decorations: DecorationSet;
}

function isWordBoundaryChar(ch: string): boolean {
  return !ch || !/[\p{L}\p{Mn}\p{N}\-]/u.test(ch);
}

function normalizeLiteral(str: string): string {
  return str.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function buildHoverDecorations(
  doc: Parameters<typeof buildPmTextMapping>[0],
  summary: HoverHighlightSummary | null,
  includeTocText: boolean
): DecorationSet {
  if (!summary || summary.occurrences.length === 0) {
    return DecorationSet.empty;
  }
  const mapping = buildPmTextMapping(doc, { includeTocText });
  const decorations: Decoration[] = [];
  const seenSpans = new Set<string>();
  const docSize = doc.content.size;
  const normalizedTarget = normalizeLiteral(summary.normalized || summary.word || '');

  if (!normalizedTarget) {
    return DecorationSet.empty;
  }

  for (const occ of summary.occurrences) {
    const range = mapping.toPmRange(occ.from, occ.to);
    if (!range) continue;
    const { from: pmFrom, to: pmTo } = range;
    if (pmFrom < 0 || pmTo <= pmFrom || pmTo > docSize) continue;

    // Strict word-boundary guard against canonical text
    const charBefore = occ.from > 0 ? mapping.text[occ.from - 1] || '' : '';
    const charAfter = occ.to < mapping.text.length ? mapping.text[occ.to] || '' : '';
    if (!isWordBoundaryChar(charBefore) || !isWordBoundaryChar(charAfter)) continue;

    // Strict exact literal verification against current ProseMirror text (never partial/prefix matches!)
    const mappedSlice = normalizeLiteral(mapping.text.slice(occ.from, occ.to));
    const pmSlice = normalizeLiteral(doc.textBetween(pmFrom, pmTo, ' ', ' '));
    if (mappedSlice !== normalizedTarget || pmSlice !== normalizedTarget) continue;

    const spanKey = `${pmFrom}:${pmTo}`;
    if (seenSpans.has(spanKey)) continue;
    seenSpans.add(spanKey);

    decorations.push(
      Decoration.inline(pmFrom, pmTo, {
        class: 'nf-hover-rep',
        'data-nf-hover-word': summary.normalized,
      })
    );
  }

  return DecorationSet.create(doc, decorations);
}

export const HoverHighlightExtension = Extension.create({
  name: 'nfHoverHighlight',

  addProseMirrorPlugins() {
    return [
      new Plugin<HoverPluginState>({
        key: hoverHighlightPluginKey,
        state: {
          init: () => ({
            summary: null,
            includeTocText: false,
            enabled: true,
            decorations: DecorationSet.empty,
          }),
          apply(tr, prev) {
            const meta = tr.getMeta(hoverHighlightPluginKey) as
              | { summary: HoverHighlightSummary | null; includeTocText?: boolean; enabled?: boolean }
              | undefined;
            if (meta) {
              const includeTocText = meta.includeTocText ?? prev.includeTocText;
              const enabled = meta.enabled ?? prev.enabled;
              if (!enabled) {
                return {
                  summary: null,
                  includeTocText,
                  enabled: false,
                  decorations: DecorationSet.empty,
                };
              }
              return {
                summary: meta.summary,
                includeTocText,
                enabled: true,
                decorations: buildHoverDecorations(tr.doc, meta.summary, includeTocText),
              };
            }
            if (tr.docChanged) {
              // Immediately invalidate hover highlights on any edit so offsets can NEVER drift onto wrong words
              return {
                summary: null,
                includeTocText: prev.includeTocText,
                enabled: prev.enabled,
                decorations: DecorationSet.empty,
              };
            }
            return prev;
          },
        },
        props: {
          decorations(state) {
            return hoverHighlightPluginKey.getState(state)?.decorations ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});

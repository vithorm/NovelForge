import type { Node as PmNode } from '@tiptap/pm/model';

export interface PmTextMapping {
  text: string;
  toPmPos: (textOffset: number) => number;
  toPmRange: (fromOffset: number, toOffset: number) => { from: number; to: number } | null;
  toTextOffset: (pmPos: number) => number;
}

/**
 * Computes a deterministic signature for plain text so async NLP worker results
 * can be verified against the exact ProseMirror document snapshot before decorating.
 */
export function computeTextSignature(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${str.length}:${(h >>> 0).toString(36)}`;
}

export interface PmTextMappingOptions {
  includeTocText?: boolean;
}

/**
 * Extracts plain text from a ProseMirror document with '\n' separating textblocks,
 * while building paired Int32Array lookups (startPos / endPos) between plain-text
 * character offsets and exact ProseMirror document positions.
 *
 * By default (`includeTocText: false`), Table of Contents blocks (`tocBlock`),
 * legacy `tocEntry` nodes, and TOC title headings (`isTocHeading` / `tocLevel`)
 * are excluded so literary review never flags text inside the TOC.
 */
export function buildPmTextMapping(doc: PmNode, options?: PmTextMappingOptions): PmTextMapping {
  const includeTocText = Boolean(options?.includeTocText);
  const chunks: string[] = [];
  const startPositions: number[] = [];
  const endPositions: number[] = [];
  let blockIndex = 0;

  doc.descendants((node, pos) => {
    const isTocNode =
      node.type.name === 'tocBlock' ||
      node.type.name === 'tocEntry' ||
      Boolean(node.attrs?.tocLevel) ||
      Boolean(node.attrs?.isTocHeading);

    if (isTocNode) {
      if (includeTocText && node.type.name === 'tocBlock') {
        const entries = Array.isArray(node.attrs?.entries) ? node.attrs.entries : [];
        const tocTitle = typeof node.attrs?.title === 'string' && node.attrs?.showTitle !== false ? node.attrs.title : '';
        const tocLines = [tocTitle, ...entries.map((e: { title?: string }) => e?.title || '')]
          .map((s) => s.trim())
          .filter(Boolean);
        if (tocLines.length > 0) {
          const textBlob = tocLines.join('\n');
          if (blockIndex > 0) {
            chunks.push('\n');
            startPositions.push(pos);
            endPositions.push(pos + 1);
          }
          blockIndex++;
          chunks.push(textBlob);
          for (let i = 0; i < textBlob.length; i++) {
            startPositions.push(pos);
            endPositions.push(pos + node.nodeSize);
          }
        }
      }
      return false;
    }

    if (node.isTextblock) {
      if (blockIndex > 0) {
        chunks.push('\n');
        startPositions.push(pos);
        endPositions.push(pos + 1);
      }
      blockIndex++;
      node.forEach((child, offset) => {
        const childPos = pos + 1 + offset;
        if (child.isText && child.text) {
          chunks.push(child.text);
          for (let i = 0; i < child.text.length; i++) {
            startPositions.push(childPos + i);
            endPositions.push(childPos + i + 1);
          }
        } else if (child.type.name === 'hardBreak') {
          chunks.push('\n');
          startPositions.push(childPos);
          endPositions.push(childPos + child.nodeSize);
        } else if (child.isInline && child.isAtom) {
          // Inline atomic nodes (e.g. footnote markers) take space in PM without adding plain text chars
          // unless explicitly needed; keeping zero text chars keeps offsets aligned with visible text.
        }
      });
      return false;
    }
    return true;
  });

  const text = chunks.join('');
  const startArr = Int32Array.from(startPositions);
  const endArr = Int32Array.from(endPositions);
  const docSize = doc.content.size;

  return {
    text,
    toPmPos(textOffset: number): number {
      if (startArr.length === 0) return 1;
      if (textOffset <= 0) return startArr[0] ?? 1;
      if (textOffset >= startArr.length) {
        return Math.min(docSize, endArr[endArr.length - 1] ?? 1);
      }
      return startArr[textOffset] ?? 1;
    },
    toPmRange(fromOffset: number, toOffset: number): { from: number; to: number } | null {
      if (startArr.length === 0) return null;
      const safeFromIdx = Math.max(0, Math.min(startArr.length - 1, fromOffset));
      const safeToIdx = Math.max(safeFromIdx, Math.min(endArr.length - 1, toOffset - 1));
      if (toOffset <= fromOffset || safeFromIdx >= startArr.length) return null;

      const from = Math.max(1, Math.min(docSize, startArr[safeFromIdx]));
      const to = Math.max(from + 1, Math.min(docSize, endArr[safeToIdx]));
      if (from >= to || to > docSize) return null;
      return { from, to };
    },
    toTextOffset(pmPos: number): number {
      if (startArr.length === 0) return 0;
      if (pmPos <= startArr[0]) return 0;
      if (pmPos >= endArr[endArr.length - 1]) return startArr.length;
      let lo = 0;
      let hi = startArr.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >>> 1;
        const val = startArr[mid];
        if (val === pmPos) return mid;
        if (val < pmPos) lo = mid + 1;
        else hi = mid - 1;
      }
      return lo;
    },
  };
}

import type { Node as PmNode } from '@tiptap/pm/model';

export interface FocusedSectionBlockInput {
  type: string;
  level?: number | null;
  outlineLevel?: number | null;
  isTocHeading?: boolean | string | null;
  tocLevel?: number | null;
  text: string;
  from: number;
  to: number;
}

export interface FocusedSectionStats {
  hasSections: boolean;
  sectionTitle: string;
  sectionLevel: number;
  wordCount: number;
}

function countWordsInString(text: string): number {
  const clean = text.replace(/\u00A0/g, ' ').trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

function resolveSectionHeadingLevel(block: FocusedSectionBlockInput): number | null {
  if (
    block.type === 'tocBlock' ||
    block.type === 'tocEntry' ||
    block.type === 'sectionBreak' ||
    Boolean(block.isTocHeading) ||
    Boolean(block.tocLevel)
  ) {
    return null;
  }
  const clean = block.text.replace(/\u00A0/g, ' ').trim();
  if (!clean) return null;

  if (block.type === 'heading' && typeof block.level === 'number' && block.level >= 1 && block.level <= 3) {
    return block.level;
  }
  if (typeof block.outlineLevel === 'number' && block.outlineLevel >= 0 && block.outlineLevel <= 2) {
    return block.outlineLevel + 1;
  }
  return null;
}

/**
 * Computes the focused chapter/section word count for single-document volumes
 * using H1, H2, and H3 structural headings as boundaries (matching the Library outline).
 * Counts words strictly between the focused heading and the next H1/H2/H3 heading,
 * excluding the heading text itself.
 */
export function computeFocusedSectionStats(
  blocks: FocusedSectionBlockInput[],
  cursorPos: number
): FocusedSectionStats {
  const boundaries: Array<{ blockIdx: number; title: string; level: number; from: number; to: number }> = [];

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const lvl = resolveSectionHeadingLevel(b);
    if (lvl !== null) {
      boundaries.push({
        blockIdx: i,
        title: b.text.replace(/\s+/g, ' ').trim(),
        level: lvl,
        from: b.from,
        to: b.to,
      });
    }
  }

  if (boundaries.length === 0) {
    let totalWords = 0;
    for (const b of blocks) {
      if (b.type === 'tocBlock' || b.type === 'tocEntry' || b.type === 'sectionBreak') continue;
      totalWords += countWordsInString(b.text);
    }
    return {
      hasSections: false,
      sectionTitle: '',
      sectionLevel: 0,
      wordCount: totalWords,
    };
  }

  let activeBoundaryIdx = -1;
  for (let i = 0; i < boundaries.length; i++) {
    if (boundaries[i].from <= cursorPos) {
      activeBoundaryIdx = i;
    } else {
      break;
    }
  }

  const startBlockIdx = activeBoundaryIdx >= 0 ? boundaries[activeBoundaryIdx].blockIdx + 1 : 0;
  const endBlockIdx =
    activeBoundaryIdx + 1 < boundaries.length ? boundaries[activeBoundaryIdx + 1].blockIdx : blocks.length;

  let wordCount = 0;
  for (let i = startBlockIdx; i < endBlockIdx; i++) {
    const b = blocks[i];
    if (b.type === 'tocBlock' || b.type === 'tocEntry' || b.type === 'sectionBreak' || b.isTocHeading) continue;
    wordCount += countWordsInString(b.text);
  }

  if (activeBoundaryIdx < 0) {
    return {
      hasSections: true,
      sectionTitle: 'Pré-texto',
      sectionLevel: 0,
      wordCount,
    };
  }

  const active = boundaries[activeBoundaryIdx];
  return {
    hasSections: true,
    sectionTitle: active.title,
    sectionLevel: active.level,
    wordCount,
  };
}

export function computeFocusedSectionStatsFromDoc(doc: PmNode, cursorPos: number): FocusedSectionStats {
  const blocks: FocusedSectionBlockInput[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'tocBlock' || node.type.name === 'tocEntry') {
      blocks.push({
        type: node.type.name,
        text: '',
        from: pos,
        to: pos + node.nodeSize,
      });
      return false;
    }
    if (node.type.name === 'sectionBreak') {
      return false;
    }
    if (node.isTextblock) {
      const outlineRaw = node.attrs?.outlineLevel;
      const outlineLevel =
        outlineRaw !== null && outlineRaw !== undefined && outlineRaw !== '' && !Number.isNaN(Number(outlineRaw))
          ? Number(outlineRaw)
          : null;
      blocks.push({
        type: node.type.name,
        level: typeof node.attrs?.level === 'number' ? node.attrs.level : null,
        outlineLevel,
        isTocHeading: node.attrs?.isTocHeading ?? null,
        tocLevel: typeof node.attrs?.tocLevel === 'number' ? node.attrs.tocLevel : null,
        text: node.textContent || '',
        from: pos,
        to: pos + node.nodeSize,
      });
      return false;
    }
    return true;
  });
  return computeFocusedSectionStats(blocks, cursorPos);
}

/**
 * Resolves the document position of the active structural heading (H1-H3)
 * based on heading DOM vertical positions relative to an activation line near the top of the viewport.
 */
export function resolveScrollFocusedCursorPos(
  headings: Array<{ pmPos: number; level: number; topPx: number }>,
  activationLinePx: number
): number {
  let activePos = 0;
  for (const h of headings) {
    if (h.level < 1 || h.level > 3) continue;
    if (h.topPx <= activationLinePx) {
      activePos = h.pmPos + 1;
    }
  }
  return activePos;
}


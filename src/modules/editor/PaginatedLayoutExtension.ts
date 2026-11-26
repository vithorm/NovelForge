import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import type { DocumentSectionConfig, FootnoteItem, TocLevel } from '../../types/novelforge';
import { resolveHeaderFooterForPage } from '../headers-footers/headersFooters';
import { getEffectiveSectionDimensionsPx } from '../section-management/sectionManager';

export const paginatedLayoutPluginKey = new PluginKey<PaginatedPluginState>('paginatedLayout');

export interface PaginatedHeadingLocation {
  text: string;
  level: TocLevel;
  pageNumber: number;
  physicalPageNumber?: number;
  pageLabel: string;
  sheetIndex: number;
  pmPos: number;
  textOffset: number;
  anchorId?: string;
  headingId?: string;
}

export interface BreakLayoutInputBlock {
  kind: 'block' | 'page_break' | 'section_break' | 'column_break';
  heightPx: number;
  marginTopPx?: number;
  marginBottomPx?: number;
  pageBreakBefore?: boolean;
  isHeading?: boolean;
  text?: string;
}

export interface BreakLayoutPlacedBlock {
  index: number;
  pageIndex: number;
  sectionIndex: number;
  topInPagePx: number;
  suppressedTopMargin: boolean;
}

/**
 * Pure deterministic layout verifier for page breaks, section breaks, consecutive breaks,
 * headings at page start, and paragraphs with before/after spacing.
 */
export function computeBreakLayoutPositions(
  blocks: BreakLayoutInputBlock[],
  pageHeightPx: number,
  paddingTopPx: number,
  paddingBottomPx: number
): { totalPages: number; placed: BreakLayoutPlacedBlock[] } {
  const usableHeight = Math.max(80, pageHeightPx - paddingTopPx - paddingBottomPx);
  let pageIndex = 0;
  let sectionIndex = 0;
  let cursorY = 0;
  let blocksOnPage = 0;
  let forceBreakNext = false;
  let advanceSectionNext = false;
  const placed: BreakLayoutPlacedBlock[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    const isBreak = blk.kind === 'page_break' || blk.kind === 'section_break' || blk.kind === 'column_break';

    if (isBreak) {
      if (forceBreakNext) {
        // Explicit consecutive break advances an intentional blank page
        pageIndex++;
        if (advanceSectionNext) sectionIndex++;
        cursorY = 0;
        blocksOnPage = 0;
      }
      forceBreakNext = true;
      advanceSectionNext = blk.kind === 'section_break';
      continue;
    }

    const explicitBreakBefore = Boolean(blk.pageBreakBefore) && blocksOnPage > 0;
    const rawMarginTop = blocksOnPage === 0 ? 0 : Math.max(0, blk.marginTopPx ?? 0);
    const overflows = blocksOnPage > 0 && cursorY + rawMarginTop + blk.heightPx > usableHeight;

    if (forceBreakNext || explicitBreakBefore || overflows) {
      pageIndex++;
      if (advanceSectionNext) sectionIndex++;
      cursorY = 0;
      blocksOnPage = 0;
      forceBreakNext = false;
      advanceSectionNext = false;
    }

    const suppressedTopMargin = blocksOnPage === 0 && (blk.marginTopPx ?? 0) > 0;
    const effectiveMarginTop = blocksOnPage === 0 ? 0 : Math.max(0, blk.marginTopPx ?? 0);
    const topInPagePx = paddingTopPx + cursorY + effectiveMarginTop;

    placed.push({
      index: i,
      pageIndex,
      sectionIndex,
      topInPagePx,
      suppressedTopMargin,
    });

    cursorY += effectiveMarginTop + blk.heightPx + Math.max(0, blk.marginBottomPx ?? 0);
    blocksOnPage++;
  }

  return {
    totalPages: Math.max(1, pageIndex + 1),
    placed,
  };
}

export interface ComputedPageSheetSlot {
  pageIndex: number;
  globalPageNumber: number;
  pageNumberInSection: number;
  sectionIndex: number;
  section: DocumentSectionConfig;
  widthPx: number;
  heightPx: number;
  paddingTopPx: number;
  paddingBottomPx: number;
  paddingLeftPx: number;
  paddingRightPx: number;
  headerText: string;
  footerText: string;
  headerHtml?: string;
  footerHtml?: string;
  pageNumberLabel: string;
  footnotes: FootnoteItem[];
}

export interface PaginatedLayoutSnapshot {
  totalPages: number;
  currentPage: number;
  slots: ComputedPageSheetSlot[];
  headingLocations: PaginatedHeadingLocation[];
  blockPageBounds?: Array<{ pmFrom: number; pmTo: number; page: number }>;
}

export interface PaginatedLayoutConfig {
  sections: DocumentSectionConfig[];
  footnotes: FootnoteItem[];
  bookTitle: string;
  chapterTitle: string;
  scale: number;
  gapPx: number;
  onLayoutUpdate?: (snapshot: PaginatedLayoutSnapshot) => void;
}

interface SpacerEntry {
  pos: number;
  height: number;
  nodeEnd?: number;
}

interface PaginatedPluginState {
  spacers: SpacerEntry[];
  decorations: DecorationSet;
  config: PaginatedLayoutConfig | null;
}

export const PAGE_SHEET_GAP_PX = 28;
const FOOTNOTE_LINE_RESERVE_PX = 18;

function createSpacerDom(height: number): HTMLElement {
  const el = document.createElement('div');
  el.className = 'nf-page-spacer';
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('contenteditable', 'false');
  el.style.height = `${height}px`;
  el.style.margin = '0';
  el.style.padding = '0';
  return el;
}

function buildDecorations(doc: EditorView['state']['doc'], spacers: SpacerEntry[]): DecorationSet {
  if (spacers.length === 0) return DecorationSet.empty;
  const decos: Decoration[] = [];
  for (const s of spacers) {
    if (s.pos < 0 || s.pos >= doc.content.size) continue;
    if (s.height > 1) {
      const h = s.height;
      decos.push(
        Decoration.widget(s.pos, () => createSpacerDom(h), {
          side: -1,
          ignoreSelection: true,
          key: `nf-spacer-${s.pos}-${h}`,
        })
      );
    }
    if (s.nodeEnd && s.nodeEnd > s.pos && s.nodeEnd <= doc.content.size) {
      decos.push(
        Decoration.node(s.pos, s.nodeEnd, {
          class: 'nf-page-top-block',
        })
      );
    }
  }
  return DecorationSet.create(doc, decos);
}

function getSectionBox(sections: DocumentSectionConfig[], sIdx: number) {
  const sec = sections[Math.min(sIdx, Math.max(0, sections.length - 1))];
  const dims = getEffectiveSectionDimensionsPx(sec);
  return {
    sec,
    widthPx: dims.widthPx,
    heightPx: dims.heightPx,
    paddingTopPx: dims.paddingTopPx,
    paddingBottomPx: dims.paddingBottomPx,
    paddingLeftPx: dims.paddingLeftPx,
    paddingRightPx: dims.paddingRightPx,
  };
}

function collectNodeFootnotes(node: { descendants: (cb: (child: any) => boolean | void) => void }): number[] {
  const nums: number[] = [];
  node.descendants((child) => {
    if (child.type?.name === 'footnoteMarker' && typeof child.attrs?.num === 'number') {
      nums.push(child.attrs.num);
    }
  });
  return nums;
}

function measurePaginatedLayout(
  view: EditorView,
  currentState: PaginatedPluginState
): { spacers: SpacerEntry[]; snapshot: PaginatedLayoutSnapshot } | null {
  const cfg = currentState.config;
  if (!cfg || !cfg.sections.length) return null;

  const proseEl = view.dom as HTMLElement;
  const proseRect = proseEl.getBoundingClientRect();
  if (proseRect.width === 0) return null;

  const scale = Math.max(0.4, cfg.scale || 1);
  const gapPx = cfg.gapPx || PAGE_SHEET_GAP_PX;
  const sections = cfg.sections;
  const fnMap = new Map<number, FootnoteItem>();
  for (const f of cfg.footnotes) fnMap.set(f.num, f);

  const oldSpacerByPos = new Map<number, number>();
  for (const sp of currentState.spacers) {
    oldSpacerByPos.set(sp.pos, sp.height);
  }

  // First compute the top Y offset of every page slot cumulatively
  const pageTopOffsets: number[] = [0];
  const getPageTop = (pIdx: number, boxes: Array<ReturnType<typeof getSectionBox>>) => {
    while (pageTopOffsets.length <= pIdx) {
      const prevIdx = pageTopOffsets.length - 1;
      const prevBox = boxes[prevIdx] ?? boxes[boxes.length - 1];
      pageTopOffsets.push(pageTopOffsets[prevIdx] + prevBox.heightPx + gapPx);
    }
    return pageTopOffsets[pIdx];
  };

  let secIdx = 0;
  let pageInSection = 1;
  let pageIdx = 0;
  let blocksOnPage = 0;
  let cumulativeDelta = 0;
  let forceBreakOnNext = false;
  let advanceSectionOnNext = false;
  let runningTextOffset = 0;

  const pageBoxList: Array<ReturnType<typeof getSectionBox> & { pageIndex: number; pageInSection: number; sectionIndex: number }> = [
    { ...getSectionBox(sections, 0), pageIndex: 0, pageInSection: 1, sectionIndex: 0 },
  ];
  // CRITICAL: proseEl sits inside a wrapper with paddingTop = pageBoxList[0].paddingTopPx.
  // Therefore y = 0 in proseEl coordinates corresponds to y = proseOriginY in sheet coordinates.
  const proseOriginY = pageBoxList[0].paddingTopPx;
  const pageFootnoteNums: Array<Set<number>> = [new Set<number>()];
  const headingLocations: PaginatedHeadingLocation[] = [];
  const blockPageBounds: Array<{ pmFrom: number; pmTo: number; page: number }> = [];
  const nextSpacers: SpacerEntry[] = [];

  const childEntries: Array<{ node: any; offset: number; textOffsetStart: number }> = [];
  view.state.doc.forEach((node, offset) => {
    childEntries.push({ node, offset, textOffsetStart: runningTextOffset });
    const txt = node.textContent || '';
    runningTextOffset += txt.length + (txt.length > 0 ? 1 : 0);
  });

  // Measure DOM top/height/marginTop of each direct child of doc
  const measuredBlocks: Array<{
    naturalTop: number;
    height: number;
    marginTop: number;
    oldSpacer: number;
    isFullPageCover: boolean;
  } | null> = [];

  const firstPageUsableHeight = Math.max(
    120,
    pageBoxList[0].heightPx - pageBoxList[0].paddingTopPx - pageBoxList[0].paddingBottomPx - 4
  );

  for (let i = 0; i < childEntries.length; i++) {
    const entry = childEntries[i];
    const dom = view.nodeDOM(entry.offset) as HTMLElement | null;
    if (!dom || typeof dom.getBoundingClientRect !== 'function') {
      measuredBlocks.push(null);
      continue;
    }
    const rect = dom.getBoundingClientRect();
    const cs = window.getComputedStyle(dom);
    const marginTop = parseFloat(cs.marginTop || '0') || 0;
    const oldSpacer = oldSpacerByPos.get(entry.offset) ?? 0;
    const rawTop = (rect.top - proseRect.top) / scale;
    const isBreak = entry.node.type.name === 'sectionBreak';
    const isFloatingZeroHeight =
      entry.node.type.name === 'image' &&
      (entry.node.attrs?.wrapMode === 'behindText' || entry.node.attrs?.wrapMode === 'inFrontOfText') &&
      !dom.hasAttribute('data-fullpage-cover') &&
      !dom.querySelector?.('[data-fullpage-cover="true"]');
    const isFullPageCover =
      entry.node.type.name === 'image' &&
      (dom.hasAttribute('data-fullpage-cover') ||
        Boolean(dom.querySelector?.('[data-fullpage-cover="true"]')) ||
        ((entry.node.attrs?.verticalRel === 'page' || entry.node.attrs?.horizontalRel === 'page') &&
          Number(entry.node.attrs?.heightPx || 0) >= pageBoxList[0].heightPx * 0.72));

    let height: number;
    if (isBreak) {
      height = Math.max(0, Math.min(4, rect.height / scale));
    } else if (isFloatingZeroHeight) {
      height = 0;
    } else if (isFullPageCover) {
      height = Math.max(120, firstPageUsableHeight - 4);
    } else {
      height = Math.max(12, rect.height / scale);
    }

    measuredBlocks.push({
      naturalTop: rawTop - oldSpacer,
      height,
      marginTop,
      oldSpacer,
      isFullPageCover,
    });
  }

  for (let i = 0; i < childEntries.length; i++) {
    const entry = childEntries[i];
    const measured = measuredBlocks[i];
    const node = entry.node;
    const isBreakNode = node.type.name === 'sectionBreak';

    if (!measured) {
      if (isBreakNode) {
        forceBreakOnNext = true;
        if (node.attrs?.kind === 'section') advanceSectionOnNext = true;
      }
      continue;
    }

    const naturalTop = measured.naturalTop + cumulativeDelta;
    const blockH = measured.height;
    const blockFootnotes = collectNodeFootnotes(node);

    let box = pageBoxList[pageIdx];
    let pTop = getPageTop(pageIdx, pageBoxList);
    const currentFnCount = (pageFootnoteNums[pageIdx]?.size ?? 0) + blockFootnotes.length;
    const fnReserve = currentFnCount > 0 ? currentFnCount * FOOTNOTE_LINE_RESERVE_PX + 10 : 0;
    let bodyBottomLimit = pTop + box.heightPx - box.paddingBottomPx - proseOriginY - fnReserve;

    const explicitBreakBefore = node.attrs?.pageBreakBefore === 'true' && blocksOnPage > 0;
    const keepNext =
      blocksOnPage > 0 &&
      (node.type.name === 'heading' || node.attrs?.keepNext === 'true') &&
      i + 1 < childEntries.length &&
      measuredBlocks[i + 1] !== null;

    let keepNextOverflow = false;
    if (keepNext) {
      const nextH = Math.min(measuredBlocks[i + 1]!.height, 56);
      if (naturalTop + blockH + 8 + nextH > bodyBottomLimit) {
        keepNextOverflow = true;
      }
    }

    // Never push an initial full-page cover image from Page 1 to Page 2 just because of an empty leading paragraph
    const hasNonEmptyBeforeOnFirstPage =
      pageIdx === 0 &&
      measured.isFullPageCover &&
      childEntries.slice(0, i).some((prev) => {
        const t = (prev.node.textContent || '').trim();
        return t.length > 0 || prev.node.type.name === 'image';
      });
    const isInitialCoverOnFirstPage = pageIdx === 0 && measured.isFullPageCover && !hasNonEmptyBeforeOnFirstPage;

    const overflowsPage =
      !isInitialCoverOnFirstPage && blocksOnPage > 0 && blockH > 0 && naturalTop + blockH > bodyBottomLimit + 2;

    let assignedSpacer = 0;
    let isFirstBlockOnNewPage = false;
    if (!isBreakNode && !isInitialCoverOnFirstPage && (forceBreakOnNext || explicitBreakBefore || overflowsPage || keepNextOverflow)) {
      if (advanceSectionOnNext && secIdx + 1 < sections.length) {
        secIdx++;
        pageInSection = 1;
      } else {
        pageInSection++;
      }
      pageIdx++;
      const nextBox = getSectionBox(sections, secIdx);
      pageBoxList.push({
        ...nextBox,
        pageIndex: pageIdx,
        pageInSection,
        sectionIndex: secIdx,
      });
      pageFootnoteNums.push(new Set<number>());

      const nextPageTop = getPageTop(pageIdx, pageBoxList);
      // Convert sheet coordinate (nextPageTop + nextBox.paddingTopPx) back into proseEl coordinate space!
      const targetContentTop = nextPageTop + nextBox.paddingTopPx - proseOriginY;
      // Subtract current CSS marginTop because nf-page-top-block zeroes margin-top at the start of a new page
      const naturalTopWithoutMargin = naturalTop - (measured.oldSpacer === 0 ? measured.marginTop : 0);
      assignedSpacer = Math.max(0, Math.round(targetContentTop - naturalTopWithoutMargin));
      isFirstBlockOnNewPage = true;
      blocksOnPage = 0;
      forceBreakOnNext = false;
      advanceSectionOnNext = false;
      box = pageBoxList[pageIdx];
      pTop = nextPageTop;
      const newFnReserve = blockFootnotes.length > 0 ? blockFootnotes.length * FOOTNOTE_LINE_RESERVE_PX + 10 : 0;
      bodyBottomLimit = pTop + box.heightPx - box.paddingBottomPx - proseOriginY - newFnReserve;
    } else if (isBreakNode && forceBreakOnNext) {
      // Consecutive explicit break inserts an intentional blank page
      if (advanceSectionOnNext && secIdx + 1 < sections.length) {
        secIdx++;
        pageInSection = 1;
      } else {
        pageInSection++;
      }
      pageIdx++;
      const nextBox = getSectionBox(sections, secIdx);
      pageBoxList.push({
        ...nextBox,
        pageIndex: pageIdx,
        pageInSection,
        sectionIndex: secIdx,
      });
      pageFootnoteNums.push(new Set<number>());
      const nextPageTop = getPageTop(pageIdx, pageBoxList);
      const targetContentTop = nextPageTop + nextBox.paddingTopPx - proseOriginY;
      assignedSpacer = Math.max(0, Math.round(targetContentTop - naturalTop));
      blocksOnPage = 0;
      forceBreakOnNext = false;
      advanceSectionOnNext = false;
      box = pageBoxList[pageIdx];
      pTop = nextPageTop;
      bodyBottomLimit = pTop + box.heightPx - box.paddingBottomPx - proseOriginY;
    }

    if (assignedSpacer > 1 || isFirstBlockOnNewPage) {
      nextSpacers.push({
        pos: entry.offset,
        height: assignedSpacer,
        nodeEnd: isFirstBlockOnNewPage ? entry.offset + node.nodeSize : undefined,
      });
    }
    cumulativeDelta += assignedSpacer - measured.oldSpacer;

    const placedTop = naturalTop + assignedSpacer;
    const placedBottom = placedTop + blockH;

    if (!isBreakNode) {
      blockPageBounds.push({
        pmFrom: entry.offset,
        pmTo: entry.offset + node.nodeSize,
        page: pageIdx + 1,
      });
    }

    // Track footnotes on the assigned page
    for (const num of blockFootnotes) {
      pageFootnoteNums[pageIdx]?.add(num);
    }

    // Track headings (H1-H6) & manually included paragraphs (outlineLevel 0..5) for Sumário & live outline navigation
    const isTocNode =
      node.type.name === 'tocBlock' ||
      node.type.name === 'tocEntry' ||
      Boolean(node.attrs?.tocLevel) ||
      Boolean(node.attrs?.isTocHeading);

    const parsedOutline =
      node.attrs?.outlineLevel !== null && node.attrs?.outlineLevel !== undefined && node.attrs?.outlineLevel !== ''
        ? Number(node.attrs.outlineLevel)
        : NaN;

    const lvlAttr: TocLevel | null = isTocNode
      ? null
      : node.type.name === 'heading'
        ? (Math.min(6, Math.max(1, Number(node.attrs?.level || 1))) as TocLevel)
        : Number.isFinite(parsedOutline) && parsedOutline >= 0 && parsedOutline <= 5
          ? (Math.min(6, Math.max(1, parsedOutline + 1)) as TocLevel)
          : null;

    if (lvlAttr && node.textContent.trim().length > 0) {
      const resolvedAnchor = node.attrs?.bookmarkId || undefined;
      headingLocations.push({
        text: node.textContent.trim(),
        level: lvlAttr,
        pageNumber: pageIdx + 1,
        physicalPageNumber: pageIdx + 1,
        pageLabel: String(pageIdx + 1),
        sheetIndex: pageIdx,
        pmPos: entry.offset,
        textOffset: entry.textOffsetStart,
        anchorId: resolvedAnchor,
        headingId: resolvedAnchor || `nf-hd-${entry.offset}`,
      });
    }

    // If a massive block itself extends onto extra sheets (never split a 1-page cover), add trailing sheet slots
    while (!measured.isFullPageCover && blockH > 0 && placedBottom > bodyBottomLimit + 4 && pageIdx < 5000) {
      pageInSection++;
      pageIdx++;
      const extraBox = getSectionBox(sections, secIdx);
      pageBoxList.push({
        ...extraBox,
        pageIndex: pageIdx,
        pageInSection,
        sectionIndex: secIdx,
      });
      pageFootnoteNums.push(new Set<number>());
      const nextTop = getPageTop(pageIdx, pageBoxList);
      bodyBottomLimit = nextTop + extraBox.heightPx - extraBox.paddingBottomPx - proseOriginY;
      blocksOnPage = 0;
    }

    if (isBreakNode) {
      forceBreakOnNext = true;
      if (node.attrs?.kind === 'section') {
        advanceSectionOnNext = true;
      }
    } else if (blockH > 0) {
      blocksOnPage++;
    }
  }

  // Ensure at least 1 page slot
  if (pageBoxList.length === 0) {
    pageBoxList.push({ ...getSectionBox(sections, 0), pageIndex: 0, pageInSection: 1, sectionIndex: 0 });
    pageFootnoteNums.push(new Set<number>());
  }

  const totalPages = pageBoxList.length;
  let runningPageNum = (sections[0].pageNumberStart ?? 1) - 1;
  let prevSecIndex = -1;

  const slots: ComputedPageSheetSlot[] = pageBoxList.map((box, idx) => {
    if (box.sectionIndex !== prevSecIndex) {
      prevSecIndex = box.sectionIndex;
      if (box.sec.pageNumberStart !== null && box.sectionIndex > 0) {
        runningPageNum = box.sec.pageNumberStart;
      } else {
        runningPageNum++;
      }
    } else {
      runningPageNum++;
    }
    const globalPageNumber = Math.max(1, runningPageNum);
    const isEven = globalPageNumber % 2 === 0;
    const mirrorLeft = box.sec.margins.mirrorMargins && isEven ? box.paddingRightPx : box.paddingLeftPx;
    const mirrorRight = box.sec.margins.mirrorMargins && isEven ? box.paddingLeftPx : box.paddingRightPx;

    const hf = resolveHeaderFooterForPage({
      section: box.sec,
      pageNumberInSection: box.pageInSection,
      globalPageNumber,
      totalPages,
      bookTitle: cfg.bookTitle,
      chapterTitle: cfg.chapterTitle,
    });

    const fns: FootnoteItem[] = [];
    for (const num of pageFootnoteNums[idx] ?? []) {
      const found = fnMap.get(num);
      if (found) fns.push(found);
    }

    return {
      pageIndex: idx,
      globalPageNumber,
      pageNumberInSection: box.pageInSection,
      sectionIndex: box.sectionIndex,
      section: box.sec,
      widthPx: box.widthPx,
      heightPx: box.heightPx,
      paddingTopPx: box.paddingTopPx,
      paddingBottomPx: box.paddingBottomPx,
      paddingLeftPx: mirrorLeft,
      paddingRightPx: mirrorRight,
      headerText: hf.headerText,
      footerText: hf.footerText,
      headerHtml: hf.headerHtml,
      footerHtml: hf.footerHtml,
      pageNumberLabel: hf.pageNumberLabel,
      footnotes: fns,
    };
  });

  // Determine current cursor page using selection coordinate inside sheet coordinate space
  let currentPage = 1;
  try {
    const selPos = Math.max(1, Math.min(view.state.doc.content.size, view.state.selection.from));
    const selCoords = view.coordsAtPos(selPos);
    const relY = (selCoords.top - proseRect.top) / scale + proseOriginY;
    for (let p = 0; p < slots.length; p++) {
      const pTop = getPageTop(p, pageBoxList);
      if (relY >= pTop - gapPx / 2) {
        currentPage = p + 1;
      }
    }
  } catch {
    currentPage = 1;
  }

  // Map headingLocations to exact printed pageNumber and pageLabel (Roman/decimal/section-restarted)
  for (const h of headingLocations) {
    const slot = slots[h.sheetIndex];
    if (slot) {
      h.pageNumber = slot.globalPageNumber;
      h.pageLabel = slot.pageNumberLabel || String(slot.globalPageNumber);
    }
  }

  return {
    spacers: nextSpacers,
    snapshot: {
      totalPages,
      currentPage,
      slots,
      headingLocations,
      blockPageBounds,
    },
  };
}

function spacersEqual(a: SpacerEntry[], b: SpacerEntry[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].pos !== b[i].pos || Math.abs(a[i].height - b[i].height) > 2) {
      return false;
    }
  }
  return true;
}

export const PaginatedLayoutExtension = Extension.create({
  name: 'paginatedLayout',

  addProseMirrorPlugins() {
    return [
      new Plugin<PaginatedPluginState>({
        key: paginatedLayoutPluginKey,
        state: {
          init: () => ({
            spacers: [],
            decorations: DecorationSet.empty,
            config: null,
          }),
          apply: (tr, prev) => {
            const meta = tr.getMeta(paginatedLayoutPluginKey) as
              | { type: 'config'; config: PaginatedLayoutConfig }
              | { type: 'spacers'; spacers: SpacerEntry[] }
              | undefined;

            if (meta?.type === 'config') {
              return {
                ...prev,
                config: meta.config,
              };
            }

            if (meta?.type === 'spacers') {
              return {
                ...prev,
                spacers: meta.spacers,
                decorations: buildDecorations(tr.doc, meta.spacers),
              };
            }

            if (tr.docChanged && prev.spacers.length > 0) {
              const mapped: SpacerEntry[] = [];
              for (const sp of prev.spacers) {
                const nextPos = tr.mapping.map(sp.pos, -1);
                if (nextPos >= 0 && nextPos < tr.doc.content.size) {
                  mapped.push({ pos: nextPos, height: sp.height });
                }
              }
              return {
                ...prev,
                spacers: mapped,
                decorations: buildDecorations(tr.doc, mapped),
              };
            }

            return prev;
          },
        },
        props: {
          decorations(state) {
            return paginatedLayoutPluginKey.getState(state)?.decorations ?? DecorationSet.empty;
          },
        },
        view(editorView) {
          let rafId: number | null = null;
          let debounceTimer: number | null = null;
          let lastSnapshotSig = '';
          let settlePasses = 0;

          const runMeasure = () => {
            if (rafId !== null) window.cancelAnimationFrame(rafId);
            rafId = window.requestAnimationFrame(() => {
              rafId = null;
              if (editorView.isDestroyed) return;
              const pluginState = paginatedLayoutPluginKey.getState(editorView.state);
              if (!pluginState?.config) return;
              const result = measurePaginatedLayout(editorView, pluginState);
              if (!result) return;

              const boundsSig = (result.snapshot.blockPageBounds ?? [])
                .map((b) => `${b.pmFrom}:${b.page}`)
                .join(',');
              const snapSig = `${result.snapshot.totalPages}|${result.snapshot.currentPage}|${result.snapshot.headingLocations
                .map((h) => `${h.level}:${h.text}:${h.pageNumber}:${h.pageLabel}:${h.headingId || ''}:${h.pmPos}`)
                .join(';')}|${result.snapshot.slots
                .map((s) => `${s.headerText}:${s.headerHtml || ''}:${s.footerHtml || ''}:${s.pageNumberLabel}:${s.footnotes.length}`)
                .join('|')}|${boundsSig}`;

              const spacersChanged = !spacersEqual(pluginState.spacers, result.spacers);
              if (spacersChanged) {
                editorView.dispatch(
                  editorView.state.tr
                    .setMeta(paginatedLayoutPluginKey, { type: 'spacers', spacers: result.spacers })
                    .setMeta('addToHistory', false)
                );
                if (settlePasses < 2) {
                  settlePasses++;
                  scheduleMeasure(true, 0);
                }
              }
              if (snapSig !== lastSnapshotSig || spacersChanged) {
                lastSnapshotSig = snapSig;
                pluginState.config.onLayoutUpdate?.(result.snapshot);
              }
            });
          };

          const scheduleMeasure = (isSettlePass = false, delayMs = 0) => {
            if (!isSettlePass) settlePasses = 0;
            if (debounceTimer !== null) {
              window.clearTimeout(debounceTimer);
              debounceTimer = null;
            }
            if (delayMs > 0) {
              debounceTimer = window.setTimeout(() => {
                debounceTimer = null;
                runMeasure();
              }, delayMs);
            } else {
              runMeasure();
            }
          };

          const onFontsLoaded = () => scheduleMeasure(false, 40);
          window.addEventListener('nf-fonts-loaded', onFontsLoaded);
          if (typeof document !== 'undefined' && 'fonts' in document) {
            void document.fonts.ready.then(() => {
              if (!editorView.isDestroyed) scheduleMeasure(false, 40);
            });
          }

          scheduleMeasure(false, 0);

          return {
            update(view, prevState) {
              const prevCfg = paginatedLayoutPluginKey.getState(prevState)?.config;
              const curCfg = paginatedLayoutPluginKey.getState(view.state)?.config;
              if (prevCfg !== curCfg) {
                scheduleMeasure(false, 0);
              } else if (view.state.doc !== prevState.doc) {
                scheduleMeasure(false, 90);
              } else if (view.state.selection !== prevState.selection) {
                scheduleMeasure(false, 140);
              }
            },
            destroy() {
              window.removeEventListener('nf-fonts-loaded', onFontsLoaded);
              if (debounceTimer !== null) window.clearTimeout(debounceTimer);
              if (rafId !== null) window.cancelAnimationFrame(rafId);
            },
          };
        },
      }),
    ];
  },
});

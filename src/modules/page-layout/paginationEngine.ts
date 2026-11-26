import type {
  DocumentModel,
  DocumentSectionConfig,
  FootnoteItem,
  NovelForgeSettings,
} from '../../types/novelforge';
import { resolveHeaderFooterForPage } from '../headers-footers/headersFooters';
import {
  createDefaultSectionConfig,
  getEffectiveSectionDimensionsPx,
} from '../section-management/sectionManager';

export interface RenderedPageSheet {
  pageNumber: number;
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
  pageNumberLabel: string;
  htmlBlocks: string[];
  wordCount: number;
  startOffset: number;
  endOffset: number;
  footnotes: FootnoteItem[];
}

interface HtmlUnit {
  tag: string;
  attrs: string;
  innerHtml: string;
  html: string;
  plainText: string;
  textWords: number;
  kind: 'block' | 'page_break' | 'section_break';
  keepNext: boolean;
  keepLines: boolean;
  pageBreakBefore?: boolean;
  startOffset: number;
  endOffset: number;
  footnoteNums: number[];
}

interface DomMeasureContext {
  host: HTMLDivElement;
  sig: string;
}

const blockMeasurementCache = new Map<string, number>();
let sharedMeasureHost: HTMLDivElement | null = null;

function stripTagsQuick(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
}

function getOrCreateMeasureHost(
  contentWidthPx: number,
  settings: NovelForgeSettings,
  columns: number
): DomMeasureContext | null {
  if (typeof document === 'undefined') return null;

  const colCount = Math.max(1, columns);
  const effectiveColWidth =
    colCount > 1
      ? Math.max(140, Math.floor((contentWidthPx - (colCount - 1) * 18) / colCount))
      : Math.max(180, Math.floor(contentWidthPx));

  const sig = `${effectiveColWidth}|${settings.editorFont}|${settings.fontSizePx}|${settings.lineHeight}|${settings.firstLineIndentEm}|${settings.paragraphSpacingAfterEm}|${settings.letterSpacingPx}`;

  if (!sharedMeasureHost || !document.body.contains(sharedMeasureHost)) {
    sharedMeasureHost = document.createElement('div');
    sharedMeasureHost.className = 'novelforge-prose';
    sharedMeasureHost.setAttribute('aria-hidden', 'true');
    sharedMeasureHost.style.position = 'fixed';
    sharedMeasureHost.style.left = '-99999px';
    sharedMeasureHost.style.top = '0';
    sharedMeasureHost.style.visibility = 'hidden';
    sharedMeasureHost.style.pointerEvents = 'none';
    sharedMeasureHost.style.minHeight = '0';
    sharedMeasureHost.style.height = 'auto';
    sharedMeasureHost.style.overflow = 'visible';
    sharedMeasureHost.style.boxSizing = 'border-box';
    document.body.appendChild(sharedMeasureHost);
  }

  sharedMeasureHost.style.width = `${effectiveColWidth}px`;
  sharedMeasureHost.style.fontFamily = settings.editorFont;
  sharedMeasureHost.style.fontSize = `${settings.fontSizePx}px`;
  sharedMeasureHost.style.lineHeight = String(settings.lineHeight);
  sharedMeasureHost.style.letterSpacing = `${settings.letterSpacingPx}px`;
  sharedMeasureHost.style.setProperty('--nf-line-height', String(settings.lineHeight));
  sharedMeasureHost.style.setProperty('--nf-first-indent', `${settings.firstLineIndentEm}em`);
  sharedMeasureHost.style.setProperty('--nf-para-after', `${settings.paragraphSpacingAfterEm}em`);

  return { host: sharedMeasureHost, sig };
}

function measureHtmlHeightFallback(
  tag: string,
  plainText: string,
  html: string,
  contentWidthPx: number,
  settings: NovelForgeSettings,
  columns: number
): number {
  const effectiveWidth =
    columns > 1 ? Math.max(140, (contentWidthPx - (columns - 1) * 18) / columns) : Math.max(180, contentWidthPx);
  const avgCharPx = settings.fontSizePx * 0.52 + Math.max(0, settings.letterSpacingPx);
  const charsPerLine = Math.max(18, Math.floor(effectiveWidth / avgCharPx));
  const lines = Math.max(1, Math.ceil(Math.max(1, plainText.length) / charsPerLine));
  const baseLinePx = settings.fontSizePx * settings.lineHeight;

  if (/<img\b/i.test(html)) {
    const hMatch = html.match(/height=["']?(\d+)/i);
    if (hMatch) return Math.min(480, Math.max(80, Number(hMatch[1]))) + 20;
    return 240;
  }
  if (tag === 'h1') return Math.round(lines * settings.fontSizePx * 1.75 * 1.25 + 24);
  if (tag === 'h2') return Math.round(lines * settings.fontSizePx * 1.35 * 1.3 + 20);
  if (tag === 'h3') return Math.round(lines * settings.fontSizePx * 1.15 * 1.3 + 14);
  if (tag === 'h4' || tag === 'h5' || tag === 'h6') {
    return Math.round(lines * settings.fontSizePx * 1.05 * 1.3 + 12);
  }
  if (tag === 'tocblock') {
    const rowCount = Math.max(1, (html.match(/class=["'][^"']*nf-toc-line[^"']*["']/gi) || []).length);
    const hasTitle = /class=["'][^"']*nf-toc-block-title[^"']*["']/i.test(html) ? 1 : 0;
    return Math.round((rowCount * 24) + (hasTitle ? 36 : 0) + 20);
  }
  if (tag === 'table') {
    const trCount = (html.match(/<tr\b/gi) || []).length || 2;
    return Math.round(trCount * (settings.fontSizePx * 2.1) + 28);
  }
  if (tag === 'ul' || tag === 'ol') {
    const liCount = Math.max(1, (html.match(/<li\b/gi) || []).length);
    return Math.round(Math.max(lines, liCount) * baseLinePx + settings.fontSizePx * 0.8);
  }
  return Math.round(lines * baseLinePx + settings.fontSizePx * settings.paragraphSpacingAfterEm);
}

function measureBlockHeightPx(
  ctx: DomMeasureContext | null,
  unit: Pick<HtmlUnit, 'tag' | 'plainText' | 'html'>,
  contentWidthPx: number,
  settings: NovelForgeSettings,
  columns: number
): number {
  if (!ctx) {
    return measureHtmlHeightFallback(unit.tag, unit.plainText, unit.html, contentWidthPx, settings, columns);
  }

  const cacheKey = `${ctx.sig}|${unit.html}`;
  const cached = blockMeasurementCache.get(cacheKey);
  if (cached !== undefined) return cached;

  ctx.host.innerHTML = unit.html;
  const el = ctx.host.firstElementChild as HTMLElement | null;
  let height = 0;
  if (el) {
    const rect = el.getBoundingClientRect();
    const cs = window.getComputedStyle(el);
    const mt = parseFloat(cs.marginTop || '0') || 0;
    const mb = parseFloat(cs.marginBottom || '0') || 0;
    height = Math.ceil(rect.height + mt + mb);
  } else {
    height = Math.ceil(ctx.host.getBoundingClientRect().height);
  }

  if (height <= 0) {
    height = measureHtmlHeightFallback(unit.tag, unit.plainText, unit.html, contentWidthPx, settings, columns);
  }

  if (blockMeasurementCache.size > 4000) {
    blockMeasurementCache.clear();
  }
  blockMeasurementCache.set(cacheKey, height);
  return height;
}

function buildInlineParagraphVariant(
  tag: string,
  attrs: string,
  innerContent: string,
  startOffset: number,
  endOffset: number,
  isContinuation: boolean
): string {
  const cleanAttrs = attrs
    .replace(/\s*data-continuation=["'][^"']*["']/gi, '')
    .replace(/\s*data-offset-start=["'][^"']*["']/gi, '')
    .replace(/\s*data-offset-end=["'][^"']*["']/gi, '');

  const continuationAttrs = isContinuation ? ' data-continuation="true"' : '';
  const offsetAttrs = ` data-offset-start="${startOffset}" data-offset-end="${endOffset}"`;

  if (isContinuation) {
    if (/style=["'][^"']*["']/i.test(cleanAttrs)) {
      const updated = cleanAttrs.replace(
        /style=(["'])([^"']*)\1/i,
        (_, q, st) => `style=${q}text-indent: 0; ${st}${q}`
      );
      return `<${tag}${updated}${continuationAttrs}${offsetAttrs}>${innerContent}</${tag}>`;
    }
    return `<${tag}${cleanAttrs}${continuationAttrs}${offsetAttrs} style="text-indent: 0">${innerContent}</${tag}>`;
  }
  return `<${tag}${cleanAttrs}${offsetAttrs}>${innerContent}</${tag}>`;
}

function splitUnitAtHeight(
  ctx: DomMeasureContext | null,
  unit: HtmlUnit,
  remainingHeightPx: number,
  contentWidthPx: number,
  settings: NovelForgeSettings,
  columns: number
): { first: HtmlUnit; rest: HtmlUnit } | null {
  // Only split clean paragraphs/blockquotes without complex nested block tags
  if ((unit.tag !== 'p' && unit.tag !== 'blockquote') || unit.keepLines) return null;
  if (/<(img|table|ul|ol)\b/i.test(unit.innerHtml)) return null;

  const linePx = Math.max(16, settings.fontSizePx * settings.lineHeight);
  // Enforce orphan/widow >= 2 lines
  if (remainingHeightPx < linePx * 2.1) return null;

  const plainWords = unit.plainText.trim().split(/\s+/).filter(Boolean);
  // Ensure at least 2 lines remain for both sides (~14+ words minimum heuristic, or verify lines via DOM)
  if (plainWords.length < 10) return null;

  // Binary search across word tokens (preserves clean word boundaries)
  const measurePrefix = (wordCount: number): number => {
    const prefixText = plainWords.slice(0, wordCount).join(' ');
    const html = buildInlineParagraphVariant(
      unit.tag,
      unit.attrs,
      prefixText,
      unit.startOffset,
      unit.startOffset + prefixText.length,
      false
    );
    return measureBlockHeightPx(ctx, { tag: unit.tag, plainText: prefixText, html }, contentWidthPx, settings, columns);
  };

  let lo = 4;
  let hi = plainWords.length - 4;
  let best = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const h = measurePrefix(mid);
    if (h <= remainingHeightPx) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (best < 4 || best >= plainWords.length - 3) return null;

  const firstText = plainWords.slice(0, best).join(' ');
  const restText = plainWords.slice(best).join(' ');
  const firstHtml = buildInlineParagraphVariant(
    unit.tag,
    unit.attrs,
    firstText,
    unit.startOffset,
    unit.startOffset + firstText.length,
    false
  );
  const restStartOffset = unit.startOffset + firstText.length + 1;
  const restHtml = buildInlineParagraphVariant(
    unit.tag,
    unit.attrs,
    restText,
    restStartOffset,
    unit.endOffset,
    true
  );

  const firstHeight = measureBlockHeightPx(
    ctx,
    { tag: unit.tag, plainText: firstText, html: firstHtml },
    contentWidthPx,
    settings,
    columns
  );
  const restHeight = measureBlockHeightPx(
    ctx,
    { tag: unit.tag, plainText: restText, html: restHtml },
    contentWidthPx,
    settings,
    columns
  );

  // Enforce orphan/widow >= 2 lines on both current page and next page
  if (firstHeight < linePx * 1.9 || restHeight < linePx * 1.9) {
    return null;
  }

  return {
    first: {
      ...unit,
      innerHtml: firstText,
      html: firstHtml,
      plainText: firstText,
      textWords: best,
      endOffset: unit.startOffset + firstText.length,
    },
    rest: {
      ...unit,
      innerHtml: restText,
      html: restHtml,
      plainText: restText,
      textWords: plainWords.length - best,
      startOffset: restStartOffset,
    },
  };
}

function parseHtmlToUnits(html: string): HtmlUnit[] {
  const units: HtmlUnit[] = [];
  const tokenRe =
    /<(h[1-6]|p|blockquote|ul|ol|table|div)\b([^>]*)>|<hr\s*\/?>/gi;
  let runningOffset = 0;
  let cursor = 0;

  const findClosingTagEnd = (source: string, tagName: string, openEnd: number): number => {
    const re = new RegExp(`<\\/?${tagName}\\b[^>]*>`, 'gi');
    re.lastIndex = openEnd;
    let depth = 1;
    let match: RegExpExecArray | null;
    while ((match = re.exec(source)) !== null) {
      if (match[0].startsWith('</')) {
        depth--;
        if (depth === 0) return match.index + match[0].length;
      } else if (!match[0].endsWith('/>')) {
        depth++;
      }
    }
    return source.length;
  };

  while (cursor < html.length) {
    tokenRe.lastIndex = cursor;
    const m = tokenRe.exec(html);
    if (!m) break;

    if (!m[1]) {
      cursor = m.index + m[0].length;
      units.push({
        tag: 'hr',
        attrs: '',
        innerHtml: '',
        html: '',
        plainText: '',
        textWords: 0,
        kind: 'page_break',
        keepNext: false,
        keepLines: false,
        startOffset: runningOffset,
        endOffset: runningOffset,
        footnoteNums: [],
      });
      continue;
    }

    const tag = m[1].toLowerCase();
    const attrs = m[2] || '';
    const openEnd = m.index + m[0].length;
    const closeEnd = findClosingTagEnd(html, tag, openEnd);
    const closeTagLen = tag.length + 3; // </tag>
    const fullHtml = html.slice(m.index, closeEnd);
    const innerHtml = html.slice(openEnd, Math.max(openEnd, closeEnd - closeTagLen));
    cursor = closeEnd;

    if (tag === 'div') {
      if (/data-section-break=["']section["']/i.test(attrs)) {
        units.push({
          tag: 'div',
          attrs,
          innerHtml: '',
          html: '',
          plainText: '',
          textWords: 0,
          kind: 'section_break',
          keepNext: false,
          keepLines: false,
          startOffset: runningOffset,
          endOffset: runningOffset,
          footnoteNums: [],
        });
      } else if (/data-section-break=["']page["']/i.test(attrs)) {
        units.push({
          tag: 'div',
          attrs,
          innerHtml: '',
          html: '',
          plainText: '',
          textWords: 0,
          kind: 'page_break',
          keepNext: false,
          keepLines: false,
          startOffset: runningOffset,
          endOffset: runningOffset,
          footnoteNums: [],
        });
      } else if (/data-nf-toc-block=["']true["']/i.test(attrs)) {
        const plain = stripTagsQuick(fullHtml).replace(/\s+/g, ' ').trim();
        units.push({
          tag: 'tocblock',
          attrs,
          innerHtml,
          html: fullHtml,
          plainText: plain,
          textWords: 0,
          kind: 'block',
          keepNext: false,
          keepLines: true,
          pageBreakBefore: /data-page-break-before=["']true["']/i.test(attrs),
          startOffset: runningOffset,
          endOffset: runningOffset,
          footnoteNums: [],
        });
      }
      continue;
    }

    const plain = stripTagsQuick(fullHtml).replace(/\s+/g, ' ').trim();
    const words = plain ? plain.split(' ').filter(Boolean).length : 0;
    const startOffset = runningOffset;
    const endOffset = startOffset + plain.length;
    runningOffset = endOffset + (plain.length > 0 ? 1 : 0);

    const footnoteNums: number[] = [];
    const fnRe = /data-footnote=["'][^"']*["'][^>]*\bnum=["'](\d+)["']/gi;
    let fnm: RegExpExecArray | null;
    while ((fnm = fnRe.exec(fullHtml)) !== null) {
      footnoteNums.push(Number(fnm[1]));
    }

    const isHeading = /^h[1-6]$/.test(tag);
    const keepNext = isHeading || /data-keep-next=["']true["']/i.test(attrs);
    const keepLines = /data-keep-lines=["']true["']/i.test(attrs);
    const pageBreakBefore = /data-page-break-before=["']true["']/i.test(attrs);

    const annotatedHtml = buildInlineParagraphVariant(tag, attrs, innerHtml, startOffset, endOffset, false);

    units.push({
      tag,
      attrs,
      innerHtml,
      html: tag === 'table' || tag === 'ul' || tag === 'ol' ? fullHtml : annotatedHtml,
      plainText: plain,
      textWords: words,
      kind: 'block',
      keepNext,
      keepLines,
      pageBreakBefore,
      startOffset,
      endOffset,
      footnoteNums,
    });
  }

  return units;
}

export function paginateChapterHtml(params: {
  html: string;
  bookTitle: string;
  chapterTitle: string;
  documentModel?: DocumentModel | null;
  settings: NovelForgeSettings;
}): RenderedPageSheet[] {
  const { html, bookTitle, chapterTitle, documentModel, settings } = params;
  const sections =
    documentModel?.sections && documentModel.sections.length > 0
      ? documentModel.sections
      : [createDefaultSectionConfig(settings, 0)];

  const allFootnotesMap = new Map<number, FootnoteItem>();
  for (const fn of documentModel?.footnotes ?? []) {
    allFootnotesMap.set(fn.num, fn);
  }

  const queue = parseHtmlToUnits(html || '<p></p>');

  const rawPages: Array<{
    sectionIndex: number;
    pageNumberInSection: number;
    section: DocumentSectionConfig;
    htmlBlocks: string[];
    wordCount: number;
    startOffset: number;
    endOffset: number;
    footnoteNums: Set<number>;
  }> = [];

  let secIdx = 0;
  let secPage = 1;
  let curBlocks: string[] = [];
  let curWords = 0;
  let curHeight = 0;
  let curStartOffset = 0;
  let curEndOffset = 0;
  let curFootnotes = new Set<number>();

  const getSectionMetrics = (sIdx: number) => {
    const s = sections[Math.min(sIdx, sections.length - 1)];
    const dims = getEffectiveSectionDimensionsPx(s);
    const usableW = Math.max(200, dims.widthPx - dims.paddingLeftPx - dims.paddingRightPx);
    const headerFooterReserve = 66;
    const usableH = Math.max(220, dims.heightPx - dims.paddingTopPx - dims.paddingBottomPx - headerFooterReserve);
    return { sec: s, usableW, usableH, columns: s.columns || 1 };
  };

  const pushCurrentPage = (advanceSection: boolean) => {
    const sec = sections[Math.min(secIdx, sections.length - 1)];
    rawPages.push({
      sectionIndex: secIdx,
      pageNumberInSection: secPage,
      section: sec,
      htmlBlocks: curBlocks,
      wordCount: curWords,
      startOffset: curStartOffset,
      endOffset: curEndOffset,
      footnoteNums: curFootnotes,
    });
    curBlocks = [];
    curWords = 0;
    curHeight = 0;
    curStartOffset = curEndOffset;
    curFootnotes = new Set<number>();
    if (advanceSection && secIdx + 1 < sections.length) {
      secIdx++;
      secPage = 1;
    } else {
      secPage++;
    }
  };

  let i = 0;
  while (i < queue.length) {
    const unit = queue[i];
    if (unit.kind === 'section_break') {
      pushCurrentPage(true);
      i++;
      continue;
    }
    if (unit.kind === 'page_break') {
      pushCurrentPage(false);
      i++;
      continue;
    }

    if (unit.pageBreakBefore && curBlocks.length > 0) {
      pushCurrentPage(false);
    }

    const { usableW, usableH, columns } = getSectionMetrics(secIdx);
    const ctx = getOrCreateMeasureHost(usableW, settings, columns);
    const rawH = measureBlockHeightPx(ctx, unit, usableW, settings, columns);
    // Multi-column scales capacity proportionally across columns
    const effectiveH = columns > 1 ? Math.ceil(rawH / columns) : rawH;
    const extraFootnotesH = unit.footnoteNums.length * 22;
    const curFootnotesReserve = curFootnotes.size * 22;
    const availableH = usableH - curFootnotesReserve - curHeight;

    // KeepNext lookahead: prevent orphaned headings at bottom of a page
    if (
      curBlocks.length > 0 &&
      unit.keepNext &&
      i + 1 < queue.length &&
      queue[i + 1].kind === 'block'
    ) {
      const nextUnit = queue[i + 1];
      const nextRawH = measureBlockHeightPx(ctx, nextUnit, usableW, settings, columns);
      const minPairFollow = Math.min(nextRawH, Math.ceil(settings.fontSizePx * settings.lineHeight * 2.2));
      if (effectiveH + minPairFollow > availableH) {
        pushCurrentPage(false);
        continue;
      }
    }

    if (curBlocks.length > 0 && effectiveH + extraFootnotesH > availableH) {
      // Try real DOM/calibrated paragraph splitting before pushing whole block
      if (columns === 1) {
        const split = splitUnitAtHeight(
          ctx,
          unit,
          availableH - extraFootnotesH,
          usableW,
          settings,
          columns
        );
        if (split) {
          if (curBlocks.length === 0) curStartOffset = split.first.startOffset;
          curBlocks.push(split.first.html);
          curWords += split.first.textWords;
          curEndOffset = split.first.endOffset;
          for (const fnNum of split.first.footnoteNums) curFootnotes.add(fnNum);
          queue.splice(i + 1, 0, split.rest);
          pushCurrentPage(false);
          i++;
          continue;
        }
      }
      pushCurrentPage(false);
      continue;
    }

    if (curBlocks.length === 0) {
      curStartOffset = unit.startOffset;
    }
    curBlocks.push(unit.html);
    curWords += unit.textWords;
    curHeight += effectiveH;
    curEndOffset = unit.endOffset;
    for (const fnNum of unit.footnoteNums) curFootnotes.add(fnNum);
    i++;
  }

  if (curBlocks.length > 0 || rawPages.length === 0) {
    rawPages.push({
      sectionIndex: secIdx,
      pageNumberInSection: secPage,
      section: sections[Math.min(secIdx, sections.length - 1)],
      htmlBlocks: curBlocks.length > 0 ? curBlocks : ['<p></p>'],
      wordCount: curWords,
      startOffset: curStartOffset,
      endOffset: curEndOffset,
      footnoteNums: curFootnotes,
    });
  }

  const totalPages = rawPages.length;
  let runningPageNum = (sections[0].pageNumberStart ?? 1) - 1;
  let lastSecIndex = -1;

  return rawPages.map((p) => {
    if (p.sectionIndex !== lastSecIndex) {
      lastSecIndex = p.sectionIndex;
      if (p.section.pageNumberStart !== null && p.sectionIndex > 0) {
        runningPageNum = p.section.pageNumberStart;
      } else {
        runningPageNum++;
      }
    } else {
      runningPageNum++;
    }

    const globalPageNumber = Math.max(1, runningPageNum);
    const dims = getEffectiveSectionDimensionsPx(p.section);
    const isEven = globalPageNumber % 2 === 0;
    const mirrorLeft = p.section.margins.mirrorMargins && isEven ? dims.paddingRightPx : dims.paddingLeftPx;
    const mirrorRight = p.section.margins.mirrorMargins && isEven ? dims.paddingLeftPx : dims.paddingRightPx;

    const hf = resolveHeaderFooterForPage({
      section: p.section,
      pageNumberInSection: p.pageNumberInSection,
      globalPageNumber,
      totalPages,
      bookTitle,
      chapterTitle,
    });

    const pageFootnotes: FootnoteItem[] = [];
    for (const fnNum of p.footnoteNums) {
      const found = allFootnotesMap.get(fnNum);
      if (found) pageFootnotes.push(found);
    }

    return {
      pageNumber: globalPageNumber,
      pageNumberInSection: p.pageNumberInSection,
      sectionIndex: p.sectionIndex,
      section: p.section,
      widthPx: dims.widthPx,
      heightPx: dims.heightPx,
      paddingTopPx: dims.paddingTopPx,
      paddingBottomPx: dims.paddingBottomPx,
      paddingLeftPx: mirrorLeft,
      paddingRightPx: mirrorRight,
      headerText: hf.headerText,
      footerText: hf.footerText,
      pageNumberLabel: hf.pageNumberLabel,
      htmlBlocks: p.htmlBlocks,
      wordCount: p.wordCount,
      startOffset: p.startOffset,
      endOffset: p.endOffset,
      footnotes: pageFootnotes,
    };
  });
}

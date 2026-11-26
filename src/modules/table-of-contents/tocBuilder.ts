import type {
  Chapter,
  NovelForgeSettings,
  TocBlockData,
  TocEntryItem,
  TocLevel,
  TocStyleConfig,
} from '../../types/novelforge';
import type {
  ComputedPageSheetSlot,
  PaginatedHeadingLocation,
  PaginatedLayoutSnapshot,
} from '../editor/PaginatedLayoutExtension';
import { formatCssFontFamily } from '../editor/fontCatalog';
import { paginateChapterHtml } from '../page-layout/paginationEngine';

export const DEFAULT_TOC_STYLE: TocStyleConfig = {
  title: 'Sumário',
  showTitle: true,
  titleBold: true,
  fontFamily: 'Source Serif 4',
  fontSizePt: 11,
  lineHeight: 1.5,
  indentPerLevelMm: 6,
  leaderStyle: 'dotted',
  alignPageNumbersRight: true,
  clickableLinks: true,
  maxLevel: 3,
  autoUpdate: false,
  showBorderInExport: false,
};

export function clampTocLevel(n: number): TocLevel {
  const safe = Number.isFinite(n) ? Math.round(n) : 1;
  return Math.min(6, Math.max(1, safe)) as TocLevel;
}

function stripTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function unescapeAttr(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function normalizeTitleKey(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isTocTitleHeading(text: string): boolean {
  const clean = text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[:\-–—.\s]+$/g, '')
    .trim();
  return (
    clean === 'sumario' ||
    clean === 'indice' ||
    clean === 'table of contents' ||
    clean === 'contents' ||
    clean === 'indice geral' ||
    clean === 'sumario geral'
  );
}

const STANDARD_HYPERLINK_BLUE_HEX = new Set([
  '#00f',
  '#0000ff',
  '#0000ee',
  '#0563c1',
  '#1155cc',
  '#15c',
  '#0b57d0',
  '#1a73e8',
  '#0066cc',
  '#0055cc',
  '#2563eb',
  '#3b82f6',
  '#000080',
  '#0645ad',
  '#0b0080',
]);

export function isHyperlinkBlueColor(color: unknown): boolean {
  if (typeof color !== 'string') return false;
  const c = color.trim().toLowerCase();
  if (!c) return false;
  if (c === 'blue' || c === 'hyperlink') return true;
  if (STANDARD_HYPERLINK_BLUE_HEX.has(c)) return true;

  const rgbMatch = c.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    const hex = `#${[r, g, b]
      .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0'))
      .join('')}`;
    if (STANDARD_HYPERLINK_BLUE_HEX.has(hex)) return true;
  }
  return false;
}

export function sanitizeTocColor(color: unknown): string | undefined {
  if (typeof color !== 'string') return undefined;
  const trimmed = color.trim();
  if (!trimmed || isHyperlinkBlueColor(trimmed)) return undefined;
  return trimmed;
}

/**
 * Computes a deterministic signature of headings (titles, levels, printed page labels, anchors)
 * to detect when a TOC block is outdated without recalculating on every keystroke.
 */
export function computeHeadingsSignature(entries: TocEntryItem[], maxLevel: TocLevel = 6): string {
  const filtered = entries.filter((e) => e.level <= maxLevel && !isTocTitleHeading(e.title));
  return filtered
    .map(
      (e) =>
        `${e.level}|${normalizeTitleKey(e.title)}|${e.pageLabel || String(e.pageNumber)}|${
          e.sourceHeadingId || e.anchorId || ''
        }`
    )
    .join(';;');
}

export function encodeTocPayload(block: TocBlockData): string {
  return encodeURIComponent(JSON.stringify(block));
}

export function decodeTocPayload(raw: string): TocBlockData | null {
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(unescapeAttr(raw));
    const parsed = JSON.parse(decoded) as Partial<TocBlockData>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.entries)) {
      return null;
    }
    const style: TocStyleConfig = {
      ...DEFAULT_TOC_STYLE,
      ...(parsed.style || {}),
      color: sanitizeTocColor(parsed.style?.color),
      titleColor: sanitizeTocColor(parsed.style?.titleColor),
      maxLevel: clampTocLevel(parsed.style?.maxLevel ?? DEFAULT_TOC_STYLE.maxLevel),
    };
    const titleStyle = parsed.titleStyle
      ? {
          ...parsed.titleStyle,
          color: sanitizeTocColor(parsed.titleStyle.color),
        }
      : undefined;
    return {
      id: parsed.id || `toc-block-${Date.now().toString(36)}`,
      title: typeof parsed.title === 'string' ? parsed.title : style.title,
      showTitle: parsed.showTitle !== false,
      titleStyle,
      entries: parsed.entries.map((e, idx) => ({
        ...e,
        id: e.id || `toc-entry-${idx + 1}`,
        level: clampTocLevel(e.level),
        color: sanitizeTocColor(e.color),
        pageNumber: Number.isFinite(Number(e.pageNumber)) ? Number(e.pageNumber) : 1,
      })),
      style,
      source: parsed.source || 'novelforge',
      isStaticImported: Boolean(parsed.isStaticImported),
      outdated: Boolean(parsed.outdated),
      autoUpdate: Boolean(parsed.autoUpdate ?? style.autoUpdate),
      lastUpdatedAt: parsed.lastUpdatedAt,
      sourceSignature: parsed.sourceSignature,
    };
  } catch {
    return null;
  }
}

export function createTocBlockData(
  entries: TocEntryItem[],
  titleOrStyle: string | Partial<TocStyleConfig> = 'Sumário',
  source: TocBlockData['source'] = 'novelforge',
  extra?: Partial<Omit<TocBlockData, 'entries' | 'style' | 'source'>>
): TocBlockData {
  const style: TocStyleConfig =
    typeof titleOrStyle === 'string'
      ? { ...DEFAULT_TOC_STYLE, title: titleOrStyle }
      : {
          ...DEFAULT_TOC_STYLE,
          ...titleOrStyle,
          color: sanitizeTocColor(titleOrStyle.color),
          titleColor: sanitizeTocColor(titleOrStyle.titleColor),
          maxLevel: clampTocLevel(titleOrStyle.maxLevel ?? DEFAULT_TOC_STYLE.maxLevel),
        };

  const filteredEntries = entries
    .filter((e) => e.level <= style.maxLevel && !isTocTitleHeading(e.title))
    .map((e, idx) => {
      const lvl = clampTocLevel(e.level);
      return {
        ...e,
        id: e.id || `toc-entry-${idx + 1}`,
        level: lvl,
        color: sanitizeTocColor(e.color),
        indentMm:
          typeof e.indentMm === 'number' && e.indentMm >= 0
            ? e.indentMm
            : (lvl - 1) * style.indentPerLevelMm,
        sourceHeadingId: e.sourceHeadingId || e.anchorId || `nf-hd-${idx + 1}`,
      };
    });

  const cleanTitleStyle = extra?.titleStyle
    ? { ...extra.titleStyle, color: sanitizeTocColor(extra.titleStyle.color) }
    : {
        fontFamily: style.titleFontFamily,
        fontSize: style.titleFontSizePt ? `${style.titleFontSizePt}pt` : undefined,
        color: sanitizeTocColor(style.titleColor),
        bold: style.titleBold ?? true,
      };

  return {
    id: extra?.id || `toc-block-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: extra?.title ?? style.title,
    showTitle: extra?.showTitle ?? style.showTitle !== false,
    titleStyle: cleanTitleStyle,
    entries: filteredEntries,
    style,
    source,
    isStaticImported: extra?.isStaticImported ?? false,
    outdated: extra?.outdated ?? false,
    autoUpdate: extra?.autoUpdate ?? Boolean(style.autoUpdate),
    lastUpdatedAt: extra?.lastUpdatedAt ?? new Date().toISOString(),
    sourceSignature: extra?.sourceSignature ?? computeHeadingsSignature(filteredEntries, style.maxLevel),
  };
}

/**
 * Serializes a unified TocBlockData into a single `<div class="nf-toc-block" data-nf-toc-block="true">`
 * with full JSON metadata + semantic inner fallback markup (preserving `.nf-toc-line` attributes for exports/readers).
 */
export function serializeTocBlockToHtml(block: TocBlockData): string {
  const cfg = { ...DEFAULT_TOC_STYLE, ...block.style };
  const payload = encodeTocPayload(block);

  const titleCss: string[] = [];
  if (block.titleStyle?.fontFamily) titleCss.push(`font-family: ${formatCssFontFamily(block.titleStyle.fontFamily)}`);
  if (block.titleStyle?.fontSize) titleCss.push(`font-size: ${block.titleStyle.fontSize}`);
  if (block.titleStyle?.color) titleCss.push(`color: ${block.titleStyle.color}`);
  if (block.titleStyle?.bold !== undefined) {
    titleCss.push(`font-weight: ${block.titleStyle.bold ? 700 : 400}`);
  }
  if (block.titleStyle?.alignment) titleCss.push(`text-align: ${block.titleStyle.alignment}`);

  const titleHtml =
    block.showTitle && block.title.trim()
      ? `<div class="nf-toc-block-title" data-toc-heading="true"${
          titleCss.length ? ` style="${escapeHtml(titleCss.join('; '))}"` : ''
        }>${escapeHtml(block.title)}</div>`
      : '';

  const rowsHtml = block.entries
    .filter((e) => e.level <= cfg.maxLevel)
    .map((e) => {
      const level = clampTocLevel(e.level);
      const anchor = e.anchorId || e.sourceHeadingId || '';
      const anchorAttr = anchor ? ` data-toc-anchor="${escapeHtml(anchor)}"` : '';
      const pageStr = escapeHtml(e.pageLabel || String(e.pageNumber));
      const leader = e.leader || cfg.leaderStyle;
      const indentMm =
        typeof e.indentMm === 'number' && e.indentMm >= 0 ? e.indentMm : (level - 1) * cfg.indentPerLevelMm;

      const styles: string[] = [
        `margin-left: ${indentMm}mm`,
        `line-height: ${cfg.lineHeight}`,
      ];
      const ff = e.fontFamily || cfg.fontFamily;
      const fs = e.fontSize || (cfg.fontSizePt ? `${cfg.fontSizePt}pt` : '');
      const col = e.color || cfg.color || '';
      if (ff) styles.push(`font-family: ${formatCssFontFamily(ff)}`);
      if (fs) styles.push(`font-size: ${fs}`);
      if (col) styles.push(`color: ${col}`);
      if (e.bold) styles.push('font-weight: 700');
      if (e.italic) styles.push('font-style: italic');

      const titleInner =
        cfg.clickableLinks && anchor
          ? `<a href="#${escapeHtml(anchor)}">${escapeHtml(e.title)}</a>`
          : escapeHtml(e.title);
      const leaderHtml = cfg.alignPageNumbersRight
        ? `<span class="nf-toc-dots" data-leader="${leader}"></span>`
        : '<span style="display:inline-block;width:1em"></span>';

      return `<p class="nf-toc-line" data-toc-level="${level}" data-toc-title="${escapeHtml(
        e.title
      )}" data-toc-page="${pageStr}" data-toc-leader="${leader}" data-toc-indent-mm="${indentMm}"${anchorAttr} style="${escapeHtml(
        styles.join('; ')
      )}"><span class="nf-toc-title">${titleInner}</span>${leaderHtml}<span class="nf-toc-page">${pageStr}</span></p>`;
    })
    .join('');

  return `<div class="nf-toc-block" data-nf-toc-block="true" data-toc-id="${escapeHtml(
    block.id
  )}" data-toc-source="${escapeHtml(block.source)}" data-toc-payload="${escapeHtml(
    payload
  )}">${titleHtml}${rowsHtml}</div>`;
}

const TOC_BLOCK_RE = /<div\b[^>]*data-nf-toc-block=["']true["'][^>]*>[\s\S]*?<\/div>(?:\s*<\/div>)?/i;

function matchTocBlockDiv(html: string): { start: number; end: number; tagOpen: string; full: string } | null {
  const openMatch = /<div\b[^>]*data-nf-toc-block=["']true["'][^>]*>/i.exec(html);
  if (!openMatch) return null;
  const start = openMatch.index;
  const tagOpen = openMatch[0];
  let depth = 1;
  let cursor = start + tagOpen.length;
  const divTokenRe = /<\/?div\b[^>]*>/gi;
  divTokenRe.lastIndex = cursor;
  let tok: RegExpExecArray | null;
  while ((tok = divTokenRe.exec(html)) !== null) {
    if (tok[0].startsWith('</')) {
      depth--;
      if (depth === 0) {
        const end = tok.index + tok[0].length;
        return { start, end, tagOpen, full: html.slice(start, end) };
      }
    } else if (!tok[0].endsWith('/>')) {
      depth++;
    }
  }
  return null;
}

export function stripTocBlocksFromHtml(html: string): string {
  let current = html;
  let guard = 0;
  while (guard < 16) {
    const found = matchTocBlockDiv(current);
    if (!found) break;
    current = current.slice(0, found.start) + current.slice(found.end);
    guard++;
  }
  return current;
}

export function parseTocBlockFromHtml(html: string): TocBlockData | null {
  const found = matchTocBlockDiv(html);
  if (found) {
    const payloadMatch = found.tagOpen.match(/data-toc-payload=["']([^"']+)["']/i);
    if (payloadMatch?.[1]) {
      const decoded = decodeTocPayload(payloadMatch[1]);
      if (decoded) return decoded;
    }
  }

  // Fallback: parse legacy contiguous .nf-toc-line paragraphs
  const legacyEntries = parseLegacyTocLinesFromHtml(html);
  if (legacyEntries.length === 0) return null;

  const titleMatch = html.match(
    /<(h[1-6]|p|div)\b([^>]*)>([\s\S]*?)<\/\1>\s*(?=<p\b[^>]*data-toc-level=["'][1-6]["'])/i
  );
  let title = 'Sumário';
  let showTitle = false;
  let titleStyle: TocBlockData['titleStyle'];
  if (titleMatch) {
    const txt = stripTags(titleMatch[3]);
    if (isTocTitleHeading(txt)) {
      title = txt;
      showTitle = true;
      titleStyle = parseInlineStyleMap(titleMatch[2] || '', titleMatch[3] || '');
    }
  }

  const first = legacyEntries[0];
  const maxLvl = legacyEntries.reduce<TocLevel>(
    (acc, e) => (e.level > acc ? e.level : acc),
    3 as TocLevel
  );
  return createTocBlockData(
    legacyEntries,
    {
      ...DEFAULT_TOC_STYLE,
      title,
      showTitle,
      fontFamily: first.fontFamily || DEFAULT_TOC_STYLE.fontFamily,
      fontSizePt: first.fontSize ? parseFloat(first.fontSize) || 11 : DEFAULT_TOC_STYLE.fontSizePt,
      color: first.color || undefined,
      leaderStyle: first.leader || 'dotted',
      maxLevel: maxLvl,
    },
    'novelforge',
    { title, showTitle, titleStyle }
  );
}

function parseInlineStyleMap(attrs: string, innerHtml = ''): {
  fontFamily?: string;
  fontSize?: string;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  alignment?: 'left' | 'center' | 'right';
} {
  const styleAttr = attrs.match(/style=["']([^"']+)["']/i)?.[1] || '';
  const innerStyle = innerHtml.match(/style=["']([^"']+)["']/i)?.[1] || '';
  const merged = `${styleAttr};${innerStyle}`;
  const ff = merged.match(/font-family\s*:\s*([^;]+)/i)?.[1]?.trim().replace(/^['"]|['"]$/g, '');
  const fs = merged.match(/font-size\s*:\s*([^;]+)/i)?.[1]?.trim();
  const col = sanitizeTocColor(merged.match(/(?:^|;|\s)color\s*:\s*([^;]+)/i)?.[1]?.trim());
  const fw = merged.match(/font-weight\s*:\s*([^;]+)/i)?.[1]?.trim();
  const align = merged.match(/text-align\s*:\s*(left|center|right)/i)?.[1]?.trim() as
    | 'left'
    | 'center'
    | 'right'
    | undefined;
  const bold =
    fw === 'bold' || Number(fw) >= 600 || /<(?:strong|b)\b/i.test(innerHtml) ? true : undefined;
  const italic =
    /font-style\s*:\s*italic/i.test(merged) || /<(?:em|i)\b/i.test(innerHtml) ? true : undefined;

  return { fontFamily: ff, fontSize: fs, color: col, bold, italic, alignment: align };
}

function parseLegacyTocLinesFromHtml(html: string): TocEntryItem[] {
  const entries: TocEntryItem[] = [];
  const tocLineRe = /<p\b([^>]*data-toc-level=["']([1-6])["'][^>]*)>([\s\S]*?)<\/p>/gi;
  let tm: RegExpExecArray | null;
  while ((tm = tocLineRe.exec(html)) !== null) {
    const attrs = tm[1] || '';
    const level = clampTocLevel(Number(tm[2]));
    const pageMatch = attrs.match(/data-toc-page=["']([^"']*)["']/i);
    const anchorMatch = attrs.match(/data-toc-anchor=["']([^"']*)["']/i);
    const leaderMatch = attrs.match(/data-toc-leader=["']([^"']*)["']/i);
    const indentMatch = attrs.match(/data-toc-indent-mm=["']([^"']*)["']/i);
    const titleAttrMatch = attrs.match(/data-toc-title=["']([^"']*)["']/i);
    const titleSpanMatch = tm[3].match(
      /<span[^>]*class=["'][^"']*nf-toc-title[^"']*["'][^>]*>([\s\S]*?)<\/span>/i
    );
    const title = titleAttrMatch?.[1]
      ? unescapeAttr(titleAttrMatch[1])
      : stripTags(titleSpanMatch ? titleSpanMatch[1] : tm[3]);
    if (!title) continue;

    const pageLabel = pageMatch?.[1]?.trim() || undefined;
    const parsedNum = pageLabel && /^\d+$/.test(pageLabel) ? Number(pageLabel) : 1;
    const styleInfo = parseInlineStyleMap(attrs, tm[3]);
    const leaderVal = leaderMatch?.[1] as TocEntryItem['leader'] | undefined;
    const indentVal = indentMatch?.[1] !== undefined ? Number(indentMatch[1]) : undefined;

    entries.push({
      id: `toc-imported-${entries.length + 1}`,
      title,
      level,
      pageNumber: parsedNum,
      pageLabel,
      anchorId: anchorMatch?.[1] || undefined,
      sourceHeadingId: anchorMatch?.[1] || undefined,
      offset: 0,
      indentMm: Number.isFinite(indentVal) ? indentVal : undefined,
      fontFamily: styleInfo.fontFamily,
      fontSize: styleInfo.fontSize,
      color: styleInfo.color,
      bold: styleInfo.bold,
      italic: styleInfo.italic,
      leader: leaderVal,
    });
  }
  return entries;
}

/**
 * Automatically upgrades legacy saved chapters that stored TOC entries as separate
 * `<p class="nf-toc-line">` paragraphs into a single unified `<div data-nf-toc-block="true">`.
 */
export function coalesceLegacyTocHtml(
  html: string,
  source: TocBlockData['source'] = 'novelforge'
): string {
  if (!html || /data-nf-toc-block=["']true["']/i.test(html)) {
    return html;
  }

  const linesBlockRe = /((?:<p\b[^>]*data-toc-level=["'][1-6]["'][^>]*>[\s\S]*?<\/p>\s*)+)/i;
  const linesMatch = linesBlockRe.exec(html);
  if (!linesMatch) return html;

  const linesStart = linesMatch.index;
  const linesEnd = linesStart + linesMatch[0].length;
  const linesHtml = linesMatch[1];
  const entries = parseLegacyTocLinesFromHtml(linesHtml);
  if (entries.length === 0) return html;

  // Inspect preceding block element (<h1..h6> or <p>) allowing 0-3 blank spacer paragraphs between heading and TOC lines
  const prefixHtml = html.slice(0, linesStart);
  const prevElemMatch = prefixHtml.match(
    /(<(h[1-6]|p)\b([^>]*)>((?:(?!<\/?(?:h[1-6]|p)\b)[\s\S])*?)<\/\2>\s*(?:<(?:p|div)\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>|<span[^>]*>\s*<\/span>)*<\/(?:p|div)>\s*){0,3})$/i
  );

  let includeHeadingInBlock = false;
  let replaceStart = linesStart;
  let title = 'Sumário';
  let titleStyle: TocBlockData['titleStyle'];
  if (prevElemMatch) {
    const maybeHeadingAttrs = prevElemMatch[3] || '';
    const maybeHeadingInner = prevElemMatch[4] || '';
    const headingText = stripTags(maybeHeadingInner);
    if (isTocTitleHeading(headingText) || /data-toc-heading=["']true["']/i.test(maybeHeadingAttrs)) {
      includeHeadingInBlock = true;
      replaceStart = linesStart - prevElemMatch[1].length;
      title = headingText || 'Sumário';
      titleStyle = parseInlineStyleMap(maybeHeadingAttrs, maybeHeadingInner);
    }
  }

  const first = entries[0];
  const maxLvl = entries.reduce<TocLevel>((acc, e) => (e.level > acc ? e.level : acc), 3 as TocLevel);
  const block = createTocBlockData(
    entries,
    {
      ...DEFAULT_TOC_STYLE,
      title,
      showTitle: includeHeadingInBlock,
      fontFamily: first.fontFamily || DEFAULT_TOC_STYLE.fontFamily,
      fontSizePt: first.fontSize ? parseFloat(first.fontSize) || 11 : DEFAULT_TOC_STYLE.fontSizePt,
      color: first.color,
      leaderStyle: first.leader || 'dotted',
      maxLevel: maxLvl,
    },
    source,
    {
      title,
      showTitle: includeHeadingInBlock,
      titleStyle,
    }
  );

  const serialized = serializeTocBlockToHtml(block);
  return html.slice(0, replaceStart) + serialized + html.slice(linesEnd);
}

export function hasTocInHtml(html: string): boolean {
  return /data-nf-toc-block=["']true["']|class=["'][^"']*nf-toc-line[^"']*["']|data-toc-level=["'][1-6]["']/i.test(
    html
  );
}

/**
 * Extracts explicit imported TOC entries and/or structural headings (H1-H6 + manual outlineLevel paragraphs) from HTML.
 * Note: For real page numbers, prefer `extractTocFromPaginatedLayout` or `buildBookTocFromPagination`.
 */
export function extractTocFromHtml(
  html: string,
  chapterId?: string,
  startPage = 1,
  wordsPerPage = 280
): TocEntryItem[] {
  const existingBlock = parseTocBlockFromHtml(html);
  const importedEntries: TocEntryItem[] = existingBlock
    ? existingBlock.entries.map((e, idx) => ({
        ...e,
        id: e.id || `toc-${chapterId || 'doc'}-imported-${idx + 1}`,
        chapterId: e.chapterId || chapterId,
      }))
    : parseLegacyTocLinesFromHtml(html).map((e, idx) => ({
        ...e,
        id: `toc-${chapterId || 'doc'}-imported-${idx + 1}`,
        chapterId,
      }));

  // Strip unified TOC blocks before scanning body headings so TOC content is NEVER re-scanned as document headings
  const bodyHtml = stripTocBlocksFromHtml(html);

  const headingEntries: TocEntryItem[] = [];
  const headingOrOutlineRe =
    /<(h[1-6])\b([^>]*)>([\s\S]*?)<\/\1>|<p\b([^>]*data-outline-level=["']([0-5])["'][^>]*)>([\s\S]*?)<\/p>/gi;
  let runningWords = 0;
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = headingOrOutlineRe.exec(bodyHtml)) !== null) {
    const chunkBefore = stripTags(bodyHtml.slice(lastIdx, m.index));
    if (chunkBefore) {
      runningWords += chunkBefore.split(/\s+/).filter(Boolean).length;
    }
    lastIdx = m.index + m[0].length;

    const isHeadingTag = Boolean(m[1]);
    const tag = (m[1] || 'p').toLowerCase();
    const attrs = isHeadingTag ? m[2] || '' : m[4] || '';
    const inner = isHeadingTag ? m[3] || '' : m[6] || '';

    if (/data-toc-heading=["']true["']|data-toc-level=["'][1-6]["']/i.test(attrs)) {
      continue;
    }

    const title = stripTags(inner);
    if (!title || isTocTitleHeading(title)) {
      continue;
    }

    const level = isHeadingTag
      ? clampTocLevel(Number(tag.slice(1)))
      : clampTocLevel(Number(m[5]) + 1);
    const pageNumber = startPage + Math.floor(runningWords / wordsPerPage);
    const idMatch = attrs.match(/(?:data-bookmark-id|id)=["']([^"']+)["']/i);
    const anchorId = idMatch?.[1] || undefined;

    headingEntries.push({
      id: `toc-${chapterId || 'doc'}-${headingEntries.length + 1}`,
      title,
      level,
      pageNumber,
      anchorId,
      sourceHeadingId: anchorId,
      chapterId,
      offset: runningWords * 5,
    });
  }

  if (headingEntries.length > 0) {
    if (importedEntries.length > 0) {
      const byTitle = new Map(importedEntries.map((e) => [normalizeTitleKey(e.title), e]));
      for (const h of headingEntries) {
        const match = byTitle.get(normalizeTitleKey(h.title));
        if (match?.pageLabel) h.pageLabel = match.pageLabel;
        if (!h.anchorId && match?.anchorId) {
          h.anchorId = match.anchorId;
          h.sourceHeadingId = match.anchorId;
        }
      }
    }
    return headingEntries;
  }

  return importedEntries;
}

/**
 * Extracts real TOC entries directly from the live PaginatedLayoutExtension snapshot,
 * using actual printed page labels (Roman/decimal/section restarts) rather than estimates.
 */
export function extractTocFromPaginatedLayout(
  headingLocations: PaginatedHeadingLocation[],
  slots: ComputedPageSheetSlot[],
  chapterId?: string,
  maxLevel: TocLevel = 6
): TocEntryItem[] {
  return headingLocations
    .filter((h) => h.level <= maxLevel && !isTocTitleHeading(h.text))
    .map((h, idx) => {
      const slot = slots[h.sheetIndex];
      const printedLabel =
        h.pageLabel || slot?.pageNumberLabel || String(slot?.globalPageNumber ?? h.pageNumber);
      const headingId = h.headingId || h.anchorId || `nf-hd-${h.pmPos}`;
      return {
        id: `toc-live-${chapterId || 'doc'}-${idx + 1}`,
        title: h.text,
        level: clampTocLevel(h.level),
        pageNumber: slot?.globalPageNumber ?? h.pageNumber,
        physicalPageNumber: h.sheetIndex + 1,
        pageLabel: printedLabel,
        anchorId: h.anchorId || headingId,
        sourceHeadingId: headingId,
        chapterId,
        offset: h.textOffset,
        pmPos: h.pmPos,
      };
    });
}

/**
 * Computes real paginated TOC entries across an entire book (or single chapter)
 * using the live layout snapshot for the active chapter and `paginateChapterHtml`
 * for non-active chapters — never relying on crude wordsPerPage estimates.
 */
export function buildBookTocFromPagination(params: {
  chapters: Chapter[];
  bookTitle: string;
  settings: NovelForgeSettings;
  activeChapterId?: string;
  activeLayoutSnapshot?: PaginatedLayoutSnapshot | null;
  maxLevel?: TocLevel;
}): TocEntryItem[] {
  const {
    chapters,
    bookTitle,
    settings,
    activeChapterId,
    activeLayoutSnapshot,
    maxLevel = 6,
  } = params;
  const sorted = [...chapters].sort((a, b) => a.sortOrder - b.sortOrder);
  const allEntries: TocEntryItem[] = [];
  let runningPageOffset = 0;

  for (const ch of sorted) {
    if (ch.id === activeChapterId && activeLayoutSnapshot && activeLayoutSnapshot.slots.length > 0) {
      const liveEntries = extractTocFromPaginatedLayout(
        activeLayoutSnapshot.headingLocations,
        activeLayoutSnapshot.slots,
        ch.id,
        maxLevel
      );
      if (liveEntries.length > 0) {
        for (const entry of liveEntries) {
          const isNumeric = /^\d+$/.test(entry.pageLabel || '');
          const slot = activeLayoutSnapshot.slots[(entry.physicalPageNumber || 1) - 1];
          const hasExplicitRestart = slot?.section?.pageNumberStart !== null && slot?.section?.pageNumberStart !== undefined;
          const adjustedNum = runningPageOffset + entry.pageNumber;
          const keepSlotLabel = runningPageOffset === 0 || !isNumeric || hasExplicitRestart;
          allEntries.push({
            ...entry,
            pageNumber: keepSlotLabel ? entry.pageNumber : adjustedNum,
            physicalPageNumber: runningPageOffset + (entry.physicalPageNumber || entry.pageNumber),
            pageLabel: keepSlotLabel
              ? entry.pageLabel || String(entry.pageNumber)
              : String(adjustedNum),
          });
        }
      } else {
        const firstSlot = activeLayoutSnapshot.slots[0];
        const pNum = runningPageOffset + (firstSlot?.globalPageNumber ?? 1);
        allEntries.push({
          id: `toc-${ch.id}`,
          title: ch.title,
          level: 1,
          pageNumber: pNum,
          physicalPageNumber: runningPageOffset + 1,
          pageLabel:
            runningPageOffset === 0 && firstSlot?.pageNumberLabel
              ? firstSlot.pageNumberLabel
              : String(pNum),
          chapterId: ch.id,
          offset: 0,
        });
      }
      runningPageOffset += activeLayoutSnapshot.totalPages;
      continue;
    }

    const sheets = paginateChapterHtml({
      html: ch.contentHtml,
      bookTitle,
      chapterTitle: ch.title,
      documentModel: ch.documentModel,
      settings,
    });

    const headingOrOutlineRe =
      /<(h[1-6])\b([^>]*)>([\s\S]*?)<\/\1>|<p\b([^>]*data-outline-level=["']([0-5])["'][^>]*)>([\s\S]*?)<\/p>/gi;
    let foundInChapter = 0;

    for (let sheetIdx = 0; sheetIdx < sheets.length; sheetIdx++) {
      const sheet = sheets[sheetIdx];
      // Exclude unified TOC blocks from sheet scanning so TOC rows never get picked up as headings
      const sheetHtml = stripTocBlocksFromHtml(sheet.htmlBlocks.join(''));
      headingOrOutlineRe.lastIndex = 0;
      let hm: RegExpExecArray | null;
      while ((hm = headingOrOutlineRe.exec(sheetHtml)) !== null) {
        const isHeadingTag = Boolean(hm[1]);
        const tag = (hm[1] || 'p').toLowerCase();
        const attrs = isHeadingTag ? hm[2] || '' : hm[4] || '';
        const inner = isHeadingTag ? hm[3] || '' : hm[6] || '';

        if (/data-toc-heading=["']true["']|data-toc-level=["'][1-6]["']/i.test(attrs)) {
          continue;
        }
        const title = stripTags(inner);
        if (!title || isTocTitleHeading(title)) continue;

        const level = isHeadingTag
          ? clampTocLevel(Number(tag.slice(1)))
          : clampTocLevel(Number(hm[5]) + 1);
        if (level > maxLevel) continue;

        const idMatch = attrs.match(/(?:data-bookmark-id|id)=["']([^"']+)["']/i);
        const isNumeric = /^\d+$/.test(sheet.pageNumberLabel || '');
        const hasExplicitRestart =
          sheet.section.pageNumberStart !== null && sheet.section.pageNumberStart !== undefined;
        const keepSheetLabel = runningPageOffset === 0 || !isNumeric || hasExplicitRestart;
        const adjustedNum = runningPageOffset + sheet.pageNumber;
        const printedNum = keepSheetLabel ? sheet.pageNumber : adjustedNum;
        const printedLabel = keepSheetLabel
          ? sheet.pageNumberLabel || String(sheet.pageNumber)
          : String(adjustedNum);

        const anchorId = idMatch?.[1] || `nf-hd-${ch.id}-${foundInChapter + 1}`;
        allEntries.push({
          id: `toc-${ch.id}-${foundInChapter + 1}`,
          title,
          level,
          pageNumber: printedNum,
          physicalPageNumber: runningPageOffset + sheetIdx + 1,
          pageLabel: printedLabel,
          anchorId,
          sourceHeadingId: anchorId,
          chapterId: ch.id,
          offset: sheet.startOffset,
        });
        foundInChapter++;
      }
    }

    if (foundInChapter === 0) {
      const firstSheet = sheets[0];
      const pNum = runningPageOffset + (firstSheet?.pageNumber ?? 1);
      allEntries.push({
        id: `toc-${ch.id}`,
        title: ch.title,
        level: 1,
        pageNumber: pNum,
        physicalPageNumber: runningPageOffset + 1,
        pageLabel:
          runningPageOffset === 0 && firstSheet?.pageNumberLabel
            ? firstSheet.pageNumberLabel
            : String(pNum),
        chapterId: ch.id,
        offset: 0,
      });
    }

    runningPageOffset += Math.max(1, sheets.length);
  }

  return allEntries;
}

/**
 * Legacy helper kept for backward compatibility (uses pagination when settings are omitted).
 */
export function buildBookToc(chapters: Chapter[], wordsPerPage = 280): TocEntryItem[] {
  const sorted = [...chapters].sort((a, b) => a.sortOrder - b.sortOrder);
  const allEntries: TocEntryItem[] = [];
  let pageCursor = 1;

  for (const ch of sorted) {
    const chHeadings = extractTocFromHtml(ch.contentHtml, ch.id, pageCursor, wordsPerPage);
    if (chHeadings.length > 0) {
      allEntries.push(...chHeadings);
    } else {
      allEntries.push({
        id: `toc-${ch.id}`,
        title: ch.title,
        level: 1,
        pageNumber: pageCursor,
        chapterId: ch.id,
        offset: 0,
      });
    }
    const chPages = Math.max(1, Math.ceil((ch.wordCount || 1) / wordsPerPage));
    pageCursor += chPages;
  }

  return allEntries;
}

/**
 * Updates ONLY page numbers (and live anchors/positions) on an existing TocBlockData,
 * preserving original titles, levels, order, fonts, colors, indents, and leaders.
 */
export function updateTocBlockPagesOnly(
  block: TocBlockData,
  liveEntries: TocEntryItem[]
): { block: TocBlockData; updatedCount: number } {
  const byHeadingId = new Map<string, TocEntryItem>();
  const byLevelTitleQueue = new Map<string, TocEntryItem[]>();
  const byTitleQueue = new Map<string, TocEntryItem[]>();

  for (const e of liveEntries) {
    if (e.sourceHeadingId) byHeadingId.set(e.sourceHeadingId, e);
    if (e.anchorId) byHeadingId.set(e.anchorId, e);
    const ltKey = `${e.level}|${normalizeTitleKey(e.title)}`;
    const ltArr = byLevelTitleQueue.get(ltKey) ?? [];
    ltArr.push(e);
    byLevelTitleQueue.set(ltKey, ltArr);

    const tKey = normalizeTitleKey(e.title);
    const tArr = byTitleQueue.get(tKey) ?? [];
    tArr.push(e);
    byTitleQueue.set(tKey, tArr);
  }

  const consumedLt = new Map<string, number>();
  const consumedT = new Map<string, number>();
  let updatedCount = 0;

  const nextEntries = block.entries.map((entry) => {
    let found: TocEntryItem | undefined;
    if (entry.sourceHeadingId && byHeadingId.has(entry.sourceHeadingId)) {
      found = byHeadingId.get(entry.sourceHeadingId);
    } else if (entry.anchorId && byHeadingId.has(entry.anchorId)) {
      found = byHeadingId.get(entry.anchorId);
    }
    if (!found) {
      const ltKey = `${entry.level}|${normalizeTitleKey(entry.title)}`;
      const arr = byLevelTitleQueue.get(ltKey);
      if (arr && arr.length > 0) {
        const idx = consumedLt.get(ltKey) ?? 0;
        found = arr[Math.min(idx, arr.length - 1)];
        consumedLt.set(ltKey, idx + 1);
      }
    }
    if (!found) {
      const tKey = normalizeTitleKey(entry.title);
      const arr = byTitleQueue.get(tKey);
      if (arr && arr.length > 0) {
        const idx = consumedT.get(tKey) ?? 0;
        found = arr[Math.min(idx, arr.length - 1)];
        consumedT.set(tKey, idx + 1);
      }
    }

    if (!found) return entry;
    updatedCount++;
    return {
      ...entry,
      pageNumber: found.pageNumber,
      physicalPageNumber: found.physicalPageNumber ?? found.pageNumber,
      pageLabel: found.pageLabel || String(found.pageNumber),
      anchorId: found.anchorId || entry.anchorId,
      sourceHeadingId: found.sourceHeadingId || entry.sourceHeadingId,
      pmPos: found.pmPos ?? entry.pmPos,
      chapterId: found.chapterId ?? entry.chapterId,
      offset: found.offset ?? entry.offset,
    };
  });

  const nextBlock: TocBlockData = {
    ...block,
    entries: nextEntries,
    outdated: false,
    lastUpdatedAt: new Date().toISOString(),
    sourceSignature: computeHeadingsSignature(liveEntries, block.style.maxLevel),
  };

  return { block: nextBlock, updatedCount };
}

/**
 * Rebuilds entries (titles, hierarchy, page numbers, links) on a TocBlockData from live headings,
 * preserving the block's visual configuration (and per-level imported styling when applicable).
 */
export function updateTocBlockStructure(
  block: TocBlockData,
  liveEntries: TocEntryItem[],
  overrideStyle?: Partial<TocStyleConfig>,
  extra?: Partial<Pick<TocBlockData, 'title' | 'showTitle' | 'titleStyle' | 'autoUpdate'>>
): TocBlockData {
  const nextStyle: TocStyleConfig = {
    ...DEFAULT_TOC_STYLE,
    ...block.style,
    ...(overrideStyle || {}),
    color:
      overrideStyle && 'color' in overrideStyle
        ? sanitizeTocColor(overrideStyle.color)
        : sanitizeTocColor(block.style.color),
    titleColor:
      overrideStyle && 'titleColor' in overrideStyle
        ? sanitizeTocColor(overrideStyle.titleColor)
        : sanitizeTocColor(block.style.titleColor),
    maxLevel: clampTocLevel(overrideStyle?.maxLevel ?? block.style.maxLevel),
  };

  // Preserve per-level styling samples from existing entries when refreshing an imported TOC
  // without explicit font/color override
  const sampleByLevel = new Map<TocLevel, TocEntryItem>();
  for (const old of block.entries) {
    if (!sampleByLevel.has(old.level)) {
      sampleByLevel.set(old.level, old);
    }
  }

  const useImportedPerLevelHints = block.source !== 'novelforge' && !overrideStyle?.fontFamily;
  const hasExplicitColorOverride = Boolean(overrideStyle && 'color' in overrideStyle);
  const nextEntries: TocEntryItem[] = liveEntries
    .filter((e) => e.level <= nextStyle.maxLevel && !isTocTitleHeading(e.title))
    .map((e, idx) => {
      const sample = useImportedPerLevelHints ? sampleByLevel.get(e.level) : undefined;
      return {
        ...e,
        id: e.id || `toc-entry-${idx + 1}`,
        level: clampTocLevel(e.level),
        pageLabel: e.pageLabel || String(e.pageNumber),
        indentMm:
          sample?.indentMm !== undefined
            ? sample.indentMm
            : (clampTocLevel(e.level) - 1) * nextStyle.indentPerLevelMm,
        fontFamily: sample?.fontFamily ?? nextStyle.fontFamily,
        fontSize: sample?.fontSize ?? `${nextStyle.fontSizePt}pt`,
        color: hasExplicitColorOverride
          ? nextStyle.color
          : sanitizeTocColor(sample?.color) ?? nextStyle.color,
        bold: sample?.bold ?? (e.level === 1 ? true : undefined),
        italic: sample?.italic,
        leader: sample?.leader ?? nextStyle.leaderStyle,
      };
    });

  return {
    ...block,
    title: extra?.title ?? overrideStyle?.title ?? block.title,
    showTitle: extra?.showTitle ?? overrideStyle?.showTitle ?? block.showTitle,
    titleStyle: extra?.titleStyle ?? (hasExplicitColorOverride ? { ...block.titleStyle, color: nextStyle.titleColor ?? nextStyle.color } : block.titleStyle),
    autoUpdate: extra?.autoUpdate ?? overrideStyle?.autoUpdate ?? block.autoUpdate,
    style: nextStyle,
    entries: nextEntries,
    isStaticImported: false,
    outdated: false,
    lastUpdatedAt: new Date().toISOString(),
    sourceSignature: computeHeadingsSignature(liveEntries, nextStyle.maxLevel),
  };
}

export function renderTocAsHtml(
  entries: TocEntryItem[],
  titleOrStyle: string | Partial<TocStyleConfig> = 'Sumário',
  options?: { includePageBreak?: boolean; source?: TocBlockData['source'] }
): string {
  const block = createTocBlockData(entries, titleOrStyle, options?.source ?? 'novelforge');
  const blockHtml = serializeTocBlockToHtml(block);
  if (options?.includePageBreak === false) {
    return blockHtml;
  }
  return `${blockHtml}<div data-section-break="page">Quebra de Página</div>`;
}

/**
 * Option 1: "Atualizar somente os números das páginas"
 * Preserves imported/existing TOC titles, levels, styling, and order,
 * updating ONLY page numbers using real paginated locations.
 */
export function updateTocPageNumbersOnlyInHtml(
  html: string,
  realEntries: TocEntryItem[]
): { html: string; updatedCount: number } {
  const blockMatch = matchTocBlockDiv(html);
  if (blockMatch) {
    const parsed = parseTocBlockFromHtml(blockMatch.full);
    if (parsed) {
      const { block: nextBlock, updatedCount } = updateTocBlockPagesOnly(parsed, realEntries);
      const nextSerialized = serializeTocBlockToHtml(nextBlock);
      return {
        html: html.slice(0, blockMatch.start) + nextSerialized + html.slice(blockMatch.end),
        updatedCount,
      };
    }
  }

  // Fallback for legacy `.nf-toc-line` HTML
  const byAnchor = new Map<string, TocEntryItem>();
  const byTitle = new Map<string, TocEntryItem>();
  for (const e of realEntries) {
    if (e.anchorId) byAnchor.set(e.anchorId, e);
    if (e.sourceHeadingId) byAnchor.set(e.sourceHeadingId, e);
    byTitle.set(normalizeTitleKey(e.title), e);
  }

  let updatedCount = 0;
  const tocLineRe = /<p\b([^>]*data-toc-level=["']([1-6])["'][^>]*)>([\s\S]*?)<\/p>/gi;
  const nextHtml = html.replace(tocLineRe, (fullMatch, attrs: string, _lvl: string, inner: string) => {
    const anchorMatch = attrs.match(/data-toc-anchor=["']([^"']*)["']/i);
    const titleSpanMatch = inner.match(
      /<span[^>]*class=["'][^"']*nf-toc-title[^"']*["'][^>]*>([\s\S]*?)<\/span>/i
    );
    const rawTitle = stripTags(titleSpanMatch ? titleSpanMatch[1] : inner);
    const found =
      (anchorMatch?.[1] ? byAnchor.get(anchorMatch[1]) : undefined) ||
      byTitle.get(normalizeTitleKey(rawTitle));

    if (!found) return fullMatch;
    const newPage = escapeHtml(found.pageLabel || String(found.pageNumber));
    updatedCount++;

    let nextAttrs = attrs;
    if (/data-toc-page=["'][^"']*["']/i.test(nextAttrs)) {
      nextAttrs = nextAttrs.replace(/data-toc-page=["'][^"']*["']/i, `data-toc-page="${newPage}"`);
    } else {
      nextAttrs += ` data-toc-page="${newPage}"`;
    }

    let nextInner = inner;
    if (/<span[^>]*class=["'][^"']*nf-toc-page[^"']*["'][^>]*>[\s\S]*?<\/span>/i.test(nextInner)) {
      nextInner = nextInner.replace(
        /(<span[^>]*class=["'][^"']*nf-toc-page[^"']*["'][^>]*>)[\s\S]*?(<\/span>)/i,
        `$1${newPage}$2`
      );
    } else {
      nextInner += `<span class="nf-toc-dots"></span><span class="nf-toc-page">${newPage}</span>`;
    }

    return `<p${nextAttrs}>${nextInner}</p>`;
  });

  return { html: nextHtml, updatedCount };
}

/**
 * Option 2: "Atualizar o sumário inteiro"
 * Rebuilds the entire TOC from live headings with real page numbers.
 * Replaces existing TOC block in place if present, or prepends at top.
 */
export function updateEntireTocInHtml(
  html: string,
  realEntries: TocEntryItem[],
  tocStyle?: Partial<TocStyleConfig>
): { html: string; replacedExisting: boolean } {
  const blockMatch = matchTocBlockDiv(html);
  if (blockMatch) {
    const existing = parseTocBlockFromHtml(blockMatch.full);
    const updatedBlock = existing
      ? updateTocBlockStructure(existing, realEntries, tocStyle)
      : createTocBlockData(realEntries, tocStyle || DEFAULT_TOC_STYLE);
    const serialized = serializeTocBlockToHtml(updatedBlock);
    return {
      html: html.slice(0, blockMatch.start) + serialized + html.slice(blockMatch.end),
      replacedExisting: true,
    };
  }

  const renderedToc = renderTocAsHtml(realEntries, tocStyle);

  // Match an existing legacy contiguous TOC block
  const existingBlockRe =
    /(?:<h[1-6][^>]*>(?:<[^>]+>)*\s*(?:Sum[aá]rio|Table of Contents|[IÍ]ndice)\s*:?\s*(?:<\/[^>]+>)*<\/h[1-6]>\s*)?(?:<p\b[^>]*data-toc-level=["'][1-6]["'][^>]*>[\s\S]*?<\/p>\s*)+(?:\s*<div[^>]*data-section-break=["']page["'][^>]*>[\s\S]*?<\/div>|\s*<hr\s*\/?>)?/i;

  if (existingBlockRe.test(html)) {
    return {
      html: html.replace(existingBlockRe, renderedToc),
      replacedExisting: true,
    };
  }

  return {
    html: `${renderedToc}${html}`,
    replacedExisting: false,
  };
}

export function removeTocFromHtml(html: string): string {
  let result = html || '';
  // Remove ALL unified TOC blocks plus any trailing page breaks attached to them
  let guard = 0;
  while (guard < 16) {
    const blockMatch = matchTocBlockDiv(result);
    if (!blockMatch) break;
    let start = blockMatch.start;
    let end = blockMatch.end;

    // Also remove an immediately preceding orphan TOC heading ("Índice" / "Sumário")
    const before = result.slice(0, start);
    const orphanPrevHeading = before.match(
      /(<(h[1-6]|p)\b([^>]*)>((?:(?!<\/?(?:h[1-6]|p)\b)[\s\S])*?)<\/\2>\s*(?:<(?:p|div)\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>|<span[^>]*>\s*<\/span>)*<\/(?:p|div)>\s*){0,3})$/i
    );
    if (orphanPrevHeading) {
      const attrs = orphanPrevHeading[3] || '';
      const txt = stripTags(orphanPrevHeading[4] || '');
      if (isTocTitleHeading(txt) || /data-toc-heading=["']true["']/i.test(attrs)) {
        start -= orphanPrevHeading[1].length;
      }
    }

    const after = result.slice(end);
    const trailingBreak = after.match(/^\s*<div[^>]*data-section-break=["']page["'][^>]*>[\s\S]*?<\/div>/i);
    if (trailingBreak) {
      end += trailingBreak[0].length;
    }
    result = result.slice(0, start) + result.slice(end);
    guard++;
  }

  // Strip any remaining legacy TOC blocks or stray TOC lines
  const existingBlockRe =
    /(?:<(?:h[1-6]|p)\b[^>]*>(?:<[^>]+>)*\s*(?:Sum[aá]rio(?:\s+Geral)?|Table of Contents|Contents|[IÍ]ndice(?:\s+Geral)?)\s*:?\s*(?:<\/[^>]+>)*<\/(?:h[1-6]|p)>\s*(?:<(?:p|div)\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>|<span[^>]*>\s*<\/span>)*<\/(?:p|div)>\s*){0,3})?(?:<p\b[^>]*(?:data-toc-level=["'][1-6]["']|class=["'][^"']*nf-toc-line[^"']*["'])[^>]*>[\s\S]*?<\/p>\s*)+(?:\s*<div[^>]*data-section-break=["']page["'][^>]*>[\s\S]*?<\/div>)?/gi;
  result = result.replace(existingBlockRe, '');
  result = result.replace(/<p\b[^>]*data-toc-heading=["']true["'][^>]*>[\s\S]*?<\/p>/gi, '');

  return result.trim() ? result : '<p></p>';
}

export { TOC_BLOCK_RE };

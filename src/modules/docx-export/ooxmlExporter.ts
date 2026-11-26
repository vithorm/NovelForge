import {
  AlignmentType,
  Bookmark,
  Document,
  Footer,
  FootnoteReferenceRun,
  Header,
  HeadingLevel,
  HorizontalPositionAlign,
  HorizontalPositionRelativeFrom,
  ImageRun,
  ImportedXmlComponent,
  InternalHyperlink,
  LeaderType,
  LevelFormat,
  LineRuleType,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  Tab,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TabStopType,
  TextRun,
  TextWrappingSide,
  TextWrappingType,
  VerticalPositionAlign,
  VerticalPositionRelativeFrom,
  WidthType,
  convertMillimetersToTwip,
  type ISectionOptions,
  type ParagraphChild,
} from 'docx';
import type {
  Chapter,
  DocumentImageModel,
  DocumentSectionConfig,
  ExportConfig,
  ImageHorizontalRel,
  ImageVerticalRel,
  ImageWrapMode,
  ParagraphLineRule,
  Project,
  TocBlockData,
  TocLevel,
} from '../../types/novelforge';
import { createDefaultSectionConfig, PAGE_SIZE_PRESETS_MM } from '../section-management/sectionManager';
import { pxToEmu } from '../editor/imageUtils';
import { clampTocLevel, parseTocBlockFromHtml } from '../table-of-contents/tocBuilder';

interface ParsedExportRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  colorHex?: string;
  fontFamily?: string;
  fontSizeHalfPt?: number;
  highlightColor?: string;
  footnoteNum?: number;
  imageDataUrl?: string;
  imageMeta?: Partial<DocumentImageModel>;
}

interface ParsedExportBlock {
  tag:
    | 'h1'
    | 'h2'
    | 'h3'
    | 'h4'
    | 'h5'
    | 'h6'
    | 'p'
    | 'blockquote'
    | 'hr'
    | 'section_break'
    | 'li'
    | 'table'
    | 'toc_block';
  listType?: 'bullet' | 'ordered';
  runs: ParsedExportRun[];
  align?: 'left' | 'center' | 'right' | 'justify';
  marginTopTwip?: number;
  marginBottomTwip?: number;
  leftIndentTwip?: number;
  rightIndentTwip?: number;
  firstLineIndentTwip?: number;
  lineHeight240?: number;
  lineRule?: ParagraphLineRule;
  keepNext?: boolean;
  keepLines?: boolean;
  pageBreakBefore?: boolean;
  rows?: string[][];
  bookmarkId?: string;
  outlineLevel?: number;
  isTocHeading?: boolean;
  tocBlock?: TocBlockData;
  legacyTocLevel?: TocLevel;
  legacyTocAnchor?: string;
  legacyTocPage?: string;
  legacyTocLeader?: 'dotted' | 'dashed' | 'solid' | 'none';
}

function sanitizeWordBookmarkId(raw: string | undefined, fallback: string): string {
  const base = (raw || fallback || 'nf_bm')
    .trim()
    .replace(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^([^A-Za-z_])/, '_$1');
  return (base || 'nf_bm').slice(0, 40);
}

function mapTocLeaderToDocx(leader: string | undefined): (typeof LeaderType)[keyof typeof LeaderType] {
  if (leader === 'dashed') return LeaderType.HYPHEN;
  if (leader === 'solid') return LeaderType.UNDERSCORE;
  if (leader === 'none') return LeaderType.NONE;
  return LeaderType.DOT;
}

function mapHeadingLevelToDocx(
  tag: ParsedExportBlock['tag']
): (typeof HeadingLevel)[keyof typeof HeadingLevel] | undefined {
  switch (tag) {
    case 'h1':
      return HeadingLevel.HEADING_1;
    case 'h2':
      return HeadingLevel.HEADING_2;
    case 'h3':
      return HeadingLevel.HEADING_3;
    case 'h4':
      return HeadingLevel.HEADING_4;
    case 'h5':
      return HeadingLevel.HEADING_5;
    case 'h6':
      return HeadingLevel.HEADING_6;
    default:
      return undefined;
  }
}

function findMatchingClosingTag(
  html: string,
  tagName: string,
  contentStart: number
): { innerEnd: number; closeEnd: number } | null {
  const tagRe = new RegExp(`<(\\/?)${tagName}\\b[^>]*>`, 'gi');
  tagRe.lastIndex = contentStart;
  let depth = 1;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(html)) !== null) {
    const isClosing = match[1] === '/';
    const isSelfClosing = !isClosing && /\/\s*>$/.test(match[0]);
    if (isSelfClosing) continue;
    if (isClosing) {
      depth--;
      if (depth === 0) {
        return { innerEnd: match.index, closeEnd: tagRe.lastIndex };
      }
    } else {
      depth++;
    }
  }
  return null;
}

function stripXmlHtmlTags(s: string): string {
  return s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
}

function cssLengthToTwips(val: string | undefined): number | undefined {
  if (!val) return undefined;
  const num = parseFloat(val);
  if (Number.isNaN(num)) return undefined;
  if (/mm$/i.test(val.trim())) return convertMillimetersToTwip(num);
  if (/cm$/i.test(val.trim())) return convertMillimetersToTwip(num * 10);
  if (/pt$/i.test(val.trim())) return Math.round(num * 20);
  if (/px$/i.test(val.trim())) return Math.round(num * 15);
  return undefined;
}

function normalizeHex(hex: string | undefined): string | undefined {
  if (!hex) return undefined;
  const clean = hex.replace(/^#/, '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return clean
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase();
  }
  return undefined;
}

function decodeBase64Image(dataUrl: string): {
  type: 'png' | 'jpg' | 'gif';
  data: Uint8Array;
  width: number;
  height: number;
} | null {
  const m = dataUrl.match(/^data:image\/(png|jpe?g|gif|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!m) return null;
  const rawSubtype = m[1].toLowerCase();
  const type: 'png' | 'jpg' | 'gif' =
    rawSubtype === 'jpg' || rawSubtype === 'jpeg' ? 'jpg' : rawSubtype === 'gif' ? 'gif' : 'png';

  const b64 = m[2];
  let bytes: Uint8Array;
  if (typeof Buffer !== 'undefined') {
    bytes = new Uint8Array(Buffer.from(b64, 'base64'));
  } else {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  }

  // Extract natural dimensions from PNG IHDR / GIF header or fallback smoothly
  let natW = 420;
  let natH = 260;
  if (type === 'png' && bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    natW = ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
    natH = ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
  } else if (type === 'gif' && bytes.length >= 10) {
    natW = bytes[6] | (bytes[7] << 8);
    natH = bytes[8] | (bytes[9] << 8);
  }
  if (natW <= 0 || natH <= 0) {
    natW = 420;
    natH = 260;
  }
  const maxWidth = 420;
  const scale = natW > maxWidth ? maxWidth / natW : 1;
  return {
    type,
    data: bytes,
    width: Math.max(40, Math.round(natW * scale)),
    height: Math.max(40, Math.round(natH * scale)),
  };
}

function parseStyleAttrs(styleStr: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of styleStr.split(';')) {
    const idx = part.indexOf(':');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim().toLowerCase();
    const v = part.slice(idx + 1).trim();
    if (k && v) out[k] = v;
  }
  return out;
}

function parseImageAttrsToMeta(imgAttrStr: string): Partial<DocumentImageModel> {
  const getAttr = (name: string): string | undefined => {
    const m = imgAttrStr.match(new RegExp(`${name}=["']([^"']*)["']`, 'i'));
    return m?.[1];
  };
  const styleRaw = getAttr('style') || '';
  const css = parseStyleAttrs(styleRaw);
  const widthPx = Number(getAttr('width')) || parseFloat(css['width'] || '') || undefined;
  const heightPx = Number(getAttr('height')) || parseFloat(css['height'] || '') || undefined;
  const distParts = (getAttr('data-img-dist') || '').split(',').map((v) => Number(v));

  return {
    src: getAttr('src') || '',
    altText: getAttr('alt') || '',
    widthPx: widthPx && widthPx > 0 ? Math.round(widthPx) : undefined,
    heightPx: heightPx && heightPx > 0 ? Math.round(heightPx) : undefined,
    wrapMode: (getAttr('data-img-wrap') as ImageWrapMode) || 'inline',
    anchorType: (getAttr('data-img-anchor') as 'inline' | 'anchor') || 'inline',
    alignment: (getAttr('data-img-align') as 'left' | 'center' | 'right') || 'center',
    rotationDeg: Number(getAttr('data-img-rot') || 0) || 0,
    horizontalRel: (getAttr('data-img-hrel') as ImageHorizontalRel) || 'margin',
    verticalRel: (getAttr('data-img-vrel') as ImageVerticalRel) || 'paragraph',
    offsetXPx: Number(getAttr('data-img-offx') || 0) || 0,
    offsetYPx: Number(getAttr('data-img-offy') || 0) || 0,
    distTopPx: Number.isFinite(distParts[0]) ? distParts[0] : 8,
    distRightPx: Number.isFinite(distParts[1]) ? distParts[1] : 12,
    distBottomPx: Number.isFinite(distParts[2]) ? distParts[2] : 8,
    distLeftPx: Number.isFinite(distParts[3]) ? distParts[3] : 12,
    zIndex: Number(getAttr('data-img-z') ?? 1) || 1,
    allowOverlap: getAttr('data-img-overlap') === 'true',
  };
}

/**
 * Pure-TS balanced block extractor compatible with both Browser and Node.js.
 * Preserves atomic TOC blocks (<div data-nf-toc-block="true">), H1-H6,
 * manual outline-level paragraphs, and heading bookmarks without emitting duplicates.
 */
function parseHtmlToExportBlocks(html: string): ParsedExportBlock[] {
  const blocks: ParsedExportBlock[] = [];

  const extractInlineRuns = (
    fragment: string,
    inherited: Partial<ParsedExportRun> = {}
  ): ParsedExportRun[] => {
    const runs: ParsedExportRun[] = [];
    const segRe =
      /<(strong|b|em|i|u|s|del|sup|span|mark|a)\b([^>]*)>([\s\S]*?)<\/\1>|<img\b([^>]*?)\/?>|([^<]+)/gi;
    let rm: RegExpExecArray | null;

    while ((rm = segRe.exec(fragment)) !== null) {
      if (rm[5] !== undefined) {
        const txt = stripXmlHtmlTags(rm[5]);
        if (txt) runs.push({ ...inherited, text: txt });
      } else if (rm[4] !== undefined) {
        const imgMeta = parseImageAttrsToMeta(rm[4]);
        if (imgMeta.src) {
          runs.push({ text: '', imageDataUrl: imgMeta.src, imageMeta: imgMeta });
        }
      } else {
        const tag = rm[1].toLowerCase();
        const attrs = rm[2] || '';
        const innerRaw = rm[3] || '';

        if (tag === 'sup' && /data-footnote/i.test(attrs)) {
          const numMatch = attrs.match(/num=["'](\d+)["']/i);
          runs.push({
            text: stripXmlHtmlTags(innerRaw),
            footnoteNum: numMatch ? Number(numMatch[1]) : 1,
          });
          continue;
        }

        const styleMatch = attrs.match(/style=["']([^"']+)["']/i);
        const css = styleMatch ? parseStyleAttrs(styleMatch[1]) : {};
        const nextInherited: Partial<ParsedExportRun> = { ...inherited };
        if (tag === 'strong' || tag === 'b') nextInherited.bold = true;
        if (tag === 'em' || tag === 'i') nextInherited.italic = true;
        if (tag === 'u') nextInherited.underline = true;
        if (tag === 's' || tag === 'del') nextInherited.strike = true;
        if (css['color']) nextInherited.colorHex = normalizeHex(css['color']);
        if (css['font-family']) nextInherited.fontFamily = css['font-family'].replace(/["']/g, '').split(',')[0].trim();
        if (css['font-size']) {
          const rawFs = css['font-size'].trim();
          const numFs = parseFloat(rawFs);
          if (!Number.isNaN(numFs)) {
            nextInherited.fontSizeHalfPt = /pt$/i.test(rawFs)
              ? Math.max(12, Math.round(numFs * 2))
              : Math.max(12, Math.round((numFs / 1.333) * 2));
          }
        }
        if (tag === 'mark' || css['background-color']) {
          nextInherited.highlightColor = normalizeHex(css['background-color']) || 'FEF08A';
        }

        if (/<(strong|b|em|i|u|s|del|sup|span|mark|a|img)\b/i.test(innerRaw)) {
          runs.push(...extractInlineRuns(innerRaw, nextInherited));
        } else {
          const innerTxt = stripXmlHtmlTags(innerRaw);
          if (innerTxt) runs.push({ ...nextInherited, text: innerTxt });
        }
      }
    }

    if (runs.length === 0) {
      const plain = stripXmlHtmlTags(fragment);
      if (plain) runs.push({ ...inherited, text: plain });
    }
    return runs;
  };

  const openTagRe =
    /<(h1|h2|h3|h4|h5|h6|p|blockquote|ul|ol|table|hr|div|img)\b([^>]*)>/gi;
  let cursor = 0;

  while (cursor < html.length) {
    openTagRe.lastIndex = cursor;
    const m = openTagRe.exec(html);
    if (!m) break;

    const tag = m[1].toLowerCase();
    const attrs = m[2] || '';
    const openStart = m.index;
    const afterOpen = openTagRe.lastIndex;

    if (tag === 'img') {
      const imgMeta = parseImageAttrsToMeta(attrs);
      if (imgMeta.src) {
        blocks.push({ tag: 'p', runs: [{ text: '', imageDataUrl: imgMeta.src, imageMeta: imgMeta }] });
      }
      cursor = afterOpen;
      continue;
    }

    if (tag === 'hr') {
      blocks.push({ tag: 'hr', runs: [] });
      cursor = afterOpen;
      continue;
    }

    const isSelfClosing = /\/\s*$/.test(attrs.trim());
    let inner = '';
    let closeEnd = afterOpen;
    if (!isSelfClosing) {
      const closed = findMatchingClosingTag(html, tag, afterOpen);
      if (!closed) {
        cursor = afterOpen;
        continue;
      }
      inner = html.slice(afterOpen, closed.innerEnd);
      closeEnd = closed.closeEnd;
    }
    cursor = closeEnd;

    const styleMatch = attrs.match(/style=["']([^"']+)["']/i);
    const css = styleMatch ? parseStyleAttrs(styleMatch[1]) : {};
    const align = css['text-align']?.toLowerCase() as ParsedExportBlock['align'];

    if (tag === 'div') {
      if (/data-nf-toc-block=["']true["']/i.test(attrs) || /class=["'][^"']*nf-toc-block/i.test(attrs)) {
        const fullDivHtml = html.slice(openStart, closeEnd);
        const parsedToc = parseTocBlockFromHtml(fullDivHtml);
        if (parsedToc) {
          blocks.push({ tag: 'toc_block', runs: [], tocBlock: parsedToc });
        }
        continue;
      }
      if (/data-section-break=["']section["']/i.test(attrs)) {
        blocks.push({ tag: 'section_break', runs: [] });
        continue;
      }
      if (/data-section-break=["']page["']/i.test(attrs)) {
        blocks.push({ tag: 'hr', runs: [] });
        continue;
      }
      if (/<(h[1-6]|p|blockquote|ul|ol|table|hr|div|img)\b/i.test(inner)) {
        blocks.push(...parseHtmlToExportBlocks(inner));
      }
      continue;
    }

    if (tag === 'ul' || tag === 'ol') {
      const listType = tag === 'ol' ? 'ordered' : 'bullet';
      const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
      let lm: RegExpExecArray | null;
      while ((lm = liRe.exec(inner)) !== null) {
        blocks.push({ tag: 'li', listType, runs: extractInlineRuns(lm[1]) });
      }
      continue;
    }

    if (tag === 'table') {
      const rows: string[][] = [];
      const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
      let trM: RegExpExecArray | null;
      while ((trM = trRe.exec(inner)) !== null) {
        const rowCells: string[] = [];
        const tdRe = /<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi;
        let tdM: RegExpExecArray | null;
        while ((tdM = tdRe.exec(trM[1])) !== null) {
          rowCells.push(stripXmlHtmlTags(tdM[1]).trim());
        }
        if (rowCells.length > 0) rows.push(rowCells);
      }
      if (rows.length > 0) blocks.push({ tag: 'table', runs: [], rows });
      continue;
    }

    const lineRuleMatch = attrs.match(/data-line-rule=["'](auto|exact|atLeast)["']/i);
    const parsedLineRule = (lineRuleMatch?.[1] as ParagraphLineRule | undefined) || undefined;
    let lineHeight240: number | undefined;
    if (css['line-height']) {
      const lhRaw = css['line-height'].trim();
      if (/pt$/i.test(lhRaw)) {
        lineHeight240 = Math.round(parseFloat(lhRaw) * 20);
      } else if (/px$/i.test(lhRaw)) {
        lineHeight240 = Math.round(parseFloat(lhRaw) * 15);
      } else if (!Number.isNaN(Number(lhRaw))) {
        lineHeight240 = Math.round(Number(lhRaw) * 240);
      }
    }

    const bookmarkMatch = attrs.match(/data-bookmark-id=["']([^"']+)["']/i) || attrs.match(/\bid=["']([^"']+)["']/i);
    const outlineLvlMatch = attrs.match(/data-outline-level=["']([0-5])["']/i);
    const isTocHeading = /data-toc-heading=["']true["']/i.test(attrs);

    const commonMeta: Partial<ParsedExportBlock> = {
      align,
      marginTopTwip: cssLengthToTwips(css['margin-top']),
      marginBottomTwip: cssLengthToTwips(css['margin-bottom']),
      leftIndentTwip: cssLengthToTwips(css['margin-left']),
      rightIndentTwip: cssLengthToTwips(css['margin-right']),
      firstLineIndentTwip: cssLengthToTwips(css['text-indent']),
      lineHeight240,
      lineRule: parsedLineRule,
      keepNext: /data-keep-next=["']true["']/i.test(attrs),
      keepLines: /data-keep-lines=["']true["']/i.test(attrs),
      pageBreakBefore: /data-page-break-before=["']true["']/i.test(attrs),
      bookmarkId: bookmarkMatch?.[1]?.trim() || undefined,
      outlineLevel: outlineLvlMatch ? Number(outlineLvlMatch[1]) : undefined,
      isTocHeading,
    };

    if (/data-toc-level=/i.test(attrs)) {
      const titleMatch = inner.match(/<span[^>]*nf-toc-title[^>]*>([\s\S]*?)<\/span>/i);
      const pageMatch = inner.match(/<span[^>]*nf-toc-page[^>]*>([\s\S]*?)<\/span>/i);
      const tocTitle = stripXmlHtmlTags(titleMatch ? titleMatch[1] : inner).trim();
      const tocPage = pageMatch ? stripXmlHtmlTags(pageMatch[1]).trim() : '';
      const lvlM = attrs.match(/data-toc-level=["']([1-6])["']/i);
      const anchorM = attrs.match(/data-toc-anchor=["']([^"']*)["']/i);
      const leaderM = attrs.match(/data-toc-leader=["'](dotted|dashed|solid|none)["']/i);
      const lvl = clampTocLevel(lvlM ? Number(lvlM[1]) : 1);
      blocks.push({
        tag: 'p',
        ...commonMeta,
        leftIndentTwip: commonMeta.leftIndentTwip ?? (lvl > 1 ? convertMillimetersToTwip((lvl - 1) * 6) : 0),
        legacyTocLevel: lvl,
        legacyTocAnchor: anchorM?.[1] || undefined,
        legacyTocPage: tocPage || undefined,
        legacyTocLeader: (leaderM?.[1] as ParsedExportBlock['legacyTocLeader']) || 'dotted',
        runs: [{ text: tocTitle }],
      });
      continue;
    }

    if (tag === 'blockquote') {
      blocks.push({ tag: 'blockquote', ...commonMeta, runs: extractInlineRuns(inner, { italic: true }) });
      continue;
    }
    if (
      tag === 'h1' ||
      tag === 'h2' ||
      tag === 'h3' ||
      tag === 'h4' ||
      tag === 'h5' ||
      tag === 'h6' ||
      tag === 'p'
    ) {
      blocks.push({ tag, ...commonMeta, runs: extractInlineRuns(inner) });
    }
  }

  return blocks;
}

function emitTocBlockParagraphs(
  tocBlock: TocBlockData,
  secCfg: DocumentSectionConfig,
  config: ExportConfig
): Paragraph[] {
  const out: Paragraph[] = [];
  const printableWidthMm = Math.max(80, secCfg.widthMm - secCfg.margins.leftMm - secCfg.margins.rightMm);
  const printableWidthTwips = convertMillimetersToTwip(printableWidthMm);

  if (tocBlock.showTitle !== false && tocBlock.title.trim()) {
    const titleFont =
      tocBlock.titleStyle?.fontFamily ||
      tocBlock.style.titleFontFamily ||
      tocBlock.style.fontFamily ||
      config.fontFamily;
    let titleSizePt = tocBlock.style.titleFontSizePt || 18;
    if (tocBlock.titleStyle?.fontSize) {
      const parsedTfs = parseFloat(tocBlock.titleStyle.fontSize);
      if (!Number.isNaN(parsedTfs)) {
        titleSizePt = /pt$/i.test(tocBlock.titleStyle.fontSize) ? parsedTfs : parsedTfs / 1.333;
      }
    }
    const titleColor = normalizeHex(tocBlock.titleStyle?.color || tocBlock.style.titleColor);
    const titleBold = tocBlock.titleStyle?.bold ?? tocBlock.style.titleBold ?? true;
    const titleAlignRaw = tocBlock.titleStyle?.alignment;
    const titleAlign =
      titleAlignRaw === 'center'
        ? AlignmentType.CENTER
        : titleAlignRaw === 'right'
          ? AlignmentType.RIGHT
          : AlignmentType.LEFT;

    out.push(
      new Paragraph({
        style: 'TOCHeading',
        alignment: titleAlign,
        spacing: { before: 120, after: 180 },
        keepNext: true,
        children: [
          new TextRun({
            text: tocBlock.title.trim(),
            bold: titleBold,
            font: titleFont,
            size: Math.max(16, Math.round(titleSizePt * 2)),
            color: titleColor,
          }),
        ],
      })
    );
  }

  const maxLevel = clampTocLevel(tocBlock.style.maxLevel ?? 3);
  const visibleEntries = tocBlock.entries.filter((e) => clampTocLevel(e.level) <= maxLevel);
  const wrapAsDynamicField = !tocBlock.isStaticImported && visibleEntries.length > 0;
  const baseFont = tocBlock.style.fontFamily || config.fontFamily;
  const baseSizePt = tocBlock.style.fontSizePt || 11;
  const baseColor = normalizeHex(tocBlock.style.color);
  const alignRight = tocBlock.style.alignPageNumbersRight !== false;
  const clickableLinks = tocBlock.style.clickableLinks !== false;
  const indentStepMm = tocBlock.style.indentPerLevelMm ?? 6;
  const spacingAfterTwips = 80;
  const lineSpacing240 = Math.max(200, Math.round((tocBlock.style.lineHeight ?? 1.45) * 240));

  for (let i = 0; i < visibleEntries.length; i++) {
    const entry = visibleEntries[i];
    const lvl = clampTocLevel(entry.level);
    const indentMm = entry.indentMm !== undefined ? entry.indentMm : (lvl - 1) * indentStepMm;
    const leader = mapTocLeaderToDocx(entry.leader ?? tocBlock.style.leaderStyle);
    const entryFont = entry.fontFamily || baseFont;
    let entrySizeHalfPt = Math.max(14, Math.round(baseSizePt * 2));
    if (entry.fontSize) {
      const parsedFs = parseFloat(entry.fontSize);
      if (!Number.isNaN(parsedFs)) {
        entrySizeHalfPt = /pt$/i.test(entry.fontSize)
          ? Math.max(14, Math.round(parsedFs * 2))
          : Math.max(14, Math.round((parsedFs / 1.333) * 2));
      }
    }
    const entryColor = normalizeHex(entry.color) || baseColor;
    const entryBold = entry.bold ?? (lvl === 1);
    const entryItalic = entry.italic ?? false;
    const pageText = entry.pageLabel || (entry.pageNumber > 0 ? String(entry.pageNumber) : '');
    const anchor = sanitizeWordBookmarkId(entry.anchorId || entry.sourceHeadingId, `nf_toc_${i + 1}`);

    const entryRuns: TextRun[] = [
      new TextRun({
        text: entry.title,
        font: entryFont,
        size: entrySizeHalfPt,
        color: entryColor,
        bold: entryBold,
        italics: entryItalic,
      }),
    ];
    if (pageText) {
      entryRuns.push(
        new TextRun({
          children: alignRight ? [new Tab()] : undefined,
          text: alignRight ? undefined : '  ',
          font: entryFont,
          size: entrySizeHalfPt,
        }),
        new TextRun({
          text: pageText,
          font: entryFont,
          size: entrySizeHalfPt,
          color: entryColor,
          bold: entryBold,
        })
      );
    }

    const pChildren: ParagraphChild[] = [];
    if (wrapAsDynamicField && i === 0) {
      const fieldXml = `<w:r><w:fldChar w:fldCharType="begin"/><w:instrText xml:space="preserve"> TOC \\o "1-${maxLevel}" \\h \\z \\u </w:instrText><w:fldChar w:fldCharType="separate"/></w:r>`;
      pChildren.push(ImportedXmlComponent.fromXmlString(fieldXml) as unknown as ParagraphChild);
    }

    if (clickableLinks && anchor) {
      pChildren.push(
        new InternalHyperlink({
          anchor,
          children: entryRuns,
        })
      );
    } else {
      pChildren.push(...entryRuns);
    }

    if (wrapAsDynamicField && i === visibleEntries.length - 1) {
      pChildren.push(
        ImportedXmlComponent.fromXmlString('<w:r><w:fldChar w:fldCharType="end"/></w:r>') as unknown as ParagraphChild
      );
    }

    out.push(
      new Paragraph({
        style: `TOC${lvl}`,
        indent: indentMm > 0 ? { left: convertMillimetersToTwip(indentMm) } : undefined,
        spacing: {
          after: spacingAfterTwips,
          line: lineSpacing240,
          lineRule: LineRuleType.AUTO,
        },
        tabStops:
          alignRight && pageText
            ? [
                {
                  type: TabStopType.RIGHT,
                  position: printableWidthTwips,
                  leader,
                },
              ]
            : undefined,
        children: pChildren,
      })
    );
  }

  return out;
}

function buildHeaderOrFooterChildren(
  template: string,
  includePageNumber: boolean,
  slotStyle?: { fontFamily?: string; fontSizePt?: number; color?: string }
): Array<TextRun> {
  const runs: TextRun[] = [];
  const size = slotStyle?.fontSizePt ? slotStyle.fontSizePt * 2 : 18;
  const color = normalizeHex(slotStyle?.color) || '78716C';
  const font = slotStyle?.fontFamily;

  if (template) {
    const tokens = template.split(/(\{PAGE\}|\{NUMPAGES\})/gi);
    for (const tok of tokens) {
      if (tok.toUpperCase() === '{PAGE}') {
        runs.push(new TextRun({ children: [PageNumber.CURRENT], size, color, font }));
      } else if (tok.toUpperCase() === '{NUMPAGES}') {
        runs.push(new TextRun({ children: [PageNumber.TOTAL_PAGES], size, color, font }));
      } else if (tok) {
        runs.push(new TextRun({ text: tok, size, color, font }));
      }
    }
  }
  if (includePageNumber && !/\{PAGE\}/i.test(template)) {
    if (runs.length > 0) runs.push(new TextRun({ text: '  ·  ', size, color, font }));
    runs.push(new TextRun({ children: [PageNumber.CURRENT], size, color, font }));
  }
  return runs;
}

function toDocxSection(
  secCfg: DocumentSectionConfig,
  children: Array<Paragraph | Table | TableOfContents>
): ISectionOptions {
  const isLandscape = secCfg.orientation === 'landscape';
  const alignMap = {
    left: AlignmentType.LEFT,
    center: AlignmentType.CENTER,
    right: AlignmentType.RIGHT,
  };

  const defaultHeaderRuns = buildHeaderOrFooterChildren(secCfg.header.defaultText, false, secCfg.header);
  const firstHeaderRuns = buildHeaderOrFooterChildren(secCfg.header.firstPageText, false, secCfg.header);
  const evenHeaderRuns = buildHeaderOrFooterChildren(secCfg.header.evenPageText, false, secCfg.header);

  const defaultFooterRuns = buildHeaderOrFooterChildren(secCfg.footer.defaultText, secCfg.showPageNumbers, secCfg.footer);
  const firstFooterRuns = buildHeaderOrFooterChildren(secCfg.footer.firstPageText, false, secCfg.footer);
  const evenFooterRuns = buildHeaderOrFooterChildren(secCfg.footer.evenPageText, secCfg.showPageNumbers, secCfg.footer);

  return {
    properties: {
      titlePage: secCfg.differentFirstPage,
      page: {
        size: {
          width: convertMillimetersToTwip(secCfg.widthMm),
          height: convertMillimetersToTwip(secCfg.heightMm),
          orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
        },
        margin: {
          top: convertMillimetersToTwip(secCfg.margins.topMm),
          bottom: convertMillimetersToTwip(secCfg.margins.bottomMm),
          left: convertMillimetersToTwip(secCfg.margins.leftMm),
          right: convertMillimetersToTwip(secCfg.margins.rightMm),
          gutter: convertMillimetersToTwip(secCfg.margins.gutterMm),
          header: convertMillimetersToTwip(secCfg.margins.headerDistanceMm),
          footer: convertMillimetersToTwip(secCfg.margins.footerDistanceMm),
        },
        ...(secCfg.pageNumberStart !== null
          ? {
              pageNumbers: {
                start: secCfg.pageNumberStart,
              },
            }
          : {}),
      },
    },
    headers:
      defaultHeaderRuns.length > 0 || firstHeaderRuns.length > 0 || evenHeaderRuns.length > 0
        ? {
            ...(defaultHeaderRuns.length > 0
              ? {
                  default: new Header({
                    children: [
                      new Paragraph({
                        alignment: alignMap[secCfg.header.alignment] ?? AlignmentType.RIGHT,
                        children: defaultHeaderRuns,
                      }),
                    ],
                  }),
                }
              : {}),
            ...(secCfg.differentFirstPage && firstHeaderRuns.length > 0
              ? {
                  first: new Header({
                    children: [
                      new Paragraph({
                        alignment: alignMap[secCfg.header.alignment] ?? AlignmentType.RIGHT,
                        children: firstHeaderRuns,
                      }),
                    ],
                  }),
                }
              : {}),
            ...(secCfg.differentOddEven && evenHeaderRuns.length > 0
              ? {
                  even: new Header({
                    children: [
                      new Paragraph({
                        alignment: alignMap[secCfg.header.alignment] ?? AlignmentType.LEFT,
                        children: evenHeaderRuns,
                      }),
                    ],
                  }),
                }
              : {}),
          }
        : undefined,
    footers:
      defaultFooterRuns.length > 0 || firstFooterRuns.length > 0 || evenFooterRuns.length > 0
        ? {
            ...(defaultFooterRuns.length > 0
              ? {
                  default: new Footer({
                    children: [
                      new Paragraph({
                        alignment: alignMap[secCfg.footer.alignment] ?? AlignmentType.CENTER,
                        children: defaultFooterRuns,
                      }),
                    ],
                  }),
                }
              : {}),
            ...(secCfg.differentFirstPage && firstFooterRuns.length > 0
              ? {
                  first: new Footer({
                    children: [
                      new Paragraph({
                        alignment: alignMap[secCfg.footer.alignment] ?? AlignmentType.CENTER,
                        children: firstFooterRuns,
                      }),
                    ],
                  }),
                }
              : {}),
            ...(secCfg.differentOddEven && evenFooterRuns.length > 0
              ? {
                  even: new Footer({
                    children: [
                      new Paragraph({
                        alignment: alignMap[secCfg.footer.alignment] ?? AlignmentType.CENTER,
                        children: evenFooterRuns,
                      }),
                    ],
                  }),
                }
              : {}),
          }
        : undefined,
    children,
  };
}

export async function buildFaithfulDocxBuffer(
  project: Project,
  chapters: Chapter[],
  config: ExportConfig
): Promise<Uint8Array> {
  const dims = PAGE_SIZE_PRESETS_MM[config.pageSize] ?? PAGE_SIZE_PRESETS_MM.A5;
  const fallbackSection: DocumentSectionConfig = {
    ...createDefaultSectionConfig(),
    pageSize: config.pageSize,
    widthMm: dims.widthMm,
    heightMm: dims.heightMm,
    margins: {
      topMm: config.marginMm.top,
      bottomMm: config.marginMm.bottom,
      leftMm: config.marginMm.left,
      rightMm: config.marginMm.right,
      gutterMm: 0,
      headerDistanceMm: 12,
      footerDistanceMm: 12,
      mirrorMargins: false,
    },
    showPageNumbers: config.includePageNumbers,
    header: {
      defaultText: config.headerText,
      firstPageText: '',
      evenPageText: config.headerText,
      alignment: 'right',
    },
    footer: {
      defaultText: config.footerText,
      firstPageText: '',
      evenPageText: config.footerText,
      alignment: 'center',
    },
  };

  // Collect footnotes map across chapters' documentModel + inline <sup data-footnote>
  const footnotesObj: Record<number, { children: Paragraph[] }> = {};
  for (const ch of chapters) {
    for (const fn of ch.documentModel?.footnotes ?? []) {
      footnotesObj[fn.num] = {
        children: [new Paragraph({ children: [new TextRun({ text: fn.text, size: 18 })] })],
      };
    }
    const inlineFnRe = /data-footnote=["'][^"']*["'][^>]*\bnum=["'](\d+)["'][^>]*title=["']([^"']+)["']/gi;
    let fnM: RegExpExecArray | null;
    while ((fnM = inlineFnRe.exec(ch.contentHtml)) !== null) {
      const n = Number(fnM[1]);
      if (!footnotesObj[n]) {
        footnotesObj[n] = {
          children: [new Paragraph({ children: [new TextRun({ text: fnM[2], size: 18 })] })],
        };
      }
    }
  }

  const sectionBuckets: Array<{
    config: DocumentSectionConfig;
    children: Array<Paragraph | Table | TableOfContents>;
  }> = [];

  const titleChildren: Array<Paragraph | Table | TableOfContents> = [
    new Paragraph({
      text: project.name,
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.CENTER,
      spacing: { before: 1200, after: 400 },
    }),
  ];
  if (project.synopsis) {
    titleChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 600 },
        children: [
          new TextRun({
            text: project.synopsis,
            italics: true,
            font: config.fontFamily,
            size: config.fontSizePt * 2,
          }),
        ],
      })
    );
  }
  const chapterBlocksList = chapters.map((ch) => parseHtmlToExportBlocks(ch.contentHtml));
  const hasEmbeddedTocBlock = chapterBlocksList.some((blks) =>
    blks.some((b) => b.tag === 'toc_block' || b.legacyTocLevel !== undefined)
  );

  if (config.includeTableOfContents && !hasEmbeddedTocBlock) {
    titleChildren.push(new Paragraph({ children: [new PageBreak()] }));
    titleChildren.push(
      new Paragraph({
        style: 'TOCHeading',
        spacing: { after: 240 },
        children: [
          new TextRun({
            text: 'Sumário',
            bold: true,
            font: config.fontFamily,
            size: Math.round((config.fontSizePt + 5) * 2),
          }),
        ],
      })
    );
    titleChildren.push(new TableOfContents('Sumário', { hyperlink: true, headingStyleRange: '1-6' }));
  }

  const firstChapterSection = chapters[0]?.documentModel?.sections?.[0] ?? fallbackSection;
  let currentBucket: {
    config: DocumentSectionConfig;
    children: Array<Paragraph | Table | TableOfContents>;
  } = {
    config: firstChapterSection,
    children: titleChildren,
  };
  sectionBuckets.push(currentBucket);

  let bookmarkSeq = 1;

  for (let chIdx = 0; chIdx < chapters.length; chIdx++) {
    const ch = chapters[chIdx];
    const chSections = ch.documentModel?.sections;
    const chSec0 = chSections?.[0];
    if (chIdx > 0 && chSec0 && chSections.length > 0 && ch.documentModel?.sourceFormat === 'docx') {
      currentBucket = { config: chSec0, children: [] };
      sectionBuckets.push(currentBucket);
    } else if (config.startChaptersOnNewPage || chIdx === 0) {
      currentBucket.children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    let secCursor = 0;
    const blocks = chapterBlocksList[chIdx];

    for (const blk of blocks) {
      if (blk.tag === 'section_break') {
        secCursor++;
        const nextSecCfg = chSections?.[secCursor] ?? currentBucket.config;
        currentBucket = { config: nextSecCfg, children: [] };
        sectionBuckets.push(currentBucket);
        continue;
      }
      if (blk.tag === 'hr') {
        currentBucket.children.push(new Paragraph({ children: [new PageBreak()] }));
        continue;
      }
      if (blk.tag === 'toc_block' && blk.tocBlock) {
        const tocParagraphs = emitTocBlockParagraphs(blk.tocBlock, currentBucket.config, config);
        currentBucket.children.push(...tocParagraphs);
        continue;
      }
      if (blk.legacyTocLevel !== undefined) {
        const printableWidthMm = Math.max(
          80,
          currentBucket.config.widthMm -
            currentBucket.config.margins.leftMm -
            currentBucket.config.margins.rightMm
        );
        const printableWidthTwips = convertMillimetersToTwip(printableWidthMm);
        const titleText = blk.runs.map((r) => r.text).join('');
        const runs: TextRun[] = [
          new TextRun({
            text: titleText,
            font: config.fontFamily,
            size: config.fontSizePt * 2,
            bold: blk.legacyTocLevel === 1,
          }),
        ];
        if (blk.legacyTocPage) {
          runs.push(
            new TextRun({ children: [new Tab()], font: config.fontFamily, size: config.fontSizePt * 2 }),
            new TextRun({
              text: blk.legacyTocPage,
              font: config.fontFamily,
              size: config.fontSizePt * 2,
              bold: blk.legacyTocLevel === 1,
            })
          );
        }
        const anchor = blk.legacyTocAnchor
          ? sanitizeWordBookmarkId(blk.legacyTocAnchor, `nf_toc_${bookmarkSeq++}`)
          : undefined;
        currentBucket.children.push(
          new Paragraph({
            style: `TOC${blk.legacyTocLevel}`,
            indent: blk.leftIndentTwip ? { left: blk.leftIndentTwip } : undefined,
            tabStops: blk.legacyTocPage
              ? [
                  {
                    type: TabStopType.RIGHT,
                    position: printableWidthTwips,
                    leader: mapTocLeaderToDocx(blk.legacyTocLeader),
                  },
                ]
              : undefined,
            spacing: { after: blk.marginBottomTwip ?? 80 },
            children: anchor
              ? [new InternalHyperlink({ anchor, children: runs })]
              : runs,
          })
        );
        continue;
      }
      if (blk.tag === 'table' && blk.rows) {
        currentBucket.children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: blk.rows.map(
              (rowCells) =>
                new TableRow({
                  children: rowCells.map(
                    (cellTxt) =>
                      new TableCell({
                        children: [new Paragraph({ children: [new TextRun({ text: cellTxt, font: config.fontFamily, size: config.fontSizePt * 2 })] })],
                      })
                  ),
                })
            ),
          })
        );
        continue;
      }

      const heading = blk.isTocHeading ? undefined : mapHeadingLevelToDocx(blk.tag);
      const align =
        blk.align === 'center'
          ? AlignmentType.CENTER
          : blk.align === 'right'
          ? AlignmentType.RIGHT
          : blk.align === 'justify'
          ? AlignmentType.JUSTIFIED
          : AlignmentType.LEFT;

      const paragraphChildren: Array<TextRun | ImageRun | FootnoteReferenceRun> = [];
      for (const r of blk.runs) {
        if (r.imageDataUrl) {
          let resolvedUrl = r.imageDataUrl;
          if (!resolvedUrl.startsWith('data:image/') && typeof fetch === 'function' && resolvedUrl.startsWith('/api/media/')) {
            try {
              const resp = await fetch(resolvedUrl);
              if (resp.ok) {
                const buf = await resp.arrayBuffer();
                const bytes = new Uint8Array(buf);
                const cType = resp.headers.get('content-type') || 'image/png';
                const b64 =
                  typeof Buffer !== 'undefined'
                    ? Buffer.from(bytes).toString('base64')
                    : (() => {
                        let bin = '';
                        const chunkSize = 0x8000;
                        for (let bIdx = 0; bIdx < bytes.length; bIdx += chunkSize) {
                          bin += String.fromCharCode(...bytes.subarray(bIdx, bIdx + chunkSize));
                        }
                        return btoa(bin);
                      })();
                resolvedUrl = `data:${cType};base64,${b64}`;
              }
            } catch {
              // ignore fetch failures
            }
          }
          const decoded = decodeBase64Image(resolvedUrl);
          if (decoded) {
            const meta = r.imageMeta;
            const targetW = meta?.widthPx && meta.widthPx > 0 ? meta.widthPx : decoded.width;
            const targetH = meta?.heightPx && meta.heightPx > 0 ? meta.heightPx : decoded.height;
            const wrapMode = meta?.wrapMode || 'inline';
            const isFloating = wrapMode !== 'inline';

            const wrapTypeMap: Record<ImageWrapMode, (typeof TextWrappingType)[keyof typeof TextWrappingType]> = {
              inline: TextWrappingType.NONE,
              square: TextWrappingType.SQUARE,
              tight: TextWrappingType.TIGHT,
              through: TextWrappingType.TIGHT,
              topAndBottom: TextWrappingType.TOP_AND_BOTTOM,
              behindText: TextWrappingType.NONE,
              inFrontOfText: TextWrappingType.NONE,
            };

            const hRelMap: Record<ImageHorizontalRel, (typeof HorizontalPositionRelativeFrom)[keyof typeof HorizontalPositionRelativeFrom]> = {
              page: HorizontalPositionRelativeFrom.PAGE,
              margin: HorizontalPositionRelativeFrom.MARGIN,
              column: HorizontalPositionRelativeFrom.COLUMN,
              character: HorizontalPositionRelativeFrom.CHARACTER,
            };

            const vRelMap: Record<ImageVerticalRel, (typeof VerticalPositionRelativeFrom)[keyof typeof VerticalPositionRelativeFrom]> = {
              page: VerticalPositionRelativeFrom.PAGE,
              margin: VerticalPositionRelativeFrom.MARGIN,
              paragraph: VerticalPositionRelativeFrom.PARAGRAPH,
              line: VerticalPositionRelativeFrom.LINE,
            };

            const hAlignMap = {
              left: HorizontalPositionAlign.LEFT,
              center: HorizontalPositionAlign.CENTER,
              right: HorizontalPositionAlign.RIGHT,
            };

            paragraphChildren.push(
              new ImageRun({
                type: decoded.type,
                data: decoded.data,
                transformation: {
                  width: targetW,
                  height: targetH,
                  rotation: meta?.rotationDeg || undefined,
                },
                altText: meta?.altText
                  ? { name: meta.altText, title: meta.altText, description: meta.altText }
                  : undefined,
                ...(isFloating
                  ? {
                      floating: {
                        horizontalPosition: {
                          relative: hRelMap[meta?.horizontalRel || 'margin'],
                          ...(meta?.offsetXPx
                            ? { offset: pxToEmu(meta.offsetXPx) }
                            : { align: hAlignMap[meta?.alignment || 'center'] }),
                        },
                        verticalPosition: {
                          relative: vRelMap[meta?.verticalRel || 'paragraph'],
                          ...(meta?.offsetYPx
                            ? { offset: pxToEmu(meta.offsetYPx) }
                            : { align: VerticalPositionAlign.TOP }),
                        },
                        wrap: {
                          type: wrapTypeMap[wrapMode],
                          side: TextWrappingSide.BOTH_SIDES,
                        },
                        margins: {
                          top: pxToEmu(meta?.distTopPx ?? 8),
                          bottom: pxToEmu(meta?.distBottomPx ?? 8),
                          left: pxToEmu(meta?.distLeftPx ?? 12),
                          right: pxToEmu(meta?.distRightPx ?? 12),
                        },
                        behindDocument: wrapMode === 'behindText',
                        allowOverlap: Boolean(meta?.allowOverlap || wrapMode === 'behindText' || wrapMode === 'inFrontOfText'),
                      },
                    }
                  : {}),
              })
            );
          }
          continue;
        }
        if (r.footnoteNum !== undefined && footnotesObj[r.footnoteNum]) {
          paragraphChildren.push(new FootnoteReferenceRun(r.footnoteNum));
          continue;
        }
        paragraphChildren.push(
          new TextRun({
            text: r.text,
            bold: r.bold,
            italics: r.italic,
            underline: r.underline ? {} : undefined,
            strike: r.strike,
            color: r.colorHex,
            shading: r.highlightColor ? { fill: r.highlightColor } : undefined,
            font: r.fontFamily || config.fontFamily,
            size:
              r.fontSizeHalfPt ??
              (blk.tag === 'h1'
                ? (config.fontSizePt + 6) * 2
                : blk.tag === 'h2'
                  ? (config.fontSizePt + 3) * 2
                  : blk.tag === 'h3'
                    ? (config.fontSizePt + 1) * 2
                    : config.fontSizePt * 2),
          })
        );
      }

      const indentObj =
        blk.tag === 'li'
          ? undefined
          : {
              ...(blk.firstLineIndentTwip !== undefined
                ? { firstLine: blk.firstLineIndentTwip }
                : blk.tag === 'p' && config.firstLineIndentCm > 0
                ? { firstLine: convertMillimetersToTwip(config.firstLineIndentCm * 10) }
                : {}),
              ...(blk.leftIndentTwip !== undefined ? { left: blk.leftIndentTwip } : {}),
              ...(blk.rightIndentTwip !== undefined ? { right: blk.rightIndentTwip } : {}),
            };

      const docxLineRule =
        blk.lineRule === 'exact'
          ? LineRuleType.EXACT
          : blk.lineRule === 'atLeast'
            ? LineRuleType.AT_LEAST
            : LineRuleType.AUTO;

      const resolvedChildren: ParagraphChild[] =
        paragraphChildren.length > 0 ? paragraphChildren : [new TextRun('')];
      const shouldBookmark =
        !blk.isTocHeading &&
        (Boolean(heading) || blk.outlineLevel !== undefined || Boolean(blk.bookmarkId));
      const finalChildren: ParagraphChild[] = shouldBookmark
        ? [
            new Bookmark({
              id: sanitizeWordBookmarkId(blk.bookmarkId, `nf_hd_${bookmarkSeq++}`),
              children: resolvedChildren,
            }),
          ]
        : resolvedChildren;

      currentBucket.children.push(
        new Paragraph({
          style: blk.isTocHeading ? 'TOCHeading' : undefined,
          heading,
          outlineLevel: !heading && blk.outlineLevel !== undefined ? blk.outlineLevel : undefined,
          alignment: align,
          ...(blk.tag === 'li'
            ? blk.listType === 'ordered'
              ? { numbering: { reference: 'novelforge-ordered', level: 0 } }
              : { bullet: { level: 0 } }
            : {}),
          indent: indentObj && Object.keys(indentObj).length > 0 ? indentObj : undefined,
          spacing: {
            line: blk.lineHeight240 ?? Math.round(config.lineHeight * 240),
            lineRule: docxLineRule,
            before: blk.marginTopTwip,
            after: blk.marginBottomTwip ?? 120,
          },
          keepNext: blk.keepNext || Boolean(heading),
          keepLines: blk.keepLines,
          pageBreakBefore: blk.pageBreakBefore,
          children: finalChildren,
        })
      );
    }
  }

  const anyEvenHeaders = sectionBuckets.some((b) => b.config.differentOddEven);
  const rawPageBgHex = normalizeHex(chapters[0]?.documentModel?.pageBgColor);
  const pageBgHex = rawPageBgHex && rawPageBgHex !== 'FFFFFF' ? rawPageBgHex : undefined;

  const tocParagraphStyles = [
    {
      id: 'TOCHeading',
      name: 'TOC Heading',
      basedOn: 'Normal',
      next: 'Normal',
      quickFormat: false,
      run: {
        font: config.fontFamily,
        size: Math.round((config.fontSizePt + 5) * 2),
        bold: true,
      },
      paragraph: {
        spacing: { before: 120, after: 180 },
        keepNext: true,
      },
    },
    ...([1, 2, 3, 4, 5, 6] as const).map((lvl) => ({
      id: `TOC${lvl}`,
      name: `toc ${lvl}`,
      basedOn: 'Normal',
      next: 'Normal',
      quickFormat: false,
      run: {
        font: config.fontFamily,
        size: Math.max(16, Math.round(config.fontSizePt * 2)),
        bold: lvl === 1,
      },
      paragraph: {
        indent: lvl > 1 ? { left: convertMillimetersToTwip((lvl - 1) * 6) } : undefined,
        spacing: { after: 80 },
      },
    })),
  ];

  const doc = new Document({
    title: project.name,
    description: project.synopsis,
    evenAndOddHeaderAndFooters: anyEvenHeaders,
    background: pageBgHex ? { color: pageBgHex } : undefined,
    features: {
      updateFields: true,
    },
    styles: {
      paragraphStyles: tocParagraphStyles,
    },
    numbering: {
      config: [
        {
          reference: 'novelforge-ordered',
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: '%1.',
              alignment: AlignmentType.START,
            },
          ],
        },
      ],
    },
    footnotes: Object.keys(footnotesObj).length > 0 ? footnotesObj : undefined,
    sections: sectionBuckets.map((b) => toDocxSection(b.config, b.children)),
  });

  const arrayBuffer = await Packer.toArrayBuffer(doc);
  return new Uint8Array(arrayBuffer);
}

export async function exportFaithfulDocxBlob(
  project: Project,
  chapters: Chapter[],
  config: ExportConfig
): Promise<{ blob: Blob; fileName: string }> {
  const safeSlug = project.name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48) || 'NovelForge';
  const bytes = await buildFaithfulDocxBuffer(project, chapters, config);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return {
    blob: new Blob([copy.buffer], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }),
    fileName: `${safeSlug}.docx`,
  };
}

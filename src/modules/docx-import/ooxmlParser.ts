import JSZip from 'jszip';
import type {
  DocumentDefaultsMeta,
  DocumentImageModel,
  DocumentModel,
  DocumentSectionConfig,
  DocumentStyleMeta,
  DocxImportReport,
  FootnoteItem,
  ImageHorizontalRel,
  ImageVerticalRel,
  ImageWrapMode,
  ParagraphLineRule,
  TocLevel,
} from '../../types/novelforge';
import {
  inferPageSizePreset,
  twipsToMm,
} from '../section-management/sectionManager';
import {
  clampTocLevel,
  coalesceLegacyTocHtml,
  extractTocFromHtml,
  isTocTitleHeading,
  parseTocBlockFromHtml,
  sanitizeTocColor,
  serializeTocBlockToHtml,
} from '../table-of-contents/tocBuilder';
import { formatCssFontFamily } from '../editor/fontCatalog';
import { buildDefaultImageModel, emuToPx, serializeImageToHtml } from '../editor/imageUtils';
import {
  findChild,
  findChildren,
  findDescendants,
  getAllText,
  parseXmlTree,
  type XmlNode,
} from './xmlUtils';

export interface ParsedDocxResult {
  title: string;
  html: string;
  documentModel: DocumentModel;
  report: DocxImportReport;
}

interface ParsedHeaderFooterMeta {
  text: string;
  html: string;
  hasBorderBottom?: boolean;
  hasBorderTop?: boolean;
  alignment: 'left' | 'center' | 'right';
  fontFamily?: string;
  fontSizePt?: number;
  color?: string;
}

interface ParsedStyleNodeMeta extends DocumentStyleMeta {
  styleType?: string;
  basedOn?: string;
  outlineLevel?: number;
  inheritedHeadingLevel?: TocLevel;
  inheritedTocLevel?: TocLevel;
  lineRule?: ParagraphLineRule;
  lineRawTwips?: number;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeColor(hexOrName: string | undefined): string | undefined {
  if (!hexOrName || hexOrName === 'auto' || hexOrName === 'none') return undefined;
  const clean = hexOrName.replace(/^#/, '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean) || /^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean}`;
  }
  return undefined;
}

function mapHighlightColor(val: string | undefined): string | undefined {
  if (!val || val === 'none') return undefined;
  const map: Record<string, string> = {
    yellow: '#fef08a',
    green: '#bbf7d0',
    cyan: '#a5f3fc',
    magenta: '#f5d0fe',
    blue: '#bfdbfe',
    red: '#fecaca',
    darkYellow: '#fde047',
    lightGray: '#e5e7eb',
    darkBlue: '#1e3a8a',
    darkCyan: '#155e75',
    darkGreen: '#166534',
    darkMagenta: '#701a75',
    darkRed: '#991b1b',
    darkGray: '#4b5563',
    black: '#111827',
  };
  return map[val] || sanitizeColor(val) || '#fef08a';
}

function sanitizeFontName(font: string | undefined): string | undefined {
  if (!font) return undefined;
  const clean = font.replace(/[^a-zA-Z0-9 \-_]/g, '').trim();
  return clean || undefined;
}

interface DocxThemePalette {
  colors: Record<string, string>;
  majorFont?: string;
  minorFont?: string;
}

function applyHexTintOrShade(hex: string, tintHex?: string, shadeHex?: string): string {
  const clean = hex.replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;
  let r = parseInt(clean.slice(0, 2), 16);
  let g = parseInt(clean.slice(2, 4), 16);
  let b = parseInt(clean.slice(4, 6), 16);
  if (tintHex && /^[0-9a-fA-F]{2}$/.test(tintHex)) {
    const t = parseInt(tintHex, 16) / 255;
    r = Math.round(r * t + 255 * (1 - t));
    g = Math.round(g * t + 255 * (1 - t));
    b = Math.round(b * t + 255 * (1 - t));
  }
  if (shadeHex && /^[0-9a-fA-F]{2}$/.test(shadeHex)) {
    const s = parseInt(shadeHex, 16) / 255;
    r = Math.round(r * s);
    g = Math.round(g * s);
    b = Math.round(b * s);
  }
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function parseThemeXml(themeXmlStr: string): DocxThemePalette {
  const palette: DocxThemePalette = { colors: {} };
  try {
    const root = parseXmlTree(themeXmlStr);
    const clrScheme = findDescendants(root, 'clrScheme')[0];
    if (clrScheme) {
      for (const ch of clrScheme.children) {
        const srgb = findChild(ch, 'srgbClr')?.attrs['val'];
        const sys = findChild(ch, 'sysClr')?.attrs['lastClr'] || findChild(ch, 'sysClr')?.attrs['val'];
        const hex = sanitizeColor(srgb || sys);
        if (hex) {
          palette.colors[ch.localName] = hex;
          // Word aliases
          if (ch.localName === 'dk1') palette.colors['text1'] = hex;
          if (ch.localName === 'lt1') palette.colors['background1'] = hex;
          if (ch.localName === 'dk2') palette.colors['text2'] = hex;
          if (ch.localName === 'lt2') palette.colors['background2'] = hex;
        }
      }
    }
    const fontScheme = findDescendants(root, 'fontScheme')[0];
    if (fontScheme) {
      const majorLatin = findChild(findChild(fontScheme, 'majorFont'), 'latin')?.attrs['typeface'];
      const minorLatin = findChild(findChild(fontScheme, 'minorFont'), 'latin')?.attrs['typeface'];
      palette.majorFont = sanitizeFontName(majorLatin);
      palette.minorFont = sanitizeFontName(minorLatin);
    }
  } catch {
    // ignore malformed theme XML
  }
  return palette;
}

function resolveColorNode(
  node: XmlNode | undefined,
  theme?: DocxThemePalette,
  attrName = 'val',
  themeAttr = 'themeColor'
): string | undefined {
  if (!node) return undefined;
  const direct = sanitizeColor(node.attrs[attrName]);
  if (direct) return direct;
  const themeKey = node.attrs[themeAttr];
  if (themeKey && theme?.colors[themeKey]) {
    return applyHexTintOrShade(theme.colors[themeKey], node.attrs['themeTint'], node.attrs['themeShade']);
  }
  return undefined;
}

function resolveRFontsNode(rFonts: XmlNode | undefined, theme?: DocxThemePalette): string | undefined {
  if (!rFonts) return undefined;
  // Per ECMA-376 §17.3.2.26, asciiTheme/hAnsiTheme take precedence over legacy ascii/hAnsi fallback
  // when a theme font is defined in word/theme/theme1.xml. Explicit non-theme fonts (e.g. Georgia)
  // omit *Theme attributes and resolve directly from ascii/hAnsi.
  const primaryThemeRef = rFonts.attrs['asciiTheme'] || rFonts.attrs['hAnsiTheme'];
  if (primaryThemeRef && theme) {
    if (/major/i.test(primaryThemeRef) && theme.majorFont) return theme.majorFont;
    if (/minor/i.test(primaryThemeRef) && theme.minorFont) return theme.minorFont;
  }
  const explicitPrimary = sanitizeFontName(rFonts.attrs['ascii'] || rFonts.attrs['hAnsi']);
  if (explicitPrimary) return explicitPrimary;

  const fallbackThemeRef = rFonts.attrs['eastAsiaTheme'] || rFonts.attrs['cstheme'];
  if (fallbackThemeRef && theme) {
    if (/major/i.test(fallbackThemeRef) && theme.majorFont) return theme.majorFont;
    if (/minor/i.test(fallbackThemeRef) && theme.minorFont) return theme.minorFont;
  }

  // Only fall back to eastAsia/cs when ascii/hAnsi are omitted AND it isn't boilerplate "Times New Roman"
  // left by Word/Google Docs script fallbacks, so Latin text cleanly inherits the document's base font.
  const scriptFallback = sanitizeFontName(rFonts.attrs['eastAsia'] || rFonts.attrs['cs']);
  if (scriptFallback && scriptFallback.toLowerCase() !== 'times new roman') {
    return scriptFallback;
  }
  return undefined;
}

function sanitizeUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (/^(https?:\/\/|mailto:|#|\/)/i.test(trimmed)) return trimmed;
  return undefined;
}

/**
 * OOXML toggle properties (<w:b/>, <w:i/>, <w:strike/>) are true when present
 * without val="0" / val="false" / val="off", and explicitly false when val="0" or "false".
 */
function parseToggleAttr(rPr: XmlNode | undefined, tagName: string): boolean | undefined {
  const node = findChild(rPr, tagName);
  if (!node) return undefined;
  const val = (node.attrs['val'] ?? '').toLowerCase();
  if (val === '0' || val === 'false' || val === 'off') return false;
  return true;
}

function parseUnderlineAttr(rPr: XmlNode | undefined): boolean | undefined {
  const node = findChild(rPr, 'u');
  if (!node) return undefined;
  const val = (node.attrs['val'] ?? '').toLowerCase();
  if (val === 'none' || val === '0' || val === 'false') return false;
  return true;
}

function computeLineHeightCss(
  lineRawStr: string | undefined,
  lineRuleRaw: string | undefined
): { numeric?: number; css?: string; rule?: ParagraphLineRule } {
  if (!lineRawStr) return {};
  const val = Number(lineRawStr);
  if (Number.isNaN(val) || val <= 0) return {};
  if (lineRuleRaw === 'exact' || lineRuleRaw === 'atLeast') {
    const pt = Math.round((val / 20) * 10) / 10;
    return {
      css: `${pt}pt`,
      numeric: Math.round((pt / 12) * 100) / 100,
      rule: lineRuleRaw,
    };
  }
  const num = Math.max(0.8, Math.min(4, Math.round((val / 240) * 100) / 100));
  return { numeric: num, css: String(num), rule: 'auto' };
}

function parseDrawingNodeToImageModel(
  drawingNode: XmlNode,
  imageDataUrlMap: Map<string, { dataUrl: string; fileName: string; mimeType: string }>,
  idx: number
): DocumentImageModel | null {
  const inlineNode = findChild(drawingNode, 'inline');
  const anchorNode = findChild(drawingNode, 'anchor');
  const container = anchorNode || inlineNode || drawingNode;

  const blips = findDescendants(container, 'blip');
  const firstBlip = blips[0];
  let embedId = firstBlip?.attrs['embed'] || firstBlip?.attrs['r:embed'];
  if (!embedId) {
    const imagedata = findDescendants(drawingNode, 'imagedata')[0];
    embedId = imagedata?.attrs['id'] || imagedata?.attrs['r:id'];
  }
  if (!embedId) return null;

  const media = imageDataUrlMap.get(embedId);
  if (!media) return null;

  const extent = findChild(container, 'extent') || findDescendants(container, 'ext')[0];
  const cx = Number(extent?.attrs['cx'] || 0);
  const cy = Number(extent?.attrs['cy'] || 0);
  const widthPx = cx > 0 ? emuToPx(cx) : 320;
  const heightPx = cy > 0 ? emuToPx(cy) : 200;

  const docPr = findChild(container, 'docPr') || findDescendants(container, 'cNvPr')[0];
  const altText = docPr?.attrs['descr'] || docPr?.attrs['title'] || docPr?.attrs['name'] || '';

  const xfrm = findDescendants(container, 'xfrm')[0];
  const rotRaw = Number(xfrm?.attrs['rot'] || 0);
  const rotationDeg = rotRaw ? Math.round(rotRaw / 60000) : 0;

  const srcRect = findDescendants(container, 'srcRect')[0];
  const crop = srcRect
    ? {
        top: Math.max(0, Math.round((Number(srcRect.attrs['t'] || 0) / 1000) * 10) / 10),
        right: Math.max(0, Math.round((Number(srcRect.attrs['r'] || 0) / 1000) * 10) / 10),
        bottom: Math.max(0, Math.round((Number(srcRect.attrs['b'] || 0) / 1000) * 10) / 10),
        left: Math.max(0, Math.round((Number(srcRect.attrs['l'] || 0) / 1000) * 10) / 10),
      }
    : { top: 0, right: 0, bottom: 0, left: 0 };

  let wrapMode: ImageWrapMode = inlineNode ? 'inline' : 'topAndBottom';
  let alignment: 'left' | 'center' | 'right' = 'center';
  let horizontalRel: ImageHorizontalRel = 'margin';
  let verticalRel: ImageVerticalRel = 'paragraph';
  let offsetXPx = 0;
  let offsetYPx = 0;
  let zIndex = 1;
  let allowOverlap = false;
  let moveWithText = true;

  const distTopPx = container.attrs['distT'] !== undefined ? emuToPx(Number(container.attrs['distT'])) : 8;
  const distBottomPx = container.attrs['distB'] !== undefined ? emuToPx(Number(container.attrs['distB'])) : 8;
  const distLeftPx = container.attrs['distL'] !== undefined ? emuToPx(Number(container.attrs['distL'])) : 12;
  const distRightPx = container.attrs['distR'] !== undefined ? emuToPx(Number(container.attrs['distR'])) : 12;

  if (anchorNode) {
    const behindDoc = anchorNode.attrs['behindDoc'] === '1' || anchorNode.attrs['behindDoc'] === 'true';
    allowOverlap = anchorNode.attrs['allowOverlap'] === '1' || anchorNode.attrs['allowOverlap'] === 'true';
    const relHeight = Number(anchorNode.attrs['relativeHeight'] || 0);
    zIndex = behindDoc ? -1 : relHeight > 0 ? Math.min(20, Math.max(2, Math.round(relHeight / 50000))) : 5;

    if (findChild(anchorNode, 'wrapSquare')) wrapMode = 'square';
    else if (findChild(anchorNode, 'wrapTight')) wrapMode = 'tight';
    else if (findChild(anchorNode, 'wrapThrough')) wrapMode = 'through';
    else if (findChild(anchorNode, 'wrapTopAndBottom')) wrapMode = 'topAndBottom';
    else if (findChild(anchorNode, 'wrapNone')) {
      wrapMode = behindDoc ? 'behindText' : 'inFrontOfText';
    } else {
      wrapMode = behindDoc ? 'behindText' : 'square';
    }

    const posH = findChild(anchorNode, 'positionH');
    const hRelRaw = posH?.attrs['relativeFrom'];
    if (hRelRaw === 'page' || hRelRaw === 'margin' || hRelRaw === 'column' || hRelRaw === 'character') {
      horizontalRel = hRelRaw;
    }
    const hAlignVal = getAllText(findChild(posH, 'align')).trim();
    if (hAlignVal === 'left' || hAlignVal === 'center' || hAlignVal === 'right') {
      alignment = hAlignVal;
    }
    const hOffsetNode = findChild(posH, 'posOffset');
    if (hOffsetNode) {
      const hOffsetRaw = Number(getAllText(hOffsetNode).trim() || 0);
      offsetXPx = emuToPx(hOffsetRaw);
      if (!hAlignVal) {
        if (horizontalRel === 'page') {
          alignment = offsetXPx > 220 ? 'right' : offsetXPx > 60 ? 'center' : 'left';
        } else {
          alignment = offsetXPx > 180 ? 'right' : offsetXPx > 60 ? 'center' : 'left';
        }
      }
    }

    const posV = findChild(anchorNode, 'positionV');
    const vRelRaw = posV?.attrs['relativeFrom'];
    if (vRelRaw === 'page' || vRelRaw === 'margin' || vRelRaw === 'paragraph' || vRelRaw === 'line') {
      verticalRel = vRelRaw;
      if (vRelRaw === 'page' || vRelRaw === 'margin') moveWithText = false;
    }
    const vOffsetNode = findChild(posV, 'posOffset');
    if (vOffsetNode) {
      const vOffsetRaw = Number(getAllText(vOffsetNode).trim() || 0);
      offsetYPx = emuToPx(vOffsetRaw);
    }
  }

  return buildDefaultImageModel({
    id: `imp-img-${idx + 1}`,
    src: media.dataUrl,
    originalFileName: media.fileName,
    mimeType: media.mimeType,
    naturalWidthPx: widthPx,
    naturalHeightPx: heightPx,
    widthPx,
    heightPx,
    lockAspectRatio: true,
    crop,
    rotationDeg,
    alignment,
    wrapMode,
    anchorType: anchorNode ? 'anchor' : 'inline',
    horizontalRel,
    verticalRel,
    offsetXPx,
    offsetYPx,
    distTopPx,
    distBottomPx,
    distLeftPx,
    distRightPx,
    zIndex,
    moveWithText,
    allowOverlap,
    altText,
  });
}

function buildBorderSideCss(b: XmlNode | undefined, theme?: DocxThemePalette): { css?: string; spacePt?: number } {
  if (!b) return {};
  const val = b.attrs['val'];
  if (!val || val === 'none' || val === 'nil') return {};
  const szEighths = Number(b.attrs['sz'] || 4);
  const px = Math.max(1, Math.round((szEighths / 8) * 1.333 * 10) / 10);
  const color = resolveColorNode(b, theme, 'color', 'themeColor') || '#64748b';
  const style = val === 'dotted' ? 'dotted' : val === 'dashed' ? 'dashed' : val === 'double' ? 'double' : 'solid';
  const spacePt = b.attrs['space'] ? Math.max(0, Number(b.attrs['space'])) : undefined;
  return { css: `${px}px ${style} ${color}`, spacePt };
}

function buildParagraphBorderCss(
  pPr: XmlNode | undefined,
  theme?: DocxThemePalette
): {
  borderBottom?: string;
  borderTop?: string;
  borderLeft?: string;
  borderRight?: string;
  paddingLeftPt?: number;
  paddingRightPt?: number;
  paddingTopPt?: number;
  paddingBottomPt?: number;
} {
  const pBdr = findChild(pPr, 'pBdr');
  if (!pBdr) return {};
  const bottom = buildBorderSideCss(findChild(pBdr, 'bottom'), theme);
  const top = buildBorderSideCss(findChild(pBdr, 'top'), theme);
  const left = buildBorderSideCss(findChild(pBdr, 'left'), theme);
  const right = buildBorderSideCss(findChild(pBdr, 'right'), theme);
  return {
    borderBottom: bottom.css,
    borderTop: top.css,
    borderLeft: left.css,
    borderRight: right.css,
    paddingBottomPt: bottom.spacePt,
    paddingTopPt: top.spacePt,
    paddingLeftPt: left.spacePt,
    paddingRightPt: right.spacePt,
  };
}

async function extractHeaderFooterMeta(
  xmlStr: string,
  defaultAlignment: 'left' | 'center' | 'right',
  zip: JSZip,
  relsPath: string,
  styleMap?: Map<string, ParsedStyleNodeMeta>,
  docDefaultMeta?: ParsedStyleNodeMeta,
  theme?: DocxThemePalette,
  usedFontsSet?: Set<string>
): Promise<ParsedHeaderFooterMeta> {
  const root = parseXmlTree(xmlStr);
  const lines: string[] = [];
  const htmlBlocks: string[] = [];
  let detectedAlign: 'left' | 'center' | 'right' = defaultAlignment;
  let detectedFont: string | undefined;
  let detectedSizePt: number | undefined;
  let detectedColor: string | undefined;
  let hasBorderBottom = false;
  let hasBorderTop = false;

  const hfImages = new Map<string, string>();
  const relsFile = zip.file(relsPath);
  if (relsFile) {
    const MIME_BY_EXT: Record<string, string> = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      webp: 'image/webp',
      svg: 'image/svg+xml',
    };
    const relsTree = parseXmlTree(await relsFile.async('string'));
    for (const rel of findDescendants(relsTree, 'Relationship')) {
      const id = rel.attrs['Id'];
      const target = rel.attrs['Target'];
      if (!id || !target) continue;
      const cleanTarget = target.startsWith('word/') ? target : `word/${target.replace(/^\/?/, '')}`;
      const ext = target.split('.').pop()?.toLowerCase() || '';
      const mime = MIME_BY_EXT[ext];
      if (mime) {
        const f = zip.file(cleanTarget);
        if (f) {
          hfImages.set(id, `data:${mime};base64,${await f.async('base64')}`);
        }
      }
    }
  }

  const resolveFieldToken = (instrUpper: string): string | null => {
    if (/\bNUMPAGES\b/.test(instrUpper)) return '{NUMPAGES}';
    if (/\bSECTIONPAGES\b/.test(instrUpper)) return '{SECTIONPAGES}';
    if (/\bPAGE\b/.test(instrUpper)) return '{PAGE}';
    if (/\bDATE\b/.test(instrUpper)) return '{DATE}';
    if (/\bTITLE\b/.test(instrUpper)) return '{BOOK}';
    return null;
  };

  const renderHfParagraph = (p: XmlNode, fallbackAlign: 'left' | 'center' | 'right'): { text: string; html: string } => {
    const pPr = findChild(p, 'pPr');
    const styleId = findChild(pPr, 'pStyle')?.attrs['val'];
    const pStyleMeta = (styleId ? styleMap?.get(styleId) : undefined) ?? docDefaultMeta;
    const pRPr = findChild(pPr, 'rPr');
    const pRunFont = resolveRFontsNode(findChild(pRPr, 'rFonts'), theme);
    const pRunSzRaw = findChild(pRPr, 'sz')?.attrs['val'] || findChild(pRPr, 'szCs')?.attrs['val'];
    const pRunSizePt = pRunSzRaw ? Math.round((Number(pRunSzRaw) / 2) * 10) / 10 : undefined;
    const pRunColor = resolveColorNode(findChild(pRPr, 'color'), theme);
    const jcVal = findChild(pPr, 'jc')?.attrs['val'] || pStyleMeta?.alignment;
    const pAlign: 'left' | 'center' | 'right' =
      jcVal === 'left' || jcVal === 'center' || jcVal === 'right' ? jcVal : fallbackAlign;
    if (jcVal === 'left' || jcVal === 'center' || jcVal === 'right') {
      detectedAlign = jcVal;
    }

    const bdrs = buildParagraphBorderCss(pPr, theme);
    if (bdrs.borderBottom) hasBorderBottom = true;
    if (bdrs.borderTop) hasBorderTop = true;
    const pShd = resolveColorNode(findChild(pPr, 'shd'), theme, 'fill', 'themeFill');

    let lineText = '';
    let lineHtml = '';

    // Proper OOXML complex field state machine (prevents duplicating {PAGE} + cached Word number -> "111"/"21")
    const fieldStack: Array<{ phase: 'instr' | 'result'; instr: string; token: string | null; emitted: boolean }> = [];

    const formatStyledSpan = (innerHtml: string, rPr: XmlNode | undefined, rStyleId?: string): string => {
      const cStyle = rStyleId ? styleMap?.get(rStyleId) : undefined;
      const runFont =
        resolveRFontsNode(findChild(rPr, 'rFonts'), theme) ??
        cStyle?.fontFamily ??
        pRunFont ??
        pStyleMeta?.fontFamily ??
        docDefaultMeta?.fontFamily ??
        theme?.minorFont;
      const szRaw = findChild(rPr, 'sz')?.attrs['val'] || findChild(rPr, 'szCs')?.attrs['val'];
      const runSizePt = szRaw
        ? Math.round((Number(szRaw) / 2) * 10) / 10
        : (cStyle?.fontSizePt ?? pRunSizePt ?? pStyleMeta?.fontSizePt ?? docDefaultMeta?.fontSizePt);
      const runColor =
        resolveColorNode(findChild(rPr, 'color'), theme) ??
        cStyle?.color ??
        pRunColor ??
        pStyleMeta?.color ??
        docDefaultMeta?.color;
      const bold = parseToggleAttr(rPr, 'b') ?? cStyle?.bold ?? parseToggleAttr(pRPr, 'b') ?? pStyleMeta?.bold ?? false;
      const italic = parseToggleAttr(rPr, 'i') ?? cStyle?.italic ?? parseToggleAttr(pRPr, 'i') ?? pStyleMeta?.italic ?? false;
      const underline = parseUnderlineAttr(rPr) ?? cStyle?.underline ?? parseUnderlineAttr(pRPr) ?? pStyleMeta?.underline ?? false;

      if (runFont) {
        usedFontsSet?.add(runFont);
        if (!detectedFont) detectedFont = runFont;
      }
      if (!detectedSizePt && runSizePt) detectedSizePt = runSizePt;
      if (!detectedColor && runColor) detectedColor = runColor;

      const styles: string[] = [];
      if (runFont) styles.push(`font-family:${formatCssFontFamily(runFont)}`);
      if (runSizePt) styles.push(`font-size:${runSizePt}pt`);
      if (runColor) styles.push(`color:${runColor}`);
      if (bold) styles.push('font-weight:700');
      if (italic) styles.push('font-style:italic');
      if (underline) styles.push('text-decoration:underline');
      return styles.length > 0 ? `<span style="${styles.join(';')}">${innerHtml}</span>` : innerHtml;
    };

    const walkInline = (node: XmlNode) => {
      if (node.localName === 'pPr' || node.localName === 'del' || node.localName === 'moveFrom') return;

      if (node.localName === 'AlternateContent') {
        const chosen = findChild(node, 'Choice') || findChild(node, 'Fallback');
        if (chosen) for (const sub of chosen.children) walkInline(sub);
        return;
      }

      if (node.localName === 'sdt') {
        const sdtContent = findChild(node, 'sdtContent');
        if (sdtContent) for (const sub of sdtContent.children) walkInline(sub);
        return;
      }

      if (node.localName === 'r') {
        const rPr = findChild(node, 'rPr');
        const rStyleId = findChild(rPr, 'rStyle')?.attrs['val'];

        let runInnerText = '';
        let runInnerHtml = '';
        for (const ch of node.children) {
          if (ch.localName === 'fldChar') {
            const ft = ch.attrs['fldCharType'];
            if (ft === 'begin') {
              fieldStack.push({ phase: 'instr', instr: '', token: null, emitted: false });
            } else if (ft === 'separate') {
              const top = fieldStack[fieldStack.length - 1];
              if (top) {
                top.phase = 'result';
                top.token = resolveFieldToken(top.instr.toUpperCase());
              }
            } else if (ft === 'end') {
              const top = fieldStack.pop();
              if (top && top.token && !top.emitted) {
                runInnerText += top.token;
                runInnerHtml += escapeHtml(top.token);
              }
            }
            continue;
          }

          const activeField = fieldStack[fieldStack.length - 1];
          if (ch.localName === 'instrText') {
            if (activeField) {
              activeField.instr += getAllText(ch);
            } else {
              const tok = resolveFieldToken(getAllText(ch).toUpperCase());
              if (tok) {
                runInnerText += tok;
                runInnerHtml += escapeHtml(tok);
              }
            }
            continue;
          }

          if (ch.localName === 't') {
            if (activeField) {
              if (activeField.phase === 'instr') {
                continue;
              }
              if (activeField.phase === 'result' && activeField.token) {
                if (!activeField.emitted) {
                  activeField.emitted = true;
                  runInnerText += activeField.token;
                  runInnerHtml += escapeHtml(activeField.token);
                }
                // Skip cached digits/text from Word so {PAGE} is never duplicated!
                continue;
              }
            }
            runInnerText += ch.text;
            runInnerHtml += escapeHtml(ch.text);
          } else if (ch.localName === 'tab') {
            runInnerText += ' ';
            runInnerHtml += '<span style="display:inline-block;width:1.6em"></span>';
          } else if (ch.localName === 'drawing' || ch.localName === 'pict') {
            const extent = findDescendants(ch, 'extent')[0] || findDescendants(ch, 'ext')[0];
            const wPx = extent?.attrs['cx'] ? emuToPx(Number(extent.attrs['cx'])) : undefined;
            const hPx = extent?.attrs['cy'] ? emuToPx(Number(extent.attrs['cy'])) : undefined;
            for (const blip of findDescendants(ch, 'blip')) {
              const embedId = blip.attrs['embed'] || blip.attrs['r:embed'];
              const dataUrl = embedId ? hfImages.get(embedId) : undefined;
              if (dataUrl) {
                const dimCss =
                  wPx && hPx
                    ? `width:${wPx}px;height:${hPx}px;`
                    : wPx
                      ? `width:${wPx}px;height:auto;`
                      : 'height:auto;max-width:100%;';
                runInnerHtml += `<img src="${dataUrl}" alt="" style="display:inline-block;${dimCss}vertical-align:middle;" />`;
              }
            }
          }
        }
        lineText += runInnerText;
        if (runInnerHtml) {
          lineHtml += formatStyledSpan(runInnerHtml, rPr, rStyleId);
        }
        return;
      }

      if (node.localName === 'fldSimple') {
        const instr = (node.attrs['instr'] || '').toUpperCase();
        const tok = resolveFieldToken(instr);
        const firstRun = findDescendants(node, 'r')[0];
        const rPr = firstRun ? findChild(firstRun, 'rPr') : undefined;
        const rStyleId = findChild(rPr, 'rStyle')?.attrs['val'];
        const val = tok ?? getAllText(node);
        lineText += val;
        lineHtml += formatStyledSpan(escapeHtml(val), rPr, rStyleId);
        return;
      }

      for (const ch of node.children) walkInline(ch);
    };

    for (const ch of p.children) walkInline(ch);

    if (!lineText.trim() && !lineHtml.includes('<img')) {
      return { text: '', html: '' };
    }

    const pStyles: string[] = [`text-align:${pAlign}`, 'margin:0', 'line-height:1.25'];
    if (bdrs.borderBottom) pStyles.push(`border-bottom:${bdrs.borderBottom}`, `padding-bottom:${bdrs.paddingBottomPt ?? 2}pt`);
    if (bdrs.borderTop) pStyles.push(`border-top:${bdrs.borderTop}`, `padding-top:${bdrs.paddingTopPt ?? 2}pt`);
    if (bdrs.borderLeft) pStyles.push(`border-left:${bdrs.borderLeft}`, `padding-left:${Math.max(4, bdrs.paddingLeftPt ?? 6)}pt`);
    if (bdrs.borderRight) pStyles.push(`border-right:${bdrs.borderRight}`, `padding-right:${Math.max(4, bdrs.paddingRightPt ?? 6)}pt`);
    if (pShd) pStyles.push(`background-color:${pShd}`, 'padding:2px 6px');

    const spacing = findChild(pPr, 'spacing');
    if (spacing?.attrs['before']) pStyles.push(`margin-top:${Math.round((Number(spacing.attrs['before']) / 20) * 10) / 10}pt`);
    if (spacing?.attrs['after']) pStyles.push(`margin-bottom:${Math.round((Number(spacing.attrs['after']) / 20) * 10) / 10}pt`);

    return {
      text: lineText.trim(),
      html: `<div style="${pStyles.join(';')}">${lineHtml || escapeHtml(lineText.trim())}</div>`,
    };
  };

  const renderHfTable = (tbl: XmlNode): { text: string; html: string } => {
    const tblPr = findChild(tbl, 'tblPr');
    const tblBdr = findChild(tblPr, 'tblBorders');
    const tblInsideV = buildBorderSideCss(findChild(tblBdr, 'insideV'), theme).css;
    const tblInsideH = buildBorderSideCss(findChild(tblBdr, 'insideH'), theme).css;
    const tblTop = buildBorderSideCss(findChild(tblBdr, 'top'), theme).css;
    const tblBottom = buildBorderSideCss(findChild(tblBdr, 'bottom'), theme).css;
    const tblLeft = buildBorderSideCss(findChild(tblBdr, 'left'), theme).css;
    const tblRight = buildBorderSideCss(findChild(tblBdr, 'right'), theme).css;
    const tblJc = findChild(tblPr, 'jc')?.attrs['val'];

    const rows = findChildren(tbl, 'tr');
    const rowTexts: string[] = [];
    const rowHtmls: string[] = [];

    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const cells = findChildren(rows[rIdx], 'tc');
      const cellTexts: string[] = [];
      const cellHtmls: string[] = [];
      for (let cIdx = 0; cIdx < cells.length; cIdx++) {
        const tc = cells[cIdx];
        const tcPr = findChild(tc, 'tcPr');
        const tcBdr = findChild(tcPr, 'tcBorders');
        const tcShd = resolveColorNode(findChild(tcPr, 'shd'), theme, 'fill', 'themeFill');
        const tcW = findChild(tcPr, 'tcW');
        const vAlign = findChild(tcPr, 'vAlign')?.attrs['val'];

        const cStyles: string[] = ['padding:1px 6px', 'border:none'];
        if (tcW?.attrs['type'] === 'dxa' && tcW.attrs['w']) {
          const wPx = Math.round((Number(tcW.attrs['w']) / 20) * 1.333);
          if (wPx > 0) cStyles.push(`width:${wPx}px`);
        }
        if (tcShd) cStyles.push(`background-color:${tcShd}`);
        if (vAlign === 'center') cStyles.push('vertical-align:middle');
        else if (vAlign === 'bottom') cStyles.push('vertical-align:bottom');
        else cStyles.push('vertical-align:top');

        const bTop = buildBorderSideCss(findChild(tcBdr, 'top'), theme).css || (rIdx === 0 ? tblTop : tblInsideH);
        const bBottom = buildBorderSideCss(findChild(tcBdr, 'bottom'), theme).css || (rIdx === rows.length - 1 ? tblBottom : tblInsideH);
        const bLeft = buildBorderSideCss(findChild(tcBdr, 'left'), theme).css || (cIdx === 0 ? tblLeft : tblInsideV);
        const bRight = buildBorderSideCss(findChild(tcBdr, 'right'), theme).css || (cIdx === cells.length - 1 ? tblRight : tblInsideV);
        if (bTop) cStyles.push(`border-top:${bTop}`);
        if (bBottom) cStyles.push(`border-bottom:${bBottom}`);
        if (bLeft) cStyles.push(`border-left:${bLeft}`);
        if (bRight) cStyles.push(`border-right:${bRight}`);

        const cellParas: string[] = [];
        const cellPTexts: string[] = [];
        const walkCell = (nodes: XmlNode[]) => {
          for (const n of nodes) {
            if (n.localName === 'p') {
              const pr = renderHfParagraph(n, cIdx === cells.length - 1 && cells.length > 1 ? 'right' : 'left');
              if (pr.text) cellPTexts.push(pr.text);
              if (pr.html) cellParas.push(pr.html);
            } else if (n.localName === 'sdt') {
              const sc = findChild(n, 'sdtContent');
              if (sc) walkCell(sc.children);
            }
          }
        };
        walkCell(tc.children);
        if (cellPTexts.length > 0) cellTexts.push(cellPTexts.join(' '));
        cellHtmls.push(`<td style="${cStyles.join(';')}">${cellParas.join('')}</td>`);
      }
      if (cellTexts.length > 0) rowTexts.push(cellTexts.join(' | '));
      rowHtmls.push(`<tr>${cellHtmls.join('')}</tr>`);
    }

    const tableMargin = tblJc === 'right' ? 'margin-left:auto;margin-right:0;' : tblJc === 'center' ? 'margin:0 auto;' : 'margin:0;';
    const hasExplicitW = findChild(tblPr, 'tblW')?.attrs['type'] === 'pct' && findChild(tblPr, 'tblW')?.attrs['w'] === '5000';
    const widthCss = hasExplicitW ? 'width:100%;' : tblJc === 'right' || tblJc === 'center' ? 'width:auto;' : 'width:100%;';
    return {
      text: rowTexts.join(' · '),
      html: `<table style="${widthCss}${tableMargin}border-collapse:collapse;border:none;"><tbody>${rowHtmls.join('')}</tbody></table>`,
    };
  };

  const walkTopLevel = (nodes: XmlNode[]) => {
    for (const n of nodes) {
      if (n.localName === 'p') {
        const res = renderHfParagraph(n, defaultAlignment);
        if (res.text) lines.push(res.text);
        if (res.html) htmlBlocks.push(res.html);
      } else if (n.localName === 'tbl') {
        const res = renderHfTable(n);
        if (res.text) lines.push(res.text);
        if (res.html) htmlBlocks.push(res.html);
      } else if (n.localName === 'sdt') {
        const sc = findChild(n, 'sdtContent');
        if (sc) walkTopLevel(sc.children);
      } else if (n.localName === 'AlternateContent') {
        const chosen = findChild(n, 'Choice') || findChild(n, 'Fallback');
        if (chosen) walkTopLevel(chosen.children);
      }
    }
  };

  const hdrOrFtr = findChild(root, 'hdr') || findChild(root, 'ftr') || root;
  walkTopLevel(hdrOrFtr.children);

  return {
    text: lines.join(' · '),
    html: htmlBlocks.join(''),
    hasBorderBottom,
    hasBorderTop,
    alignment: detectedAlign,
    fontFamily: detectedFont,
    fontSizePt: detectedSizePt,
    color: detectedColor,
  };
}

function parseSectPrNode(
  sectPr: XmlNode | undefined,
  index: number,
  relsMap: Map<string, string>,
  headerMetas: Map<string, ParsedHeaderFooterMeta>,
  footerMetas: Map<string, ParsedHeaderFooterMeta>,
  evenAndOddHeadersGlobal: boolean
): DocumentSectionConfig {
  const pgSz = findChild(sectPr, 'pgSz');
  const widthTwips = Number(pgSz?.attrs['w'] || 8391);
  const heightTwips = Number(pgSz?.attrs['h'] || 11906);
  const rawOrient = pgSz?.attrs['orient'];
  const widthMm = twipsToMm(widthTwips);
  const heightMm = twipsToMm(heightTwips);
  const orientation: 'portrait' | 'landscape' =
    rawOrient === 'landscape' || widthMm > heightMm ? 'landscape' : 'portrait';
  const pageSize = inferPageSizePreset(widthMm, heightMm);

  const pgMar = findChild(sectPr, 'pgMar');
  const topMm = pgMar?.attrs['top'] ? twipsToMm(Number(pgMar.attrs['top'])) : 20;
  const bottomMm = pgMar?.attrs['bottom'] ? twipsToMm(Number(pgMar.attrs['bottom'])) : 20;
  const leftMm = pgMar?.attrs['left'] ? twipsToMm(Number(pgMar.attrs['left'])) : 20;
  const rightMm = pgMar?.attrs['right'] ? twipsToMm(Number(pgMar.attrs['right'])) : 20;
  const gutterMm = pgMar?.attrs['gutter'] ? twipsToMm(Number(pgMar.attrs['gutter'])) : 0;
  const headerDistanceMm = pgMar?.attrs['header'] ? twipsToMm(Number(pgMar.attrs['header'])) : 12;
  const footerDistanceMm = pgMar?.attrs['footer'] ? twipsToMm(Number(pgMar.attrs['footer'])) : 12;

  const titlePg = Boolean(findChild(sectPr, 'titlePg'));
  const pgNumType = findChild(sectPr, 'pgNumType');
  const pageNumberStart = pgNumType?.attrs['start'] ? Number(pgNumType.attrs['start']) : index === 0 ? 1 : null;
  const fmtRaw = pgNumType?.attrs['fmt'];
  const pageNumberFormat: DocumentSectionConfig['pageNumberFormat'] =
    fmtRaw === 'upperRoman' ? 'upperRoman' : fmtRaw === 'lowerRoman' ? 'lowerRoman' : 'decimal';

  const colsNode = findChild(sectPr, 'cols');
  const columns = Math.max(1, Number(colsNode?.attrs['num'] || 1));

  let headerDefault = '';
  let headerFirst = '';
  let headerEven = '';
  let headerDefaultHtml = '';
  let headerFirstHtml = '';
  let headerEvenHtml = '';
  let headerMetaDefault: ParsedHeaderFooterMeta | undefined;
  for (const hRef of findChildren(sectPr, 'headerReference')) {
    const rId = hRef.attrs['id'] || hRef.attrs['r:id'];
    const target = rId ? relsMap.get(rId) : undefined;
    const meta = target ? headerMetas.get(target) : undefined;
    const text = meta?.text ?? '';
    const html = meta?.html ?? '';
    const hType = hRef.attrs['type'] || 'default';
    if (hType === 'first') {
      headerFirst = text;
      headerFirstHtml = html;
    } else if (hType === 'even') {
      headerEven = text;
      headerEvenHtml = html;
    } else {
      headerDefault = text;
      headerDefaultHtml = html;
      headerMetaDefault = meta;
    }
  }

  let footerDefault = '';
  let footerFirst = '';
  let footerEven = '';
  let footerDefaultHtml = '';
  let footerFirstHtml = '';
  let footerEvenHtml = '';
  let footerMetaDefault: ParsedHeaderFooterMeta | undefined;
  for (const fRef of findChildren(sectPr, 'footerReference')) {
    const rId = fRef.attrs['id'] || fRef.attrs['r:id'];
    const target = rId ? relsMap.get(rId) : undefined;
    const meta = target ? footerMetas.get(target) : undefined;
    const text = meta?.text ?? '';
    const html = meta?.html ?? '';
    const fType = fRef.attrs['type'] || 'default';
    if (fType === 'first') {
      footerFirst = text;
      footerFirstHtml = html;
    } else if (fType === 'even') {
      footerEven = text;
      footerEvenHtml = html;
    } else {
      footerDefault = text;
      footerDefaultHtml = html;
      footerMetaDefault = meta;
    }
  }

  const hasPageField = /\{PAGE\}/i.test(`${footerDefault}${footerFirst}${footerEven}${headerDefault}`);

  return {
    id: `sec-imp-${index + 1}`,
    name: index === 0 ? 'Seção 1 (Importada)' : `Seção ${index + 1}`,
    pageSize,
    widthMm,
    heightMm,
    orientation,
    margins: {
      topMm,
      bottomMm,
      leftMm,
      rightMm,
      gutterMm,
      headerDistanceMm,
      footerDistanceMm,
      mirrorMargins: evenAndOddHeadersGlobal,
    },
    differentFirstPage: titlePg,
    differentOddEven: evenAndOddHeadersGlobal || Boolean(headerEven || footerEven),
    pageNumberStart,
    pageNumberFormat,
    showPageNumbers: hasPageField || Boolean(pgNumType),
    header: {
      defaultText: headerDefault,
      firstPageText: headerFirst,
      evenPageText: headerEven,
      defaultHtml: headerDefaultHtml || undefined,
      firstPageHtml: headerFirstHtml || undefined,
      evenPageHtml: headerEvenHtml || undefined,
      hasBorderBottom: headerMetaDefault?.hasBorderBottom,
      alignment: headerMetaDefault?.alignment ?? 'left',
      fontFamily: headerMetaDefault?.fontFamily,
      fontSizePt: headerMetaDefault?.fontSizePt,
      color: headerMetaDefault?.color,
    },
    footer: {
      defaultText: footerDefault,
      firstPageText: footerFirst,
      evenPageText: footerEven,
      defaultHtml: footerDefaultHtml || undefined,
      firstPageHtml: footerFirstHtml || undefined,
      evenPageHtml: footerEvenHtml || undefined,
      hasBorderTop: footerMetaDefault?.hasBorderTop,
      alignment: footerMetaDefault?.alignment ?? 'left',
      fontFamily: footerMetaDefault?.fontFamily,
      fontSizePt: footerMetaDefault?.fontSizePt,
      color: footerMetaDefault?.color,
    },
    columns,
  };
}

function extractStyleFromRPrAndPPr(
  id: string,
  name: string,
  rPr: XmlNode | undefined,
  pPr: XmlNode | undefined,
  basedOn?: string,
  styleType?: string,
  theme?: DocxThemePalette
): ParsedStyleNodeMeta {
  const rFonts = findChild(rPr, 'rFonts');
  const sz = findChild(rPr, 'sz') || findChild(rPr, 'szCs');
  const colorNode = findChild(rPr, 'color');
  const charSpacing = findChild(rPr, 'spacing')?.attrs['val'];
  const jc = findChild(pPr, 'jc');
  const spacing = findChild(pPr, 'spacing');
  const ind = findChild(pPr, 'ind');
  const outlineLvlRaw = findChild(pPr, 'outlineLvl')?.attrs['val'];
  const outlineLevel =
    outlineLvlRaw !== undefined && !Number.isNaN(Number(outlineLvlRaw)) && Number(outlineLvlRaw) < 9
      ? Number(outlineLvlRaw)
      : undefined;

  const lh = computeLineHeightCss(spacing?.attrs['line'], spacing?.attrs['lineRule']);

  return {
    id,
    name,
    styleType,
    basedOn,
    outlineLevel,
    fontFamily: resolveRFontsNode(rFonts, theme),
    fontSizePt: sz?.attrs['val'] ? Math.round((Number(sz.attrs['val']) / 2) * 10) / 10 : undefined,
    color: resolveColorNode(colorNode, theme),
    letterSpacingPt:
      charSpacing !== undefined && !Number.isNaN(Number(charSpacing))
        ? Math.round((Number(charSpacing) / 20) * 100) / 100
        : undefined,
    bold: parseToggleAttr(rPr, 'b'),
    italic: parseToggleAttr(rPr, 'i'),
    underline: parseUnderlineAttr(rPr),
    strike: parseToggleAttr(rPr, 'strike'),
    alignment:
      jc?.attrs['val'] === 'both'
        ? 'justify'
        : (jc?.attrs['val'] as DocumentStyleMeta['alignment']),
    lineHeight: lh.numeric,
    lineHeightCss: lh.css,
    lineRule: lh.rule,
    lineRawTwips: spacing?.attrs['line'] ? Number(spacing.attrs['line']) : undefined,
    spaceBeforePt:
      spacing?.attrs['before'] !== undefined
        ? Math.round((Number(spacing.attrs['before']) / 20) * 10) / 10
        : spacing?.attrs['beforeLines'] !== undefined
          ? Math.round((Number(spacing.attrs['beforeLines']) / 100) * 12 * 10) / 10
          : undefined,
    spaceAfterPt:
      spacing?.attrs['after'] !== undefined
        ? Math.round((Number(spacing.attrs['after']) / 20) * 10) / 10
        : spacing?.attrs['afterLines'] !== undefined
          ? Math.round((Number(spacing.attrs['afterLines']) / 100) * 12 * 10) / 10
          : undefined,
    beforeLines: spacing?.attrs['beforeLines'] !== undefined ? Number(spacing.attrs['beforeLines']) / 100 : undefined,
    afterLines: spacing?.attrs['afterLines'] !== undefined ? Number(spacing.attrs['afterLines']) / 100 : undefined,
    beforeAutoSpacing: spacing?.attrs['beforeAutospacing'] === '1' || spacing?.attrs['beforeAutospacing'] === 'true',
    afterAutoSpacing: spacing?.attrs['afterAutospacing'] === '1' || spacing?.attrs['afterAutospacing'] === 'true',
    firstLineIndentMm:
      ind?.attrs['firstLine'] !== undefined ? twipsToMm(Number(ind.attrs['firstLine'])) : undefined,
    hangingIndentMm:
      ind?.attrs['hanging'] !== undefined ? twipsToMm(Number(ind.attrs['hanging'])) : undefined,
    leftIndentMm:
      ind?.attrs['left'] !== undefined
        ? twipsToMm(Number(ind.attrs['left']))
        : ind?.attrs['start'] !== undefined
          ? twipsToMm(Number(ind.attrs['start']))
          : undefined,
    rightIndentMm:
      ind?.attrs['right'] !== undefined
        ? twipsToMm(Number(ind.attrs['right']))
        : ind?.attrs['end'] !== undefined
          ? twipsToMm(Number(ind.attrs['end']))
          : undefined,
    keepNext: findChild(pPr, 'keepNext') ? true : undefined,
    keepLines: findChild(pPr, 'keepLines') ? true : undefined,
  };
}

export async function parseDocxPackage(
  input: ArrayBuffer | Uint8Array,
  fileName: string
): Promise<ParsedDocxResult> {
  const zip = await JSZip.loadAsync(input);
  const baseTitle = fileName.replace(/\.[^.]+$/, '') || 'Documento Importado';

  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new Error('Arquivo DOCX inválido: word/document.xml não encontrado.');
  }

  const docXmlStr = await docXmlFile.async('string');
  const docRoot = parseXmlTree(docXmlStr);

  // Page Background (<w:background w:color="..."/>)
  const docNode = docRoot.localName === 'document' ? docRoot : findChild(docRoot, 'document') || docRoot;
  const bgNode = findChild(docNode, 'background');
  const pageBgColor = sanitizeColor(bgNode?.attrs['color']);

  // Relationships
  const relsMap = new Map<string, string>();
  const relsFile = zip.file('word/_rels/document.xml.rels');
  if (relsFile) {
    const relsTree = parseXmlTree(await relsFile.async('string'));
    for (const rel of findDescendants(relsTree, 'Relationship')) {
      const id = rel.attrs['Id'];
      const target = rel.attrs['Target'];
      if (id && target) {
        relsMap.set(id, target.replace(/^\/?word\//, ''));
      }
    }
  }

  // Settings (mirrorMargins / evenAndOddHeaders)
  let mirrorMargins = false;
  let evenAndOddHeaders = false;
  const settingsFile = zip.file('word/settings.xml');
  if (settingsFile) {
    const settingsTree = parseXmlTree(await settingsFile.async('string'));
    mirrorMargins = findDescendants(settingsTree, 'mirrorMargins').length > 0;
    evenAndOddHeaders = findDescendants(settingsTree, 'evenAndOddHeaders').length > 0;
  }

  // Theme (word/theme/theme1.xml) for exact theme colors & major/minor theme fonts
  let themePalette: DocxThemePalette = { colors: {} };
  const themeFile = zip.file('word/theme/theme1.xml');
  if (themeFile) {
    themePalette = parseThemeXml(await themeFile.async('string'));
  }

  // Styles (word/styles.xml) including docDefaults, paragraph + character styles, and basedOn inheritance
  const rawStyleNodes = new Map<string, ParsedStyleNodeMeta>();
  let docDefaultMeta: ParsedStyleNodeMeta = { id: '__docDefaults__', name: 'Document Defaults' };
  let normalStyleId = 'Normal';
  const stylesFile = zip.file('word/styles.xml');
  if (stylesFile) {
    const stylesTree = parseXmlTree(await stylesFile.async('string'));
    const docDefaults = findChild(stylesTree, 'docDefaults');
    if (docDefaults) {
      const rPrDefault = findChild(findChild(docDefaults, 'rPrDefault'), 'rPr');
      const pPrDefault = findChild(findChild(docDefaults, 'pPrDefault'), 'pPr');
      docDefaultMeta = extractStyleFromRPrAndPPr(
        '__docDefaults__',
        'Document Defaults',
        rPrDefault,
        pPrDefault,
        undefined,
        undefined,
        themePalette
      );
    }

    for (const st of findChildren(stylesTree, 'style')) {
      const id = st.attrs['styleId'];
      if (!id) continue;
      const stType = st.attrs['type'];
      const isDefault = st.attrs['default'] === '1' || st.attrs['default'] === 'true';
      if (isDefault && stType === 'paragraph') normalStyleId = id;
      const nameNode = findChild(st, 'name');
      const basedOn = findChild(st, 'basedOn')?.attrs['val'];
      const rPr = findChild(st, 'rPr');
      const pPr = findChild(st, 'pPr');
      rawStyleNodes.set(
        id,
        extractStyleFromRPrAndPPr(id, nameNode?.attrs['val'] || id, rPr, pPr, basedOn, stType, themePalette)
      );
    }
  }

  const detectDirectHeadingLevel = (id: string, name: string): TocLevel | undefined => {
    const idL = (id || '').trim().toLowerCase();
    const nameL = (name || '').trim().toLowerCase();
    const mId = idL.match(/^(?:heading|t[ií]tulo|titulo)\s*([1-6])$/);
    if (mId) return clampTocLevel(Number(mId[1]));
    if (/^[1-6]$/.test(idL)) return clampTocLevel(Number(idL));
    const mName = nameL.match(/^(?:heading|t[ií]tulo|titulo)\s*([1-6])$/);
    if (mName) return clampTocLevel(Number(mName[1]));
    if (
      idL === 'title' ||
      nameL === 'title' ||
      nameL === 'título' ||
      nameL === 'book title' ||
      nameL === 'título do livro'
    ) {
      return 1;
    }
    return undefined;
  };

  const detectDirectTocLevel = (id: string, name: string): TocLevel | undefined => {
    const idL = (id || '').trim().toLowerCase();
    const nameL = (name || '').trim().toLowerCase();
    const m =
      idL.match(/^(?:toc|sumario|sumário|sumrio|indice|índice|ndice)\s*([1-6])$/) ||
      nameL.match(/^(?:toc|sumario|sumário|sumrio|indice|índice|ndice)\s*([1-6])$/);
    return m ? clampTocLevel(Number(m[1])) : undefined;
  };

  // Pre-scan explicit visible-text run fonts in word/document.xml (excluding field code/instruction runs
  // and empty runs) so boilerplate docDefaults or TOC/field runs in Times New Roman never override a document
  // whose body text actually uses another font (e.g. Comfortaa, Georgia, Source Serif 4).
  const body = findChild(docNode, 'body');
  const explicitRunFontCounts = new Map<string, { display: string; count: number }>();
  let totalExplicitRunFonts = 0;
  if (body) {
    for (const r of findDescendants(body, 'r')) {
      if (findChild(r, 'instrText') || findChild(r, 'fldChar')) continue;
      const visibleText = findChildren(r, 't')
        .map((tNode) => getAllText(tNode))
        .join('')
        .trim();
      if (!visibleText) continue;

      const rPr = findChild(r, 'rPr');
      const rf = resolveRFontsNode(findChild(rPr, 'rFonts'), themePalette);
      if (rf) {
        const key = rf.toLowerCase();
        const entry = explicitRunFontCounts.get(key);
        if (entry) entry.count++;
        else explicitRunFontCounts.set(key, { display: rf, count: 1 });
        totalExplicitRunFonts++;
      }
    }
  }

  let dominantExplicitBodyFont: string | undefined;
  let dominantExplicitBodyCount = 0;
  if (totalExplicitRunFonts > 0) {
    let best: { display: string; count: number } | undefined;
    for (const entry of explicitRunFontCounts.values()) {
      if (!best || entry.count > best.count) best = entry;
    }
    if (best && best.count >= totalExplicitRunFonts * 0.5) {
      dominantExplicitBodyFont = best.display;
      dominantExplicitBodyCount = best.count;
    }
  }

  const normalRawMeta = rawStyleNodes.get(normalStyleId) ?? rawStyleNodes.get('Normal');
  const docDefaultFontIsBoilerplateTnr =
    !docDefaultMeta.fontFamily || docDefaultMeta.fontFamily.toLowerCase() === 'times new roman';
  const tnrCount = explicitRunFontCounts.get('times new roman')?.count ?? 0;
  const tnrDominatesOrReal =
    tnrCount > 0 && !(dominantExplicitBodyCount >= totalExplicitRunFonts * 0.65 && tnrCount <= totalExplicitRunFonts * 0.15);
  const inferredBaseFont =
    normalRawMeta?.fontFamily ??
    (docDefaultFontIsBoilerplateTnr &&
    !tnrDominatesOrReal &&
    dominantExplicitBodyFont &&
    dominantExplicitBodyFont.toLowerCase() !== 'times new roman'
      ? dominantExplicitBodyFont
      : docDefaultMeta.fontFamily);

  const effectiveBaseDocMeta: ParsedStyleNodeMeta = {
    ...docDefaultMeta,
    fontFamily: inferredBaseFont ?? themePalette.minorFont ?? 'Calibri',
  };

  const resolvedStyleCache = new Map<string, ParsedStyleNodeMeta>();
  const resolveStyleChain = (styleId: string, visited = new Set<string>()): ParsedStyleNodeMeta | undefined => {
    if (resolvedStyleCache.has(styleId)) return resolvedStyleCache.get(styleId);
    const cur = rawStyleNodes.get(styleId);
    if (!cur) return undefined;
    if (visited.has(styleId)) return cur;
    visited.add(styleId);

    // Character and table styles MUST only inherit from their explicit basedOn chain, NEVER from
    // docDefaultMeta — otherwise character styles without rFonts (like Hyperlink, Strong, Emphasis,
    // DefaultParagraphFont) would inherit docDefaults (e.g. Times New Roman) and shadow the
    // paragraph style font (e.g. Georgia) on every run carrying w:rStyle!
    const isNonParagraphStyle = cur.styleType === 'character' || cur.styleType === 'table';
    const isNormalStyle = cur.id === normalStyleId || cur.id === 'Normal';
    const fallbackNormalParent =
      !isNormalStyle && !isNonParagraphStyle
        ? resolveStyleChain(normalStyleId, visited) ?? resolveStyleChain('Normal', visited) ?? effectiveBaseDocMeta
        : effectiveBaseDocMeta;
    const parent = cur.basedOn
      ? resolveStyleChain(cur.basedOn, visited)
      : isNonParagraphStyle
        ? undefined
        : fallbackNormalParent;
    const directHeading = detectDirectHeadingLevel(cur.id, cur.name);
    const directToc = detectDirectTocLevel(cur.id, cur.name);
    const merged: ParsedStyleNodeMeta = {
      id: cur.id,
      name: cur.name,
      styleType: cur.styleType,
      basedOn: cur.basedOn,
      outlineLevel: cur.outlineLevel ?? parent?.outlineLevel,
      inheritedHeadingLevel: directHeading ?? parent?.inheritedHeadingLevel,
      inheritedTocLevel: directToc ?? parent?.inheritedTocLevel,
      fontFamily: cur.fontFamily ?? parent?.fontFamily,
      fontSizePt: cur.fontSizePt ?? parent?.fontSizePt,
      color: cur.color ?? parent?.color,
      letterSpacingPt: cur.letterSpacingPt ?? parent?.letterSpacingPt,
      bold: cur.bold ?? parent?.bold,
      italic: cur.italic ?? parent?.italic,
      underline: cur.underline ?? parent?.underline,
      strike: cur.strike ?? parent?.strike,
      alignment: cur.alignment ?? parent?.alignment,
      lineHeight: cur.lineHeight ?? parent?.lineHeight,
      lineHeightCss: cur.lineHeightCss ?? parent?.lineHeightCss,
      lineRule: cur.lineRule ?? parent?.lineRule,
      spaceBeforePt: cur.spaceBeforePt ?? parent?.spaceBeforePt,
      spaceAfterPt: cur.spaceAfterPt ?? parent?.spaceAfterPt,
      beforeLines: cur.beforeLines ?? parent?.beforeLines,
      afterLines: cur.afterLines ?? parent?.afterLines,
      beforeAutoSpacing: cur.beforeAutoSpacing ?? parent?.beforeAutoSpacing,
      afterAutoSpacing: cur.afterAutoSpacing ?? parent?.afterAutoSpacing,
      firstLineIndentMm: cur.firstLineIndentMm ?? parent?.firstLineIndentMm,
      hangingIndentMm: cur.hangingIndentMm ?? parent?.hangingIndentMm,
      leftIndentMm: cur.leftIndentMm ?? parent?.leftIndentMm,
      rightIndentMm: cur.rightIndentMm ?? parent?.rightIndentMm,
      keepNext: cur.keepNext ?? parent?.keepNext,
      keepLines: cur.keepLines ?? parent?.keepLines,
    };
    resolvedStyleCache.set(styleId, merged);
    return merged;
  };

  // Resolve Normal first so non-Normal styles without basedOn inherit Normal cleanly
  if (rawStyleNodes.has(normalStyleId)) resolveStyleChain(normalStyleId);
  if (rawStyleNodes.has('Normal')) resolveStyleChain('Normal');

  const stylesMeta: DocumentStyleMeta[] = [];
  const styleMap = new Map<string, ParsedStyleNodeMeta>();
  for (const id of rawStyleNodes.keys()) {
    const resolved = resolveStyleChain(id);
    if (resolved) {
      stylesMeta.push(resolved);
      styleMap.set(id, resolved);
    }
  }

  const normalResolved = styleMap.get(normalStyleId) ?? styleMap.get('Normal') ?? effectiveBaseDocMeta;
  const effectiveDocDefaults: DocumentDefaultsMeta = {
    fontFamily: normalResolved.fontFamily ?? effectiveBaseDocMeta.fontFamily ?? themePalette.minorFont ?? 'Calibri',
    fontSizePt: normalResolved.fontSizePt ?? docDefaultMeta.fontSizePt ?? 11,
    color: normalResolved.color ?? docDefaultMeta.color ?? '#111827',
    lineHeight: normalResolved.lineHeight ?? docDefaultMeta.lineHeight ?? 1.15,
    spaceBeforePt: normalResolved.spaceBeforePt ?? docDefaultMeta.spaceBeforePt ?? 0,
    spaceAfterPt: normalResolved.spaceAfterPt ?? docDefaultMeta.spaceAfterPt ?? 0,
    firstLineIndentMm: normalResolved.firstLineIndentMm ?? docDefaultMeta.firstLineIndentMm ?? 0,
    letterSpacingPt: normalResolved.letterSpacingPt ?? docDefaultMeta.letterSpacingPt ?? 0,
  };

  const usedFontsSet = new Set<string>();
  if (effectiveDocDefaults.fontFamily) usedFontsSet.add(effectiveDocDefaults.fontFamily);

  // Headers and Footers XMLs with alignment + styles + theme colors/fonts + tables + rich HTML + embedded images
  const headerMetas = new Map<string, ParsedHeaderFooterMeta>();
  const footerMetas = new Map<string, ParsedHeaderFooterMeta>();
  for (const [pathKey, zipEntry] of Object.entries(zip.files)) {
    if (zipEntry.dir) continue;
    const relPath = pathKey.replace(/^word\//, '');
    if (/^header\d*\.xml$/i.test(relPath)) {
      headerMetas.set(
        relPath,
        await extractHeaderFooterMeta(
          await zipEntry.async('string'),
          'left',
          zip,
          `word/_rels/${relPath}.rels`,
          styleMap,
          normalResolved,
          themePalette,
          usedFontsSet
        )
      );
    } else if (/^footer\d*\.xml$/i.test(relPath)) {
      footerMetas.set(
        relPath,
        await extractHeaderFooterMeta(
          await zipEntry.async('string'),
          'left',
          zip,
          `word/_rels/${relPath}.rels`,
          styleMap,
          normalResolved,
          themePalette,
          usedFontsSet
        )
      );
    }
  }

  // Footnotes & Endnotes
  const footnotesMap = new Map<number, string>();
  const endnotesMap = new Map<number, string>();
  const footnotesList: FootnoteItem[] = [];

  const resolveNoteFontFamily = (noteNode: XmlNode, defaultStyleId: string): string | undefined => {
    const firstP = findDescendants(noteNode, 'p')[0];
    const pPr = findChild(firstP, 'pPr');
    const pStyleId = findChild(pPr, 'pStyle')?.attrs['val'] || defaultStyleId;
    const pStyleMeta = styleMap.get(pStyleId) ?? normalResolved;
    const pRunFont = resolveRFontsNode(findChild(findChild(pPr, 'rPr'), 'rFonts'), themePalette);
    const textRun = findDescendants(noteNode, 'r').find((r) => findDescendants(r, 't').some((t) => t.text.trim().length > 0));
    const rPr = findChild(textRun, 'rPr');
    const rStyleId = findChild(rPr, 'rStyle')?.attrs['val'];
    const charStyle = rStyleId ? styleMap.get(rStyleId) : undefined;
    const resolved =
      resolveRFontsNode(findChild(rPr, 'rFonts'), themePalette) ??
      charStyle?.fontFamily ??
      pRunFont ??
      pStyleMeta?.fontFamily ??
      effectiveDocDefaults.fontFamily;
    if (resolved) usedFontsSet.add(resolved);
    return resolved;
  };

  const fnFile = zip.file('word/footnotes.xml');
  if (fnFile) {
    const fnTree = parseXmlTree(await fnFile.async('string'));
    for (const fn of findChildren(fnTree, 'footnote')) {
      const idNum = Number(fn.attrs['id']);
      if (Number.isNaN(idNum) || idNum <= 0) continue;
      const txt = getAllText(fn).trim();
      if (txt) {
        const noteFont = resolveNoteFontFamily(fn, 'FootnoteText');
        footnotesMap.set(idNum, txt);
        footnotesList.push({ id: `fn-${idNum}`, num: idNum, kind: 'footnote', text: txt, fontFamily: noteFont });
      }
    }
  }

  const enFile = zip.file('word/endnotes.xml');
  if (enFile) {
    const enTree = parseXmlTree(await enFile.async('string'));
    for (const en of findChildren(enTree, 'endnote')) {
      const idNum = Number(en.attrs['id']);
      if (Number.isNaN(idNum) || idNum <= 0) continue;
      const txt = getAllText(en).trim();
      if (txt) {
        const noteFont = resolveNoteFontFamily(en, 'EndnoteText');
        endnotesMap.set(idNum, txt);
        footnotesList.push({ id: `en-${idNum}`, num: idNum, kind: 'endnote', text: txt, fontFamily: noteFont });
      }
    }
  }

  // Numbering definitions for ordered vs bullet lists
  const numFmtMap = new Map<string, 'bullet' | 'decimal'>();
  const numFile = zip.file('word/numbering.xml');
  if (numFile) {
    const numTree = parseXmlTree(await numFile.async('string'));
    const absFmt = new Map<string, 'bullet' | 'decimal'>();
    for (const abs of findChildren(numTree, 'abstractNum')) {
      const absId = abs.attrs['abstractNumId'];
      const lvl = findChild(abs, 'lvl');
      const numFmt = findChild(lvl, 'numFmt')?.attrs['val'];
      if (absId) absFmt.set(absId, numFmt === 'bullet' ? 'bullet' : 'decimal');
    }
    for (const numNode of findChildren(numTree, 'num')) {
      const numId = numNode.attrs['numId'];
      const absRef = findChild(numNode, 'abstractNumId')?.attrs['val'];
      if (numId && absRef) numFmtMap.set(numId, absFmt.get(absRef) ?? 'bullet');
    }
  }

  // Embedded Images (strict MIME allowlist including SVG)
  const imageDataUrlMap = new Map<string, { dataUrl: string; fileName: string; mimeType: string }>();
  const importedImages: DocumentImageModel[] = [];
  const MIME_BY_EXT: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
  };

  for (const [rId, target] of relsMap.entries()) {
    const cleanTarget = target.startsWith('word/') ? target : `word/${target}`;
    const ext = target.split('.').pop()?.toLowerCase() || '';
    const mime = MIME_BY_EXT[ext];
    if (mime) {
      const imgFile = zip.file(cleanTarget);
      if (imgFile) {
        const b64 = await imgFile.async('base64');
        imageDataUrlMap.set(rId, {
          dataUrl: `data:${mime};base64,${b64}`,
          fileName: target.split('/').pop() || `image.${ext}`,
          mimeType: mime,
        });
      }
    }
  }

  // Parse body elements cleanly (recursive over <w:sdt>/<w:sdtContent> too!)
  const htmlParts: string[] = [];
  const sections: DocumentSectionConfig[] = [];
  let tablesCount = 0;
  let imagesCount = 0;
  let tocDetected = false;
  let hasTextboxesOrFloating = false;
  let hasChartsOrSmartArt = false;
  let openListTag: 'ul' | 'ol' | null = null;

  const closeOpenList = () => {
    if (openListTag) {
      htmlParts.push(`</${openListTag}>`);
      openListTag = null;
    }
  };

  const renderRunNode = (
    runNode: XmlNode,
    styleMeta?: ParsedStyleNodeMeta,
    options?: { suppressHyperlinkBlue?: boolean }
  ): string => {
    const rPr = findChild(runNode, 'rPr');
    const rStyleId = findChild(rPr, 'rStyle')?.attrs['val'];
    const charStyle = rStyleId ? styleMap.get(rStyleId) : undefined;

    const boldOverride = parseToggleAttr(rPr, 'b');
    const italicOverride = parseToggleAttr(rPr, 'i');
    const underlineOverride = parseUnderlineAttr(rPr);
    const strikeOverride = parseToggleAttr(rPr, 'strike');

    const isBold = boldOverride !== undefined ? boldOverride : (charStyle?.bold ?? styleMeta?.bold ?? false);
    const isItalic = italicOverride !== undefined ? italicOverride : (charStyle?.italic ?? styleMeta?.italic ?? false);
    const isUnderline =
      underlineOverride !== undefined ? underlineOverride : (charStyle?.underline ?? styleMeta?.underline ?? false);
    const isStrike = strikeOverride !== undefined ? strikeOverride : (charStyle?.strike ?? styleMeta?.strike ?? false);

    const vertAlign = findChild(rPr, 'vertAlign')?.attrs['val'];
    const rawResolvedColor = resolveColorNode(findChild(rPr, 'color'), themePalette) ?? charStyle?.color ?? styleMeta?.color;
    const color = options?.suppressHyperlinkBlue ? sanitizeTocColor(rawResolvedColor) : rawResolvedColor;
    const highlight = mapHighlightColor(findChild(rPr, 'highlight')?.attrs['val']);
    const runShd = resolveColorNode(findChild(rPr, 'shd'), themePalette, 'fill', 'themeFill');

    const rFonts = findChild(rPr, 'rFonts');
    const fontFamily =
      resolveRFontsNode(rFonts, themePalette) ??
      charStyle?.fontFamily ??
      styleMeta?.fontFamily ??
      effectiveDocDefaults.fontFamily;
    if (fontFamily) usedFontsSet.add(fontFamily);

    const szVal = findChild(rPr, 'sz')?.attrs['val'] || findChild(rPr, 'szCs')?.attrs['val'];
    const fontSizePt = szVal
      ? Math.max(6, Math.min(96, Math.round((Number(szVal) / 2) * 10) / 10))
      : (charStyle?.fontSizePt ?? styleMeta?.fontSizePt);

    const spacingTwips = findChild(rPr, 'spacing')?.attrs['val'];
    const letterSpacingPt =
      spacingTwips !== undefined && !Number.isNaN(Number(spacingTwips))
        ? Math.round((Number(spacingTwips) / 20) * 100) / 100
        : (charStyle?.letterSpacingPt ?? styleMeta?.letterSpacingPt);

    const wScaleRaw = findChild(rPr, 'w')?.attrs['val'];
    const wScaleNum = wScaleRaw && !Number.isNaN(Number(wScaleRaw)) ? Number(wScaleRaw) : 100;
    const scaleX = wScaleNum !== 100 && wScaleNum >= 25 && wScaleNum <= 400 ? wScaleNum / 100 : undefined;

    let inner = '';
    const walkRunChild = (child: XmlNode) => {
      if (child.localName === 't') {
        inner += escapeHtml(child.text);
      } else if (child.localName === 'tab') {
        inner += '\u00A0\u00A0\u00A0\u00A0';
      } else if (child.localName === 'cr') {
        inner += '<br />';
      } else if (child.localName === 'noBreakHyphen') {
        inner += '-';
      } else if (child.localName === 'softHyphen') {
        inner += '\u00AD';
      } else if (child.localName === 'br') {
        if (child.attrs['type'] === 'page' || child.attrs['type'] === 'column') {
          inner += '';
        } else {
          inner += '<br />';
        }
      } else if (child.localName === 'footnoteReference') {
        const fnId = Number(child.attrs['id']);
        const fnText = footnotesMap.get(fnId) || `Nota ${fnId}`;
        inner += `<sup data-footnote="footnote" noteText="${escapeHtml(fnText)}" num="${fnId}" title="${escapeHtml(fnText)}">[${fnId}]</sup>`;
      } else if (child.localName === 'endnoteReference') {
        const enId = Number(child.attrs['id']);
        const enText = endnotesMap.get(enId) || `Nota de fim ${enId}`;
        inner += `<sup data-footnote="endnote" noteText="${escapeHtml(enText)}" num="${enId}" title="${escapeHtml(enText)}">[Fim ${enId}]</sup>`;
      } else if (child.localName === 'AlternateContent') {
        const chosen = findChild(child, 'Choice') || findChild(child, 'Fallback');
        if (chosen) {
          for (const sub of chosen.children) walkRunChild(sub);
        }
      } else if (child.localName === 'drawing' || child.localName === 'pict') {
        const txbxNodes = findDescendants(child, 'txbxContent');
        if (txbxNodes.length > 0 || findDescendants(child, 'textbox').length > 0) {
          hasTextboxesOrFloating = true;
        }
        if (findDescendants(child, 'chart').length > 0 || findDescendants(child, 'relIds').length > 0) {
          hasChartsOrSmartArt = true;
        }
        const imgModel = parseDrawingNodeToImageModel(child, imageDataUrlMap, imagesCount);
        if (imgModel) {
          imagesCount++;
          importedImages.push(imgModel);
          inner += serializeImageToHtml(imgModel);
        }
        // Preserve text inside Word textboxes so cover/callout/chapter text is never dropped
        if (txbxNodes.length > 0) {
          const boxTexts = txbxNodes
            .flatMap((tb) => findDescendants(tb, 'p'))
            .map((tp) => getVisibleParagraphText(tp).trim())
            .filter(Boolean);
          if (boxTexts.length > 0) {
            inner += (inner ? '<br />' : '') + boxTexts.map((t) => escapeHtml(t)).join('<br />');
          }
        }
      }
    };
    for (const child of runNode.children) {
      walkRunChild(child);
    }

    if (!inner) return '';

    const styleTokens: string[] = [];
    if (color) styleTokens.push(`color: ${color}`);
    if (fontFamily) styleTokens.push(`font-family: ${formatCssFontFamily(fontFamily)}`);
    if (fontSizePt) styleTokens.push(`font-size: ${fontSizePt}pt`);
    if (letterSpacingPt !== undefined && letterSpacingPt !== 0) {
      styleTokens.push(`letter-spacing: ${letterSpacingPt}pt`);
    }
    if (scaleX) {
      styleTokens.push(`display: inline-block; transform: scaleX(${scaleX}); transform-origin: left center`);
    }
    if (styleTokens.length > 0) {
      const scaleAttr = scaleX ? ` data-nf-scalex="${scaleX}"` : '';
      inner = `<span${scaleAttr} style="${styleTokens.join('; ')}">${inner}</span>`;
    }
    const bgHighlight = highlight ?? runShd;
    if (bgHighlight) inner = `<mark style="background-color: ${bgHighlight}">${inner}</mark>`;
    if (vertAlign === 'superscript') inner = `<sup>${inner}</sup>`;
    if (vertAlign === 'subscript') inner = `<sub>${inner}</sub>`;
    if (isUnderline) inner = `<u>${inner}</u>`;
    if (isStrike) inner = `<s>${inner}</s>`;
    if (isItalic) inner = `<em>${inner}</em>`;
    if (isBold) inner = `<strong>${inner}</strong>`;
    return inner;
  };

  const getVisibleParagraphText = (node: XmlNode): string => {
    if (node.localName === 'instrText' || node.localName === 'delText') return '';
    if (node.localName === 'tab') return ' ';
    if (node.localName === 't') return node.text || '';
    let out = '';
    for (const ch of node.children) {
      out += getVisibleParagraphText(ch);
    }
    return out;
  };

  let coverDetected = false;

  const renderParagraphNode = (
    pNode: XmlNode,
    insideTocSdt = false,
    tableStyleMeta?: ParsedStyleNodeMeta,
    options?: { allowHeuristicToc?: boolean }
  ): {
    html: string;
    hasExplicitPageBreak: boolean;
    pageBreakAfterText?: boolean;
    hasColumnBreak: boolean;
    isBreakOnlyParagraph: boolean;
    sectionEndPr?: XmlNode;
    listTag?: 'ul' | 'ol';
    isTocLine?: boolean;
    isTocHeading?: boolean;
    plainText?: string;
    isBodyHeading?: boolean;
  } => {
    const pPr = findChild(pNode, 'pPr');
    const styleId = findChild(pPr, 'pStyle')?.attrs['val'];
    const rawParaStyle = styleId ? styleMap.get(styleId) : undefined;
    // Strict OOXML font/run-property inheritance:
    // pStyle > tblStyle (if inside table & pStyle didn't override) > Normal > docDefaults > theme.minorFont
    const styleMeta: ParsedStyleNodeMeta = rawParaStyle
      ? {
          ...rawParaStyle,
          fontFamily: rawParaStyle.fontFamily ?? tableStyleMeta?.fontFamily ?? effectiveDocDefaults.fontFamily,
          fontSizePt: rawParaStyle.fontSizePt ?? tableStyleMeta?.fontSizePt ?? effectiveDocDefaults.fontSizePt,
          color: rawParaStyle.color ?? tableStyleMeta?.color ?? effectiveDocDefaults.color,
        }
      : {
          ...normalResolved,
          fontFamily: tableStyleMeta?.fontFamily ?? normalResolved.fontFamily ?? effectiveDocDefaults.fontFamily,
          fontSizePt: tableStyleMeta?.fontSizePt ?? normalResolved.fontSizePt ?? effectiveDocDefaults.fontSizePt,
          color: tableStyleMeta?.color ?? normalResolved.color ?? effectiveDocDefaults.color,
        };
    const numPr = findChild(pPr, 'numPr');
    const numId = findChild(numPr, 'numId')?.attrs['val'];

    const instrNodes = findDescendants(pNode, 'instrText');
    const fldSimpleNodes = findChildren(pNode, 'fldSimple');
    const rawCombinedInstr = [
      ...instrNodes.map((n) => getAllText(n)),
      ...fldSimpleNodes.map((n) => n.attrs['instr'] || ''),
    ].join(' ');
    const combinedInstr = rawCombinedInstr.toUpperCase();
    if (/\bTOC\b/.test(combinedInstr)) {
      tocDetected = true;
    }

    const pageBreakBeforeAttr = Boolean(findChild(pPr, 'pageBreakBefore'));
    const brNodes = findDescendants(pNode, 'br');
    const hasExplicitPageBreak = brNodes.some((br) => br.attrs['type'] === 'page');
    const hasColumnBreak = brNodes.some((br) => br.attrs['type'] === 'column');

    const sectionEndPr = findChild(pPr, 'sectPr');

    const pOutlineRaw = findChild(pPr, 'outlineLvl')?.attrs['val'];
    const outlineLvl =
      pOutlineRaw !== undefined && !Number.isNaN(Number(pOutlineRaw)) && Number(pOutlineRaw) < 9
        ? Number(pOutlineRaw)
        : styleMeta?.outlineLevel;

    const bookmarkStart = findChildren(pNode, 'bookmarkStart').find(
      (b) => b.attrs['name'] && !b.attrs['name'].startsWith('_GoBack')
    );
    const bookmarkId = bookmarkStart?.attrs['name'];

    let tag: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p' | 'li' | 'blockquote' = 'p';
    let listTag: 'ul' | 'ol' | undefined;
    let tocLevel: TocLevel | undefined;
    let isExplicitTocHeading = false;

    const sLower = (styleId || '').toLowerCase();
    const sNameLower = (styleMeta?.name || '').toLowerCase();

    const tocMatch =
      sLower.match(/^(?:toc|sumario|sumário|sumrio|indice|índice|ndice)\s*([1-9])$/) ||
      sNameLower.match(/^(?:toc|sumario|sumário|sumrio|indice|índice|ndice)\s*([1-9])$/);

    const hyperlinkNodes = findDescendants(pNode, 'hyperlink');
    const hasInternalHyperlink = hyperlinkNodes.some((hl) => Boolean(hl.attrs['anchor']));
    const hasGoogleDocsAnchor = hyperlinkNodes.some((hl) => /^h\./i.test(hl.attrs['anchor'] || ''));
    const hasInternalHyperlinkWithTab = hasInternalHyperlink && findDescendants(pNode, 'tab').length > 0;
    const plainVisibleForToc = getVisibleParagraphText(pNode).replace(/\s+/g, ' ').trim();
    const allowHeuristicToc = options?.allowHeuristicToc !== false;
    const looksLikeGoogleDocsTocEntry =
      allowHeuristicToc &&
      hasInternalHyperlink &&
      (hasInternalHyperlinkWithTab ||
        (plainVisibleForToc.length > 0 &&
          plainVisibleForToc.length < 160 &&
          /\s+(\d{1,4}|[ivxlcdm]+)$/i.test(plainVisibleForToc) &&
          Boolean(findChild(pPr, 'tabs'))));

    if (numId) {
      tag = 'li';
      listTag = numFmtMap.get(numId) === 'decimal' ? 'ol' : 'ul';
    } else if (sLower === 'tocheading' || sNameLower === 'toc heading') {
      tocDetected = true;
      isExplicitTocHeading = true;
      tag = 'p';
    } else if (tocMatch) {
      tocDetected = true;
      tocLevel = clampTocLevel(Number(tocMatch[1]));
    } else if (styleMeta?.inheritedTocLevel) {
      tocDetected = true;
      tocLevel = styleMeta.inheritedTocLevel;
    } else if (
      (insideTocSdt && combinedInstr.includes('PAGEREF')) ||
      ((insideTocSdt || allowHeuristicToc) && /\bPAGEREF\s+/i.test(rawCombinedInstr)) ||
      (insideTocSdt && hasInternalHyperlinkWithTab) ||
      looksLikeGoogleDocsTocEntry
    ) {
      tocDetected = true;
      const leftIndentGuess = findChild(pPr, 'ind')?.attrs['left'] ?? findChild(pPr, 'ind')?.attrs['start'];
      const indentTwips = leftIndentGuess ? Number(leftIndentGuess) : 0;
      const inferredLevel = indentTwips >= 1100 ? 6 : indentTwips >= 880 ? 5 : indentTwips >= 660 ? 4 : indentTwips >= 440 ? 3 : indentTwips >= 180 ? 2 : 1;
      tocLevel = clampTocLevel(inferredLevel);
    } else if (outlineLvl !== undefined && outlineLvl >= 0 && outlineLvl <= 5) {
      tag = `h${outlineLvl + 1}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
    } else if (styleMeta?.inheritedHeadingLevel) {
      tag = `h${styleMeta.inheritedHeadingLevel}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
    } else if (
      sLower === 'quote' ||
      sLower === 'intensequote' ||
      sNameLower.includes('quote') ||
      sNameLower.includes('citação') ||
      sNameLower.includes('citacao')
    ) {
      tag = 'blockquote';
    }

    const jcVal = findChild(pPr, 'jc')?.attrs['val'] || styleMeta?.alignment;
    const textAlign =
      jcVal === 'both' || jcVal === 'justify'
        ? 'justify'
        : jcVal === 'center' || jcVal === 'right' || jcVal === 'left'
        ? jcVal
        : undefined;

    const spacing = findChild(pPr, 'spacing');
    const ind = findChild(pPr, 'ind');
    const shdFill = resolveColorNode(findChild(pPr, 'shd'), themePalette, 'fill', 'themeFill');
    const borders = buildParagraphBorderCss(pPr, themePalette);

    const cssParts: string[] = [];
    if (textAlign && !tocLevel) cssParts.push(`text-align: ${textAlign}`);

    let effectiveLineRule: ParagraphLineRule | undefined = styleMeta?.lineRule;
    if (spacing?.attrs['line']) {
      const lh = computeLineHeightCss(spacing.attrs['line'], spacing.attrs['lineRule']);
      if (lh.css) cssParts.push(`line-height: ${lh.css}`);
      if (lh.rule) effectiveLineRule = lh.rule;
    } else if (styleMeta?.lineHeightCss) {
      cssParts.push(`line-height: ${styleMeta.lineHeightCss}`);
    } else if (styleMeta?.lineHeight) {
      cssParts.push(`line-height: ${styleMeta.lineHeight}`);
    }

    if (spacing?.attrs['before'] !== undefined) {
      cssParts.push(`margin-top: ${Math.round((Number(spacing.attrs['before']) / 20) * 10) / 10}pt`);
    } else if (spacing?.attrs['beforeLines'] !== undefined) {
      cssParts.push(`margin-top: ${Math.round((Number(spacing.attrs['beforeLines']) / 100) * 12 * 10) / 10}pt`);
    } else if (styleMeta?.spaceBeforePt !== undefined) {
      cssParts.push(`margin-top: ${styleMeta.spaceBeforePt}pt`);
    }

    if (spacing?.attrs['after'] !== undefined) {
      cssParts.push(`margin-bottom: ${Math.round((Number(spacing.attrs['after']) / 20) * 10) / 10}pt`);
    } else if (spacing?.attrs['afterLines'] !== undefined) {
      cssParts.push(`margin-bottom: ${Math.round((Number(spacing.attrs['afterLines']) / 100) * 12 * 10) / 10}pt`);
    } else if (styleMeta?.spaceAfterPt !== undefined) {
      cssParts.push(`margin-bottom: ${styleMeta.spaceAfterPt}pt`);
    }

    const hangingMm =
      ind?.attrs['hanging'] !== undefined ? twipsToMm(Number(ind.attrs['hanging'])) : styleMeta?.hangingIndentMm;
    const firstLineMm =
      ind?.attrs['firstLine'] !== undefined ? twipsToMm(Number(ind.attrs['firstLine'])) : styleMeta?.firstLineIndentMm;

    if (hangingMm) {
      cssParts.push(`text-indent: -${hangingMm}mm`);
    } else if (firstLineMm !== undefined) {
      cssParts.push(`text-indent: ${firstLineMm}mm`);
    }

    const leftRaw = ind?.attrs['left'] ?? ind?.attrs['start'];
    if (leftRaw !== undefined) {
      cssParts.push(`margin-left: ${twipsToMm(Number(leftRaw))}mm`);
    } else if (styleMeta?.leftIndentMm) {
      cssParts.push(`margin-left: ${styleMeta.leftIndentMm}mm`);
    }

    const rightRaw = ind?.attrs['right'] ?? ind?.attrs['end'];
    if (rightRaw !== undefined) {
      cssParts.push(`margin-right: ${twipsToMm(Number(rightRaw))}mm`);
    } else if (styleMeta?.rightIndentMm) {
      cssParts.push(`margin-right: ${styleMeta.rightIndentMm}mm`);
    }

    if (shdFill) cssParts.push(`background-color: ${shdFill}`);
    if (borders.borderBottom) cssParts.push(`border-bottom: ${borders.borderBottom}`, `padding-bottom: ${borders.paddingBottomPt ?? 2}pt`);
    if (borders.borderTop) cssParts.push(`border-top: ${borders.borderTop}`, `padding-top: ${borders.paddingTopPt ?? 2}pt`);
    if (borders.borderLeft) cssParts.push(`border-left: ${borders.borderLeft}`, `padding-left: ${Math.max(4, borders.paddingLeftPt ?? 6)}pt`);
    if (borders.borderRight) cssParts.push(`border-right: ${borders.borderRight}`, `padding-right: ${Math.max(4, borders.paddingRightPt ?? 6)}pt`);

    // Merge paragraph-level rPr defaults on top of styleMeta for runs inside this paragraph
    const pRPr = findChild(pPr, 'rPr');
    const effectiveParaStyle: ParsedStyleNodeMeta = pRPr
      ? {
          ...styleMeta,
          fontFamily: resolveRFontsNode(findChild(pRPr, 'rFonts'), themePalette) ?? styleMeta?.fontFamily,
          fontSizePt: findChild(pRPr, 'sz')?.attrs['val']
            ? Math.round((Number(findChild(pRPr, 'sz')?.attrs['val']) / 2) * 10) / 10
            : styleMeta?.fontSizePt,
          color: resolveColorNode(findChild(pRPr, 'color'), themePalette) ?? styleMeta?.color,
          bold: parseToggleAttr(pRPr, 'b') ?? styleMeta?.bold,
          italic: parseToggleAttr(pRPr, 'i') ?? styleMeta?.italic,
        }
      : styleMeta;

    let innerHtml = '';
    let firstHyperlinkAnchor: string | undefined;
    let sawVisibleContentBeforeBreak = false;
    let pageBreakAfterText = false;

    const isTocHeadingCandidate = isExplicitTocHeading || (!tocLevel && isTocTitleHeading(plainVisibleForToc));
    const suppressBlueForPara = Boolean(tocLevel || isTocHeadingCandidate);

    const walkInlineNodes = (nodes: XmlNode[]) => {
      for (const child of nodes) {
        const ln = child.localName;
        if (ln === 'del' || ln === 'moveFrom' || ln === 'pPr' || ln === 'rPr' || ln === 'proofErr' || ln === 'bookmarkStart' || ln === 'bookmarkEnd' || ln === 'commentRangeStart' || ln === 'commentRangeEnd') {
          continue;
        }
        if (ln === 'r') {
          const runHtml = renderRunNode(child, effectiveParaStyle, { suppressHyperlinkBlue: suppressBlueForPara });
          const runHasBreak = findChildren(child, 'br').some((b) => b.attrs['type'] === 'page');
          if (runHtml && runHtml.replace(/<[^>]+>/g, '').trim().length > 0) {
            sawVisibleContentBeforeBreak = true;
          } else if (/<img\b/i.test(runHtml)) {
            sawVisibleContentBeforeBreak = true;
          }
          if (runHasBreak && sawVisibleContentBeforeBreak) {
            pageBreakAfterText = true;
          }
          innerHtml += runHtml;
        } else if (ln === 'hyperlink') {
          const anchorAttr = child.attrs['anchor'];
          const rId = child.attrs['id'] || child.attrs['r:id'];
          const safeHref = anchorAttr ? `#${anchorAttr}` : sanitizeUrl(rId ? relsMap.get(rId) : undefined);
          if (anchorAttr && !firstHyperlinkAnchor) firstHyperlinkAnchor = anchorAttr;
          const linkInner =
            findDescendants(child, 'r')
              .map((r) => renderRunNode(r, effectiveParaStyle, { suppressHyperlinkBlue: suppressBlueForPara || Boolean(anchorAttr) }))
              .join('') || escapeHtml(getAllText(child));
          if (linkInner.replace(/<[^>]+>/g, '').trim().length > 0) sawVisibleContentBeforeBreak = true;
          if (safeHref) {
            innerHtml += anchorAttr
              ? `<a href="${escapeHtml(safeHref)}">${linkInner}</a>`
              : `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">${linkInner}</a>`;
          } else {
            innerHtml += linkInner;
          }
        } else if (ln === 'fldSimple') {
          const prevLen = innerHtml.length;
          walkInlineNodes(child.children);
          if (innerHtml.length === prevLen) {
            const txt = getVisibleParagraphText(child);
            if (txt) {
              sawVisibleContentBeforeBreak = true;
              innerHtml += escapeHtml(txt);
            }
          }
        } else if (ln === 'ins' || ln === 'moveTo' || ln === 'smartTag' || ln === 'customXml') {
          walkInlineNodes(child.children);
        } else if (ln === 'sdt') {
          const sdtContent = findChild(child, 'sdtContent');
          if (sdtContent) walkInlineNodes(sdtContent.children);
        } else if (ln === 'AlternateContent') {
          const chosen = findChild(child, 'Choice') || findChild(child, 'Fallback');
          if (chosen) walkInlineNodes(chosen.children);
        }
      }
    };
    walkInlineNodes(pNode.children);

    // Format Word TOC lines with dot leader and exact page number (splitting on <w:tab/> so "Capítulo 1" + "8" never becomes "Capítulo 18")
    if (tocLevel) {
      const collectTocSegments = (node: XmlNode): string[] => {
        const segs: string[] = [''];
        const walk = (n: XmlNode) => {
          if (n.localName === 'instrText' || n.localName === 'delText' || n.localName === 'pPr' || n.localName === 'del') return;
          if (n.localName === 'tab') {
            segs.push('');
            return;
          }
          if (n.localName === 't') {
            segs[segs.length - 1] += n.text || '';
            return;
          }
          for (const ch of n.children) walk(ch);
        };
        walk(node);
        return segs.map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
      };

      const segments = collectTocSegments(pNode);
      const pageRefMatch = rawCombinedInstr.match(/PAGEREF\s+([^\s\\]+)/i);
      const tocAnchor = firstHyperlinkAnchor || pageRefMatch?.[1] || '';

      let tocTitle = '';
      let tocPage = '';
      if (segments.length >= 2 && /^(\d+|[ivxlcdm]+)$/i.test(segments[segments.length - 1])) {
        tocPage = segments[segments.length - 1];
        tocTitle = segments.slice(0, -1).join(' ').trim();
      } else {
        const plain = getVisibleParagraphText(pNode).replace(/\s+/g, ' ').trim();
        const trailingPageMatch = plain.match(/^(.*?)\s+(\d+|[ivxlcdm]+)$/i);
        tocTitle = trailingPageMatch ? trailingPageMatch[1].trim() : plain;
        tocPage = trailingPageMatch ? trailingPageMatch[2].trim() : '';
      }

      const tabNodes = findDescendants(findChild(pPr, 'tabs'), 'tab');
      const tabWithLeader = tabNodes.find((t) => t.attrs['leader']);
      const rightTab = tabNodes.find((t) => t.attrs['val'] === 'right');
      const rawLeader = tabWithLeader?.attrs['leader'] ?? (rightTab ? 'none' : 'dot');
      const tocLeader =
        rawLeader === 'none'
          ? 'none'
          : rawLeader === 'hyphen'
            ? 'dashed'
            : rawLeader === 'underscore'
              ? 'solid'
              : 'dotted';

      const tocIndentMm =
        leftRaw !== undefined
          ? twipsToMm(Number(leftRaw))
          : styleMeta?.leftIndentMm !== undefined
            ? styleMeta.leftIndentMm
            : (tocLevel - 1) * 6;

      // Resolve TOC line typography strictly: run rPr > rStyle > pPr/rPr > pStyle > docDefaults
      const visibleTocRun = findDescendants(pNode, 'r').find((r) => {
        if (findChild(r, 'instrText') || findChild(r, 'fldChar')) return false;
        return findDescendants(r, 't').some((t) => t.text.trim().length > 0);
      });
      const tocRunRPr = findChild(visibleTocRun, 'rPr');
      const tocRunRStyleId = findChild(tocRunRPr, 'rStyle')?.attrs['val'];
      const tocRunCharStyle = tocRunRStyleId ? styleMap.get(tocRunRStyleId) : undefined;
      const tocFontFamily =
        resolveRFontsNode(findChild(tocRunRPr, 'rFonts'), themePalette) ??
        tocRunCharStyle?.fontFamily ??
        effectiveParaStyle?.fontFamily ??
        effectiveDocDefaults.fontFamily;
      if (tocFontFamily) usedFontsSet.add(tocFontFamily);
      const tocRunSzRaw = findChild(tocRunRPr, 'sz')?.attrs['val'] || findChild(tocRunRPr, 'szCs')?.attrs['val'];
      const tocFontSizePt = tocRunSzRaw
        ? Math.max(6, Math.min(96, Math.round((Number(tocRunSzRaw) / 2) * 10) / 10))
        : (tocRunCharStyle?.fontSizePt ?? effectiveParaStyle?.fontSizePt);
      const rawTocColor =
        resolveColorNode(findChild(tocRunRPr, 'color'), themePalette) ??
        tocRunCharStyle?.color ??
        effectiveParaStyle?.color;
      const tocColor = sanitizeTocColor(rawTocColor);
      const tocBold = parseToggleAttr(tocRunRPr, 'b') ?? tocRunCharStyle?.bold ?? effectiveParaStyle?.bold;
      const tocItalic = parseToggleAttr(tocRunRPr, 'i') ?? tocRunCharStyle?.italic ?? effectiveParaStyle?.italic;

      const tocStyleTokens: string[] = [`margin-left: ${tocIndentMm}mm`];
      if (tocFontFamily) tocStyleTokens.push(`font-family: ${formatCssFontFamily(tocFontFamily)}`);
      if (tocFontSizePt) tocStyleTokens.push(`font-size: ${tocFontSizePt}pt`);
      if (tocColor) tocStyleTokens.push(`color: ${tocColor}`);
      if (tocBold) tocStyleTokens.push('font-weight: 700');
      if (tocItalic) tocStyleTokens.push('font-style: italic');

      if (tocTitle) {
        const isDynamicLine =
          insideTocSdt ||
          /\bTOC\b/.test(combinedInstr) ||
          /\bPAGEREF\b/.test(combinedInstr) ||
          Boolean(tocAnchor);
        const tocAttrs = [
          `class="nf-toc-line"`,
          `data-toc-level="${tocLevel}"`,
          `data-toc-title="${escapeHtml(tocTitle)}"`,
          tocPage ? `data-toc-page="${escapeHtml(tocPage)}"` : '',
          tocAnchor ? `data-toc-anchor="${escapeHtml(tocAnchor)}"` : '',
          `data-toc-leader="${tocLeader}"`,
          `data-toc-indent-mm="${tocIndentMm}"`,
          hasGoogleDocsAnchor || looksLikeGoogleDocsTocEntry ? 'data-toc-origin="google-docs"' : 'data-toc-origin="docx"',
          !isDynamicLine ? 'data-toc-static="true"' : '',
          `style="${tocStyleTokens.join('; ')}"`,
        ]
          .filter(Boolean)
          .join(' ');
        const html = `<p ${tocAttrs}><span class="nf-toc-title">${escapeHtml(tocTitle)}</span><span class="nf-toc-dots" data-leader="${tocLeader}"></span><span class="nf-toc-page">${escapeHtml(tocPage)}</span></p>`;
        return {
          html,
          hasExplicitPageBreak,
          pageBreakAfterText,
          hasColumnBreak,
          isBreakOnlyParagraph: false,
          sectionEndPr,
          listTag,
          isTocLine: true,
          plainText: tocTitle,
        };
      }
    }

    const attrs: string[] = [];
    if (cssParts.length > 0) attrs.push(`style="${cssParts.join('; ')}"`);
    if (effectiveLineRule) attrs.push(`data-line-rule="${effectiveLineRule}"`);
    if (findChild(pPr, 'keepNext') || styleMeta?.keepNext) attrs.push('data-keep-next="true"');
    if (findChild(pPr, 'keepLines') || styleMeta?.keepLines) attrs.push('data-keep-lines="true"');
    if (isExplicitTocHeading) attrs.push('data-toc-heading="true"');
    if (outlineLvl !== undefined && !isExplicitTocHeading) attrs.push(`data-outline-level="${outlineLvl}"`);
    const effectiveBookmarkId =
      bookmarkId ||
      (/^h[1-6]$/.test(tag)
        ? `nf-hd-${htmlParts.length + 1}`
        : undefined);
    if (effectiveBookmarkId) {
      attrs.push(`id="${escapeHtml(effectiveBookmarkId)}" data-bookmark-id="${escapeHtml(effectiveBookmarkId)}"`);
    }
    if (pageBreakBeforeAttr && !hasExplicitPageBreak) attrs.push('data-page-break-before="true"');

    const attrStr = attrs.length > 0 ? ` ${attrs.join(' ')}` : '';
    const textWithoutTags = innerHtml.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, '').trim();
    const hasImg = /<img\b/i.test(innerHtml);
    // Emit pure image-only paragraphs directly as top-level <img> block(s) so TipTap/ProseMirror
    // never wraps them with a spurious empty preceding <p></p> that would push a cover image onto Page 2.
    const isImageOnlyParagraph = tag === 'p' && hasImg && textWithoutTags.length === 0;
    const html = isImageOnlyParagraph
      ? (innerHtml.match(/<img\b[^>]*>/gi) || [innerHtml]).join('')
      : `<${tag}${attrStr}>${innerHtml}</${tag}>`;
    const isBreakOnlyParagraph =
      (hasExplicitPageBreak || hasColumnBreak) &&
      !textWithoutTags &&
      !hasImg;

    return {
      html,
      hasExplicitPageBreak,
      pageBreakAfterText,
      hasColumnBreak,
      isBreakOnlyParagraph,
      sectionEndPr,
      listTag,
      isTocHeading: isTocHeadingCandidate,
      plainText: textWithoutTags,
      isBodyHeading: /^h[1-6]$/.test(tag) && !isTocHeadingCandidate,
    };
  };

  let hasEnteredBodyProse = false;
  let prevParaWasToc = false;
  let pendingTocHeadingWindow = 0;

  const walkContainerNodes = (nodes: XmlNode[], insideTocSdt = false) => {
    for (const child of nodes) {
      if (child.localName === 'sdt') {
        const sdtPr = findChild(child, 'sdtPr');
        const gallery = findChild(findChild(sdtPr, 'docPartObj'), 'docPartGallery')?.attrs['val'] || '';
        const sdtContent = findChild(child, 'sdtContent');
        const sdtHasTocInstr =
          findDescendants(sdtContent, 'instrText').some((n) => /\bTOC\b/i.test(getAllText(n))) ||
          findDescendants(sdtContent, 'fldSimple').some((n) => /\bTOC\b/i.test(n.attrs['instr'] || ''));
        const isTocGallery = /table of contents|toc|sum[aá]rio/i.test(gallery) || sdtHasTocInstr;
        if (isTocGallery) tocDetected = true;
        if (/cover/i.test(gallery)) coverDetected = true;
        if (sdtContent) walkContainerNodes(sdtContent.children, insideTocSdt || isTocGallery);
        continue;
      }

      if (child.localName === 'customXml' || child.localName === 'ins' || child.localName === 'moveTo' || child.localName === 'smartTag') {
        walkContainerNodes(child.children, insideTocSdt);
        continue;
      }

      if (child.localName === 'AlternateContent') {
        const chosen = findChild(child, 'Choice') || findChild(child, 'Fallback');
        if (chosen) walkContainerNodes(chosen.children, insideTocSdt);
        continue;
      }

      if (child.localName === 'p') {
        const allowHeuristicToc =
          insideTocSdt || !hasEnteredBodyProse || prevParaWasToc || pendingTocHeadingWindow > 0;
        const res = renderParagraphNode(child, insideTocSdt, undefined, { allowHeuristicToc });
        if (res.isTocLine) {
          prevParaWasToc = true;
          pendingTocHeadingWindow = 0;
        } else if (res.isTocHeading) {
          prevParaWasToc = false;
          pendingTocHeadingWindow = 3;
        } else {
          const textLen = (res.plainText || '').trim().length;
          if (textLen === 0 && !res.isBodyHeading) {
            if (pendingTocHeadingWindow > 0) pendingTocHeadingWindow--;
          } else {
            prevParaWasToc = false;
            pendingTocHeadingWindow = 0;
            if (res.isBodyHeading || textLen >= 25) {
              hasEnteredBodyProse = true;
            }
          }
        }
        if (res.hasExplicitPageBreak && !res.pageBreakAfterText) {
          closeOpenList();
          htmlParts.push('<div data-section-break="page">Quebra de Página</div>');
        } else if (res.hasColumnBreak) {
          closeOpenList();
          htmlParts.push('<div data-section-break="column">Quebra de Coluna</div>');
        }
        if (!res.isBreakOnlyParagraph) {
          if (res.listTag) {
            if (openListTag !== res.listTag) {
              closeOpenList();
              openListTag = res.listTag;
              htmlParts.push(`<${openListTag}>`);
            }
            htmlParts.push(res.html);
          } else {
            closeOpenList();
            htmlParts.push(res.html);
          }
        }
        if (res.hasExplicitPageBreak && res.pageBreakAfterText) {
          closeOpenList();
          htmlParts.push('<div data-section-break="page">Quebra de Página</div>');
        }
        if (res.sectionEndPr) {
          sections.push(
            parseSectPrNode(
              res.sectionEndPr,
              sections.length,
              relsMap,
              headerMetas,
              footerMetas,
              mirrorMargins || evenAndOddHeaders
            )
          );
          htmlParts.push('<div data-section-break="section">Quebra de Seção</div>');
        }
      } else if (child.localName === 'tbl') {
        hasEnteredBodyProse = true;
        prevParaWasToc = false;
        pendingTocHeadingWindow = 0;
        closeOpenList();
        tablesCount++;
        const tblPr = findChild(child, 'tblPr');
        const tblStyleId = findChild(tblPr, 'tblStyle')?.attrs['val'];
        const tblStyleMeta = tblStyleId ? styleMap.get(tblStyleId) : undefined;
        const rows = findChildren(child, 'tr');
        const trParts: string[] = [];
        rows.forEach((tr, rIdx) => {
          const cells = findChildren(tr, 'tc');
          const cellTag = rIdx === 0 ? 'th' : 'td';
          const tdParts = cells.map((tc) => {
            const tcPr = findChild(tc, 'tcPr');
            const gridSpan = Number(findChild(tcPr, 'gridSpan')?.attrs['val'] || 1);
            const tcShd = sanitizeColor(findChild(tcPr, 'shd')?.attrs['fill']);
            const tcW = findChild(tcPr, 'tcW');
            const widthPx =
              tcW?.attrs['type'] === 'dxa' && tcW.attrs['w']
                ? Math.round((Number(tcW.attrs['w']) / 20) * 1.333)
                : undefined;
            const cellParas = findDescendants(tc, 'p')
              .filter((p) => !findDescendants(p, 'txbxContent').length)
              .map((p) => renderParagraphNode(p, false, tblStyleMeta).html)
              .join('');
            const attrs: string[] = [];
            if (gridSpan > 1) attrs.push(`colspan="${gridSpan}"`);
            if (tcShd) attrs.push(`style="background-color: ${tcShd}"`);
            if (widthPx) attrs.push(`data-colwidth="${widthPx}"`);
            const attrStr = attrs.length > 0 ? ` ${attrs.join(' ')}` : '';
            return `<${cellTag}${attrStr}>${cellParas || '<p></p>'}</${cellTag}>`;
          });
          trParts.push(`<tr>${tdParts.join('')}</tr>`);
        });
        htmlParts.push(`<table><tbody>${trParts.join('')}</tbody></table>`);
      } else if (child.localName === 'sectPr') {
        closeOpenList();
        sections.push(
          parseSectPrNode(
            child,
            sections.length,
            relsMap,
            headerMetas,
            footerMetas,
            mirrorMargins || evenAndOddHeaders
          )
        );
      }
    }
  };

  if (body) {
    walkContainerNodes(body.children);
    closeOpenList();
  }

  if (sections.length === 0) {
    sections.push(
      parseSectPrNode(undefined, 0, relsMap, headerMetas, footerMetas, mirrorMargins || evenAndOddHeaders)
    );
  }

  // Prevent unwanted blank Page 1 before an initial cover image (strip leading empty paragraphs / stray leading page break)
  const isEmptyPart = (part: string): boolean => {
    const trimmed = part.trim();
    if (!trimmed) return true;
    if (/^<div[^>]*data-section-break=["']page["'][^>]*>[\s\S]*?<\/div>$/i.test(trimmed)) return true;
    if (/^<p\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>|<span[^>]*>\s*<\/span>)*<\/p>$/i.test(trimmed)) return true;
    return false;
  };
  let firstMeaningfulIdx = 0;
  while (firstMeaningfulIdx < htmlParts.length && isEmptyPart(htmlParts[firstMeaningfulIdx])) {
    firstMeaningfulIdx++;
  }
  if (firstMeaningfulIdx > 0 && firstMeaningfulIdx < htmlParts.length && /<img\b/i.test(htmlParts[firstMeaningfulIdx])) {
    htmlParts.splice(0, firstMeaningfulIdx);
    coverDetected = true;
  }

  let finalHtml = htmlParts.join('') || '<p></p>';
  if (/class=["'][^"']*nf-toc-line[^"']*["']/i.test(finalHtml)) {
    const isGoogleDocsToc = /data-toc-origin=["']google-docs["']/i.test(finalHtml);
    const hasStaticOnlyToc =
      /data-toc-static=["']true["']/i.test(finalHtml) && !/data-toc-anchor=["'][^"']+["']/i.test(finalHtml);
    const tocSource = isGoogleDocsToc ? 'google-docs' : 'docx';
    finalHtml = coalesceLegacyTocHtml(finalHtml, tocSource);
    if (hasStaticOnlyToc) {
      const parsedBlock = parseTocBlockFromHtml(finalHtml);
      if (parsedBlock) {
        const flagged = { ...parsedBlock, isStaticImported: true, source: tocSource as 'docx' | 'google-docs' };
        finalHtml = finalHtml.replace(
          /<div\b[^>]*data-nf-toc-block=["']true["'][^>]*>[\s\S]*?<\/div>(?=\s*(?:<|$))/i,
          serializeTocBlockToHtml(flagged)
        );
      }
    }
  }
  const tocEntries = extractTocFromHtml(finalHtml);

  const firstSec = sections[0];
  const preserved: string[] = [
    `Tamanho de página (${firstSec.widthMm}×${firstSec.heightMm} mm · ${firstSec.orientation}) e margens (${firstSec.margins.topMm}/${firstSec.margins.bottomMm}/${firstSec.margins.leftMm}/${firstSec.margins.rightMm} mm)`,
    `${sections.length} seção(ões) estrutural(is) e quebras de página/seção`,
    `Tipografia padrão original preservada (${effectiveDocDefaults.fontFamily}, ${effectiveDocDefaults.fontSizePt}pt), espaçamentos, recuos, bordas, sombreamentos e formatação por trecho`,
  ];
  if (stylesMeta.length > 0) preserved.push(`${stylesMeta.length} estilos importados com herança (docDefaults / basedOn / rStyle)`);
  if (footnotesList.length > 0) preserved.push(`${footnotesList.length} notas de rodapé / fim preservadas`);
  if (tablesCount > 0) preserved.push(`${tablesCount} tabela(s) estrutural(is) com larguras e cores de célula`);
  if (imagesCount > 0) preserved.push(`${imagesCount} imagem(ns) incorporada(s)`);
  if (pageBgColor) preserved.push(`Cor de fundo do documento (${pageBgColor})`);

  const converted: string[] = [];
  if (firstSec.header.defaultText || firstSec.footer.defaultText || firstSec.header.defaultHtml || firstSec.footer.defaultHtml || firstSec.showPageNumbers) {
    converted.push('Cabeçalhos, rodapés ricos, alinhamento, bordas, imagens e campos dinâmicos (PAGE / NUMPAGES / DATE) convertidos para as folhas');
  }
  if (tocDetected || tocEntries.length > 0) {
    converted.push('Sumário automático (SDT / TOC) e títulos estruturados convertidos para sumário recalculável no NovelForge');
  }

  const altered: string[] = [];
  if (firstSec.columns > 1) {
    altered.push(`Layout em ${firstSec.columns} colunas mantido nos metadados da seção para configuração e exportação`);
  }
  if (hasTextboxesOrFloating) {
    altered.push('Caixas de texto ou elementos flutuantes foram convertidos para fluxo de texto linear para preservar o conteúdo');
  }

  const unsupported: string[] = [];
  if (hasChartsOrSmartArt) {
    unsupported.push('Gráficos vetoriais / SmartArt embutidos não são editáveis nativamente no editor literário');
  }

  const paginationNotes: string[] = [
    'Paginação calculada por medição real diretamente nas folhas do editor com as dimensões, margens e tipografia original do documento.',
    sections.length > 1
      ? `Foram detectadas ${sections.length} seções distintas com configurações próprias de página/cabeçalho.`
      : 'Configuração de seção única aplicada automaticamente às folhas do editor.',
  ];

  const sectionKind: DocumentModel['sectionKind'] = coverDetected
    ? 'cover'
    : tocDetected && tocEntries.length > 0 && sections.length === 1
      ? 'frontmatter'
      : 'body';

  const documentModel: DocumentModel = {
    sections,
    styles: stylesMeta,
    tocEntries,
    hasImportedToc: tocDetected,
    footnotes: footnotesList,
    images: importedImages,
    usedFonts: Array.from(usedFontsSet),
    pageBgColor,
    docDefaults: effectiveDocDefaults,
    preserveOriginalFormatting: true,
    sourceFormat: 'docx',
    sectionKind,
    frontmatter: coverDetected,
    importedAt: new Date().toISOString(),
  };

  const report: DocxImportReport = {
    fileName,
    preserved,
    converted,
    altered,
    unsupported,
    paginationNotes,
    sectionsCount: sections.length,
    stylesCount: stylesMeta.length,
    footnotesCount: footnotesList.length,
    imagesCount,
    tablesCount,
    tocDetected,
  };

  return {
    title: baseTitle,
    html: finalHtml,
    documentModel,
    report,
  };
}

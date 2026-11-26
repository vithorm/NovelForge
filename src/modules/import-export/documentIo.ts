import mammoth from 'mammoth';
import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import {
  AlignmentType,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  TableOfContents,
  TextRun,
  convertMillimetersToTwip,
} from 'docx';
import type { Chapter, ExportConfig, Project } from '../../types/novelforge';

export interface ImportedDocumentResult {
  title: string;
  html: string;
  warnings: string[];
}

export async function importDocumentFile(file: File): Promise<ImportedDocumentResult> {
  const name = file.name;
  const ext = name.split('.').pop()?.toLowerCase() ?? 'txt';
  const baseTitle = name.replace(/\.[^.]+$/, '');

  if (ext === 'docx') {
    const arrayBuffer = await file.arrayBuffer();
    const res = await mammoth.convertToHtml({ arrayBuffer });
    return {
      title: baseTitle,
      html: res.value || '<p></p>',
      warnings: res.messages.map((m) => m.message),
    };
  }

  if (ext === 'odt') {
    const arrayBuffer = await file.arrayBuffer();
    const html = await parseOdtToHtml(arrayBuffer);
    return { title: baseTitle, html, warnings: [] };
  }

  const rawText = await file.text();

  if (ext === 'rtf') {
    return { title: baseTitle, html: parseRtfToHtml(rawText), warnings: [] };
  }

  if (ext === 'html' || ext === 'htm') {
    const doc = new DOMParser().parseFromString(rawText, 'text/html');
    doc.querySelectorAll('script, style, link, meta').forEach((el) => el.remove());
    return { title: baseTitle, html: doc.body.innerHTML || '<p></p>', warnings: [] };
  }

  if (ext === 'md' || ext === 'markdown') {
    return { title: baseTitle, html: markdownToHtml(rawText), warnings: [] };
  }

  const paras = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br />')}</p>`)
    .join('');
  return { title: baseTitle, html: paras || '<p></p>', warnings: [] };
}

async function parseOdtToHtml(buffer: ArrayBuffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const contentFile = zip.file('content.xml');
  if (!contentFile) return '<p></p>';
  const xmlStr = await contentFile.async('string');
  const xml = new DOMParser().parseFromString(xmlStr, 'application/xml');
  const body = xml.getElementsByTagName('office:text')[0];
  if (!body) return '<p></p>';

  const parts: string[] = [];
  for (const node of Array.from(body.children)) {
    const tag = node.tagName;
    if (tag === 'text:h') {
      const level = Math.min(3, Math.max(1, Number(node.getAttribute('text:outline-level') || '1')));
      parts.push(`<h${level}>${escapeHtml(node.textContent || '')}</h${level}>`);
    } else if (tag === 'text:p') {
      const txt = node.textContent || '';
      parts.push(`<p>${escapeHtml(txt)}</p>`);
    } else if (tag === 'text:list') {
      const items = Array.from(node.getElementsByTagName('text:list-item')).map(
        (li) => `<li>${escapeHtml(li.textContent || '')}</li>`
      );
      parts.push(`<ul>${items.join('')}</ul>`);
    }
  }
  return parts.join('') || '<p></p>';
}

function parseRtfToHtml(rtf: string): string {
  const cleaned = rtf
    .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict|object)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '')
    .replace(/\\par\b/g, '\n')
    .replace(/\\line\b/g, '\n')
    .replace(/\\'([0-9a-fA-F]{2})/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      try {
        return new TextDecoder('windows-1252').decode(new Uint8Array([code]));
      } catch {
        return String.fromCharCode(code);
      }
    })
    .replace(/\\u(-?\d+)\??/g, (_m, n) => {
      const code = Number(n);
      return String.fromCharCode(code < 0 ? code + 65536 : code);
    })
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .trim();

  return (
    cleaned
      .split(/\n+/)
      .filter((l) => l.trim().length > 0)
      .map((l) => `<p>${escapeHtml(l.trim())}</p>`)
      .join('') || '<p></p>'
  );
}

function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('### ')) {
      out.push(`<h3>${inlineMd(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith('## ')) {
      out.push(`<h2>${inlineMd(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith('# ')) {
      out.push(`<h1>${inlineMd(trimmed.slice(2))}</h1>`);
    } else if (trimmed.startsWith('> ')) {
      out.push(`<blockquote><p>${inlineMd(trimmed.slice(2))}</p></blockquote>`);
    } else if (trimmed === '---' || trimmed === '***') {
      out.push('<hr />');
    } else {
      out.push(`<p>${inlineMd(trimmed)}</p>`);
    }
  }
  return out.join('') || '<p></p>';
}

function inlineMd(s: string): string {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/__(.+?)__/g, '<u>$1</u>');
}

interface ParsedBlock {
  tag: 'h1' | 'h2' | 'h3' | 'p' | 'blockquote' | 'hr' | 'li';
  runs: Array<{ text: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean }>;
  align?: 'left' | 'center' | 'right' | 'justify';
}

function htmlToBlocks(html: string): ParsedBlock[] {
  const doc = new DOMParser().parseFromString(html || '<p></p>', 'text/html');
  const blocks: ParsedBlock[] = [];

  const extractRuns = (
    node: Node,
    fmt: { bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean } = {}
  ): ParsedBlock['runs'] => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.textContent ?? '';
      return txt ? [{ text: txt, ...fmt }] : [];
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return [];
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') return [{ text: '\n', ...fmt }];
    const nextFmt = {
      bold: fmt.bold || tag === 'strong' || tag === 'b',
      italic: fmt.italic || tag === 'em' || tag === 'i',
      underline: fmt.underline || tag === 'u',
      strike: fmt.strike || tag === 's' || tag === 'del',
    };
    const runs: ParsedBlock['runs'] = [];
    for (const child of Array.from(el.childNodes)) {
      runs.push(...extractRuns(child, nextFmt));
    }
    return runs;
  };

  for (const el of Array.from(doc.body.children)) {
    const tag = el.tagName.toLowerCase();
    const alignAttr = (el as HTMLElement).style?.textAlign as ParsedBlock['align'] | undefined;
    if (tag === 'hr') {
      blocks.push({ tag: 'hr', runs: [] });
    } else if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      blocks.push({ tag, runs: extractRuns(el), align: alignAttr });
    } else if (tag === 'blockquote') {
      blocks.push({ tag: 'blockquote', runs: extractRuns(el, { italic: true }), align: alignAttr });
    } else if (tag === 'ul' || tag === 'ol') {
      for (const li of Array.from(el.querySelectorAll('li'))) {
        blocks.push({ tag: 'li', runs: extractRuns(li) });
      }
    } else {
      blocks.push({ tag: 'p', runs: extractRuns(el), align: alignAttr });
    }
  }
  return blocks;
}

function getPageDimensionsMm(pageSize: ExportConfig['pageSize']): { width: number; height: number } {
  switch (pageSize) {
    case 'A4':
      return { width: 210, height: 297 };
    case 'Letter':
      return { width: 215.9, height: 279.4 };
    case 'LightNovel':
      return { width: 140, height: 210 };
    case 'A5':
    default:
      return { width: 148, height: 210 };
  }
}

export async function exportManuscriptBlob(
  project: Project,
  chapters: Chapter[],
  config: ExportConfig
): Promise<{ blob: Blob; fileName: string }> {
  const safeSlug = project.name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48) || 'NovelForge';

  if (config.format === 'docx') {
    const dims = getPageDimensionsMm(config.pageSize);
    const children: Array<Paragraph | TableOfContents> = [];

    children.push(
      new Paragraph({
        text: project.name,
        heading: HeadingLevel.TITLE,
        alignment: AlignmentType.CENTER,
        spacing: { before: 1200, after: 400 },
      })
    );
    if (project.synopsis) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 600 },
          children: [new TextRun({ text: project.synopsis, italics: true, font: config.fontFamily, size: config.fontSizePt * 2 })],
        })
      );
    }

    if (config.includeTableOfContents) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
      children.push(
        new Paragraph({
          text: 'Sumário',
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 240 },
        })
      );
      children.push(new TableOfContents('Sumário', { hyperlink: true, headingStyleRange: '1-3' }));
    }

    chapters.forEach((ch, idx) => {
      if (config.startChaptersOnNewPage || idx === 0) {
        children.push(new Paragraph({ children: [new PageBreak()] }));
      }
      const blocks = htmlToBlocks(ch.contentHtml);
      for (const blk of blocks) {
        if (blk.tag === 'hr') {
          children.push(new Paragraph({ children: [new PageBreak()] }));
          continue;
        }
        const heading =
          blk.tag === 'h1'
            ? HeadingLevel.HEADING_1
            : blk.tag === 'h2'
            ? HeadingLevel.HEADING_2
            : blk.tag === 'h3'
            ? HeadingLevel.HEADING_3
            : undefined;
        const align =
          blk.align === 'center'
            ? AlignmentType.CENTER
            : blk.align === 'right'
            ? AlignmentType.RIGHT
            : blk.align === 'justify'
            ? AlignmentType.JUSTIFIED
            : AlignmentType.LEFT;

        children.push(
          new Paragraph({
            heading,
            alignment: align,
            indent:
              blk.tag === 'p' && config.firstLineIndentCm > 0
                ? { firstLine: convertMillimetersToTwip(config.firstLineIndentCm * 10) }
                : undefined,
            spacing: {
              line: Math.round(config.lineHeight * 240),
              after: 120,
            },
            children:
              blk.runs.length > 0
                ? blk.runs.map(
                    (r) =>
                      new TextRun({
                        text: r.text,
                        bold: r.bold,
                        italics: r.italic,
                        underline: r.underline ? {} : undefined,
                        strike: r.strike,
                        font: config.fontFamily,
                        size:
                          blk.tag === 'h1'
                            ? (config.fontSizePt + 6) * 2
                            : blk.tag === 'h2'
                            ? (config.fontSizePt + 3) * 2
                            : config.fontSizePt * 2,
                      })
                  )
                : [new TextRun('')],
          })
        );
      }
    });

    const doc = new Document({
      title: project.name,
      description: project.synopsis,
      sections: [
        {
          properties: {
            page: {
              size: {
                width: convertMillimetersToTwip(dims.width),
                height: convertMillimetersToTwip(dims.height),
              },
              margin: {
                top: convertMillimetersToTwip(config.marginMm.top),
                bottom: convertMillimetersToTwip(config.marginMm.bottom),
                left: convertMillimetersToTwip(config.marginMm.left),
                right: convertMillimetersToTwip(config.marginMm.right),
              },
            },
          },
          headers: config.headerText
            ? {
                default: new Header({
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [new TextRun({ text: config.headerText, size: 18, color: '78716C' })],
                    }),
                  ],
                }),
              }
            : undefined,
          footers:
            config.includePageNumbers || config.footerText
              ? {
                  default: new Footer({
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [
                          ...(config.footerText ? [new TextRun({ text: `${config.footerText}  ·  `, size: 18, color: '78716C' })] : []),
                          ...(config.includePageNumbers ? [new TextRun({ children: [PageNumber.CURRENT], size: 18 })] : []),
                        ],
                      }),
                    ],
                  }),
                }
              : undefined,
          children,
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    return { blob, fileName: `${safeSlug}.docx` };
  }

  if (config.format === 'pdf') {
    const dims = getPageDimensionsMm(config.pageSize);
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [dims.width, dims.height],
    });

    const usableWidth = dims.width - config.marginMm.left - config.marginMm.right;
    const lineStepMm = config.fontSizePt * 0.3527 * config.lineHeight;
    let y = config.marginMm.top;
    let pageNum = 1;

    const addHeaderFooter = (pNum: number) => {
      pdf.setFont('times', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(120, 113, 108);
      if (config.headerText) {
        pdf.text(config.headerText, dims.width - config.marginMm.right, Math.max(10, config.marginMm.top - 7), {
          align: 'right',
        });
      }
      if (config.includePageNumbers || config.footerText) {
        const footerStr = [config.footerText, config.includePageNumbers ? String(pNum) : ''].filter(Boolean).join(' · ');
        pdf.text(footerStr, dims.width / 2, dims.height - Math.max(8, config.marginMm.bottom - 10), {
          align: 'center',
        });
      }
      pdf.setTextColor(28, 25, 23);
    };

    pdf.setFont('times', 'bold');
    pdf.setFontSize(22);
    pdf.text(project.name, dims.width / 2, dims.height * 0.38, { align: 'center', maxWidth: usableWidth });
    if (project.synopsis) {
      pdf.setFont('times', 'italic');
      pdf.setFontSize(11);
      pdf.text(project.synopsis, dims.width / 2, dims.height * 0.48, { align: 'center', maxWidth: usableWidth * 0.85 });
    }
    addHeaderFooter(pageNum);

    for (const ch of chapters) {
      pdf.addPage([dims.width, dims.height]);
      pageNum++;
      y = config.marginMm.top;
      addHeaderFooter(pageNum);

      const blocks = htmlToBlocks(ch.contentHtml);
      for (const blk of blocks) {
        if (blk.tag === 'hr') {
          pdf.addPage([dims.width, dims.height]);
          pageNum++;
          y = config.marginMm.top;
          addHeaderFooter(pageNum);
          continue;
        }
        const rawText = blk.runs.map((r) => r.text).join('').trim();
        if (!rawText) continue;

        if (blk.tag === 'h1' || blk.tag === 'h2' || blk.tag === 'h3') {
          pdf.setFont('times', 'bold');
          const sz = blk.tag === 'h1' ? config.fontSizePt + 5 : blk.tag === 'h2' ? config.fontSizePt + 2 : config.fontSizePt + 1;
          pdf.setFontSize(sz);
          y += 3;
          const wrapped = pdf.splitTextToSize(rawText, usableWidth);
          for (const line of wrapped) {
            if (y > dims.height - config.marginMm.bottom) {
              pdf.addPage([dims.width, dims.height]);
              pageNum++;
              y = config.marginMm.top;
              addHeaderFooter(pageNum);
            }
            pdf.text(line, config.marginMm.left, y);
            y += lineStepMm * 1.15;
          }
          y += 2;
        } else {
          pdf.setFont('times', blk.tag === 'blockquote' ? 'italic' : 'normal');
          pdf.setFontSize(config.fontSizePt);
          const indentMm = blk.tag === 'p' ? config.firstLineIndentCm * 10 : 6;
          const wrapped: string[] = pdf.splitTextToSize(rawText, usableWidth - (blk.tag === 'p' ? 0 : 6));
          wrapped.forEach((line, li) => {
            if (y > dims.height - config.marginMm.bottom) {
              pdf.addPage([dims.width, dims.height]);
              pageNum++;
              y = config.marginMm.top;
              addHeaderFooter(pageNum);
            }
            const x = config.marginMm.left + (li === 0 && blk.tag === 'p' ? indentMm : blk.tag === 'blockquote' ? 6 : 0);
            pdf.text(line, x, y);
            y += lineStepMm;
          });
          y += 1.8;
        }
      }
    }

    return { blob: pdf.output('blob'), fileName: `${safeSlug}.pdf` };
  }

  if (config.format === 'odt') {
    const zip = new JSZip();
    zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
    zip.file(
      'META-INF/manifest.xml',
      `<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>`
    );
    const bodyXml = chapters
      .map((ch) =>
        htmlToBlocks(ch.contentHtml)
          .map((blk) => {
            const text = escapeXml(blk.runs.map((r) => r.text).join(''));
            if (blk.tag === 'h1' || blk.tag === 'h2' || blk.tag === 'h3') {
              return `<text:h text:outline-level="${blk.tag.slice(1)}">${text}</text:h>`;
            }
            return `<text:p>${text}</text:p>`;
          })
          .join('')
      )
      .join('');
    zip.file(
      'content.xml',
      `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:text><text:h text:outline-level="1">${escapeXml(
        project.name
      )}</text:h>${bodyXml}</office:text></office:body></office:document-content>`
    );
    const blob = await zip.generateAsync({ type: 'blob' });
    return { blob, fileName: `${safeSlug}.odt` };
  }

  if (config.format === 'rtf') {
    const bodyRtf = chapters
      .map((ch) =>
        htmlToBlocks(ch.contentHtml)
          .map((blk) => {
            const txt = rtfEscape(blk.runs.map((r) => r.text).join(''));
            if (blk.tag === 'h1') return `\\pard\\sb240\\sa120\\b\\fs36 ${txt}\\b0\\fs24\\par\n`;
            if (blk.tag === 'h2') return `\\pard\\sb200\\sa100\\b\\fs28 ${txt}\\b0\\fs24\\par\n`;
            return `\\pard\\fi720\\sa120 ${txt}\\par\n`;
          })
          .join('')
      )
      .join('\\page\n');
    const rtfDoc = `{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0 ${config.fontFamily};}}\\fs24\n${bodyRtf}}`;
    return { blob: new Blob([rtfDoc], { type: 'application/rtf' }), fileName: `${safeSlug}.rtf` };
  }

  if (config.format === 'html') {
    const bodyHtml = chapters.map((ch) => `<section class="chapter">${ch.contentHtml}</section>`).join('<hr class="page-break" />');
    const htmlDoc = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(
      project.name
    )}</title><style>body{font-family:${config.fontFamily},serif;font-size:${config.fontSizePt}pt;line-height:${
      config.lineHeight
    };max-width:42em;margin:3rem auto;padding:0 1.5rem;color:#1c1917;}p{text-indent:${
      config.firstLineIndentCm
    }cm;margin:0 0 0.7em;}h1,h2,h3{text-indent:0;}.page-break{page-break-after:always;border:none;border-top:1px dashed #d6d3d1;margin:2rem 0;}</style></head><body><h1>${escapeHtml(
      project.name
    )}</h1>${bodyHtml}</body></html>`;
    return { blob: new Blob([htmlDoc], { type: 'text/html;charset=utf-8' }), fileName: `${safeSlug}.html` };
  }

  if (config.format === 'md') {
    const mdParts = [`# ${project.name}\n`];
    for (const ch of chapters) {
      for (const blk of htmlToBlocks(ch.contentHtml)) {
        const txt = blk.runs
          .map((r) => {
            let t = r.text;
            if (r.bold) t = `**${t}**`;
            if (r.italic) t = `*${t}*`;
            return t;
          })
          .join('');
        if (blk.tag === 'h1') mdParts.push(`# ${txt}\n`);
        else if (blk.tag === 'h2') mdParts.push(`## ${txt}\n`);
        else if (blk.tag === 'h3') mdParts.push(`### ${txt}\n`);
        else if (blk.tag === 'blockquote') mdParts.push(`> ${txt}\n`);
        else if (blk.tag === 'hr') mdParts.push(`---\n`);
        else mdParts.push(`${txt}\n`);
      }
    }
    return { blob: new Blob([mdParts.join('\n')], { type: 'text/markdown;charset=utf-8' }), fileName: `${safeSlug}.md` };
  }

  const txtParts = [`${project.name}\n${'='.repeat(project.name.length)}\n`];
  for (const ch of chapters) {
    txtParts.push(ch.contentText + '\n');
  }
  return { blob: new Blob([txtParts.join('\n\n')], { type: 'text/plain;charset=utf-8' }), fileName: `${safeSlug}.txt` };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function rtfEscape(s: string): string {
  let out = '';
  for (const ch of s) {
    const code = ch.charCodeAt(0);
    if (ch === '\\' || ch === '{' || ch === '}') out += '\\' + ch;
    else if (code > 127) out += `\\u${code}?`;
    else out += ch;
  }
  return out;
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

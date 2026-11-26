import { Extension, Node, mergeAttributes, textInputRule } from '@tiptap/core';
import { FontFamily } from '@tiptap/extension-font-family';
import { formatCssFontFamily, normalizeFontName } from './fontCatalog';

export const QuotedFontFamily = FontFamily.extend({
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          fontFamily: {
            default: null,
            parseHTML: (element: HTMLElement) => {
              const raw = element.style.fontFamily || element.getAttribute('style')?.match(/font-family\s*:\s*([^;]+)/i)?.[1] || '';
              const clean = normalizeFontName(raw);
              return clean || null;
            },
            renderHTML: (attributes: { fontFamily?: string | null }) => {
              if (!attributes.fontFamily) return {};
              const formatted = formatCssFontFamily(attributes.fontFamily);
              return formatted ? { style: `font-family: ${formatted}` } : {};
            },
          },
        },
      },
    ];
  },
});

export const ParagraphFormatting = Extension.create({
  name: 'paragraphFormatting',

  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          letterSpacing: {
            default: null,
            parseHTML: (el) => el.style.letterSpacing || null,
            renderHTML: (attrs) =>
              attrs.letterSpacing ? { style: `letter-spacing: ${attrs.letterSpacing}` } : {},
          },
          scaleX: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-nf-scalex') || null,
            renderHTML: (attrs) =>
              attrs.scaleX
                ? {
                    'data-nf-scalex': attrs.scaleX,
                    style: `display: inline-block; transform: scaleX(${attrs.scaleX}); transform-origin: left center`,
                  }
                : {},
          },
        },
      },
      {
        types: ['paragraph', 'heading', 'tableCell', 'tableHeader', 'blockquote'],
        attributes: {
          fontFamily: {
            default: null,
            parseHTML: (el) => {
              const raw = el.style.fontFamily || el.getAttribute('style')?.match(/font-family\s*:\s*([^;]+)/i)?.[1] || '';
              return normalizeFontName(raw) || null;
            },
            renderHTML: (attrs) => {
              if (!attrs.fontFamily) return {};
              const formatted = formatCssFontFamily(attrs.fontFamily);
              return formatted ? { style: `font-family: ${formatted}` } : {};
            },
          },
          fontSize: {
            default: null,
            parseHTML: (el) => el.style.fontSize || null,
            renderHTML: (attrs) => (attrs.fontSize ? { style: `font-size: ${attrs.fontSize}` } : {}),
          },
        },
      },
      {
        types: ['paragraph', 'heading'],
        attributes: {
          textIndent: {
            default: null,
            parseHTML: (el) => el.style.textIndent || null,
            renderHTML: (attrs) => (attrs.textIndent ? { style: `text-indent: ${attrs.textIndent}` } : {}),
          },
          marginTop: {
            default: null,
            parseHTML: (el) => el.style.marginTop || null,
            renderHTML: (attrs) => (attrs.marginTop ? { style: `margin-top: ${attrs.marginTop}` } : {}),
          },
          marginBottom: {
            default: null,
            parseHTML: (el) => el.style.marginBottom || null,
            renderHTML: (attrs) => (attrs.marginBottom ? { style: `margin-bottom: ${attrs.marginBottom}` } : {}),
          },
          marginLeft: {
            default: null,
            parseHTML: (el) => el.style.marginLeft || null,
            renderHTML: (attrs) => (attrs.marginLeft ? { style: `margin-left: ${attrs.marginLeft}` } : {}),
          },
          marginRight: {
            default: null,
            parseHTML: (el) => el.style.marginRight || null,
            renderHTML: (attrs) => (attrs.marginRight ? { style: `margin-right: ${attrs.marginRight}` } : {}),
          },
          paddingTop: {
            default: null,
            parseHTML: (el) => el.style.paddingTop || null,
            renderHTML: (attrs) => (attrs.paddingTop ? { style: `padding-top: ${attrs.paddingTop}` } : {}),
          },
          paddingRight: {
            default: null,
            parseHTML: (el) => el.style.paddingRight || null,
            renderHTML: (attrs) => (attrs.paddingRight ? { style: `padding-right: ${attrs.paddingRight}` } : {}),
          },
          paddingLeft: {
            default: null,
            parseHTML: (el) => el.style.paddingLeft || null,
            renderHTML: (attrs) => (attrs.paddingLeft ? { style: `padding-left: ${attrs.paddingLeft}` } : {}),
          },
          paddingBottom: {
            default: null,
            parseHTML: (el) => el.style.paddingBottom || null,
            renderHTML: (attrs) => (attrs.paddingBottom ? { style: `padding-bottom: ${attrs.paddingBottom}` } : {}),
          },
          lineHeight: {
            default: null,
            parseHTML: (el) => el.style.lineHeight || null,
            renderHTML: (attrs) => (attrs.lineHeight ? { style: `line-height: ${attrs.lineHeight}` } : {}),
          },
          lineRule: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-line-rule') || null,
            renderHTML: (attrs) => (attrs.lineRule ? { 'data-line-rule': attrs.lineRule } : {}),
          },
          letterSpacing: {
            default: null,
            parseHTML: (el) => el.style.letterSpacing || null,
            renderHTML: (attrs) =>
              attrs.letterSpacing ? { style: `letter-spacing: ${attrs.letterSpacing}` } : {},
          },
          backgroundColor: {
            default: null,
            parseHTML: (el) => el.style.backgroundColor || null,
            renderHTML: (attrs) =>
              attrs.backgroundColor ? { style: `background-color: ${attrs.backgroundColor}` } : {},
          },
          borderBottom: {
            default: null,
            parseHTML: (el) => el.style.borderBottom || null,
            renderHTML: (attrs) =>
              attrs.borderBottom ? { style: `border-bottom: ${attrs.borderBottom}` } : {},
          },
          borderTop: {
            default: null,
            parseHTML: (el) => el.style.borderTop || null,
            renderHTML: (attrs) => (attrs.borderTop ? { style: `border-top: ${attrs.borderTop}` } : {}),
          },
          borderLeft: {
            default: null,
            parseHTML: (el) => el.style.borderLeft || null,
            renderHTML: (attrs) => (attrs.borderLeft ? { style: `border-left: ${attrs.borderLeft}` } : {}),
          },
          borderRight: {
            default: null,
            parseHTML: (el) => el.style.borderRight || null,
            renderHTML: (attrs) => (attrs.borderRight ? { style: `border-right: ${attrs.borderRight}` } : {}),
          },
          keepNext: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-keep-next') || null,
            renderHTML: (attrs) => (attrs.keepNext ? { 'data-keep-next': attrs.keepNext } : {}),
          },
          keepLines: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-keep-lines') || null,
            renderHTML: (attrs) => (attrs.keepLines ? { 'data-keep-lines': attrs.keepLines } : {}),
          },
          pageBreakBefore: {
            default: null,
            parseHTML: (el) =>
              el.getAttribute('data-page-break-before') ||
              (el.style.pageBreakBefore === 'always' || el.style.breakBefore === 'page' ? 'true' : null),
            renderHTML: (attrs) =>
              attrs.pageBreakBefore === 'true'
                ? { 'data-page-break-before': 'true', style: 'page-break-before: always; break-before: page' }
                : {},
          },
          literaryStyle: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-literary-style') || null,
            renderHTML: (attrs) => (attrs.literaryStyle ? { 'data-literary-style': attrs.literaryStyle } : {}),
          },
          outlineLevel: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-outline-level') || null,
            renderHTML: (attrs) => (attrs.outlineLevel ? { 'data-outline-level': attrs.outlineLevel } : {}),
          },
          bookmarkId: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-bookmark-id') || el.getAttribute('id') || null,
            renderHTML: (attrs) =>
              attrs.bookmarkId ? { 'data-bookmark-id': attrs.bookmarkId, id: attrs.bookmarkId } : {},
          },
          isTocHeading: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-toc-heading') || null,
            renderHTML: (attrs) => (attrs.isTocHeading ? { 'data-toc-heading': attrs.isTocHeading } : {}),
          },
          tocLevel: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-toc-level') || null,
            renderHTML: (attrs) =>
              attrs.tocLevel
                ? { 'data-toc-level': attrs.tocLevel, class: 'nf-toc-line' }
                : {},
          },
          tocPage: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-toc-page') || null,
            renderHTML: (attrs) => (attrs.tocPage ? { 'data-toc-page': attrs.tocPage } : {}),
          },
          tocAnchor: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-toc-anchor') || null,
            renderHTML: (attrs) => (attrs.tocAnchor ? { 'data-toc-anchor': attrs.tocAnchor } : {}),
          },
          tocLeader: {
            default: null,
            parseHTML: (el) => el.getAttribute('data-toc-leader') || null,
            renderHTML: (attrs) => (attrs.tocLeader ? { 'data-toc-leader': attrs.tocLeader } : {}),
          },
        },
      },
      {
        types: ['tableCell', 'tableHeader'],
        attributes: {
          backgroundColor: {
            default: null,
            parseHTML: (el) => el.style.backgroundColor || null,
            renderHTML: (attrs) =>
              attrs.backgroundColor ? { style: `background-color: ${attrs.backgroundColor}` } : {},
          },
          colwidth: {
            default: null,
            parseHTML: (el) => {
              const w = el.getAttribute('data-colwidth');
              return w ? w.split(',').map((n) => Number(n)) : null;
            },
            renderHTML: (attrs) =>
              Array.isArray(attrs.colwidth) && attrs.colwidth.length > 0
                ? { 'data-colwidth': attrs.colwidth.join(',') }
                : {},
          },
        },
      },
    ];
  },
});

export const SectionBreakNode = Node.create({
  name: 'sectionBreak',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      kind: {
        default: 'page',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-section-break]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const kind = HTMLAttributes.kind || 'page';
    if (kind === 'page') {
      return [
        'div',
        mergeAttributes(HTMLAttributes, {
          'data-section-break': 'page',
          class: 'nf-section-break-pill nf-page-break-subtle',
          title: 'Quebra de página',
        }),
      ];
    }
    const label = kind === 'section' ? 'Quebra de seção' : 'Quebra de coluna';
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-section-break': kind,
        class: 'nf-section-break-pill',
      }),
      label,
    ];
  },
});

export const FootnoteNode = Node.create({
  name: 'footnoteMarker',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return {
      noteText: { default: '' },
      kind: { default: 'footnote' },
      num: { default: 1 },
    };
  },

  parseHTML() {
    return [{ tag: 'sup[data-footnote]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'sup',
      mergeAttributes(HTMLAttributes, {
        'data-footnote': HTMLAttributes.kind,
        title: HTMLAttributes.noteText,
        class:
          'mx-0.5 cursor-help rounded bg-sky-500/15 px-1 text-[10px] font-semibold text-sky-700 dark:text-sky-300',
      }),
      `[${HTMLAttributes.kind === 'endnote' ? 'Fim ' : ''}${HTMLAttributes.num}]`,
    ];
  },
});

/**
 * Editorial keyboard shortcuts and typography auto-completion:
 * - Ctrl+Enter / Cmd+Enter inserts a clean page break (sectionBreak kind='page')
 * - Typing three hyphens `---` automatically converts to an em-dash `—` (travessão)
 */
export const EditorialShortcutsExtension = Extension.create({
  name: 'editorialShortcuts',
  priority: 1000,

  addKeyboardShortcuts() {
    return {
      'Mod-Enter': () =>
        this.editor
          .chain()
          .focus()
          .insertContent({ type: 'sectionBreak', attrs: { kind: 'page' } })
          .run(),
    };
  },

  addInputRules() {
    return [
      textInputRule({
        find: /---$/,
        replace: '—',
      }),
    ];
  },
});

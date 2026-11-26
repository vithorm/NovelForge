import React, { useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronDown,
  Columns2,
  Eraser,
  FilePlus2,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  MoveVertical,
  Quote,
  Redo2,
  Search,
  SeparatorHorizontal,
  SplitSquareHorizontal,
  Strikethrough,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { DocumentDefaultsMeta, LiteraryStyleConfig, LiteraryStyleId, NovelForgeSettings } from '../../types/novelforge';
import { ALL_STANDARD_FONT_NAMES, normalizeFontName } from './fontCatalog';
import { SpacingPopover } from './SpacingPopover';

export const LITERARY_FONTS = ALL_STANDARD_FONT_NAMES;

interface FormattingToolbarProps {
  editor: Editor | null;
  settings: NovelForgeSettings;
  docDefaults?: DocumentDefaultsMeta;
  styles: LiteraryStyleConfig[];
  hasExistingToc: boolean;
  isSpeaking: boolean;
  onToggleSpeak: () => void;
  onOpenFindReplace: () => void;
  onOpenFontPicker: () => void;
  onOpenInsertImage: () => void;
  onOpenTocModal: () => void;
  onInsertFootnote: (kind: 'footnote' | 'endnote') => void;
  onApplyStyleGlobally: (styleId: LiteraryStyleId) => void;
}

export const FormattingToolbar: React.FC<FormattingToolbarProps> = ({
  editor,
  settings,
  docDefaults,
  styles,
  hasExistingToc,
  isSpeaking,
  onToggleSpeak,
  onOpenFindReplace,
  onOpenFontPicker,
  onOpenInsertImage,
  onOpenTocModal,
  onInsertFootnote,
  onApplyStyleGlobally,
}) => {
  const [showSpacing, setShowSpacing] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  if (!editor) return null;

  const activeFont =
    normalizeFontName(editor.getAttributes('textStyle').fontFamily || '') ||
    normalizeFontName(docDefaults?.fontFamily || '') ||
    normalizeFontName(settings.editorFont) ||
    'Source Serif 4';

  const activeFontSize =
    editor.getAttributes('textStyle').fontSize ||
    (docDefaults?.fontSizePt ? `${docDefaults.fontSizePt}pt` : `${settings.fontSizePx}px`);

  const activeNodeType = editor.isActive('heading') ? 'heading' : 'paragraph';
  const activeLineHeight =
    editor.getAttributes(activeNodeType).lineHeight ||
    editor.getAttributes('textStyle').lineHeight ||
    (docDefaults?.lineHeight ? String(docDefaults.lineHeight) : String(settings.lineHeight));

  const applyLiteraryStyle = (styleId: LiteraryStyleId) => {
    const style = styles.find((s) => s.id === styleId);
    if (!style) return;
    const chain = editor.chain().focus();
    const isHeading =
      styleId === 'chapter_title' ||
      styleId === 'book_title' ||
      styleId === 'volume_title' ||
      styleId === 'subtitle';
    const isBlockquote = styleId === 'quote' || styleId === 'epigraph';

    if (styleId === 'book_title' || styleId === 'volume_title' || styleId === 'chapter_title') {
      chain.setHeading({ level: 1 });
    } else if (styleId === 'subtitle') {
      chain.setHeading({ level: 2 });
    } else if (isBlockquote) {
      if (!editor.isActive('blockquote')) chain.setBlockquote();
    } else {
      chain.setParagraph();
    }

    const nodeType = isHeading ? 'heading' : isBlockquote ? 'blockquote' : 'paragraph';
    chain
      .setFontFamily(style.fontFamily)
      .setFontSize(style.fontSize)
      .updateAttributes(nodeType, {
        lineHeight: String(style.lineHeight),
        lineRule: 'auto',
        textIndent: style.textIndent,
        marginBottom: style.marginBottom,
        literaryStyle: styleId,
      });
    if (styleId === 'book_title' || styleId === 'volume_title') {
      chain.setTextAlign('center');
    } else if (styleId === 'epigraph') {
      chain.setTextAlign('right');
    }
    if (style.italic) chain.setItalic();
    else if (editor.isActive('italic')) chain.unsetItalic();
    if (style.bold) chain.setBold();
    else if (editor.isActive('bold')) chain.unsetBold();
    chain.run();
  };

  const transformSelectionCase = (mode: 'upper' | 'lower' | 'title') => {
    const { from, to } = editor.state.selection;
    if (from === to) return;
    const selected = editor.state.doc.textBetween(from, to, '\n');
    if (!selected) return;
    let next = selected;
    if (mode === 'upper') {
      next = selected.toLocaleUpperCase('pt-BR');
    } else if (mode === 'lower') {
      next = selected.toLocaleLowerCase('pt-BR');
    } else {
      next = selected.replace(
        /[\p{L}\p{N}]+/gu,
        (w) => w.charAt(0).toLocaleUpperCase('pt-BR') + w.slice(1).toLocaleLowerCase('pt-BR')
      );
    }
    editor.chain().focus().insertContentAt({ from, to }, next).run();
  };

  const handleApplyLink = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setShowLinkInput(false);
      return;
    }
    const normalized = /^(https?:\/\/|\/|#)/i.test(trimmed) ? trimmed : `https://${trimmed}`;
    editor.chain().focus().setLink({ href: normalized }).run();
    setLinkUrl('');
    setShowLinkInput(false);
  };

  const btnCls = (active?: boolean) =>
    `rounded p-1.5 transition-colors ${
      active
        ? 'bg-[#477DAA]/25 text-[#E8EDF3] border border-[#5D91BC]/60'
        : 'nf-muted-text border border-transparent hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]'
    }`;

  return (
    <div className="no-print nf-surface nf-border relative flex flex-wrap items-center gap-1 border-b px-3 py-1.5 text-xs">
      <button
        type="button"
        title="Desfazer (Ctrl+Z)"
        disabled={!editor.can().undo()}
        onClick={() => editor.chain().focus().undo().run()}
        className="nf-muted-text rounded p-1.5 transition-colors hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)] disabled:opacity-35"
      >
        <Undo2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Refazer (Ctrl+Y / Ctrl+Shift+Z)"
        disabled={!editor.can().redo()}
        onClick={() => editor.chain().focus().redo().run()}
        className="nf-muted-text rounded p-1.5 transition-colors hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)] disabled:opacity-35"
      >
        <Redo2 className="h-3.5 w-3.5" />
      </button>

      <div className="nf-border mx-1 h-4 w-px border-l" />

      <select
        aria-label="Estilo literário"
        defaultValue=""
        onChange={(e) => {
          const val = e.target.value as LiteraryStyleId;
          if (val) applyLiteraryStyle(val);
          e.target.value = '';
        }}
        className="nf-input h-7 rounded px-2 text-xs"
      >
        <option value="" disabled>
          Estilo literário...
        </option>
        {styles.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>

      <button
        type="button"
        title="Aplicar estilo Prosa Normal globalmente ao documento"
        onClick={() => onApplyStyleGlobally('normal')}
        className="nf-border nf-muted-text h-7 rounded border px-2 text-[11px] hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)] whitespace-nowrap"
      >
        Padronizar prosa
      </button>

      <div className="nf-border mx-1 h-4 w-px border-l" />

      {/* Professional Font Library Trigger */}
      <button
        type="button"
        title="Abrir biblioteca completa de fontes"
        onClick={onOpenFontPicker}
        className="nf-input inline-flex h-7 max-w-[165px] items-center justify-between gap-1.5 rounded px-2 text-xs hover:border-[#5D91BC]"
      >
        <span style={{ fontFamily: `"${activeFont}", sans-serif` }} className="truncate">
          {activeFont}
        </span>
        <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
      </button>

      <select
        aria-label="Tamanho da fonte"
        value={activeFontSize}
        onChange={(e) => editor.chain().focus().setFontSize(e.target.value).run()}
        className="nf-input h-7 w-16 rounded px-1 text-xs font-mono-tabular"
      >
        {Array.from(
          new Set([
            activeFontSize,
            '8pt', '9pt', '10pt', '10.5pt', '11pt', '12pt', '13pt', '14pt', '16pt', '18pt', '20pt', '24pt', '28pt', '32pt',
            '12px', '14px', '15px', '16px', '17px', '18px', '20px', '22px', '26px', '32px',
          ])
        ).map((sz) => (
          <option key={sz} value={sz}>
            {sz}
          </option>
        ))}
      </select>

      {/* Complete Line & Paragraph Spacing Popover Trigger */}
      <button
        type="button"
        title="Espaçamento entre linhas, antes/depois e recuos"
        onClick={() => setShowSpacing((v) => !v)}
        className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-mono-tabular transition-colors ${
          showSpacing
            ? 'border-[#5D91BC] bg-[#477DAA]/25 text-[#E8EDF3]'
            : 'nf-border nf-input hover:border-[#5D91BC]'
        }`}
      >
        <MoveVertical className="h-3 w-3 opacity-80" />
        <span>{String(activeLineHeight).endsWith('pt') ? activeLineHeight : `${activeLineHeight}x`}</span>
      </button>

      <div className="nf-border mx-1 h-4 w-px border-l" />

      <button type="button" title="Negrito (Ctrl+B)" onClick={() => editor.chain().focus().toggleBold().run()} className={btnCls(editor.isActive('bold'))}>
        <Bold className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Itálico (Ctrl+I)" onClick={() => editor.chain().focus().toggleItalic().run()} className={btnCls(editor.isActive('italic'))}>
        <Italic className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Sublinhado (Ctrl+U)" onClick={() => editor.chain().focus().toggleUnderline().run()} className={btnCls(editor.isActive('underline'))}>
        <UnderlineIcon className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Tachado" onClick={() => editor.chain().focus().toggleStrike().run()} className={btnCls(editor.isActive('strike'))}>
        <Strikethrough className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Sobrescrito" onClick={() => editor.chain().focus().toggleSuperscript().run()} className={btnCls(editor.isActive('superscript'))}>
        <SuperscriptIcon className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Subscrito" onClick={() => editor.chain().focus().toggleSubscript().run()} className={btnCls(editor.isActive('subscript'))}>
        <SubscriptIcon className="h-3.5 w-3.5" />
      </button>

      <label title="Cor do texto" className="inline-flex cursor-pointer items-center rounded p-1 hover:bg-[var(--nf-elevated)]">
        <span className="px-0.5 text-[11px] font-bold underline decoration-[#78B5C8]">A</span>
        <input
          type="color"
          className="sr-only"
          onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
        />
      </label>

      <button
        type="button"
        title="Realçar texto"
        onClick={() => editor.chain().focus().toggleHighlight({ color: '#fde68a' }).run()}
        className={btnCls(editor.isActive('highlight'))}
      >
        <Highlighter className="h-3.5 w-3.5" />
      </button>

      <select
        aria-label="Transformar caixa do texto selecionado"
        title="Maiúsculas / Minúsculas / Título"
        defaultValue=""
        onChange={(e) => {
          const val = e.target.value as 'upper' | 'lower' | 'title';
          if (val) transformSelectionCase(val);
          e.target.value = '';
        }}
        className="nf-input h-7 rounded px-1.5 text-[11px]"
      >
        <option value="" disabled>
          Aa
        </option>
        <option value="upper">MAIÚSCULAS</option>
        <option value="lower">minúsculas</option>
        <option value="title">Título</option>
      </select>

      <button
        type="button"
        title="Limpar formatação"
        onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
        className={btnCls(false)}
      >
        <Eraser className="h-3.5 w-3.5" />
      </button>

      <div className="nf-border mx-1 h-4 w-px border-l" />

      <button type="button" title="Título 1" onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} className={btnCls(editor.isActive('heading', { level: 1 }))}>
        <Heading1 className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Título 2" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} className={btnCls(editor.isActive('heading', { level: 2 }))}>
        <Heading2 className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Título 3" onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} className={btnCls(editor.isActive('heading', { level: 3 }))}>
        <Heading3 className="h-3.5 w-3.5" />
      </button>
      <select
        aria-label="Nível de título ou inclusão manual no sumário"
        title="Aplicar Título 1–6 ou incluir parágrafo atual manualmente no Sumário"
        value={
          editor.isActive('heading', { level: 1 })
            ? 'h:1'
            : editor.isActive('heading', { level: 2 })
            ? 'h:2'
            : editor.isActive('heading', { level: 3 })
            ? 'h:3'
            : editor.isActive('heading', { level: 4 })
            ? 'h:4'
            : editor.isActive('heading', { level: 5 })
            ? 'h:5'
            : editor.isActive('heading', { level: 6 })
            ? 'h:6'
            : editor.getAttributes('paragraph').outlineLevel !== null &&
              editor.getAttributes('paragraph').outlineLevel !== undefined &&
              editor.getAttributes('paragraph').outlineLevel !== ''
            ? `p:${editor.getAttributes('paragraph').outlineLevel}`
            : ''
        }
        onChange={(e) => {
          const val = e.target.value;
          if (!val) {
            editor.chain().focus().setParagraph().updateAttributes('paragraph', { outlineLevel: null }).run();
            return;
          }
          if (val.startsWith('h:')) {
            const lvl = Number(val.slice(2)) as 1 | 2 | 3 | 4 | 5 | 6;
            editor.chain().focus().setHeading({ level: lvl }).run();
          } else if (val.startsWith('p:')) {
            const outLvl = val.slice(2);
            editor.chain().focus().setParagraph().updateAttributes('paragraph', { outlineLevel: outLvl }).run();
          }
        }}
        className="nf-input h-7 max-w-[116px] rounded px-1.5 text-[11px]"
      >
        <option value="">Corpo (sem sumário)</option>
        <optgroup label="Estilos de Título">
          <option value="h:1">Título 1</option>
          <option value="h:2">Título 2</option>
          <option value="h:3">Título 3</option>
          <option value="h:4">Título 4</option>
          <option value="h:5">Título 5</option>
          <option value="h:6">Título 6</option>
        </optgroup>
        <optgroup label="Incluir parágrafo no Sumário">
          <option value="p:0">No Sumário · Nível 1</option>
          <option value="p:1">No Sumário · Nível 2</option>
          <option value="p:2">No Sumário · Nível 3</option>
          <option value="p:3">No Sumário · Nível 4</option>
          <option value="p:4">No Sumário · Nível 5</option>
          <option value="p:5">No Sumário · Nível 6</option>
        </optgroup>
      </select>
      <button type="button" title="Citação / Pensamento" onClick={() => editor.chain().focus().toggleBlockquote().run()} className={btnCls(editor.isActive('blockquote'))}>
        <Quote className="h-3.5 w-3.5" />
      </button>

      <div className="nf-border mx-1 h-4 w-px border-l" />

      <button type="button" title="Alinhar à esquerda" onClick={() => editor.chain().focus().setTextAlign('left').run()} className={btnCls(editor.isActive({ textAlign: 'left' }))}>
        <AlignLeft className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Centralizar" onClick={() => editor.chain().focus().setTextAlign('center').run()} className={btnCls(editor.isActive({ textAlign: 'center' }))}>
        <AlignCenter className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Alinhar à direita" onClick={() => editor.chain().focus().setTextAlign('right').run()} className={btnCls(editor.isActive({ textAlign: 'right' }))}>
        <AlignRight className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Justificar" onClick={() => editor.chain().focus().setTextAlign('justify').run()} className={btnCls(editor.isActive({ textAlign: 'justify' }))}>
        <AlignJustify className="h-3.5 w-3.5" />
      </button>

      <button type="button" title="Lista com marcadores" onClick={() => editor.chain().focus().toggleBulletList().run()} className={btnCls(editor.isActive('bulletList'))}>
        <List className="h-3.5 w-3.5" />
      </button>
      <button type="button" title="Lista numerada" onClick={() => editor.chain().focus().toggleOrderedList().run()} className={btnCls(editor.isActive('orderedList'))}>
        <ListOrdered className="h-3.5 w-3.5" />
      </button>

      <div className="nf-border mx-1 h-4 w-px border-l" />

      <button
        type="button"
        title="Inserir link"
        onClick={() => {
          setLinkUrl(editor.getAttributes('link').href || '');
          setShowLinkInput((v) => !v);
        }}
        className={btnCls(editor.isActive('link') || showLinkInput)}
      >
        <Link2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Inserir imagem (arquivo, arrastar, colar ou URL)"
        onClick={onOpenInsertImage}
        className="nf-border nf-muted-text inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium hover:border-[#5D91BC] hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)] whitespace-nowrap"
      >
        <ImagePlus className="h-3.5 w-3.5 text-[#78B5C8]" />
        Imagem
      </button>
      <button
        type="button"
        title="Inserir tabela 3x3"
        onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        className={btnCls(false)}
      >
        <TableIcon className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Inserir quebra de página (Ctrl+Enter)"
        onClick={() => editor.chain().focus().insertContent({ type: 'sectionBreak', attrs: { kind: 'page' } }).run()}
        className={btnCls(false)}
      >
        <FilePlus2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Inserir quebra de seção"
        onClick={() => editor.chain().focus().insertContent({ type: 'sectionBreak', attrs: { kind: 'section' } }).run()}
        className={btnCls(false)}
      >
        <SplitSquareHorizontal className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Inserir quebra de coluna"
        onClick={() => editor.chain().focus().insertContent({ type: 'sectionBreak', attrs: { kind: 'column' } }).run()}
        className={btnCls(false)}
      >
        <Columns2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Inserir linha divisória de cena"
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
        className={btnCls(false)}
      >
        <SeparatorHorizontal className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Inserir nota de rodapé"
        onClick={() => onInsertFootnote('footnote')}
        className="nf-muted-text h-7 rounded px-1.5 text-[11px] hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)] whitespace-nowrap"
      >
        Rodapé¹
      </button>
      <button
        type="button"
        title="Inserir nota de fim"
        onClick={() => onInsertFootnote('endnote')}
        className="nf-muted-text h-7 rounded px-1.5 text-[11px] hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)] whitespace-nowrap"
      >
        Nota fim
      </button>

      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          title="Localizar e Substituir (Ctrl+H)"
          onClick={onOpenFindReplace}
          className="nf-border nf-muted-text inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)] whitespace-nowrap"
        >
          <Search className="h-3 w-3" />
          Localizar
        </button>
        <button
          type="button"
          title="Leitura em voz alta"
          onClick={onToggleSpeak}
          className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] whitespace-nowrap transition-colors ${
            isSpeaking
              ? 'border-[#5D91BC] bg-[#477DAA]/25 text-[#E8EDF3]'
              : 'nf-border nf-muted-text hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]'
          }`}
        >
          {isSpeaking ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
          {isSpeaking ? 'Parar leitura' : 'Ouvir'}
        </button>
      </div>

      {/* Inline Spacing Popover */}
      {showSpacing && (
        <SpacingPopover
          editor={editor}
          defaultLineHeight={settings.lineHeight}
          onClose={() => setShowSpacing(false)}
        />
      )}

      {/* Inline Link Popover (replaces window.prompt) */}
      {showLinkInput && (
        <form
          onSubmit={handleApplyLink}
          className="nf-modal-glass absolute left-1/2 top-10 z-50 flex -translate-x-1/2 items-center gap-2 rounded-lg p-2.5 text-xs"
        >
          <input
            type="url"
            autoFocus
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://exemplo.com"
            className="nf-input w-64 rounded px-2 py-1 text-xs"
          />
          <button type="submit" className="nf-btn-primary rounded px-2.5 py-1 text-[11px] font-medium">
            Aplicar
          </button>
          <button
            type="button"
            onClick={() => setShowLinkInput(false)}
            className="nf-muted-text px-1.5 py-1 text-[11px] hover:text-[var(--nf-text)]"
          >
            Cancelar
          </button>
        </form>
      )}
    </div>
  );
};

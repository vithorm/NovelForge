import React, { useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  BookOpen,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTree,
  Minus,
  MoreHorizontal,
  Palette,
  Plus,
  Quote,
  Redo2,
  Search,
  SeparatorHorizontal,
  Strikethrough,
  Type,
  Underline,
  Undo2,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { NovelForgeSettings } from '../../types/novelforge';
import { InAppDialog, type InAppDialogConfig } from '../../components/InAppDialog';
import { MobileBottomSheet } from './MobileBottomSheet';

export type MobileViewMode = 'continuous' | 'paginated';

interface MobileEditorToolbarProps {
  editor: Editor | null;
  settings: NovelForgeSettings;
  mobileViewMode: MobileViewMode;
  onChangeMobileViewMode: (mode: MobileViewMode) => void;
  zoomPercent: number;
  onChangeZoom: (next: number) => void;
  isSpeaking?: boolean;
  onToggleSpeak: () => void;
  onOpenFindReplace: () => void;
  onOpenFontPicker: () => void;
  onOpenInsertImage: () => void;
  onOpenTocModal: () => void;
  onInsertFootnote: (kind: 'footnote' | 'endnote') => void;
  onUpdateSettings: (partial: Partial<NovelForgeSettings>) => Promise<void>;
}

const QUICK_COLORS = [
  { label: 'Padrão', value: '' },
  { label: 'Grafite', value: '#181B20' },
  { label: 'Azul Editorial', value: '#2563EB' },
  { label: 'Carmesim', value: '#B91C1C' },
  { label: 'Esmeralda', value: '#047857' },
  { label: 'Âmbar', value: '#B45309' },
  { label: 'Violeta', value: '#6D28D9' },
  { label: 'Cinza Suave', value: '#64748B' },
];

export const MobileEditorToolbar: React.FC<MobileEditorToolbarProps> = ({
  editor,
  settings,
  mobileViewMode,
  onChangeMobileViewMode,
  zoomPercent,
  onChangeZoom,
  isSpeaking,
  onToggleSpeak,
  onOpenFindReplace,
  onOpenFontPicker,
  onOpenInsertImage,
  onOpenTocModal,
  onInsertFootnote,
  onUpdateSettings,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const [linkDialog, setLinkDialog] = useState<InAppDialogConfig | null>(null);

  if (!editor) return null;

  // Prevent virtual keyboard dismissal & focus loss when tapping formatting buttons
  const keepFocus = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
  };

  const handleLinkTap = () => {
    const existing = editor.getAttributes('link').href || '';
    setLinkDialog({
      kind: 'prompt',
      title: 'Inserir ou editar link',
      description: 'Informe o endereço completo (https://...) para o texto selecionado. Deixe vazio para remover o link.',
      defaultValue: existing,
      placeholder: 'https://...',
      confirmLabel: 'Aplicar link',
      cancelLabel: 'Cancelar',
      onSubmit: (val) => {
        const clean = (val || '').trim();
        if (!clean) {
          editor.chain().focus().unsetLink().run();
          return;
        }
        if (/^https?:\/\//i.test(clean) || /^mailto:/i.test(clean)) {
          editor.chain().focus().setLink({ href: clean }).run();
        }
      },
    });
  };

  const btnCls = (active?: boolean) =>
    `flex h-11 min-w-[44px] shrink-0 items-center justify-center rounded-lg px-2.5 transition-colors active:scale-95 ${
      active
        ? 'bg-[var(--nf-accent)] text-[#f4f8fc]'
        : 'text-[var(--nf-text)] hover:bg-[var(--nf-elevated)]'
    }`;

  const currentFontSize = settings.fontSizePx || 17;

  return (
    <>
      <div
        className="no-print nf-surface nf-border flex h-12 shrink-0 items-center gap-0.5 overflow-x-auto border-b px-1.5 nf-no-scrollbar"
        role="toolbar"
        aria-label="Barra de formatação móvel"
      >
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          aria-label="Desfazer"
          className={`${btnCls()} disabled:opacity-35`}
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          aria-label="Refazer"
          className={`${btnCls()} disabled:opacity-35`}
        >
          <Redo2 className="h-4 w-4" />
        </button>

        <span className="mx-0.5 h-5 w-px shrink-0 bg-[var(--nf-border)]" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => editor.chain().focus().toggleBold().run()}
          aria-label="Negrito"
          className={btnCls(editor.isActive('bold'))}
        >
          <Bold className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          aria-label="Itálico"
          className={btnCls(editor.isActive('italic'))}
        >
          <Italic className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          aria-label="Sublinhado"
          className={btnCls(editor.isActive('underline'))}
        >
          <Underline className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => editor.chain().focus().toggleStrike().run()}
          aria-label="Tachado"
          className={btnCls(editor.isActive('strike'))}
        >
          <Strikethrough className="h-4 w-4" />
        </button>

        <span className="mx-0.5 h-5 w-px shrink-0 bg-[var(--nf-border)]" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          aria-label="Título 1"
          className={btnCls(editor.isActive('heading', { level: 1 }))}
        >
          <Heading1 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          aria-label="Título 2"
          className={btnCls(editor.isActive('heading', { level: 2 }))}
        >
          <Heading2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          aria-label="Lista com marcadores"
          className={btnCls(editor.isActive('bulletList'))}
        >
          <List className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          aria-label="Lista numerada"
          className={btnCls(editor.isActive('orderedList'))}
        >
          <ListOrdered className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          aria-label="Citação"
          className={btnCls(editor.isActive('blockquote'))}
        >
          <Quote className="h-4 w-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={handleLinkTap}
          aria-label="Link"
          className={btnCls(editor.isActive('link'))}
        >
          <Link2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onOpenFindReplace}
          aria-label="Localizar e substituir"
          className={btnCls(false)}
        >
          <Search className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="Mais ferramentas de formatação"
          className={btnCls(moreOpen)}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>

      <MobileBottomSheet
        open={moreOpen}
        title="Formatação, Leitura & Inserção"
        subtitle="Controles de texto, visualização e ferramentas editoriais"
        onClose={() => setMoreOpen(false)}
      >
        <div className="space-y-5 p-4 text-xs">
          {/* View Mode (Continuous vs Paginated) + Zoom */}
          <div>
            <div className="nf-muted-text mb-2 text-[11px] font-semibold uppercase tracking-wide">
              Visualização no Dispositivo
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeMobileViewMode('continuous')}
                className={`flex h-11 items-center justify-center gap-2 rounded-xl border font-medium ${
                  mobileViewMode === 'continuous'
                    ? 'border-[var(--nf-accent)] bg-[var(--nf-accent-soft)] text-[var(--nf-text)]'
                    : 'nf-border nf-surface-alt nf-muted-text'
                }`}
              >
                <FileText className="h-4 w-4" />
                Modo Contínuo
              </button>
              <button
                type="button"
                onClick={() => onChangeMobileViewMode('paginated')}
                className={`flex h-11 items-center justify-center gap-2 rounded-xl border font-medium ${
                  mobileViewMode === 'paginated'
                    ? 'border-[var(--nf-accent)] bg-[var(--nf-accent-soft)] text-[var(--nf-text)]'
                    : 'nf-border nf-surface-alt nf-muted-text'
                }`}
              >
                <BookOpen className="h-4 w-4" />
                Modo Paginado
              </button>
            </div>

            <div className="nf-surface-alt nf-border mt-2.5 flex items-center justify-between rounded-xl border px-3 py-1.5">
              <span className="nf-muted-text font-medium">Zoom da página</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onChangeZoom(Math.max(60, zoomPercent - 10))}
                  className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-[var(--nf-elevated)]"
                  aria-label="Diminuir zoom"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="w-12 text-center font-mono-tabular font-semibold">{zoomPercent}%</span>
                <button
                  type="button"
                  onClick={() => onChangeZoom(Math.min(180, zoomPercent + 10))}
                  className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-[var(--nf-elevated)]"
                  aria-label="Aumentar zoom"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Font & Size */}
          <div>
            <div className="nf-muted-text mb-2 text-[11px] font-semibold uppercase tracking-wide">
              Fonte &amp; Tamanho
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenFontPicker();
                }}
                className="nf-surface-alt nf-border flex h-11 items-center justify-center gap-2 rounded-xl border px-3 font-medium"
              >
                <Type className="h-4 w-4 nf-accent-text" />
                <span className="truncate">{settings.editorFont}</span>
              </button>
              <div className="nf-surface-alt nf-border flex h-11 items-center justify-between rounded-xl border px-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(12, currentFontSize - 1);
                    onUpdateSettings({ fontSizePx: next }).catch(() => {});
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--nf-elevated)]"
                  aria-label="Diminuir fonte"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="font-mono-tabular font-semibold">{currentFontSize}px</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(30, currentFontSize + 1);
                    onUpdateSettings({ fontSizePx: next }).catch(() => {});
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--nf-elevated)]"
                  aria-label="Aumentar fonte"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Alignment & Indentation & H3 */}
          <div>
            <div className="nf-muted-text mb-2 text-[11px] font-semibold uppercase tracking-wide">
              Alinhamento &amp; Parágrafo
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { id: 'left', label: 'Esquerda', icon: AlignLeft },
                  { id: 'center', label: 'Centro', icon: AlignCenter },
                  { id: 'right', label: 'Direita', icon: AlignRight },
                  { id: 'justify', label: 'Justificar', icon: AlignJustify },
                ] as const
              ).map((al) => {
                const Icon = al.icon;
                const active = editor.isActive({ textAlign: al.id });
                return (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => editor.chain().focus().setTextAlign(al.id).run()}
                    className={`flex h-11 flex-col items-center justify-center rounded-xl border text-[10px] ${
                      active
                        ? 'border-[var(--nf-accent)] bg-[var(--nf-accent-soft)] text-[var(--nf-text)]'
                        : 'nf-border nf-surface-alt nf-muted-text'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                );
              })}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                className="nf-surface-alt nf-border flex h-11 items-center justify-center gap-1.5 rounded-xl border font-medium"
              >
                <Heading3 className="h-4 w-4" />
                Título 3
              </button>
              <button
                type="button"
                onClick={() => {
                  const cur = parseFloat(editor.getAttributes('paragraph').marginLeft || '0') || 0;
                  editor.chain().focus().updateAttributes('paragraph', { marginLeft: `${Math.min(6, cur + 1)}cm` }).run();
                }}
                className="nf-surface-alt nf-border flex h-11 items-center justify-center gap-1.5 rounded-xl border font-medium"
              >
                <IndentIncrease className="h-4 w-4" />
                Recuo +
              </button>
              <button
                type="button"
                onClick={() => {
                  const cur = parseFloat(editor.getAttributes('paragraph').marginLeft || '0') || 0;
                  editor.chain().focus().updateAttributes('paragraph', { marginLeft: `${Math.max(0, cur - 1)}cm` }).run();
                }}
                className="nf-surface-alt nf-border flex h-11 items-center justify-center gap-1.5 rounded-xl border font-medium"
              >
                <IndentDecrease className="h-4 w-4" />
                Recuo -
              </button>
            </div>
          </div>

          {/* Text Color */}
          <div>
            <div className="nf-muted-text mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide">
              <Palette className="h-3.5 w-3.5" />
              Cor do Texto
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => {
                    if (!c.value) editor.chain().focus().unsetColor().run();
                    else editor.chain().focus().setColor(c.value).run();
                  }}
                  title={c.label}
                  className="nf-border flex h-10 items-center gap-1.5 rounded-xl border px-2.5 text-[11px]"
                >
                  <span
                    className="h-4 w-4 rounded-full border border-white/20"
                    style={{ backgroundColor: c.value || 'transparent' }}
                  />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Insert & Editorial Tools */}
          <div>
            <div className="nf-muted-text mb-2 text-[11px] font-semibold uppercase tracking-wide">
              Inserir &amp; Ferramentas Editoriais
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenInsertImage();
                }}
                className="nf-surface-alt nf-border flex h-11 items-center justify-center gap-2 rounded-xl border font-medium"
              >
                <ImagePlus className="h-4 w-4 nf-accent-text" />
                Inserir imagem
              </button>
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().insertContent({ type: 'sectionBreak', attrs: { kind: 'page' } }).run();
                  setMoreOpen(false);
                }}
                className="nf-surface-alt nf-border flex h-11 items-center justify-center gap-2 rounded-xl border font-medium"
              >
                <SeparatorHorizontal className="h-4 w-4 nf-accent-text" />
                Quebra de página
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenTocModal();
                }}
                className="nf-surface-alt nf-border flex h-11 items-center justify-center gap-2 rounded-xl border font-medium"
              >
                <ListTree className="h-4 w-4 nf-accent-text" />
                Sumário
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onToggleSpeak();
                }}
                className={`flex h-11 items-center justify-center gap-2 rounded-xl border font-medium ${
                  isSpeaking
                    ? 'border-[var(--nf-accent)] bg-[var(--nf-accent-soft)]'
                    : 'nf-border nf-surface-alt'
                }`}
              >
                <Volume2 className="h-4 w-4 nf-accent-text" />
                {isSpeaking ? 'Pausar leitura' : 'Ouvir texto'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onInsertFootnote('footnote');
                }}
                className="nf-surface-alt nf-border col-span-2 flex h-11 items-center justify-center gap-2 rounded-xl border font-medium"
              >
                Nota de rodapé
              </button>
            </div>
          </div>
        </div>
      </MobileBottomSheet>

      <InAppDialog dialog={linkDialog} onClose={() => setLinkDialog(null)} />
    </>
  );
};

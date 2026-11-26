import React, { useMemo, useState } from 'react';
import { BookOpen, Download, FileUp, Printer, X } from 'lucide-react';
import type {
  Chapter,
  DocumentModel,
  DocxImportReport,
  ExportConfig,
  ExportFormat,
  NovelForgeSettings,
  Project,
} from '../../types/novelforge';
import { LITERARY_FONTS } from '../editor/FormattingToolbar';
import { convertFileToChapterDraft, exportProjectByConfig } from '../document-conversion/documentConversion';
import { triggerBlobDownload } from './documentIo';
import { isAndroidNative } from '../../platform/platform';
import { saveOrShareFileNative } from '../../platform/nativeBridge';

interface ExportModalProps {
  project: Project;
  chapters: Chapter[];
  activeChapterId: string;
  settings: NovelForgeSettings;
  onImportChapter: (
    title: string,
    html: string,
    documentModel?: DocumentModel,
    docxReport?: DocxImportReport
  ) => Promise<void>;
  onClose: () => void;
}

const FORMAT_OPTIONS: Array<{ id: ExportFormat; label: string; desc: string }> = [
  { id: 'docx', label: 'DOCX', desc: 'Microsoft Word / Editorial com margens e estilos' },
  { id: 'pdf', label: 'PDF', desc: 'Diagramado com cabeçalho, rodapé e numeração' },
  { id: 'odt', label: 'ODT', desc: 'LibreOffice / OpenDocument padrão' },
  { id: 'rtf', label: 'RTF', desc: 'Rich Text compatível com editores clássicos' },
  { id: 'html', label: 'HTML', desc: 'Página web estilizada pronta para leitura' },
  { id: 'md', label: 'Markdown', desc: 'Texto estruturado limpo (.md)' },
  { id: 'txt', label: 'TXT', desc: 'Texto puro UTF-8 sem marcações' },
];

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  chapters,
  activeChapterId,
  settings,
  onImportChapter,
  onClose,
}) => {
  const [config, setConfig] = useState<ExportConfig>({
    format: 'docx',
    scope: 'book',
    chapterId: activeChapterId,
    pageSize: settings.pageSize,
    marginMm: { ...settings.marginMm },
    fontFamily: settings.editorFont,
    fontSizePt: 11,
    lineHeight: settings.lineHeight,
    firstLineIndentCm: 1.25,
    includeTableOfContents: true,
    includePageNumbers: settings.showPageNumbers,
    startChaptersOnNewPage: true,
    headerText: settings.headerText || project.name,
    footerText: settings.footerText || '',
  });
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const selectedChapters = useMemo(() => {
    const sorted = [...chapters].sort((a, b) => a.sortOrder - b.sortOrder);
    if (config.scope === 'chapter') {
      return sorted.filter((c) => c.id === (config.chapterId || activeChapterId));
    }
    return sorted;
  }, [chapters, config.scope, config.chapterId, activeChapterId]);

  const totalExportWords = useMemo(
    () => selectedChapters.reduce((sum, ch) => sum + ch.wordCount, 0),
    [selectedChapters]
  );

  const previewChapter = selectedChapters[0];
  const fonts = Array.from(new Set([...LITERARY_FONTS, ...settings.customFonts]));

  const handleExport = async () => {
    if (selectedChapters.length === 0) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const { blob, fileName } = await exportProjectByConfig(project, selectedChapters, config);
      const desktop = (window as unknown as {
        novelforgeDesktop?: {
          saveFileDialog?: (defaultName: string, base64Data: string) => Promise<string | null>;
        };
      }).novelforgeDesktop;

      if (desktop?.saveFileDialog) {
        const arr = new Uint8Array(await blob.arrayBuffer());
        let binary = '';
        for (let i = 0; i < arr.length; i++) binary += String.fromCharCode(arr[i]);
        const savedPath = await desktop.saveFileDialog(fileName, btoa(binary));
        if (savedPath) {
          setStatusMsg(`Exportado com sucesso em: ${savedPath}`);
        }
      } else if (isAndroidNative()) {
        const result = await saveOrShareFileNative(blob, fileName);
        setStatusMsg(result.message);
      } else {
        triggerBlobDownload(blob, fileName);
        setStatusMsg(`Arquivo "${fileName}" gerado (${selectedChapters.length} cap., ${totalExportWords.toLocaleString('pt-BR')} palavras).`);
      }
    } catch (err) {
      setStatusMsg(`Erro ao exportar: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleImportChapterFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await convertFileToChapterDraft(file);
      await onImportChapter(res.title, res.html, res.documentModel, res.docxReport);
      onClose();
    } catch (err) {
      setStatusMsg(`Erro ao importar: ${(err as Error).message}`);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="nf-modal-glass flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl">
        <div className="nf-border flex items-center justify-between border-b px-6 py-4">
          <div className="flex items-center gap-2">
            <BookOpen className="nf-accent-text h-5 w-5" />
            <div>
              <h2 className="font-display text-lg font-semibold">
                Publicação, Exportação &amp; Importação
              </h2>
              <p className="nf-muted-text text-xs">
                Anotações privadas são excluídas automaticamente da exportação editorial.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="nf-muted-text rounded p-1 hover:bg-sky-500/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 overflow-y-auto md:grid-cols-12">
          {/* Left Configuration Column */}
          <div className="nf-border space-y-4 border-b p-5 text-xs md:col-span-7 md:border-b-0 md:border-r">
            <div>
              <label className="mb-1.5 block font-semibold">Formato de saída</label>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {FORMAT_OPTIONS.map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setConfig({ ...config, format: fmt.id })}
                    className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      config.format === fmt.id
                        ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                        : 'nf-border nf-muted-text hover:bg-sky-500/10'
                    }`}
                  >
                    <div className="font-semibold">{fmt.label}</div>
                    <div className="mt-0.5 line-clamp-1 text-[10px] opacity-75">{fmt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-stone-700 dark:text-stone-300">Escopo</label>
                <select
                  value={config.scope}
                  onChange={(e) => setConfig({ ...config, scope: e.target.value as 'book' | 'chapter' })}
                  className="w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                >
                  <option value="book">Livro inteiro ({chapters.length} capítulos)</option>
                  <option value="chapter">Apenas o capítulo selecionado</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-stone-700 dark:text-stone-300">Tamanho da página</label>
                <select
                  value={config.pageSize}
                  onChange={(e) => setConfig({ ...config, pageSize: e.target.value as ExportConfig['pageSize'] })}
                  className="w-full rounded border border-stone-300 bg-white px-2.5 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                >
                  <option value="LightNovel">Light Novel (140×210 mm)</option>
                  <option value="A5">A5 Editorial (148×210 mm)</option>
                  <option value="A4">A4 (210×297 mm)</option>
                  <option value="Letter">Carta (216×279 mm)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-medium text-stone-700 dark:text-stone-300">Fonte</label>
                <select
                  value={config.fontFamily}
                  onChange={(e) => setConfig({ ...config, fontFamily: e.target.value })}
                  className="w-full rounded border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                >
                  {fonts.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-stone-700 dark:text-stone-300">Tamanho (pt)</label>
                <input
                  type="number"
                  min={8}
                  max={20}
                  value={config.fontSizePt}
                  onChange={(e) => setConfig({ ...config, fontSizePt: Number(e.target.value) || 11 })}
                  className="w-full rounded border border-stone-300 px-2.5 py-1.5 font-mono-tabular dark:border-stone-700 dark:bg-stone-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-stone-700 dark:text-stone-300">Entrelinha</label>
                <input
                  type="number"
                  min={1.0}
                  max={2.5}
                  step={0.05}
                  value={config.lineHeight}
                  onChange={(e) => setConfig({ ...config, lineHeight: Number(e.target.value) || 1.5 })}
                  className="w-full rounded border border-stone-300 px-2.5 py-1.5 font-mono-tabular dark:border-stone-700 dark:bg-stone-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
                <div key={side}>
                  <label className="mb-1 block text-[11px] text-stone-500">
                    Margem {side === 'top' ? 'sup.' : side === 'bottom' ? 'inf.' : side === 'left' ? 'esq.' : 'dir.'} (mm)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={50}
                    value={config.marginMm[side]}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        marginMm: { ...config.marginMm, [side]: Number(e.target.value) || 20 },
                      })
                    }
                    className="w-full rounded border border-stone-300 px-2 py-1 font-mono-tabular dark:border-stone-700 dark:bg-stone-900"
                  />
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-stone-700 dark:text-stone-300">Cabeçalho</label>
                <input
                  value={config.headerText}
                  onChange={(e) => setConfig({ ...config, headerText: e.target.value })}
                  placeholder="Ex.: Título da obra"
                  className="w-full rounded border border-stone-300 px-2.5 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-stone-700 dark:text-stone-300">Rodapé</label>
                <input
                  value={config.footerText}
                  onChange={(e) => setConfig({ ...config, footerText: e.target.value })}
                  placeholder="Ex.: Nome do autor"
                  className="w-full rounded border border-stone-300 px-2.5 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={config.includeTableOfContents}
                  onChange={(e) => setConfig({ ...config, includeTableOfContents: e.target.checked })}
                />
                Incluir sumário
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={config.includePageNumbers}
                  onChange={(e) => setConfig({ ...config, includePageNumbers: e.target.checked })}
                />
                Numeração de páginas
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={config.startChaptersOnNewPage}
                  onChange={(e) => setConfig({ ...config, startChaptersOnNewPage: e.target.checked })}
                />
                Quebra de página por capítulo
              </label>
            </div>

            <div className="nf-border border-t pt-3">
              <label className="nf-border inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 font-medium hover:bg-sky-500/15">
                <FileUp className="nf-accent-text h-3.5 w-3.5" />
                Importar arquivo como novo capítulo (DOCX / ODT / RTF / MD / TXT)
                <input
                  type="file"
                  accept=".docx,.odt,.rtf,.html,.htm,.md,.markdown,.txt"
                  className="hidden"
                  onChange={handleImportChapterFile}
                />
              </label>
            </div>
          </div>

          {/* Right Live Publication Preview */}
          <div className="flex flex-col justify-between bg-stone-100/80 p-5 md:col-span-5 dark:bg-[#0F1115]">
            <div>
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-stone-500">
                <span>Pré-visualização da diagramação ({config.pageSize})</span>
                <span className="font-mono-tabular">{totalExportWords.toLocaleString('pt-BR')} palavras</span>
              </div>
              <div
                style={{
                  fontFamily: config.fontFamily,
                  fontSize: `${Math.max(10, Math.min(15, config.fontSizePt + 1))}px`,
                  lineHeight: config.lineHeight,
                  paddingTop: `${Math.min(28, config.marginMm.top)}px`,
                  paddingBottom: `${Math.min(28, config.marginMm.bottom)}px`,
                  paddingLeft: `${Math.min(28, config.marginMm.left)}px`,
                  paddingRight: `${Math.min(28, config.marginMm.right)}px`,
                }}
                className="mx-auto min-h-[340px] max-w-[310px] rounded-sm border border-stone-300 bg-white text-stone-900 shadow-sm dark:border-stone-700 dark:bg-[#1A1D24] dark:text-stone-100"
              >
                {config.headerText && (
                  <div className="mb-3 border-b border-stone-200 pb-1 text-right text-[9px] text-stone-400 dark:border-stone-700">
                    {config.headerText}
                  </div>
                )}
                <div className="font-display text-base font-bold">
                  {previewChapter?.title || project.name}
                </div>
                <p
                  style={{ textIndent: `${config.firstLineIndentCm}em` }}
                  className="mt-3 line-clamp-[9] text-justify opacity-90"
                >
                  {previewChapter?.contentText || 'Nenhum texto neste capítulo ainda.'}
                </p>
                {(config.footerText || config.includePageNumbers) && (
                  <div className="mt-6 flex items-center justify-between border-t border-stone-200 pt-1 text-[9px] text-stone-400 dark:border-stone-700">
                    <span>{config.footerText}</span>
                    {config.includePageNumbers && <span className="font-mono-tabular">1</span>}
                  </div>
                )}
              </div>
            </div>

            {statusMsg && (
              <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                {statusMsg}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-stone-200 px-6 py-3.5 dark:border-stone-800">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-200"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir / PDF do Sistema
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs text-stone-500 hover:text-stone-800"
            >
              Fechar
            </button>
            <button
              type="button"
              disabled={busy || selectedChapters.length === 0}
              onClick={handleExport}
              className="nf-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {busy ? 'Gerando...' : `Exportar ${config.format.toUpperCase()}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

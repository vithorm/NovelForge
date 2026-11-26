import React, { useState } from 'react';
import { ListTree, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import type { TableOfContentsEntry, TocStyleConfig } from '../../types/novelforge';
import { DEFAULT_TOC_STYLE } from './tocBuilder';
import { ALL_STANDARD_FONT_NAMES } from '../editor/fontCatalog';

interface TocOptionsModalProps {
  hasExistingToc: boolean;
  entries: TableOfContentsEntry[];
  initialStyle?: Partial<TocStyleConfig>;
  onUpdatePageNumbersOnly: () => void;
  onUpdateEntireToc: (style: TocStyleConfig) => void;
  onInsertNewToc: (style: TocStyleConfig) => void;
  onRemoveToc?: () => void;
  onJumpToEntry?: (entry: TableOfContentsEntry) => void;
  onClose: () => void;
}

export const TocOptionsModal: React.FC<TocOptionsModalProps> = ({
  hasExistingToc,
  entries,
  initialStyle,
  onUpdatePageNumbersOnly,
  onUpdateEntireToc,
  onInsertNewToc,
  onRemoveToc,
  onJumpToEntry,
  onClose,
}) => {
  const [style, setStyle] = useState<TocStyleConfig>({
    ...DEFAULT_TOC_STYLE,
    ...(initialStyle ?? {}),
  });

  const visibleEntries = entries.filter((e) => e.level <= style.maxLevel);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="nf-modal-glass flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl">
        {/* Header */}
        <div className="nf-border flex items-center justify-between border-b px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ListTree className="nf-accent-text h-4 w-4" />
            <div>
              <h2 className="text-sm font-semibold">Sumário &amp; Numeração Real de Páginas</h2>
              <p className="nf-muted-text text-[11px]">
                Baseado na paginação real das folhas renderizadas no editor.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="nf-muted-text rounded p-1 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {/* Update Existing TOC Section (Word-style 2 explicit choices) */}
          <section className="nf-surface-alt nf-border rounded-lg border p-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold">
                <RefreshCw className="nf-accent-text h-3.5 w-3.5" />
                <span>Atualizar sumário</span>
              </div>
              <span className="nf-muted-text text-[10px]">
                {hasExistingToc ? 'Sumário detectado no documento' : 'Nenhum sumário inserido ainda'}
              </span>
            </div>
            <p className="nf-muted-text mb-3 text-[11px]">
              Sumários importados preservam títulos e entradas até você escolher uma das opções abaixo.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={!hasExistingToc}
                onClick={() => {
                  onUpdatePageNumbersOnly();
                  onClose();
                }}
                className="nf-border nf-surface flex flex-col items-start rounded-lg border p-3 text-left transition-colors hover:border-[#5D91BC] hover:bg-[#242B35] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span className="font-semibold text-[var(--nf-text)]">
                  1. Atualizar somente os números das páginas
                </span>
                <span className="nf-muted-text mt-1 text-[11px]">
                  Mantém textos, estrutura e estilos personalizados do sumário atual e recalcula apenas as páginas reais.
                </span>
              </button>

              <button
                type="button"
                disabled={!hasExistingToc}
                onClick={() => {
                  onUpdateEntireToc(style);
                  onClose();
                }}
                className="nf-border nf-surface flex flex-col items-start rounded-lg border p-3 text-left transition-colors hover:border-[#5D91BC] hover:bg-[#242B35] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span className="font-semibold text-[var(--nf-text)]">
                  2. Atualizar o sumário inteiro
                </span>
                <span className="nf-muted-text mt-1 text-[11px]">
                  Reconstrói todos os títulos, níveis hierárquicos, preenchimento e páginas reais com a aparência abaixo.
                </span>
              </button>
            </div>
          </section>

          {/* Style Configuration */}
          <section className="space-y-3">
            <div className="font-semibold">Aparência do Sumário</div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="nf-muted-text mb-1 block text-[10px]">Título</label>
                <input
                  value={style.title}
                  onChange={(e) => setStyle({ ...style, title: e.target.value })}
                  className="nf-input w-full rounded px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="nf-muted-text mb-1 block text-[10px]">Fonte</label>
                <select
                  value={style.fontFamily}
                  onChange={(e) => setStyle({ ...style, fontFamily: e.target.value })}
                  className="nf-input w-full rounded px-2 py-1.5 text-xs"
                >
                  {ALL_STANDARD_FONT_NAMES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="nf-muted-text mb-1 block text-[10px]">Preenchimento (Leader)</label>
                <select
                  value={style.leaderStyle}
                  onChange={(e) => setStyle({ ...style, leaderStyle: e.target.value as TocStyleConfig['leaderStyle'] })}
                  className="nf-input w-full rounded px-2 py-1.5 text-xs"
                >
                  <option value="dotted">Pontilhado (.........)</option>
                  <option value="dashed">Tracejado (---------)</option>
                  <option value="solid">Linha contínua (_____)</option>
                  <option value="none">Nenhum</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="nf-muted-text mb-1 block text-[10px]">Tamanho (pt)</label>
                <input
                  type="number"
                  min={8}
                  max={20}
                  step={0.5}
                  value={style.fontSizePt}
                  onChange={(e) => setStyle({ ...style, fontSizePt: Number(e.target.value) || 11 })}
                  className="nf-input w-full rounded px-2 py-1 font-mono-tabular text-xs"
                />
              </div>
              <div>
                <label className="nf-muted-text mb-1 block text-[10px]">Entrelinha</label>
                <input
                  type="number"
                  min={1}
                  max={2.5}
                  step={0.05}
                  value={style.lineHeight}
                  onChange={(e) => setStyle({ ...style, lineHeight: Number(e.target.value) || 1.45 })}
                  className="nf-input w-full rounded px-2 py-1 font-mono-tabular text-xs"
                />
              </div>
              <div>
                <label className="nf-muted-text mb-1 block text-[10px]">Recuo por nível (mm)</label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={1}
                  value={style.indentPerLevelMm}
                  onChange={(e) => setStyle({ ...style, indentPerLevelMm: Number(e.target.value) || 0 })}
                  className="nf-input w-full rounded px-2 py-1 font-mono-tabular text-xs"
                />
              </div>
              <div>
                <label className="nf-muted-text mb-1 block text-[10px]">Níveis incluídos</label>
                <select
                  value={style.maxLevel}
                  onChange={(e) =>
                    setStyle({ ...style, maxLevel: Number(e.target.value) as TocStyleConfig['maxLevel'] })
                  }
                  className="nf-input w-full rounded px-2 py-1 text-xs"
                >
                  <option value={1}>Apenas Título 1</option>
                  <option value={2}>Títulos 1 e 2</option>
                  <option value={3}>Títulos 1, 2 e 3</option>
                  <option value={4}>Títulos 1 a 4</option>
                  <option value={5}>Títulos 1 a 5</option>
                  <option value={6}>Todos (Títulos 1 a 6)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1">
              <label className="flex items-center gap-2 text-[11px]">
                <input
                  type="checkbox"
                  checked={style.showTitle !== false}
                  onChange={(e) => setStyle({ ...style, showTitle: e.target.checked })}
                />
                Exibir título do sumário
              </label>
              <label className="flex items-center gap-2 text-[11px]">
                <input
                  type="checkbox"
                  checked={style.alignPageNumbersRight}
                  onChange={(e) => setStyle({ ...style, alignPageNumbersRight: e.target.checked })}
                />
                Alinhar números de página à direita
              </label>
              <label className="flex items-center gap-2 text-[11px]">
                <input
                  type="checkbox"
                  checked={style.clickableLinks}
                  onChange={(e) => setStyle({ ...style, clickableLinks: e.target.checked })}
                />
                Entradas clicáveis (navegar ao título)
              </label>
              <label className="flex items-center gap-2 text-[11px]">
                <input
                  type="checkbox"
                  checked={Boolean(style.autoUpdate)}
                  onChange={(e) => setStyle({ ...style, autoUpdate: e.target.checked })}
                />
                Atualizar automaticamente ao mudar paginação
              </label>
              <label className="flex items-center gap-2 text-[11px]">
                <input
                  type="checkbox"
                  checked={Boolean(style.showBorderInExport)}
                  onChange={(e) => setStyle({ ...style, showBorderInExport: e.target.checked })}
                />
                Manter borda na impressão/exportação
              </label>
            </div>

            <div className="nf-surface-alt nf-border flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2">
              <div>
                <div className="font-medium">Cor do texto do sumário</div>
                <div className="nf-muted-text text-[10px]">
                  Padrão neutro acompanha a cor natural da folha (sem azul de link).
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: 'Padrão da folha', value: '' },
                  { label: 'Branco', value: '#FFFFFF' },
                  { label: 'Escuro', value: '#181B20' },
                ].map((preset) => {
                  const active = (style.color || '') === preset.value;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setStyle({ ...style, color: preset.value || undefined, titleColor: preset.value || undefined })}
                      className={`rounded border px-2 py-1 text-[10px] font-medium ${
                        active
                          ? 'border-[var(--nf-accent)] bg-[var(--nf-accent-soft)] text-[var(--nf-text)]'
                          : 'nf-border nf-surface nf-muted-text hover:text-[var(--nf-text)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <input
                  type="color"
                  title="Escolher cor personalizada para o sumário"
                  value={style.color && /^#[0-9a-fA-F]{6}$/.test(style.color) ? style.color : '#FFFFFF'}
                  onChange={(e) => setStyle({ ...style, color: e.target.value, titleColor: e.target.value })}
                  className="nf-border h-6 w-7 cursor-pointer rounded border bg-transparent p-0"
                />
              </div>
            </div>
          </section>

          {/* Live Preview with Real Page Numbers */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Pré-visualização ({visibleEntries.length} entradas reais)</span>
              <span className="nf-muted-text text-[10px]">Clique em um item para ir até o título</span>
            </div>
            <div
              style={{ fontFamily: `"${style.fontFamily}", serif` }}
              className="nf-surface nf-border max-h-48 overflow-y-auto rounded-lg border p-3"
            >
              {visibleEntries.length === 0 ? (
                <p className="nf-muted-text text-xs">
                  Nenhum título (Título 1 a 6 ou parágrafo marcado para sumário) encontrado no texto atual. Aplique estilos de título ou inclua um parágrafo no sumário pela barra de ferramentas.
                </p>
              ) : (
                <div className="space-y-1">
                  {visibleEntries.map((entry, i) => (
                    <button
                      key={`${entry.anchorId}-${i}`}
                      type="button"
                      onClick={() => {
                        onJumpToEntry?.(entry);
                        onClose();
                      }}
                      style={{
                        paddingLeft: `${(entry.level - 1) * Math.max(8, style.indentPerLevelMm * 2)}px`,
                        fontSize: `${Math.max(10, style.fontSizePt)}px`,
                        lineHeight: style.lineHeight,
                      }}
                      className="flex w-full items-baseline gap-2 rounded px-1.5 py-0.5 text-left hover:bg-[var(--nf-elevated)]"
                    >
                      <span className={entry.level === 1 ? 'font-semibold' : ''}>{entry.title}</span>
                      {style.alignPageNumbersRight && (
                        <span
                          className={`mx-1 flex-1 border-b ${
                            style.leaderStyle === 'dotted'
                              ? 'border-dotted border-[#5A6577]'
                              : style.leaderStyle === 'dashed'
                              ? 'border-dashed border-[#5A6577]'
                              : style.leaderStyle === 'solid'
                              ? 'border-solid border-[#5A6577]'
                              : 'border-transparent'
                          }`}
                        />
                      )}
                      <span className="font-mono-tabular shrink-0 text-[#78B5C8]">
                        {entry.pageLabel || entry.pageNumber}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="nf-border flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="nf-muted-text rounded px-3 py-1.5 text-xs hover:text-[var(--nf-text)]"
            >
              Fechar
            </button>
            {hasExistingToc && onRemoveToc && (
              <button
                type="button"
                onClick={() => {
                  onRemoveToc();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remover sumário
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              onInsertNewToc(style);
              onClose();
            }}
            className="nf-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            Inserir novo sumário no cursor
          </button>
        </div>
      </div>
    </div>
  );
};

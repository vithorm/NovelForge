import React, { useState } from 'react';
import { Layers, Plus, Save, Trash2, X } from 'lucide-react';
import type { DocumentModel, DocumentSectionConfig, NovelForgeSettings } from '../../types/novelforge';
import {
  createDefaultDocumentModel,
  createDefaultSectionConfig,
  PAGE_SIZE_PRESETS_MM,
} from '../section-management/sectionManager';

interface SectionLayoutModalProps {
  chapterTitle: string;
  documentModel: DocumentModel | null | undefined;
  settings: NovelForgeSettings;
  onSaveDocumentModel: (nextModel: DocumentModel) => Promise<void>;
  onClose: () => void;
}

export const SectionLayoutModal: React.FC<SectionLayoutModalProps> = ({
  chapterTitle,
  documentModel,
  settings,
  onSaveDocumentModel,
  onClose,
}) => {
  const initialModel = documentModel?.sections?.length
    ? documentModel
    : createDefaultDocumentModel(settings);

  const [model, setModel] = useState<DocumentModel>(initialModel);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  const activeSec: DocumentSectionConfig = model.sections[selectedIdx] ?? model.sections[0];

  const updateActiveSection = (patch: Partial<DocumentSectionConfig>) => {
    setModel((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) => (i === selectedIdx ? { ...s, ...patch } : s)),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveDocumentModel(model);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="nf-modal-glass flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl">
        <div className="nf-border flex items-center justify-between border-b px-6 py-4">
          <div className="flex items-center gap-2">
            <Layers className="nf-accent-text h-5 w-5" />
            <div>
              <h2 className="font-display text-lg font-semibold">
                Layout de Página, Seções &amp; Cabeçalhos
              </h2>
              <p className="nf-muted-text text-xs">{chapterTitle}</p>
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

        <div className="nf-surface-alt nf-border flex flex-wrap items-center gap-1.5 border-b px-6 py-2 text-xs">
          {model.sections.map((sec, idx) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`rounded-md px-2.5 py-1 font-medium ${
                selectedIdx === idx
                  ? 'bg-sky-500/20 text-sky-300 shadow-xs ring-1 ring-sky-400/35'
                  : 'nf-muted-text hover:text-sky-200'
              }`}
            >
              {sec.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              const nextSec = createDefaultSectionConfig(settings, model.sections.length);
              setModel((prev) => ({ ...prev, sections: [...prev.sections, nextSec] }));
              setSelectedIdx(model.sections.length);
            }}
            className="inline-flex items-center gap-1 rounded border border-dashed border-stone-300 px-2 py-1 text-[11px] text-stone-600 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300"
          >
            <Plus className="h-3 w-3" />
            Nova Seção
          </button>
          {model.sections.length > 1 && (
            <button
              type="button"
              title="Remover seção selecionada"
              onClick={() => {
                setModel((prev) => ({
                  ...prev,
                  sections: prev.sections.filter((_, i) => i !== selectedIdx),
                }));
                setSelectedIdx(Math.max(0, selectedIdx - 1));
              }}
              className="ml-auto text-stone-400 hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6 text-xs">
          {/* Page Size & Orientation */}
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-medium">Nome da seção</label>
              <input
                value={activeSec.name}
                onChange={(e) => updateActiveSection({ name: e.target.value })}
                className="w-full rounded border border-stone-300 px-2.5 py-1.5 dark:border-stone-700 dark:bg-stone-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Tamanho do papel</label>
              <select
                value={activeSec.pageSize}
                onChange={(e) => {
                  const val = e.target.value as DocumentSectionConfig['pageSize'];
                  if (val !== 'Custom') {
                    const dims = PAGE_SIZE_PRESETS_MM[val];
                    updateActiveSection({
                      pageSize: val,
                      widthMm: dims.widthMm,
                      heightMm: dims.heightMm,
                    });
                  } else {
                    updateActiveSection({ pageSize: 'Custom' });
                  }
                }}
                className="w-full rounded border border-stone-300 px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
              >
                <option value="LightNovel">Light Novel (140×210 mm)</option>
                <option value="A5">A5 Editorial (148×210 mm)</option>
                <option value="A4">A4 (210×297 mm)</option>
                <option value="Letter">Carta (216×279 mm)</option>
                <option value="Custom">Personalizado (mm)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Orientação</label>
              <select
                value={activeSec.orientation}
                onChange={(e) =>
                  updateActiveSection({ orientation: e.target.value as 'portrait' | 'landscape' })
                }
                className="w-full rounded border border-stone-300 px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
              >
                <option value="portrait">Retrato</option>
                <option value="landscape">Paisagem</option>
              </select>
            </div>
          </div>

          {activeSec.pageSize === 'Custom' && (
            <div className="grid grid-cols-2 gap-3 sm:w-1/2">
              <div>
                <label className="mb-1 block text-[11px] text-stone-500">Largura (mm)</label>
                <input
                  type="number"
                  min={80}
                  max={450}
                  value={activeSec.widthMm}
                  onChange={(e) => updateActiveSection({ widthMm: Number(e.target.value) || 148 })}
                  className="w-full rounded border border-stone-300 px-2 py-1 font-mono-tabular dark:border-stone-700 dark:bg-stone-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-stone-500">Altura (mm)</label>
                <input
                  type="number"
                  min={100}
                  max={600}
                  value={activeSec.heightMm}
                  onChange={(e) => updateActiveSection({ heightMm: Number(e.target.value) || 210 })}
                  className="w-full rounded border border-stone-300 px-2 py-1 font-mono-tabular dark:border-stone-700 dark:bg-stone-900"
                />
              </div>
            </div>
          )}

          {/* Margins & Gutter */}
          <div>
            <div className="mb-1.5 font-semibold text-stone-800 dark:text-stone-200">
              Margens e Medianiz (mm)
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {(
                [
                  { k: 'topMm', label: 'Superior' },
                  { k: 'bottomMm', label: 'Inferior' },
                  { k: 'leftMm', label: 'Esquerda / Interna' },
                  { k: 'rightMm', label: 'Direita / Externa' },
                  { k: 'gutterMm', label: 'Medianiz (Gutter)' },
                ] as const
              ).map((m) => (
                <div key={m.k}>
                  <label className="mb-1 block text-[10px] text-stone-500">{m.label}</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    step={0.5}
                    value={activeSec.margins[m.k]}
                    onChange={(e) =>
                      updateActiveSection({
                        margins: { ...activeSec.margins, [m.k]: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-full rounded border border-stone-300 px-2 py-1 font-mono-tabular dark:border-stone-700 dark:bg-stone-900"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Flags & Page Numbering */}
          <div className="grid gap-3 rounded-lg border border-stone-200 p-3 sm:grid-cols-2 dark:border-stone-800">
            <div className="space-y-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={activeSec.margins.mirrorMargins}
                  onChange={(e) =>
                    updateActiveSection({
                      margins: { ...activeSec.margins, mirrorMargins: e.target.checked },
                    })
                  }
                />
                Margens espelhadas (livro impresso frente e verso)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={activeSec.differentFirstPage}
                  onChange={(e) => updateActiveSection({ differentFirstPage: e.target.checked })}
                />
                Primeira página diferente (sem cabeçalho/número na abertura)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={activeSec.differentOddEven}
                  onChange={(e) => updateActiveSection({ differentOddEven: e.target.checked })}
                />
                Cabeçalho/rodapé diferente para páginas pares e ímpares
              </label>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={activeSec.showPageNumbers}
                  onChange={(e) => updateActiveSection({ showPageNumbers: e.target.checked })}
                />
                Exibir numeração de páginas nesta seção
              </label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] text-stone-500">Formato</label>
                  <select
                    value={activeSec.pageNumberFormat}
                    onChange={(e) =>
                      updateActiveSection({
                        pageNumberFormat: e.target.value as DocumentSectionConfig['pageNumberFormat'],
                      })
                    }
                    className="w-full rounded border border-stone-300 px-2 py-1 text-[11px] dark:border-stone-700 dark:bg-stone-900"
                  >
                    <option value="decimal">1, 2, 3...</option>
                    <option value="upperRoman">I, II, III...</option>
                    <option value="lowerRoman">i, ii, iii...</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-stone-500">Iniciar em (opc.)</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="Contínuo"
                    value={activeSec.pageNumberStart ?? ''}
                    onChange={(e) =>
                      updateActiveSection({
                        pageNumberStart: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full rounded border border-stone-300 px-2 py-1 font-mono-tabular text-[11px] dark:border-stone-700 dark:bg-stone-900"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Headers & Footers with dynamic fields */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-stone-800 dark:text-stone-200">
                Cabeçalhos e Rodapés (campos: {'{PAGE}'}, {'{NUMPAGES}'}, {'{BOOK}'}, {'{CHAPTER}'}, {'{DATE}'})
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-stone-500">Cabeçalho padrão (ímpares)</label>
                <input
                  value={activeSec.header.defaultText}
                  onChange={(e) =>
                    updateActiveSection({ header: { ...activeSec.header, defaultText: e.target.value } })
                  }
                  placeholder="Ex.: {BOOK}"
                  className="w-full rounded border border-stone-300 px-2.5 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-stone-500">Rodapé padrão (ímpares)</label>
                <input
                  value={activeSec.footer.defaultText}
                  onChange={(e) =>
                    updateActiveSection({ footer: { ...activeSec.footer, defaultText: e.target.value } })
                  }
                  placeholder="Ex.: {CHAPTER} — pág. {PAGE} de {NUMPAGES}"
                  className="w-full rounded border border-stone-300 px-2.5 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                />
              </div>
              {activeSec.differentOddEven && (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] text-stone-500">Cabeçalho páginas pares</label>
                    <input
                      value={activeSec.header.evenPageText}
                      onChange={(e) =>
                        updateActiveSection({
                          header: { ...activeSec.header, evenPageText: e.target.value },
                        })
                      }
                      placeholder="Ex.: {CHAPTER}"
                      className="w-full rounded border border-stone-300 px-2.5 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-stone-500">Rodapé páginas pares</label>
                    <input
                      value={activeSec.footer.evenPageText}
                      onChange={(e) =>
                        updateActiveSection({
                          footer: { ...activeSec.footer, evenPageText: e.target.value },
                        })
                      }
                      className="w-full rounded border border-stone-300 px-2.5 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                    />
                  </div>
                </>
              )}
              {activeSec.differentFirstPage && (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] text-stone-500">Cabeçalho 1ª página</label>
                    <input
                      value={activeSec.header.firstPageText}
                      onChange={(e) =>
                        updateActiveSection({
                          header: { ...activeSec.header, firstPageText: e.target.value },
                        })
                      }
                      className="w-full rounded border border-stone-300 px-2.5 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-stone-500">Rodapé 1ª página</label>
                    <input
                      value={activeSec.footer.firstPageText}
                      onChange={(e) =>
                        updateActiveSection({
                          footer: { ...activeSec.footer, firstPageText: e.target.value },
                        })
                      }
                      className="w-full rounded border border-stone-300 px-2.5 py-1.5 dark:border-stone-700 dark:bg-stone-900"
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-stone-200 px-6 py-3.5 dark:border-stone-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-xs text-stone-500 hover:text-stone-800"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="nf-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Salvando...' : 'Aplicar Layout de Seções'}
          </button>
        </div>
      </div>
    </div>
  );
};

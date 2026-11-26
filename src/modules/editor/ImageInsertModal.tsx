import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Clipboard,
  Globe,
  Image as ImageIcon,
  Link2,
  Lock,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import type {
  DocumentImageModel,
  ImageHorizontalRel,
  ImageVerticalRel,
  ImageWrapMode,
} from '../../types/novelforge';
import {
  buildDefaultImageModel,
  formatBytesPt,
  IMAGE_WRAP_LABELS,
  probeImageDimensions,
  pxToCm,
  pxToUnit,
  unitToPx,
  uploadImageToProjectMedia,
  type ImageUnit,
} from './imageUtils';

interface ImageInsertModalProps {
  projectId: string;
  onInsert: (model: DocumentImageModel) => void;
  onClose: () => void;
}

export const ImageInsertModal: React.FC<ImageInsertModalProps> = ({
  projectId,
  onInsert,
  onClose,
}) => {
  const [sourceTab, setSourceTab] = useState<'local' | 'url'>('local');
  const [urlInput, setUrlInput] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unit, setUnit] = useState<ImageUnit>('cm');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [draft, setDraft] = useState<DocumentImageModel | null>(null);

  const handleFile = async (file: File) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const uploaded = await uploadImageToProjectMedia({ projectId, file });
      const maxInitialW = 460;
      const ratio = uploaded.naturalWidthPx / Math.max(1, uploaded.naturalHeightPx);
      const initW = Math.min(uploaded.naturalWidthPx, maxInitialW);
      const initH = Math.round(initW / ratio);

      setDraft(
        buildDefaultImageModel({
          id: uploaded.id,
          src: uploaded.url,
          originalFileName: uploaded.originalFileName,
          mimeType: uploaded.mimeType,
          fileSizeBytes: uploaded.fileSizeBytes,
          naturalWidthPx: uploaded.naturalWidthPx,
          naturalHeightPx: uploaded.naturalHeightPx,
          widthPx: initW,
          heightPx: initH,
          altText: uploaded.originalFileName.replace(/\.[^.]+$/, ''),
        })
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            handleFile(blob).catch(() => {});
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [projectId]);

  const handleLoadUrl = async () => {
    const clean = urlInput.trim();
    if (!clean) return;
    if (!/^https?:\/\/|^\/api\/media\/|^data:image\//i.test(clean)) {
      setErrorMsg('Informe uma URL válida começando com http:// ou https://.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const dims = await probeImageDimensions(clean);
      const maxInitialW = 460;
      const ratio = dims.width / Math.max(1, dims.height);
      const initW = Math.min(dims.width, maxInitialW);
      const initH = Math.round(initW / ratio);
      setDraft(
        buildDefaultImageModel({
          src: clean,
          originalFileName: clean.split('/').pop() || 'imagem-remota',
          mimeType: 'image/remote',
          naturalWidthPx: dims.width,
          naturalHeightPx: dims.height,
          widthPx: initW,
          heightPx: initH,
        })
      );
    } finally {
      setBusy(false);
    }
  };

  const updateWidth = (valStr: string) => {
    if (!draft) return;
    const val = parseFloat(valStr);
    if (!Number.isFinite(val) || val <= 0) return;
    const nextW = unitToPx(val, unit);
    const ratio = (draft.naturalWidthPx || draft.widthPx) / Math.max(1, draft.naturalHeightPx || draft.heightPx);
    setDraft({
      ...draft,
      widthPx: nextW,
      heightPx: draft.lockAspectRatio ? Math.max(16, Math.round(nextW / ratio)) : draft.heightPx,
    });
  };

  const updateHeight = (valStr: string) => {
    if (!draft) return;
    const val = parseFloat(valStr);
    if (!Number.isFinite(val) || val <= 0) return;
    const nextH = unitToPx(val, unit);
    const ratio = (draft.naturalWidthPx || draft.widthPx) / Math.max(1, draft.naturalHeightPx || draft.heightPx);
    setDraft({
      ...draft,
      heightPx: nextH,
      widthPx: draft.lockAspectRatio ? Math.max(16, Math.round(nextH * ratio)) : draft.widthPx,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="nf-modal-glass flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl">
        {/* Header */}
        <div className="nf-border flex items-center justify-between border-b px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ImageIcon className="nf-accent-text h-4 w-4" />
            <div>
              <h2 className="font-display text-base font-semibold">Inserir Imagem no Documento</h2>
              <p className="nf-muted-text text-[11px]">
                Armazenamento persistente no projeto · PNG, JPG, WEBP, GIF e SVG sanitizado
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="nf-muted-text rounded p-1 hover:bg-[#242B35]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 overflow-y-auto md:grid-cols-12">
          {/* Left: Source & Preview */}
          <div className="nf-border flex flex-col gap-3 border-b p-5 text-xs md:col-span-6 md:border-b-0 md:border-r">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setSourceTab('local')}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 font-medium ${
                  sourceTab === 'local'
                    ? 'border-[#477DAA] bg-[#477DAA]/20 text-[#E8EDF3]'
                    : 'nf-border nf-muted-text hover:bg-[#242B35]'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                Computador / Área de transferência
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('url')}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 font-medium ${
                  sourceTab === 'url'
                    ? 'border-[#477DAA] bg-[#477DAA]/20 text-[#E8EDF3]'
                    : 'nf-border nf-muted-text hover:bg-[#242B35]'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                URL Remota
              </button>
            </div>

            {sourceTab === 'local' ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFile(file).catch(() => {});
                }}
                className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors ${
                  dragOver
                    ? 'border-[#477DAA] bg-[#477DAA]/10'
                    : 'border-[#303844] bg-[#161A20]'
                }`}
              >
                <Upload className="nf-accent-text mb-2 h-6 w-6" />
                <div className="font-medium">Arraste e solte uma imagem aqui</div>
                <p className="nf-muted-text mt-1 text-[11px]">
                  Ou pressione <kbd className="rounded border border-[#303844] bg-[#242B35] px-1">Ctrl+V</kbd> para colar da área de transferência
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                    className="nf-btn-primary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {busy ? 'Enviando...' : 'Escolher arquivo'}
                  </button>
                  <span className="nf-muted-text inline-flex items-center gap-1 text-[10px]">
                    <Clipboard className="h-3 w-3" /> Ctrl+V ativo
                  </span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f).catch(() => {});
                    e.target.value = '';
                  }}
                />
              </div>
            ) : (
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="nf-muted-text pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5" />
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleLoadUrl().catch(() => {});
                    }}
                    placeholder="https://exemplo.com/ilustracao.png"
                    className="nf-input w-full rounded-md py-1.5 pl-8 pr-2.5 text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || !urlInput.trim()}
                  onClick={() => handleLoadUrl()}
                  className="nf-btn-primary rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                >
                  Carregar
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-md border border-rose-500/40 bg-rose-950/30 p-2 text-[11px] text-rose-200">
                {errorMsg}
              </div>
            )}

            {/* Preview & Image Info */}
            <div className="nf-surface-alt nf-border flex min-h-[210px] flex-1 flex-col items-center justify-center rounded-lg border p-3">
              {draft ? (
                <>
                  <img
                    src={draft.src}
                    alt={draft.altText || 'Pré-visualização'}
                    className="max-h-[190px] max-w-full rounded object-contain shadow"
                  />
                  <div className="nf-muted-text mt-3 grid w-full grid-cols-3 gap-2 border-t border-[#303844] pt-2 text-center font-mono-tabular text-[10px]">
                    <div>
                      <div className="opacity-70">Original</div>
                      <div className="text-[#E8EDF3]">
                        {draft.naturalWidthPx}×{draft.naturalHeightPx} px
                      </div>
                    </div>
                    <div>
                      <div className="opacity-70">No papel</div>
                      <div className="text-[#E8EDF3]">
                        {pxToCm(draft.widthPx)}×{pxToCm(draft.heightPx)} cm
                      </div>
                    </div>
                    <div>
                      <div className="opacity-70">Arquivo</div>
                      <div className="truncate text-[#E8EDF3]">
                        {formatBytesPt(draft.fileSizeBytes)}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="nf-muted-text text-center text-[11px]">
                  Selecione, arraste, cole ou carregue uma URL para pré-visualizar a imagem.
                </div>
              )}
            </div>
          </div>

          {/* Right: Dimensions, Wrap & Positioning */}
          <div className="space-y-4 p-5 text-xs md:col-span-6">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-semibold">Dimensões</span>
                <div className="flex items-center gap-1">
                  {(['cm', 'mm', 'px'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setUnit(u)}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        unit === u ? 'bg-[#477DAA] text-white' : 'nf-muted-text hover:bg-[#242B35]'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-11 items-end gap-2">
                <div className="col-span-5">
                  <label className="nf-muted-text mb-1 block text-[10px]">Largura ({unit})</label>
                  <input
                    type="number"
                    step={unit === 'px' ? 1 : 0.1}
                    disabled={!draft}
                    value={draft ? pxToUnit(draft.widthPx, unit) : ''}
                    onChange={(e) => updateWidth(e.target.value)}
                    className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                  />
                </div>
                <div className="col-span-1 flex justify-center pb-1.5">
                  <button
                    type="button"
                    disabled={!draft}
                    title={draft?.lockAspectRatio ? 'Proporção travada' : 'Proporção livre'}
                    onClick={() => draft && setDraft({ ...draft, lockAspectRatio: !draft.lockAspectRatio })}
                    className="nf-border rounded border p-1 hover:bg-[#242B35]"
                  >
                    {draft?.lockAspectRatio !== false ? (
                      <Lock className="nf-accent-text h-3.5 w-3.5" />
                    ) : (
                      <Unlock className="nf-muted-text h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <div className="col-span-5">
                  <label className="nf-muted-text mb-1 block text-[10px]">Altura ({unit})</label>
                  <input
                    type="number"
                    step={unit === 'px' ? 1 : 0.1}
                    disabled={!draft}
                    value={draft ? pxToUnit(draft.heightPx, unit) : ''}
                    onChange={(e) => updateHeight(e.target.value)}
                    className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                  />
                </div>
              </div>
            </div>

            {/* Alignment & Wrap Mode */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold">Disposição do texto</label>
                <select
                  disabled={!draft}
                  value={draft?.wrapMode || 'topAndBottom'}
                  onChange={(e) => {
                    if (!draft) return;
                    const wrap = e.target.value as ImageWrapMode;
                    setDraft({
                      ...draft,
                      wrapMode: wrap,
                      anchorType: wrap === 'inline' ? 'inline' : 'anchor',
                      zIndex: wrap === 'behindText' ? -1 : wrap === 'inFrontOfText' ? 15 : 1,
                    });
                  }}
                  className="nf-input w-full rounded px-2 py-1.5"
                >
                  {IMAGE_WRAP_LABELS.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Alinhamento</label>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'left', icon: AlignLeft, label: 'Esq.' },
                      { id: 'center', icon: AlignCenter, label: 'Centro' },
                      { id: 'right', icon: AlignRight, label: 'Dir.' },
                    ] as const
                  ).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      disabled={!draft}
                      onClick={() => draft && setDraft({ ...draft, alignment: a.id })}
                      className={`inline-flex items-center justify-center gap-1 rounded border py-1.5 text-[11px] ${
                        draft?.alignment === a.id
                          ? 'border-[#477DAA] bg-[#477DAA]/20 text-[#E8EDF3]'
                          : 'nf-border nf-muted-text hover:bg-[#242B35]'
                      }`}
                    >
                      <a.icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Caption & Alt */}
            <div className="grid gap-2.5">
              <div>
                <label className="nf-muted-text mb-1 block text-[11px]">Legenda (opcional)</label>
                <input
                  type="text"
                  disabled={!draft}
                  value={draft?.caption || ''}
                  onChange={(e) => draft && setDraft({ ...draft, caption: e.target.value })}
                  placeholder="Ex.: Figura 1 — Mapa da Academia de Cinzas"
                  className="nf-input w-full rounded px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="nf-muted-text mb-1 block text-[11px]">Texto alternativo (acessibilidade / DOCX)</label>
                <input
                  type="text"
                  disabled={!draft}
                  value={draft?.altText || ''}
                  onChange={(e) => draft && setDraft({ ...draft, altText: e.target.value })}
                  placeholder="Descrição concisa da imagem"
                  className="nf-input w-full rounded px-2.5 py-1.5"
                />
              </div>
            </div>

            {/* Advanced Positioning */}
            <div className="nf-border rounded-lg border p-3">
              <button
                type="button"
                onClick={() => setShowAdvanced((s) => !s)}
                className="flex w-full items-center justify-between text-left text-[11px] font-semibold"
              >
                <span>Posicionamento avançado e distância do texto</span>
                <span className="nf-muted-text">{showAdvanced ? 'Ocultar' : 'Expandir'}</span>
              </button>

              {showAdvanced && draft && (
                <div className="mt-3 space-y-2.5 text-[11px]">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="nf-muted-text mb-0.5 block">Horizontal relativo a</label>
                      <select
                        value={draft.horizontalRel || 'margin'}
                        onChange={(e) => setDraft({ ...draft, horizontalRel: e.target.value as ImageHorizontalRel })}
                        className="nf-input w-full rounded px-2 py-1"
                      >
                        <option value="margin">Margem</option>
                        <option value="page">Página</option>
                        <option value="column">Coluna</option>
                        <option value="character">Caractere</option>
                      </select>
                    </div>
                    <div>
                      <label className="nf-muted-text mb-0.5 block">Vertical relativo a</label>
                      <select
                        value={draft.verticalRel || 'paragraph'}
                        onChange={(e) => setDraft({ ...draft, verticalRel: e.target.value as ImageVerticalRel })}
                        className="nf-input w-full rounded px-2 py-1"
                      >
                        <option value="paragraph">Parágrafo</option>
                        <option value="margin">Margem</option>
                        <option value="page">Página</option>
                        <option value="line">Linha</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { k: 'distTopPx', label: 'Sup. (px)' },
                        { k: 'distBottomPx', label: 'Inf. (px)' },
                        { k: 'distLeftPx', label: 'Esq. (px)' },
                        { k: 'distRightPx', label: 'Dir. (px)' },
                      ] as const
                    ).map((d) => (
                      <div key={d.k}>
                        <label className="nf-muted-text block text-[10px]">{d.label}</label>
                        <input
                          type="number"
                          min={0}
                          max={120}
                          value={draft[d.k] ?? 8}
                          onChange={(e) => setDraft({ ...draft, [d.k]: Number(e.target.value) || 0 })}
                          className="nf-input w-full rounded px-1.5 py-1 font-mono-tabular"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={draft.moveWithText !== false}
                        onChange={(e) => setDraft({ ...draft, moveWithText: e.target.checked })}
                      />
                      Mover com o texto
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.allowOverlap)}
                        onChange={(e) => setDraft({ ...draft, allowOverlap: e.target.checked })}
                      />
                      Permitir sobreposição
                    </label>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="nf-border flex items-center justify-end gap-2 border-t px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="nf-border nf-muted-text rounded-md border px-3 py-1.5 text-xs hover:bg-[#242B35]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!draft || busy}
            onClick={() => {
              if (!draft) return;
              onInsert(draft);
              onClose();
            }}
            className="nf-btn-primary rounded-md px-4 py-1.5 text-xs font-semibold disabled:opacity-40"
          >
            Inserir imagem
          </button>
        </div>
      </div>
    </div>
  );
};

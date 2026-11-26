import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Crop,
  Lock,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  DocumentImageModel,
  ImageHorizontalRel,
  ImageVerticalRel,
  ImageWrapMode,
} from '../../types/novelforge';
import {
  IMAGE_WRAP_LABELS,
  normalizeCrop,
  pxToCm,
  pxToUnit,
  unitToPx,
  uploadImageToProjectMedia,
  type ImageUnit,
} from './imageUtils';

interface ImagePropertiesModalProps {
  projectId: string;
  image: DocumentImageModel;
  onApply: (next: Partial<DocumentImageModel>) => void;
  onDelete: () => void;
  onClose: () => void;
}

export const ImagePropertiesModal: React.FC<ImagePropertiesModalProps> = ({
  projectId,
  image,
  onApply,
  onDelete,
  onClose,
}) => {
  const [draft, setDraft] = useState<DocumentImageModel>({
    ...image,
    crop: normalizeCrop(image.crop),
  });
  const [unit, setUnit] = useState<ImageUnit>('cm');
  const [tab, setTab] = useState<'size' | 'crop' | 'position'>('size');
  const [busy, setBusy] = useState(false);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const naturalW = draft.naturalWidthPx || draft.widthPx || 360;
  const naturalH = draft.naturalHeightPx || draft.heightPx || 240;
  const ratio = naturalW / Math.max(1, naturalH);
  const crop = normalizeCrop(draft.crop);

  const handleReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const uploaded = await uploadImageToProjectMedia({ projectId, file });
      const newRatio = uploaded.naturalWidthPx / Math.max(1, uploaded.naturalHeightPx);
      setDraft({
        ...draft,
        src: uploaded.url,
        originalFileName: uploaded.originalFileName,
        mimeType: uploaded.mimeType,
        fileSizeBytes: uploaded.fileSizeBytes,
        naturalWidthPx: uploaded.naturalWidthPx,
        naturalHeightPx: uploaded.naturalHeightPx,
        heightPx: draft.lockAspectRatio ? Math.round(draft.widthPx / newRatio) : draft.heightPx,
      });
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="nf-modal-glass flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl">
        <div className="nf-border flex items-center justify-between border-b px-5 py-3.5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="nf-accent-text h-4 w-4" />
            <h2 className="font-display text-base font-semibold">Formatar Imagem</h2>
          </div>
          <button type="button" onClick={onClose} className="nf-muted-text rounded p-1 hover:bg-[#242B35]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="nf-surface-alt nf-border flex gap-1 border-b px-4 py-2 text-xs">
          {(
            [
              { id: 'size', label: 'Tamanho, Disposição & Legenda' },
              { id: 'crop', label: 'Cortar & Rotação' },
              { id: 'position', label: 'Posicionamento Avançado' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 font-medium ${
                tab === t.id
                  ? 'bg-[#477DAA]/25 text-[#E8EDF3]'
                  : 'nf-muted-text hover:bg-[#242B35]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-5 text-xs md:grid-cols-12">
          {/* Live Preview Column */}
          <div className="nf-surface-alt nf-border flex flex-col items-center justify-between rounded-lg border p-3 md:col-span-5">
            <div className="flex flex-1 items-center justify-center overflow-hidden p-2">
              <img
                src={draft.src}
                alt={draft.altText || ''}
                style={{
                  transform: draft.rotationDeg ? `rotate(${draft.rotationDeg}deg)` : undefined,
                  clipPath:
                    crop.top || crop.right || crop.bottom || crop.left
                      ? `inset(${crop.top}% ${crop.right}% ${crop.bottom}% ${crop.left}%)`
                      : undefined,
                }}
                className="max-h-[200px] max-w-full rounded object-contain"
              />
            </div>

            <div className="w-full space-y-2 border-t border-[#303844] pt-2.5">
              <div className="nf-muted-text flex justify-between font-mono-tabular text-[10px]">
                <span>Atual: {pxToCm(draft.widthPx)}×{pxToCm(draft.heightPx)} cm</span>
                <span>Orig.: {naturalW}×{naturalH} px</span>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => replaceInputRef.current?.click()}
                  className="nf-border inline-flex flex-1 items-center justify-center gap-1 rounded border px-2 py-1 text-[11px] hover:bg-[#242B35]"
                >
                  <RefreshCw className="h-3 w-3" />
                  {busy ? 'Trocando...' : 'Substituir'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      widthPx: naturalW,
                      heightPx: naturalH,
                      crop: { top: 0, right: 0, bottom: 0, left: 0 },
                      rotationDeg: 0,
                    })
                  }
                  className="nf-border inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] hover:bg-[#242B35]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Restaurar
                </button>
              </div>
              <input
                ref={replaceInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                className="hidden"
                onChange={handleReplaceFile}
              />
            </div>
          </div>

          {/* Controls Column */}
          <div className="space-y-4 md:col-span-7">
            {tab === 'size' && (
              <>
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-semibold">Dimensões</span>
                    <div className="flex gap-1">
                      {(['cm', 'mm', 'px'] as const).map((u) => (
                        <button
                          key={u}
                          type="button"
                          onClick={() => setUnit(u)}
                          className={`rounded px-1.5 py-0.5 text-[10px] ${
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
                        value={pxToUnit(draft.widthPx, unit)}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!Number.isFinite(v) || v <= 0) return;
                          const nextW = unitToPx(v, unit);
                          setDraft({
                            ...draft,
                            widthPx: nextW,
                            heightPx: draft.lockAspectRatio ? Math.max(16, Math.round(nextW / ratio)) : draft.heightPx,
                          });
                        }}
                        className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                      />
                    </div>
                    <div className="col-span-1 flex justify-center pb-1.5">
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, lockAspectRatio: !draft.lockAspectRatio })}
                        className="nf-border rounded border p-1 hover:bg-[#242B35]"
                      >
                        {draft.lockAspectRatio ? (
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
                        value={pxToUnit(draft.heightPx, unit)}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!Number.isFinite(v) || v <= 0) return;
                          const nextH = unitToPx(v, unit);
                          setDraft({
                            ...draft,
                            heightPx: nextH,
                            widthPx: draft.lockAspectRatio ? Math.max(16, Math.round(nextH * ratio)) : draft.widthPx,
                          });
                        }}
                        className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold">Disposição com o texto (Compatível com Word)</label>
                  <select
                    value={draft.wrapMode}
                    onChange={(e) => {
                      const wrap = e.target.value as ImageWrapMode;
                      setDraft({
                        ...draft,
                        wrapMode: wrap,
                        anchorType: wrap === 'inline' ? 'inline' : 'anchor',
                        zIndex: wrap === 'behindText' ? -1 : wrap === 'inFrontOfText' ? 15 : 1,
                      });
                    }}
                    className="nf-input w-full rounded px-2.5 py-1.5"
                  >
                    {IMAGE_WRAP_LABELS.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.label} — {w.desc}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold">Alinhamento</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'left', icon: AlignLeft, label: 'Esquerda' },
                        { id: 'center', icon: AlignCenter, label: 'Centralizado' },
                        { id: 'right', icon: AlignRight, label: 'Direita' },
                      ] as const
                    ).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, alignment: a.id })}
                        className={`inline-flex items-center justify-center gap-1.5 rounded border py-1.5 ${
                          draft.alignment === a.id
                            ? 'border-[#477DAA] bg-[#477DAA]/20 text-[#E8EDF3]'
                            : 'nf-border nf-muted-text hover:bg-[#242B35]'
                        }`}
                      >
                        <a.icon className="h-3.5 w-3.5" />
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div>
                    <label className="nf-muted-text mb-1 block">Legenda</label>
                    <input
                      value={draft.caption || ''}
                      onChange={(e) => setDraft({ ...draft, caption: e.target.value })}
                      className="nf-input w-full rounded px-2.5 py-1.5"
                      placeholder="Legenda abaixo da imagem..."
                    />
                  </div>
                  <div>
                    <label className="nf-muted-text mb-1 block">Texto alternativo</label>
                    <input
                      value={draft.altText || ''}
                      onChange={(e) => setDraft({ ...draft, altText: e.target.value })}
                      className="nf-input w-full rounded px-2.5 py-1.5"
                      placeholder="Descrição acessível..."
                    />
                  </div>
                </div>
              </>
            )}

            {tab === 'crop' && (
              <div className="space-y-4">
                <div className="flex items-center gap-1.5 font-semibold">
                  <Crop className="nf-accent-text h-4 w-4" />
                  Recorte percentual (preservado no DOCX via srcRect)
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      { k: 'top', label: 'Topo (%)' },
                      { k: 'bottom', label: 'Base (%)' },
                      { k: 'left', label: 'Esquerda (%)' },
                      { k: 'right', label: 'Direita (%)' },
                    ] as const
                  ).map((side) => (
                    <div key={side.k}>
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="nf-muted-text">{side.label}</span>
                        <span className="font-mono-tabular">{crop[side.k]}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={60}
                        value={crop[side.k]}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            crop: { ...crop, [side.k]: Number(e.target.value) || 0 },
                          })
                        }
                        className="w-full"
                      />
                    </div>
                  ))}
                </div>

                <div className="nf-border border-t pt-3">
                  <div className="mb-1 flex justify-between">
                    <span className="font-semibold">Rotação (graus)</span>
                    <span className="font-mono-tabular">{draft.rotationDeg || 0}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={draft.rotationDeg || 0}
                    onChange={(e) => setDraft({ ...draft, rotationDeg: Number(e.target.value) || 0 })}
                    className="w-full"
                  />
                  <div className="mt-2 flex gap-1.5">
                    {[0, 90, 180, -90].map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => setDraft({ ...draft, rotationDeg: deg })}
                        className="nf-border rounded border px-2 py-1 text-[10px] hover:bg-[#242B35]"
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'position' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="nf-muted-text mb-1 block">Posição horizontal relativa a</label>
                    <select
                      value={draft.horizontalRel || 'margin'}
                      onChange={(e) => setDraft({ ...draft, horizontalRel: e.target.value as ImageHorizontalRel })}
                      className="nf-input w-full rounded px-2 py-1.5"
                    >
                      <option value="margin">Margem</option>
                      <option value="page">Página</option>
                      <option value="column">Coluna</option>
                      <option value="character">Caractere</option>
                    </select>
                  </div>
                  <div>
                    <label className="nf-muted-text mb-1 block">Posição vertical relativa a</label>
                    <select
                      value={draft.verticalRel || 'paragraph'}
                      onChange={(e) => setDraft({ ...draft, verticalRel: e.target.value as ImageVerticalRel })}
                      className="nf-input w-full rounded px-2 py-1.5"
                    >
                      <option value="paragraph">Parágrafo</option>
                      <option value="margin">Margem</option>
                      <option value="page">Página</option>
                      <option value="line">Linha</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="nf-muted-text mb-1 block">Deslocamento horizontal (px)</label>
                    <input
                      type="number"
                      value={draft.offsetXPx || 0}
                      onChange={(e) => setDraft({ ...draft, offsetXPx: Number(e.target.value) || 0 })}
                      className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="nf-muted-text mb-1 block">Deslocamento vertical (px)</label>
                    <input
                      type="number"
                      value={draft.offsetYPx || 0}
                      onChange={(e) => setDraft({ ...draft, offsetYPx: Number(e.target.value) || 0 })}
                      className="nf-input w-full rounded px-2 py-1.5 font-mono-tabular"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold">Distância do texto (px)</label>
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        { k: 'distTopPx', label: 'Superior' },
                        { k: 'distBottomPx', label: 'Inferior' },
                        { k: 'distLeftPx', label: 'Esquerda' },
                        { k: 'distRightPx', label: 'Direita' },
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
                          className="nf-input w-full rounded px-2 py-1 font-mono-tabular"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="anchorMove"
                      checked={draft.moveWithText !== false}
                      onChange={() => setDraft({ ...draft, moveWithText: true })}
                    />
                    Mover objeto com o texto (âncora ao parágrafo)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="anchorMove"
                      checked={draft.moveWithText === false}
                      onChange={() => setDraft({ ...draft, moveWithText: false })}
                    />
                    Fixar posição na página
                  </label>
                  <label className="flex items-center gap-2 pt-1">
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

        <div className="nf-border flex items-center justify-between border-t px-5 py-3">
          <button
            type="button"
            onClick={() => {
              onDelete();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/15"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Excluir imagem
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="nf-border nf-muted-text rounded-md border px-3 py-1.5 text-xs hover:bg-[#242B35]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draft);
                onClose();
              }}
              className="nf-btn-primary rounded-md px-4 py-1.5 text-xs font-semibold"
            >
              Aplicar alterações
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

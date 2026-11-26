import type {
  DocumentImageModel,
  ImageCropRect,
  ImageHorizontalRel,
  ImageVerticalRel,
  ImageWrapMode,
} from '../../types/novelforge';

export const PX_PER_INCH = 96;
export const CM_PER_INCH = 2.54;
export const MM_PER_INCH = 25.4;
export const EMU_PER_INCH = 914400;
export const EMU_PER_PX = EMU_PER_INCH / PX_PER_INCH; // 9525

export type ImageUnit = 'cm' | 'mm' | 'px';

export function pxToCm(px: number): number {
  return Number(((px / PX_PER_INCH) * CM_PER_INCH).toFixed(2));
}

export function cmToPx(cm: number): number {
  return Math.max(12, Math.round((cm / CM_PER_INCH) * PX_PER_INCH));
}

export function pxToMm(px: number): number {
  return Number(((px / PX_PER_INCH) * MM_PER_INCH).toFixed(1));
}

export function mmToPx(mm: number): number {
  return Math.max(12, Math.round((mm / MM_PER_INCH) * PX_PER_INCH));
}

export function pxToUnit(px: number, unit: ImageUnit): number {
  if (unit === 'cm') return pxToCm(px);
  if (unit === 'mm') return pxToMm(px);
  return Math.round(px);
}

export function unitToPx(value: number, unit: ImageUnit): number {
  if (!Number.isFinite(value) || value <= 0) return 120;
  if (unit === 'cm') return cmToPx(value);
  if (unit === 'mm') return mmToPx(value);
  return Math.max(12, Math.round(value));
}

export function emuToPx(emu: number): number {
  return Math.max(1, Math.round(emu / EMU_PER_PX));
}

export function pxToEmu(px: number): number {
  return Math.max(9525, Math.round(px * EMU_PER_PX));
}

export const IMAGE_WRAP_LABELS: Array<{ id: ImageWrapMode; label: string; desc: string }> = [
  { id: 'inline', label: 'Em linha com o texto', desc: 'Flui dentro da linha como um caractere.' },
  { id: 'square', label: 'Quadrado', desc: 'O texto contorna a moldura retangular da imagem.' },
  { id: 'tight', label: 'Justo', desc: 'O texto ajusta-se de forma próxima ao contorno.' },
  { id: 'through', label: 'Através', desc: 'O texto preenche áreas livres ao redor da imagem.' },
  { id: 'topAndBottom', label: 'Superior e inferior', desc: 'Texto apenas acima e abaixo, sem texto nas laterais.' },
  { id: 'behindText', label: 'Atrás do texto', desc: 'Imagem posicionada em camada atrás do texto.' },
  { id: 'inFrontOfText', label: 'Na frente do texto', desc: 'Imagem flutuante sobreposta ao texto.' },
];

export function formatBytesPt(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function normalizeCrop(crop?: Partial<ImageCropRect> | null): ImageCropRect {
  return {
    top: Math.max(0, Math.min(80, Number(crop?.top ?? 0) || 0)),
    right: Math.max(0, Math.min(80, Number(crop?.right ?? 0) || 0)),
    bottom: Math.max(0, Math.min(80, Number(crop?.bottom ?? 0) || 0)),
    left: Math.max(0, Math.min(80, Number(crop?.left ?? 0) || 0)),
  };
}

export function buildDefaultImageModel(partial: Partial<DocumentImageModel> & { src: string }): DocumentImageModel {
  const naturalW = partial.naturalWidthPx || partial.widthPx || 360;
  const naturalH = partial.naturalHeightPx || partial.heightPx || 240;
  const wrapMode: ImageWrapMode = partial.wrapMode || 'topAndBottom';
  const anchorType = partial.anchorType || (wrapMode === 'inline' ? 'inline' : 'anchor');

  return {
    id: partial.id || `img-${Math.random().toString(36).slice(2, 10)}`,
    src: partial.src,
    originalFileName: partial.originalFileName || '',
    mimeType: partial.mimeType || 'image/png',
    fileSizeBytes: partial.fileSizeBytes || 0,
    naturalWidthPx: naturalW,
    naturalHeightPx: naturalH,
    widthPx: Math.max(16, Math.round(partial.widthPx || naturalW)),
    heightPx: Math.max(16, Math.round(partial.heightPx || naturalH)),
    lockAspectRatio: partial.lockAspectRatio ?? true,
    crop: normalizeCrop(partial.crop),
    rotationDeg: Number(partial.rotationDeg || 0),
    alignment: partial.alignment || 'center',
    wrapMode,
    anchorType,
    horizontalRel: (partial.horizontalRel as ImageHorizontalRel) || 'margin',
    verticalRel: (partial.verticalRel as ImageVerticalRel) || 'paragraph',
    offsetXPx: Number(partial.offsetXPx || 0),
    offsetYPx: Number(partial.offsetYPx || 0),
    distTopPx: partial.distTopPx ?? 8,
    distBottomPx: partial.distBottomPx ?? 8,
    distLeftPx: partial.distLeftPx ?? 12,
    distRightPx: partial.distRightPx ?? 12,
    zIndex: partial.zIndex ?? (wrapMode === 'behindText' ? -1 : wrapMode === 'inFrontOfText' ? 15 : 1),
    moveWithText: partial.moveWithText ?? true,
    allowOverlap: partial.allowOverlap ?? (wrapMode === 'behindText' || wrapMode === 'inFrontOfText'),
    altText: partial.altText || '',
    caption: partial.caption || '',
  };
}

export function serializeImageToHtml(model: DocumentImageModel): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const crop = normalizeCrop(model.crop);
  const attrs: string[] = [
    `src="${esc(model.src)}"`,
    `alt="${esc(model.altText || '')}"`,
    `width="${Math.round(model.widthPx)}"`,
    `height="${Math.round(model.heightPx)}"`,
    `data-img-id="${esc(model.id)}"`,
    `data-img-wrap="${esc(model.wrapMode)}"`,
    `data-img-anchor="${esc(model.anchorType)}"`,
    `data-img-align="${esc(model.alignment)}"`,
    `data-img-nat-w="${Math.round(model.naturalWidthPx || model.widthPx)}"`,
    `data-img-nat-h="${Math.round(model.naturalHeightPx || model.heightPx)}"`,
    `data-img-lock="${model.lockAspectRatio ? 'true' : 'false'}"`,
    `data-img-rot="${Number(model.rotationDeg || 0)}"`,
    `data-img-crop="${crop.top},${crop.right},${crop.bottom},${crop.left}"`,
    `data-img-hrel="${esc(model.horizontalRel || 'margin')}"`,
    `data-img-vrel="${esc(model.verticalRel || 'paragraph')}"`,
    `data-img-offx="${Math.round(model.offsetXPx || 0)}"`,
    `data-img-offy="${Math.round(model.offsetYPx || 0)}"`,
    `data-img-dist="${Math.round(model.distTopPx ?? 8)},${Math.round(model.distRightPx ?? 12)},${Math.round(model.distBottomPx ?? 8)},${Math.round(model.distLeftPx ?? 12)}"`,
    `data-img-z="${Number(model.zIndex ?? 1)}"`,
    `data-img-move="${model.moveWithText === false ? 'false' : 'true'}"`,
    `data-img-overlap="${model.allowOverlap ? 'true' : 'false'}"`,
  ];
  if (model.caption) attrs.push(`data-img-caption="${esc(model.caption)}"`);
  if (model.originalFileName) attrs.push(`data-img-filename="${esc(model.originalFileName)}"`);
  if (model.mimeType) attrs.push(`data-img-mime="${esc(model.mimeType)}"`);

  const styles: string[] = [
    `width:${Math.round(model.widthPx)}px`,
    `height:${Math.round(model.heightPx)}px`,
  ];
  if (model.rotationDeg) styles.push(`transform:rotate(${model.rotationDeg}deg)`);
  if (crop.top || crop.right || crop.bottom || crop.left) {
    styles.push(`clip-path:inset(${crop.top}% ${crop.right}% ${crop.bottom}% ${crop.left}%)`);
  }
  attrs.push(`style="${styles.join(';')}"`);
  return `<img ${attrs.join(' ')} />`;
}

export async function readFileAsDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.readAsDataURL(file);
  });
}

export async function probeImageDimensions(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 360,
        height: img.naturalHeight || 240,
      });
    };
    img.onerror = () => resolve({ width: 360, height: 240 });
    img.src = src;
  });
}

export async function uploadImageToProjectMedia(params: {
  projectId: string;
  file: File | Blob;
  fileName?: string;
}): Promise<{
  id: string;
  url: string;
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  naturalWidthPx: number;
  naturalHeightPx: number;
}> {
  const dataUrl = await readFileAsDataUrl(params.file);
  const mimeType = params.file.type || 'image/png';
  const fileName = params.fileName || (params.file instanceof File ? params.file.name : 'imagem.png');

  const res = await fetch('/api/media/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      projectId: params.projectId,
      fileName,
      mimeType,
      dataBase64: dataUrl,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Falha ao salvar imagem no projeto.');
  }

  const uploaded = await res.json();
  const dims = await probeImageDimensions(uploaded.url);
  return {
    id: uploaded.id,
    url: uploaded.url,
    originalFileName: uploaded.originalFileName || fileName,
    mimeType: uploaded.mimeType || mimeType,
    fileSizeBytes: uploaded.fileSizeBytes || params.file.size,
    naturalWidthPx: dims.width,
    naturalHeightPx: dims.height,
  };
}

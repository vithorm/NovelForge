import React, { useRef, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Crop,
  Maximize2,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { DocumentImageModel, ImageWrapMode } from '../../types/novelforge';
import { IMAGE_WRAP_LABELS, normalizeCrop, pxToCm } from './imageUtils';

export interface RichImageExtensionOptions {
  onOpenImageProperties?: (attrs: DocumentImageModel, updateAttrs: (next: Partial<DocumentImageModel>) => void, deleteNode: () => void) => void;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    richImage: {
      insertRichImage: (attrs: Partial<DocumentImageModel> & { src: string }) => ReturnType;
    };
  }
}

const RichImageNodeView: React.FC<NodeViewProps> = ({ node, updateAttributes, selected, deleteNode, extension }) => {
  const attrs = node.attrs as DocumentImageModel;
  const [resizing, setResizing] = useState(false);
  const startRef = useRef<{ x: number; y: number; w: number; h: number; corner: string } | null>(null);

  const widthPx = Math.max(24, Number(attrs.widthPx) || 320);
  const heightPx = Math.max(24, Number(attrs.heightPx) || 200);
  const naturalW = Math.max(24, Number(attrs.naturalWidthPx) || widthPx);
  const naturalH = Math.max(24, Number(attrs.naturalHeightPx) || heightPx);
  const lockAspect = attrs.lockAspectRatio !== false;
  const wrapMode: ImageWrapMode = attrs.wrapMode || 'topAndBottom';
  const alignment = attrs.alignment || 'center';
  const rotationDeg = Number(attrs.rotationDeg || 0);
  const crop = normalizeCrop(attrs.crop);
  const distTop = Number(attrs.distTopPx ?? 8);
  const distBottom = Number(attrs.distBottomPx ?? 8);
  const distLeft = Number(attrs.distLeftPx ?? 12);
  const distRight = Number(attrs.distRightPx ?? 12);
  const offsetX = Number(attrs.offsetXPx || 0);
  const offsetY = Number(attrs.offsetYPx || 0);

  const beginResize = (e: React.MouseEvent, corner: string) => {
    e.preventDefault();
    e.stopPropagation();
    setResizing(true);
    startRef.current = { x: e.clientX, y: e.clientY, w: widthPx, h: heightPx, corner };

    const onMove = (ev: MouseEvent) => {
      if (!startRef.current) return;
      const dx = ev.clientX - startRef.current.x;
      const dy = ev.clientY - startRef.current.y;
      const ratio = startRef.current.w / Math.max(1, startRef.current.h);

      let nextW = startRef.current.w;
      let nextH = startRef.current.h;

      if (corner.includes('e')) nextW = Math.max(32, startRef.current.w + dx);
      if (corner.includes('w')) nextW = Math.max(32, startRef.current.w - dx);
      if (corner.includes('s')) nextH = Math.max(32, startRef.current.h + dy);
      if (corner.includes('n')) nextH = Math.max(32, startRef.current.h - dy);

      if (lockAspect && (corner.length === 2 || corner === 'e' || corner === 'w')) {
        nextH = Math.max(24, Math.round(nextW / ratio));
      } else if (lockAspect && (corner === 'n' || corner === 's')) {
        nextW = Math.max(24, Math.round(nextH * ratio));
      }

      updateAttributes({
        widthPx: Math.round(nextW),
        heightPx: Math.round(nextH),
      });
    };

    const onUp = () => {
      setResizing(false);
      startRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const horizontalRel = attrs.horizontalRel || 'margin';
  const verticalRel = attrs.verticalRel || 'paragraph';
  const isPageAnchoredH = horizontalRel === 'page';
  const isPageAnchoredV = verticalRel === 'page';
  const isFloatingOverlay = wrapMode === 'behindText' || wrapMode === 'inFrontOfText';
  const isFullPageCover =
    (isPageAnchoredV || isPageAnchoredH || isFloatingOverlay) &&
    heightPx >= 760 &&
    widthPx >= 520;

  const wrapperStyle: React.CSSProperties = {
    position: 'relative',
    marginTop: isFullPageCover || isFloatingOverlay ? '0px' : `${distTop}px`,
    marginBottom: isFullPageCover || isFloatingOverlay ? '0px' : `${distBottom}px`,
    marginLeft:
      wrapMode === 'topAndBottom'
        ? alignment === 'center'
          ? 'auto'
          : alignment === 'right'
            ? 'auto'
            : '0'
        : `${distLeft}px`,
    marginRight:
      wrapMode === 'topAndBottom'
        ? alignment === 'center'
          ? 'auto'
          : alignment === 'left'
            ? 'auto'
            : '0'
        : `${distRight}px`,
    width: wrapMode === 'inline' ? 'auto' : isPageAnchoredH || isFullPageCover ? '100%' : `${widthPx}px`,
    maxWidth: isPageAnchoredH || isFullPageCover || isFloatingOverlay ? 'none' : '100%',
    zIndex: wrapMode === 'behindText' ? 0 : wrapMode === 'inFrontOfText' ? 20 : 2,
  };

  let innerAnchorStyle: React.CSSProperties | undefined;

  if (isFullPageCover) {
    // Full-page bleed cover (e.g., Word cover anchored to page 0,0 covering A4 edge-to-edge)
    // Occupies exactly 1 page's content box in normal flow while the visual image bleeds over margins!
    wrapperStyle.display = 'block';
    wrapperStyle.height = 'calc(var(--nf-sheet-h, 1123px) - var(--nf-pad-top, 75px) - var(--nf-pad-bottom, 75px) - 2px)';
    wrapperStyle.overflow = 'visible';
    wrapperStyle.margin = '0';
    wrapperStyle.zIndex = wrapMode === 'behindText' ? 0 : 12;

    const bleedLeft = isPageAnchoredH
      ? `calc(var(--nf-pad-left, 75px) * -1 + ${offsetX}px)`
      : `calc(var(--nf-pad-left, 75px) * -1)`;
    const bleedTop = isPageAnchoredV
      ? `calc(var(--nf-pad-top, 75px) * -1 + ${offsetY}px)`
      : `calc(var(--nf-pad-top, 75px) * -1)`;

    innerAnchorStyle = {
      position: 'absolute',
      left: bleedLeft,
      top: bleedTop,
      width: `min(${widthPx}px, var(--nf-sheet-w, 794px))`,
      height: `min(${heightPx}px, var(--nf-sheet-h, 1123px))`,
      maxWidth: 'var(--nf-sheet-w, 794px)',
      maxHeight: 'var(--nf-sheet-h, 1123px)',
      overflow: 'hidden',
    };
  } else if (isFloatingOverlay) {
    // True floating layer (behind text or in front of text): zero height in text flow so text flows under/over
    wrapperStyle.display = 'block';
    wrapperStyle.height = '0px';
    wrapperStyle.margin = '0';
    wrapperStyle.overflow = 'visible';
    wrapperStyle.zIndex = wrapMode === 'behindText' ? 0 : 20;

    let leftExpr: string;
    if (isPageAnchoredH) {
      leftExpr = `calc(var(--nf-pad-left, 75px) * -1 + ${offsetX}px)`;
    } else if (offsetX !== 0) {
      leftExpr = `${offsetX}px`;
    } else if (alignment === 'center') {
      leftExpr = `calc(50% - ${Math.round(widthPx / 2)}px)`;
    } else if (alignment === 'right') {
      leftExpr = `calc(100% - ${widthPx}px)`;
    } else {
      leftExpr = '0px';
    }

    const topExpr = isPageAnchoredV
      ? `calc(var(--nf-pad-top, 75px) * -1 + ${offsetY}px)`
      : `${offsetY}px`;

    innerAnchorStyle = {
      position: 'absolute',
      left: leftExpr,
      top: topExpr,
      width: `${widthPx}px`,
      height: `${heightPx}px`,
      maxWidth: 'none',
      pointerEvents: 'auto',
    };
  } else if (wrapMode === 'square' || wrapMode === 'tight' || wrapMode === 'through') {
    if (alignment === 'left') {
      wrapperStyle.float = 'left';
      wrapperStyle.marginLeft = isPageAnchoredH ? `calc(var(--nf-pad-left, 75px) * -1 + ${offsetX}px)` : '0px';
      wrapperStyle.marginRight = `${distRight}px`;
    } else if (alignment === 'right') {
      wrapperStyle.float = 'right';
      wrapperStyle.marginRight = isPageAnchoredH ? `calc(var(--nf-pad-right, 75px) * -1)` : '0px';
      wrapperStyle.marginLeft = `${distLeft}px`;
    } else {
      wrapperStyle.marginLeft = 'auto';
      wrapperStyle.marginRight = 'auto';
      wrapperStyle.display = 'block';
    }
  } else if (wrapMode === 'inline') {
    wrapperStyle.display = 'inline-block';
    wrapperStyle.verticalAlign = 'bottom';
    wrapperStyle.marginTop = '2px';
    wrapperStyle.marginBottom = '2px';
    wrapperStyle.marginLeft = '4px';
    wrapperStyle.marginRight = '4px';
  } else if (isPageAnchoredH) {
    // topAndBottom anchored to page edges (e.g. wide banner exceeding left/right margins)
    wrapperStyle.display = 'block';
    wrapperStyle.width = `${widthPx}px`;
    wrapperStyle.marginLeft = `calc(var(--nf-pad-left, 75px) * -1 + ${offsetX}px)`;
    wrapperStyle.marginRight = '0px';
  } else if (offsetX || offsetY) {
    wrapperStyle.transform = `translate(${offsetX}px, ${offsetY}px)`;
  }

  const hasCrop = crop.top > 0 || crop.right > 0 || crop.bottom > 0 || crop.left > 0;
  const imgStyle: React.CSSProperties = {
    width: isFullPageCover ? '100%' : `${widthPx}px`,
    height: isFullPageCover ? '100%' : `${heightPx}px`,
    maxWidth: isPageAnchoredH || isFullPageCover || isFloatingOverlay ? 'none' : '100%',
    display: 'block',
    objectFit: isFullPageCover ? 'cover' : 'fill',
    transform: rotationDeg ? `rotate(${rotationDeg}deg)` : undefined,
    clipPath: hasCrop ? `inset(${crop.top}% ${crop.right}% ${crop.bottom}% ${crop.left}%)` : undefined,
    opacity: wrapMode === 'behindText' && !isFullPageCover ? 0.92 : 1,
  };

  const openInspector = () => {
    const opts = extension.options as RichImageExtensionOptions;
    opts.onOpenImageProperties?.(
      { ...attrs, widthPx, heightPx, naturalWidthPx: naturalW, naturalHeightPx: naturalH, crop, wrapMode, alignment },
      (next) => updateAttributes(next),
      deleteNode
    );
  };

  return (
    <NodeViewWrapper
      as={wrapMode === 'inline' ? 'span' : 'figure'}
      className={`nf-rich-image-node group relative ${selected && !isFullPageCover ? 'ring-2 ring-[#477DAA]' : ''}`}
      data-wrap={wrapMode}
      data-align={alignment}
      data-fullpage-cover={isFullPageCover ? 'true' : undefined}
      style={wrapperStyle}
      contentEditable={false}
    >
      <div
        className={`relative inline-block ${isPageAnchoredH || isFullPageCover || isFloatingOverlay ? '' : 'max-w-full'} ${selected && isFullPageCover ? 'ring-2 ring-[#477DAA]' : ''}`}
        style={innerAnchorStyle}
        onDoubleClick={openInspector}
      >
        <img
          src={attrs.src}
          alt={attrs.altText || ''}
          draggable={false}
          style={imgStyle}
          className={isFullPageCover ? '' : 'rounded-[2px]'}
        />

        {/* Resize handles when selected */}
        {selected && (
          <>
            {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
              <span
                key={corner}
                onMouseDown={(e) => beginResize(e, corner)}
                className={`absolute z-30 h-2.5 w-2.5 rounded-sm border border-white bg-[#477DAA] shadow ${
                  corner === 'nw'
                    ? '-left-1.5 -top-1.5 cursor-nwse-resize'
                    : corner === 'ne'
                    ? '-right-1.5 -top-1.5 cursor-nesw-resize'
                    : corner === 'sw'
                    ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                    : '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                }`}
              />
            ))}
            <span
              onMouseDown={(e) => beginResize(e, 'e')}
              className="absolute -right-1 top-1/2 z-30 h-5 w-1.5 -translate-y-1/2 cursor-ew-resize rounded-sm bg-[#477DAA]"
            />
            <span
              onMouseDown={(e) => beginResize(e, 's')}
              className="absolute -bottom-1 left-1/2 z-30 h-1.5 w-5 -translate-x-1/2 cursor-ns-resize rounded-sm bg-[#477DAA]"
            />
          </>
        )}

        {/* Dimension badge during active resize */}
        {resizing && (
          <div className="pointer-events-none absolute bottom-2 right-2 z-30 rounded bg-[#111317]/90 px-1.5 py-0.5 font-mono-tabular text-[10px] text-[#E8EDF3]">
            {pxToCm(widthPx)} × {pxToCm(heightPx)} cm ({Math.round(widthPx)}×{Math.round(heightPx)} px)
          </div>
        )}

        {/* Quick Editorial Floating Toolbar on Select */}
        {selected && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className={`no-print absolute left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-lg border border-[#303844] bg-[#1B2028] px-2 py-1 text-[11px] text-[#E8EDF3] shadow-lg ${
              isFullPageCover ? 'top-3' : '-top-10'
            }`}
          >
            <button
              type="button"
              title="Alinhar à esquerda"
              onClick={() => updateAttributes({ alignment: 'left' })}
              className={`rounded p-1 hover:bg-[#242B35] ${alignment === 'left' ? 'bg-[#477DAA]/25 text-[#78B5C8]' : ''}`}
            >
              <AlignLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Centralizar"
              onClick={() => updateAttributes({ alignment: 'center' })}
              className={`rounded p-1 hover:bg-[#242B35] ${alignment === 'center' ? 'bg-[#477DAA]/25 text-[#78B5C8]' : ''}`}
            >
              <AlignCenter className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Alinhar à direita"
              onClick={() => updateAttributes({ alignment: 'right' })}
              className={`rounded p-1 hover:bg-[#242B35] ${alignment === 'right' ? 'bg-[#477DAA]/25 text-[#78B5C8]' : ''}`}
            >
              <AlignRight className="h-3.5 w-3.5" />
            </button>

            <span className="mx-0.5 h-4 w-px bg-[#303844]" />

            <select
              aria-label="Disposição da imagem"
              value={wrapMode}
              onChange={(e) => {
                const nextWrap = e.target.value as ImageWrapMode;
                updateAttributes({
                  wrapMode: nextWrap,
                  anchorType: nextWrap === 'inline' ? 'inline' : 'anchor',
                  zIndex: nextWrap === 'behindText' ? -1 : nextWrap === 'inFrontOfText' ? 15 : 1,
                });
              }}
              className="rounded border border-[#303844] bg-[#161A20] px-1.5 py-0.5 text-[10px] text-[#E8EDF3]"
            >
              {IMAGE_WRAP_LABELS.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              title="Restaurar dimensões originais"
              onClick={() =>
                updateAttributes({
                  widthPx: naturalW,
                  heightPx: naturalH,
                  crop: { top: 0, right: 0, bottom: 0, left: 0 },
                  rotationDeg: 0,
                })
              }
              className="rounded p-1 hover:bg-[#242B35]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              title="Cortar e propriedades avançadas"
              onClick={openInspector}
              className="inline-flex items-center gap-1 rounded bg-[#242B35] px-1.5 py-0.5 text-[10px] font-medium text-[#E8EDF3] hover:bg-[#477DAA]"
            >
              <SlidersHorizontal className="h-3 w-3" />
              Formatar
            </button>

            <button
              type="button"
              title="Cortar imagem"
              onClick={openInspector}
              className="rounded p-1 hover:bg-[#242B35]"
            >
              <Crop className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              title="Ajustar à largura da coluna"
              onClick={() => {
                const ratio = naturalW / Math.max(1, naturalH);
                const targetW = 480;
                updateAttributes({ widthPx: targetW, heightPx: Math.round(targetW / ratio) });
              }}
              className="rounded p-1 hover:bg-[#242B35]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              title="Excluir imagem"
              onClick={deleteNode}
              className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {attrs.caption && wrapMode !== 'inline' && (
        <figcaption className="nf-rich-image-caption">{attrs.caption}</figcaption>
      )}
    </NodeViewWrapper>
  );
};

function parseCropAttr(val: string | null): { top: number; right: number; bottom: number; left: number } {
  if (!val) return { top: 0, right: 0, bottom: 0, left: 0 };
  const parts = val.split(',').map((p) => Number(p) || 0);
  return normalizeCrop({
    top: parts[0] ?? 0,
    right: parts[1] ?? 0,
    bottom: parts[2] ?? 0,
    left: parts[3] ?? 0,
  });
}

function parseDistAttr(val: string | null): [number, number, number, number] {
  if (!val) return [8, 12, 8, 12];
  const parts = val.split(',').map((p) => Number(p));
  return [
    Number.isFinite(parts[0]) ? parts[0] : 8,
    Number.isFinite(parts[1]) ? parts[1] : 12,
    Number.isFinite(parts[2]) ? parts[2] : 8,
    Number.isFinite(parts[3]) ? parts[3] : 12,
  ];
}

export const RichImageExtension = Node.create<RichImageExtensionOptions>({
  name: 'image',
  group: 'block',
  draggable: true,
  atom: true,
  selectable: true,

  addOptions() {
    return {
      onOpenImageProperties: undefined,
    };
  },

  addAttributes() {
    return {
      id: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-img-id') || `img-${Math.random().toString(36).slice(2, 9)}`,
        renderHTML: (attrs) => (attrs.id ? { 'data-img-id': attrs.id } : {}),
      },
      src: {
        default: '',
        parseHTML: (el) => el.getAttribute('src') || el.querySelector('img')?.getAttribute('src') || '',
      },
      altText: {
        default: '',
        parseHTML: (el) => el.getAttribute('alt') || el.querySelector('img')?.getAttribute('alt') || '',
        renderHTML: (attrs) => ({ alt: attrs.altText || '' }),
      },
      caption: {
        default: '',
        parseHTML: (el) =>
          el.getAttribute('data-img-caption') || el.querySelector('figcaption')?.textContent?.trim() || '',
        renderHTML: (attrs) => (attrs.caption ? { 'data-img-caption': attrs.caption } : {}),
      },
      originalFileName: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-img-filename') || '',
        renderHTML: (attrs) => (attrs.originalFileName ? { 'data-img-filename': attrs.originalFileName } : {}),
      },
      mimeType: {
        default: 'image/png',
        parseHTML: (el) => el.getAttribute('data-img-mime') || 'image/png',
        renderHTML: (attrs) => ({ 'data-img-mime': attrs.mimeType || 'image/png' }),
      },
      widthPx: {
        default: 360,
        parseHTML: (el) => {
          const img = el.tagName === 'IMG' ? el : el.querySelector('img');
          const raw = img?.getAttribute('width') || img?.style.width;
          const parsed = raw ? parseFloat(raw) : NaN;
          return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 360;
        },
        renderHTML: (attrs) => ({ width: String(Math.round(Number(attrs.widthPx) || 360)) }),
      },
      heightPx: {
        default: 240,
        parseHTML: (el) => {
          const img = el.tagName === 'IMG' ? el : el.querySelector('img');
          const raw = img?.getAttribute('height') || img?.style.height;
          const parsed = raw ? parseFloat(raw) : NaN;
          return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 240;
        },
        renderHTML: (attrs) => ({ height: String(Math.round(Number(attrs.heightPx) || 240)) }),
      },
      naturalWidthPx: {
        default: 360,
        parseHTML: (el) => {
          const val = Number(el.getAttribute('data-img-nat-w') || el.getAttribute('width'));
          return Number.isFinite(val) && val > 0 ? Math.round(val) : 360;
        },
        renderHTML: (attrs) => ({ 'data-img-nat-w': String(Math.round(Number(attrs.naturalWidthPx) || 360)) }),
      },
      naturalHeightPx: {
        default: 240,
        parseHTML: (el) => {
          const val = Number(el.getAttribute('data-img-nat-h') || el.getAttribute('height'));
          return Number.isFinite(val) && val > 0 ? Math.round(val) : 240;
        },
        renderHTML: (attrs) => ({ 'data-img-nat-h': String(Math.round(Number(attrs.naturalHeightPx) || 240)) }),
      },
      lockAspectRatio: {
        default: true,
        parseHTML: (el) => el.getAttribute('data-img-lock') !== 'false',
        renderHTML: (attrs) => ({ 'data-img-lock': attrs.lockAspectRatio === false ? 'false' : 'true' }),
      },
      wrapMode: {
        default: 'topAndBottom',
        parseHTML: (el) => (el.getAttribute('data-img-wrap') as ImageWrapMode) || 'topAndBottom',
        renderHTML: (attrs) => ({ 'data-img-wrap': attrs.wrapMode || 'topAndBottom' }),
      },
      anchorType: {
        default: 'anchor',
        parseHTML: (el) => (el.getAttribute('data-img-anchor') as 'inline' | 'anchor') || 'anchor',
        renderHTML: (attrs) => ({ 'data-img-anchor': attrs.anchorType || 'anchor' }),
      },
      alignment: {
        default: 'center',
        parseHTML: (el) => (el.getAttribute('data-img-align') as 'left' | 'center' | 'right') || 'center',
        renderHTML: (attrs) => ({ 'data-img-align': attrs.alignment || 'center' }),
      },
      rotationDeg: {
        default: 0,
        parseHTML: (el) => Number(el.getAttribute('data-img-rot') || 0) || 0,
        renderHTML: (attrs) => ({ 'data-img-rot': String(Number(attrs.rotationDeg || 0)) }),
      },
      crop: {
        default: { top: 0, right: 0, bottom: 0, left: 0 },
        parseHTML: (el) => parseCropAttr(el.getAttribute('data-img-crop')),
        renderHTML: (attrs) => {
          const c = normalizeCrop(attrs.crop);
          return { 'data-img-crop': `${c.top},${c.right},${c.bottom},${c.left}` };
        },
      },
      horizontalRel: {
        default: 'margin',
        parseHTML: (el) => el.getAttribute('data-img-hrel') || 'margin',
        renderHTML: (attrs) => ({ 'data-img-hrel': attrs.horizontalRel || 'margin' }),
      },
      verticalRel: {
        default: 'paragraph',
        parseHTML: (el) => el.getAttribute('data-img-vrel') || 'paragraph',
        renderHTML: (attrs) => ({ 'data-img-vrel': attrs.verticalRel || 'paragraph' }),
      },
      offsetXPx: {
        default: 0,
        parseHTML: (el) => Number(el.getAttribute('data-img-offx') || 0) || 0,
        renderHTML: (attrs) => ({ 'data-img-offx': String(Math.round(Number(attrs.offsetXPx || 0))) }),
      },
      offsetYPx: {
        default: 0,
        parseHTML: (el) => Number(el.getAttribute('data-img-offy') || 0) || 0,
        renderHTML: (attrs) => ({ 'data-img-offy': String(Math.round(Number(attrs.offsetYPx || 0))) }),
      },
      distTopPx: {
        default: 8,
        parseHTML: (el) => parseDistAttr(el.getAttribute('data-img-dist'))[0],
        renderHTML: () => ({}),
      },
      distRightPx: {
        default: 12,
        parseHTML: (el) => parseDistAttr(el.getAttribute('data-img-dist'))[1],
        renderHTML: () => ({}),
      },
      distBottomPx: {
        default: 8,
        parseHTML: (el) => parseDistAttr(el.getAttribute('data-img-dist'))[2],
        renderHTML: () => ({}),
      },
      distLeftPx: {
        default: 12,
        parseHTML: (el) => parseDistAttr(el.getAttribute('data-img-dist'))[3],
        renderHTML: (attrs) => ({
          'data-img-dist': `${Math.round(attrs.distTopPx ?? 8)},${Math.round(attrs.distRightPx ?? 12)},${Math.round(
            attrs.distBottomPx ?? 8
          )},${Math.round(attrs.distLeftPx ?? 12)}`,
        }),
      },
      zIndex: {
        default: 1,
        parseHTML: (el) => Number(el.getAttribute('data-img-z') ?? 1) || 1,
        renderHTML: (attrs) => ({ 'data-img-z': String(Number(attrs.zIndex ?? 1)) }),
      },
      moveWithText: {
        default: true,
        parseHTML: (el) => el.getAttribute('data-img-move') !== 'false',
        renderHTML: (attrs) => ({ 'data-img-move': attrs.moveWithText === false ? 'false' : 'true' }),
      },
      allowOverlap: {
        default: false,
        parseHTML: (el) => el.getAttribute('data-img-overlap') === 'true',
        renderHTML: (attrs) => ({ 'data-img-overlap': attrs.allowOverlap ? 'true' : 'false' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'img[src]' }];
  },

  renderHTML({ HTMLAttributes }) {
    const w = HTMLAttributes.width || '360';
    const h = HTMLAttributes.height || '240';
    const rot = Number(HTMLAttributes['data-img-rot'] || 0);
    const crop = parseCropAttr(HTMLAttributes['data-img-crop'] || null);
    const styles = [`width:${w}px`, `height:${h}px`];
    if (rot) styles.push(`transform:rotate(${rot}deg)`);
    if (crop.top || crop.right || crop.bottom || crop.left) {
      styles.push(`clip-path:inset(${crop.top}% ${crop.right}% ${crop.bottom}% ${crop.left}%)`);
    }
    return ['img', mergeAttributes(HTMLAttributes, { style: styles.join(';') })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(RichImageNodeView);
  },

  addCommands() {
    return {
      insertRichImage:
        (attrs) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs,
          });
        },
    };
  },
});

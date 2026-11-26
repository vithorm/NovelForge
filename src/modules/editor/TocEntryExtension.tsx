import React, { useEffect, useRef, useState } from 'react';
import { Node, mergeAttributes } from '@tiptap/core';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  MoreVertical,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type { TocBlockData, TocEntryItem, TocLevel, TocStyleConfig } from '../../types/novelforge';
import {
  DEFAULT_TOC_STYLE,
  clampTocLevel,
  decodeTocPayload,
  encodeTocPayload,
  sanitizeTocColor,
} from '../table-of-contents/tocBuilder';

export interface TocBlockExtensionOptions {
  onJumpToEntry?: (attrs: { anchor?: string; sourceHeadingId?: string; title: string; page?: string; pmPos?: number; focusForEdit?: boolean }) => void;
  onOpenTocUpdate?: (block: TocBlockData, pos: number) => void;
  onQuickUpdatePages?: (block: TocBlockData, pos: number) => void;
  onQuickUpdateEntireToc?: (block: TocBlockData, pos: number) => void;
  onConvertStaticToc?: (block: TocBlockData, pos: number) => void;
  onToggleAutoUpdate?: (block: TocBlockData, pos: number, enabled: boolean) => void;
  onMoveTocBlock?: (pos: number, direction: 'up' | 'down') => void;
  onRemoveToc?: (pos: number) => void;
  onAfterTocDeleted?: () => void;
  getLiveHeadingsSignature?: (maxLevel: TocLevel) => string;
}

export interface TocEntryExtensionOptions {
  onJumpToEntry?: (attrs: { anchor?: string; title: string; page?: string }) => void;
  onOpenTocUpdate?: () => void;
  onQuickUpdatePages?: () => void;
  onQuickUpdateEntireToc?: () => void;
  onRemoveToc?: () => void;
  onAfterTocDeleted?: () => void;
}

function shouldStopTocNodeViewEvent({ event }: { event: Event }): boolean {
  const target = event.target;
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      '.nf-toc-floating-ui, [data-nf-toc-toolbar="true"], [data-toc-heading="true"], button, input, select, textarea, a'
    )
  );
}

function docHasTocNodes(doc: EditorState['doc']): boolean {
  let found = false;
  doc.descendants((n) => {
    if (n.type.name === 'tocBlock' || n.type.name === 'tocEntry') {
      found = true;
      return false;
    }
    return true;
  });
  return found;
}

function deleteRangePreservingDoc(
  state: EditorState,
  from: number,
  to: number,
  caretHintPos: number,
  dispatch?: (tr: Transaction) => void,
  onAfterTocDeleted?: () => void
): boolean {
  const tr = state.tr.delete(from, to);
  if (tr.doc.childCount === 0) {
    const fallbackNode = state.schema.nodes.paragraph?.create() ?? tr.doc.type.contentMatch.defaultType?.create();
    if (fallbackNode) {
      tr.insert(0, fallbackNode);
    }
  }
  const clampedHint = Math.max(0, Math.min(tr.doc.content.size, caretHintPos));
  try {
    tr.setSelection(TextSelection.near(tr.doc.resolve(clampedHint), -1));
  } catch {
    // ignore if resolve fails
  }
  dispatch?.(tr);
  if (!docHasTocNodes(tr.doc)) {
    onAfterTocDeleted?.();
  }
  return true;
}

export function handleTocKeyboardDeletion(params: {
  state: EditorState;
  dispatch?: (tr: Transaction) => void;
  nodeName: string;
  direction: 'backspace' | 'delete';
  onRemoveToc?: (pos: number) => void;
  onAfterTocDeleted?: () => void;
}): boolean {
  const { state, dispatch, nodeName, direction, onRemoveToc, onAfterTocDeleted } = params;
  const { doc, selection } = state;
  const selAny = selection as { node?: { type?: { name?: string } }; from: number; to: number; empty: boolean };

  // 1. NodeSelection directly on the TOC node
  if (selAny.node?.type?.name === nodeName && typeof selAny.from === 'number') {
    if (onRemoveToc) {
      onRemoveToc(selAny.from);
      return true;
    }
    return deleteRangePreservingDoc(state, selAny.from, selAny.to, selAny.from, dispatch, onAfterTocDeleted);
  }

  // 2. Non-empty range selection (TextSelection / AllSelection) overlapping any TOC node
  if (!selection.empty) {
    const touchedTocRanges: Array<{ from: number; to: number }> = [];
    doc.nodesBetween(selection.from, selection.to, (node, pos) => {
      if (node.type.name === 'tocBlock' || node.type.name === 'tocEntry') {
        const nodeEnd = pos + node.nodeSize;
        if (pos < selection.to && nodeEnd > selection.from) {
          touchedTocRanges.push({ from: pos, to: nodeEnd });
        }
        return false;
      }
      return true;
    });

    if (touchedTocRanges.length > 0) {
      let delFrom = selection.from;
      let delTo = selection.to;
      for (const r of touchedTocRanges) {
        delFrom = Math.min(delFrom, r.from);
        delTo = Math.max(delTo, r.to);
      }
      return deleteRangePreservingDoc(state, delFrom, delTo, delFrom, dispatch, onAfterTocDeleted);
    }
    return false;
  }

  const { $from } = selection;

  // 3. GapCursor or doc-level selection immediately adjacent to TOC
  if (!$from.parent.isTextblock || $from.depth === 0) {
    if (direction === 'delete' && $from.nodeAfter?.type.name === nodeName) {
      const tocPos = $from.pos;
      if (onRemoveToc) {
        onRemoveToc(tocPos);
        return true;
      }
      return deleteRangePreservingDoc(
        state,
        tocPos,
        tocPos + $from.nodeAfter.nodeSize,
        tocPos,
        dispatch,
        onAfterTocDeleted
      );
    }
    if (direction === 'backspace' && $from.nodeBefore?.type.name === nodeName) {
      const tocPos = $from.pos - $from.nodeBefore.nodeSize;
      if (onRemoveToc) {
        onRemoveToc(tocPos);
        return true;
      }
      return deleteRangePreservingDoc(state, tocPos, $from.pos, tocPos, dispatch, onAfterTocDeleted);
    }
    return false;
  }

  // 4. Delete pressed at the very end of the block immediately above the TOC
  if (direction === 'delete' && $from.parentOffset === $from.parent.content.size) {
    for (let d = $from.depth; d >= 1; d--) {
      if (d < $from.depth && $from.after(d + 1) < $from.end(d)) break;
      const afterD = $from.after(d);
      const nextNode = doc.nodeAt(afterD);
      if (!nextNode) continue;

      if (nextNode.type.name === nodeName) {
        if (onRemoveToc) {
          onRemoveToc(afterD);
          return true;
        }
        return deleteRangePreservingDoc(
          state,
          afterD,
          afterD + nextNode.nodeSize,
          $from.pos,
          dispatch,
          onAfterTocDeleted
        );
      }

      if (nextNode.type.name === 'sectionBreak') {
        const afterBreakPos = afterD + nextNode.nodeSize;
        const afterBreakNode = doc.nodeAt(afterBreakPos);
        if (afterBreakNode?.type.name === nodeName) {
          return deleteRangePreservingDoc(
            state,
            afterD,
            afterBreakPos + afterBreakNode.nodeSize,
            $from.pos,
            dispatch,
            onAfterTocDeleted
          );
        }
      }
      break;
    }
  }

  // 5. Backspace pressed at the very start of the block immediately below the TOC
  if (direction === 'backspace' && $from.parentOffset === 0) {
    for (let d = $from.depth; d >= 1; d--) {
      if (d < $from.depth && $from.before(d + 1) > $from.start(d)) break;
      const beforeD = $from.before(d);
      const prevNode = doc.resolve(beforeD).nodeBefore;
      if (!prevNode) continue;

      if (prevNode.type.name === nodeName) {
        const tocPos = beforeD - prevNode.nodeSize;
        if (onRemoveToc) {
          onRemoveToc(tocPos);
          return true;
        }
        return deleteRangePreservingDoc(state, tocPos, beforeD, tocPos, dispatch, onAfterTocDeleted);
      }

      if (prevNode.type.name === 'sectionBreak') {
        const beforeBreakPos = beforeD - prevNode.nodeSize;
        const nodeBeforeBreak = doc.resolve(beforeBreakPos).nodeBefore;
        if (nodeBeforeBreak?.type.name === nodeName) {
          const tocPos = beforeBreakPos - nodeBeforeBreak.nodeSize;
          return deleteRangePreservingDoc(state, tocPos, beforeD, tocPos, dispatch, onAfterTocDeleted);
        }
      }
      break;
    }
  }

  return false;
}

function buildBlockDataFromNodeAttrs(attrs: Record<string, any>): TocBlockData {
  const rawStyle = attrs.style || {};
  const style: TocStyleConfig = {
    ...DEFAULT_TOC_STYLE,
    ...rawStyle,
    color: sanitizeTocColor(rawStyle.color),
    titleColor: sanitizeTocColor(rawStyle.titleColor),
    maxLevel: clampTocLevel(rawStyle.maxLevel ?? DEFAULT_TOC_STYLE.maxLevel),
  };
  const entries: TocEntryItem[] = Array.isArray(attrs.entries)
    ? attrs.entries.map((e: any, idx: number) => ({
        ...e,
        id: e.id || `toc-e-${idx + 1}`,
        level: clampTocLevel(Number(e.level || 1)),
        pageNumber: Number.isFinite(Number(e.pageNumber)) ? Number(e.pageNumber) : 1,
        color: sanitizeTocColor(e.color),
      }))
    : [];
  const rawTitleStyle = attrs.titleStyle || undefined;
  const titleStyle = rawTitleStyle
    ? {
        ...rawTitleStyle,
        color: sanitizeTocColor(rawTitleStyle.color),
      }
    : undefined;
  return {
    id: String(attrs.tocId || 'toc-block-1'),
    title: typeof attrs.title === 'string' ? attrs.title : style.title,
    showTitle: attrs.showTitle !== false,
    titleStyle,
    entries,
    style,
    source: (attrs.source as TocBlockData['source']) || 'novelforge',
    isStaticImported: Boolean(attrs.isStaticImported),
    outdated: Boolean(attrs.outdated),
    autoUpdate: Boolean(attrs.autoUpdate),
    lastUpdatedAt: attrs.lastUpdatedAt || undefined,
    sourceSignature: attrs.sourceSignature || undefined,
  };
}

const TocBlockNodeView: React.FC<NodeViewProps> = ({ node, selected, extension, editor, getPos, updateAttributes, deleteNode }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [persistentSelected, setPersistentSelected] = useState(false);
  const [activeEntryIdx, setActiveEntryIdx] = useState<number | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const opts = extension.options as TocBlockExtensionOptions;
  const block = buildBlockDataFromNodeAttrs(node.attrs);
  const cfg = block.style;

  const getSafePos = (): number => {
    try {
      const p = typeof getPos === 'function' ? getPos() : -1;
      return typeof p === 'number' && p >= 0 ? p : -1;
    } catch {
      return -1;
    }
  };

  const clearLeaveTimer = () => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  };

  const handlePointerEnter = () => {
    clearLeaveTimer();
    setHovered(true);
  };

  const handlePointerLeave = () => {
    clearLeaveTimer();
    leaveTimerRef.current = setTimeout(() => {
      setHovered(false);
    }, 180);
  };

  const selectWholeBlock = () => {
    setPersistentSelected(true);
    const pos = getSafePos();
    if (pos >= 0 && editor && !editor.isDestroyed) {
      try {
        editor.commands.focus();
        editor.commands.setNodeSelection(pos);
      } catch {
        // Ignore if selection cannot be placed on detached node
      }
    }
  };

  useEffect(() => {
    return () => clearLeaveTimer();
  }, []);

  // Sync ProseMirror selection into persistent state when user selects the TOC node
  useEffect(() => {
    if (selected) {
      setPersistentSelected(true);
    }
  }, [selected]);

  // Dismiss persistent controls ONLY on explicit outside click, Escape key, or editor selection moving elsewhere
  useEffect(() => {
    if (!persistentSelected && !menuOpen && activeEntryIdx === null) return;

    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as globalThis.Node | null;
      if (wrapperRef.current && target && wrapperRef.current.contains(target)) {
        // Click inside TOC block or its toolbar/menu — if outside dropdown only, close dropdown
        if (menuOpen && menuRef.current && !menuRef.current.contains(target)) {
          setMenuOpen(false);
        }
        return;
      }
      setPersistentSelected(false);
      setMenuOpen(false);
      setActiveEntryIdx(null);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPersistentSelected(false);
        setMenuOpen(false);
        setActiveEntryIdx(null);
      }
    };

    document.addEventListener('mousedown', onMouseDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [persistentSelected, menuOpen, activeEntryIdx]);

  // If ProseMirror moves selection to another non-TOC node, dismiss persistent selection
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const onSelectionUpdate = () => {
      const pos = getSafePos();
      const sel = editor.state.selection;
      const isThisNodeSelected =
        pos >= 0 && sel.from === pos && sel.to === pos + node.nodeSize;
      if (!isThisNodeSelected && !menuOpen) {
        setPersistentSelected(false);
        setActiveEntryIdx(null);
      }
    };
    editor.on('selectionUpdate', onSelectionUpdate);
    return () => {
      editor.off('selectionUpdate', onSelectionUpdate);
    };
  }, [editor, node.nodeSize, menuOpen]);

  const liveSig = opts.getLiveHeadingsSignature?.(cfg.maxLevel) ?? '';
  const isOutdated =
    Boolean(block.outdated) ||
    (Boolean(liveSig) && Boolean(block.sourceSignature) && liveSig !== block.sourceSignature);

  const isSelectedVisual = Boolean(selected) || persistentSelected;
  const showControls = isSelectedVisual || hovered || menuOpen || isOutdated;
  const showFrame = isSelectedVisual || hovered || menuOpen;
  const visibleEntries = block.entries.filter((e) => e.level <= cfg.maxLevel);
  const activeEntry = activeEntryIdx !== null ? visibleEntries[activeEntryIdx] ?? null : null;

  const triggerPrimaryUpdate = (e: React.MouseEvent) => {
    e.stopPropagation();
    const pos = getSafePos();
    if (opts.onQuickUpdateEntireToc) {
      opts.onQuickUpdateEntireToc(block, pos);
    } else if (opts.onQuickUpdatePages) {
      opts.onQuickUpdatePages(block, pos);
    }
  };

  const startTitleEdit = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setTitleDraft(block.title || 'Sumário');
    setEditingTitle(true);
    setPersistentSelected(true);
  };

  const commitTitleEdit = () => {
    const clean = titleDraft.trim();
    const nextShow = clean.length > 0;
    const nextTitle = clean;
    updateAttributes({
      title: nextTitle,
      showTitle: nextShow,
      style: {
        ...block.style,
        title: nextTitle,
        showTitle: nextShow,
      },
    });
    setEditingTitle(false);
  };

  return (
    <NodeViewWrapper
      as="div"
      data-nf-toc-block="true"
      data-toc-id={block.id}
      data-toc-source={block.source}
      contentEditable={false}
      onMouseEnter={handlePointerEnter}
      onMouseLeave={handlePointerLeave}
      onClick={(e: React.MouseEvent) => {
        if ((e.target as HTMLElement).closest('.nf-toc-floating-ui')) return;
        const winSel = typeof window !== 'undefined' ? window.getSelection() : null;
        if (winSel && !winSel.isCollapsed && winSel.toString().trim().length > 0) return;
        if (editor && !editor.state.selection.empty) return;
        selectWholeBlock();
      }}
      className={`nf-toc-block group relative ${
        cfg.showBorderInExport ? 'nf-toc-export-border' : ''
      }`}
    >
      <div ref={wrapperRef} className="relative">
        {/* TOC Title (inline-editable, preserves exact imported/configured styling) */}
        {editingTitle ? (
          <div
            className="nf-toc-floating-ui mb-1.5 flex items-center gap-1.5"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="text"
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitTitleEdit();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setEditingTitle(false);
                }
              }}
              onBlur={commitTitleEdit}
              placeholder="Título do sumário (vazio para ocultar)..."
              className="w-full rounded border border-sky-400 bg-white px-2 py-1 text-sm font-bold text-slate-900 focus:outline-none"
            />
          </div>
        ) : (
          block.showTitle &&
          block.title.trim().length > 0 && (
            <div
              className="nf-toc-block-title cursor-text hover:underline hover:decoration-dotted"
              data-toc-heading="true"
              title="Clique para editar o título do sumário"
              onClick={startTitleEdit}
              onMouseDown={(e) => e.stopPropagation()}
              style={{
                ...(block.titleStyle?.fontFamily ? { fontFamily: block.titleStyle.fontFamily } : {}),
                ...(block.titleStyle?.fontSize ? { fontSize: block.titleStyle.fontSize } : {}),
                ...(block.titleStyle?.color ? { color: block.titleStyle.color } : {}),
                ...(block.titleStyle?.bold !== undefined
                  ? { fontWeight: block.titleStyle.bold ? 700 : 400 }
                  : { fontWeight: 700 }),
                ...(block.titleStyle?.alignment ? { textAlign: block.titleStyle.alignment } : {}),
              }}
            >
              {block.title}
            </div>
          )
        )}

        {/* Main atomic TOC box with unified top-edge control bar (zero hover gap, never clipped, never overlaps entries) */}
        <div
          className={`nf-toc-block-frame relative rounded-[5px] transition-colors ${
            showFrame ? 'nf-toc-block-frame-active' : 'nf-toc-block-frame-idle'
          } ${isSelectedVisual ? 'nf-toc-block-selected' : ''}`}
        >
          {/* Integrated top-edge TOC controls strip — inside the same unified hover/click zone */}
          {showControls && (
            <div
              ref={menuRef}
              data-nf-toc-toolbar="true"
              onMouseEnter={handlePointerEnter}
              onMouseLeave={handlePointerLeave}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="nf-toc-floating-ui no-print mb-1.5 flex select-none flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-1.5 text-[11px]"
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-nf-toc-edit-title-btn="true"
                  title="Editar título do sumário"
                  onClick={startTitleEdit}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 hover:bg-slate-200/70 hover:text-slate-950"
                >
                  <span className="pointer-events-none">{block.showTitle && block.title.trim() ? block.title : 'Sumário'}</span>
                  <Edit3 className="pointer-events-none h-2.5 w-2.5" />
                </button>
                {isOutdated && (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                    <AlertCircle className="h-3 w-3 text-amber-600" />
                    Desatualizado
                  </span>
                )}
              </div>

              <div className="relative flex items-center gap-1">
                <button
                  type="button"
                  data-nf-toc-update-btn="true"
                  title={isOutdated ? 'Sumário desatualizado — clique para atualizar' : 'Atualizar sumário'}
                  onClick={triggerPrimaryUpdate}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    isOutdated
                      ? 'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                  }`}
                >
                  <RefreshCw className="pointer-events-none h-3 w-3" />
                  <span className="pointer-events-none">Atualizar sumário</span>
                </button>

                <button
                  type="button"
                  data-nf-toc-remove-btn="true"
                  title="Remover sumário"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setMenuOpen(false);
                    setPersistentSelected(false);
                    if (opts.onRemoveToc) {
                      const pos = getSafePos();
                      if (pos >= 0) {
                        opts.onRemoveToc(pos);
                      } else {
                        deleteNode();
                        opts.onAfterTocDeleted?.();
                      }
                    } else {
                      deleteNode();
                      opts.onAfterTocDeleted?.();
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 transition-colors hover:bg-rose-100"
                >
                  <Trash2 className="pointer-events-none h-3 w-3" />
                  <span className="pointer-events-none">Remover</span>
                </button>

                <button
                  type="button"
                  data-nf-toc-menu-btn="true"
                  title="Mais opções do sumário"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setPersistentSelected(true);
                    setMenuOpen((v) => !v);
                  }}
                  className="inline-flex items-center justify-center rounded border border-slate-300 bg-white p-1 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950"
                >
                  <MoreVertical className="pointer-events-none h-3.5 w-3.5" />
                </button>

                {menuOpen && (
                  <div
                    onMouseEnter={handlePointerEnter}
                    onMouseLeave={handlePointerLeave}
                    className="nf-modal-glass absolute right-0 top-full z-50 mt-1 w-64 rounded-lg py-1 text-xs shadow-2xl"
                  >
                    <div className="nf-border flex items-center justify-between border-b px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider nf-muted-text">
                      <span>Controles do Sumário</span>
                    </div>

                    {opts.onQuickUpdateEntireToc && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          opts.onQuickUpdateEntireToc?.(block, getSafePos());
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[var(--nf-elevated)]"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-[var(--nf-cyan)]" />
                        <span>Atualizar estrutura e títulos</span>
                      </button>
                    )}

                    {opts.onQuickUpdatePages && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          opts.onQuickUpdatePages?.(block, getSafePos());
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[var(--nf-elevated)]"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-[var(--nf-accent)]" />
                        <span>Atualizar somente números de página</span>
                      </button>
                    )}

                    {opts.onOpenTocUpdate && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          opts.onOpenTocUpdate?.(block, getSafePos());
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[var(--nf-elevated)]"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5 nf-muted-text" />
                        <span>Editar aparência e níveis...</span>
                      </button>
                    )}

                    {opts.onToggleAutoUpdate && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          opts.onToggleAutoUpdate?.(block, getSafePos(), !block.autoUpdate);
                        }}
                        className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-[var(--nf-elevated)]"
                      >
                        <span className="flex items-center gap-2">
                          <Sparkles className="h-3.5 w-3.5 nf-muted-text" />
                          Atualização automática
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            block.autoUpdate
                              ? 'bg-[var(--nf-accent)]/20 text-[var(--nf-cyan)]'
                              : 'bg-[var(--nf-elevated)] nf-muted-text'
                          }`}
                        >
                          {block.autoUpdate ? 'Ativa' : 'Manual'}
                        </span>
                      </button>
                    )}

                    {opts.onMoveTocBlock && (
                      <div className="nf-border mt-1 flex border-t pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            opts.onMoveTocBlock?.(getSafePos(), 'up');
                          }}
                          className="flex flex-1 items-center justify-center gap-1 px-2 py-1.5 text-[11px] hover:bg-[var(--nf-elevated)]"
                        >
                          <ArrowUp className="h-3 w-3" />
                          Mover acima
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            opts.onMoveTocBlock?.(getSafePos(), 'down');
                          }}
                          className="nf-border flex flex-1 items-center justify-center gap-1 border-l px-2 py-1.5 text-[11px] hover:bg-[var(--nf-elevated)]"
                        >
                          <ArrowDown className="h-3 w-3" />
                          Mover abaixo
                        </button>
                      </div>
                    )}

                    {opts.onRemoveToc && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setPersistentSelected(false);
                          opts.onRemoveToc?.(getSafePos());
                        }}
                        className="nf-border mt-1 flex w-full items-center gap-2 border-t px-3 py-1.5 text-left text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remover sumário</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Non-destructive static imported TOC notice (shown only when selected) */}
          {block.isStaticImported && isSelectedVisual && (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              className="nf-toc-floating-ui no-print mb-2 flex flex-wrap items-center justify-between gap-2 rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700"
            >
              <span>
                Sumário estático importado preservado fielmente. Converter para sumário dinâmico atualizável?
              </span>
              {opts.onConvertStaticToc && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    opts.onConvertStaticToc?.(block, getSafePos());
                  }}
                  className="rounded bg-[#477DAA] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#3a6b93]"
                >
                  Converter para dinâmico
                </button>
              )}
            </div>
          )}

          {/* TOC Entry Rows */}
          {visibleEntries.length === 0 ? (
            <div className="py-3 text-center text-xs text-slate-500">
              Nenhum título estrutural (Título 1–{cfg.maxLevel}) encontrado no documento.
            </div>
          ) : (
            <div className="nf-toc-entries-list">
              {visibleEntries.map((entry, idx) => {
                const level = clampTocLevel(entry.level);
                const effectiveIndentMm =
                  typeof entry.indentMm === 'number' && entry.indentMm >= 0
                    ? entry.indentMm
                    : (level - 1) * cfg.indentPerLevelMm;
                const effectiveLeader = entry.leader ?? cfg.leaderStyle;
                const pageStr = entry.pageLabel || String(entry.pageNumber);
                const isRowActive = activeEntryIdx === idx;
                const effectiveFont = entry.fontFamily || cfg.fontFamily;
                const effectiveSize = entry.fontSize || (cfg.fontSizePt ? `${cfg.fontSizePt}pt` : undefined);
                const effectiveColor = entry.color || cfg.color || undefined;
                const isBold = entry.bold !== undefined ? entry.bold : level === 1;

                return (
                  <div
                    key={entry.id || `${idx}-${entry.title}`}
                    data-toc-level={level}
                    data-toc-page={pageStr}
                    data-toc-anchor={entry.anchorId || entry.sourceHeadingId || undefined}
                    data-toc-leader={effectiveLeader}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectWholeBlock();
                      setActiveEntryIdx(idx);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      opts.onJumpToEntry?.({
                        anchor: entry.anchorId,
                        sourceHeadingId: entry.sourceHeadingId,
                        title: entry.title,
                        page: pageStr,
                        pmPos: entry.pmPos,
                      });
                    }}
                    style={{
                      paddingLeft: `${effectiveIndentMm}mm`,
                      lineHeight: cfg.lineHeight,
                      ...(effectiveFont ? { fontFamily: effectiveFont } : {}),
                      ...(effectiveSize ? { fontSize: effectiveSize } : {}),
                      ...(effectiveColor ? { color: effectiveColor } : {}),
                      ...(isBold ? { fontWeight: 700 } : { fontWeight: 400 }),
                      ...(entry.italic ? { fontStyle: 'italic' } : {}),
                    }}
                    className={`nf-toc-line ${isRowActive ? 'nf-toc-line-active' : ''}`}
                  >
                    <span className="nf-toc-title">{entry.title}</span>
                    {cfg.alignPageNumbersRight ? (
                      <span className="nf-toc-dots" data-leader={effectiveLeader} />
                    ) : (
                      <span className="inline-block w-3 shrink-0" />
                    )}
                    {pageStr && <span className="nf-toc-page">{pageStr}</span>}
                  </div>
                );
              })}
            </div>
          )}

          {/* Google Docs–style floating link preview popover when clicking a TOC row */}
          {activeEntry && isSelectedVisual && (
            <div
              ref={previewRef}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="nf-toc-floating-ui no-print mt-2 flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#1B2028] px-3 py-1.5 text-xs text-[#E8EDF3] shadow-xl"
              style={{ width: 'fit-content', maxWidth: '100%' }}
            >
            <Type className="h-3.5 w-3.5 shrink-0 text-[#A2ACB9]" />
            <button
              type="button"
              title="Ir diretamente para este título no documento"
              onClick={() => {
                opts.onJumpToEntry?.({
                  anchor: activeEntry.anchorId,
                  sourceHeadingId: activeEntry.sourceHeadingId,
                  title: activeEntry.title,
                  page: activeEntry.pageLabel || String(activeEntry.pageNumber),
                  pmPos: activeEntry.pmPos,
                });
              }}
              className="flex items-center gap-1 truncate font-medium text-[#78B5C8] hover:underline"
            >
              <span className="truncate max-w-[260px]">{activeEntry.title}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </button>

            <span className="text-[10px] text-[#A2ACB9]">
              p. {activeEntry.pageLabel || activeEntry.pageNumber}
            </span>

            <div className="ml-1 flex items-center gap-1 border-l border-[#303844] pl-2">
              <button
                type="button"
                title="Copiar texto do título"
                onClick={() => {
                  navigator.clipboard?.writeText(activeEntry.title).catch(() => {});
                  setCopiedIdx(activeEntryIdx);
                  setTimeout(() => setCopiedIdx(null), 1500);
                }}
                className="rounded p-1 text-[#A2ACB9] hover:bg-[#242B35] hover:text-[#E8EDF3]"
              >
                {copiedIdx === activeEntryIdx ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                title="Editar título original no documento"
                onClick={() => {
                  opts.onJumpToEntry?.({
                    anchor: activeEntry.anchorId,
                    sourceHeadingId: activeEntry.sourceHeadingId,
                    title: activeEntry.title,
                    page: activeEntry.pageLabel || String(activeEntry.pageNumber),
                    pmPos: activeEntry.pmPos,
                    focusForEdit: true,
                  });
                }}
                className="rounded p-1 text-[#A2ACB9] hover:bg-[#242B35] hover:text-[#E8EDF3]"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Fechar barra"
                onClick={() => setActiveEntryIdx(null)}
                className="rounded p-1 text-[#A2ACB9] hover:bg-[#242B35] hover:text-[#E8EDF3]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
        </div>
      </div>
    </NodeViewWrapper>
  );
};

export const TocBlockNode = Node.create<TocBlockExtensionOptions>({
  name: 'tocBlock',
  priority: 100,
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return {
      onJumpToEntry: undefined,
      onOpenTocUpdate: undefined,
      onQuickUpdatePages: undefined,
      onQuickUpdateEntireToc: undefined,
      onConvertStaticToc: undefined,
      onToggleAutoUpdate: undefined,
      onMoveTocBlock: undefined,
      onRemoveToc: undefined,
      onAfterTocDeleted: undefined,
      getLiveHeadingsSignature: undefined,
    };
  },

  addAttributes() {
    return {
      tocId: {
        default: 'toc-block-1',
        parseHTML: (el) => {
          const decoded = decodeTocPayload(el.getAttribute('data-toc-payload') || '');
          return decoded?.id || el.getAttribute('data-toc-id') || 'toc-block-1';
        },
        renderHTML: (attrs) => ({ 'data-toc-id': attrs.tocId || 'toc-block-1' }),
      },
      title: {
        default: 'Sumário',
        parseHTML: (el) => {
          const decoded = decodeTocPayload(el.getAttribute('data-toc-payload') || '');
          if (decoded) return decoded.title;
          const t = el.querySelector('.nf-toc-block-title');
          return t?.textContent?.trim() || 'Sumário';
        },
        renderHTML: () => ({}),
      },
      showTitle: {
        default: true,
        parseHTML: (el) => {
          const decoded = decodeTocPayload(el.getAttribute('data-toc-payload') || '');
          if (decoded) return decoded.showTitle !== false;
          return Boolean(el.querySelector('.nf-toc-block-title'));
        },
        renderHTML: () => ({}),
      },
      titleStyle: {
        default: null,
        parseHTML: (el) => {
          const decoded = decodeTocPayload(el.getAttribute('data-toc-payload') || '');
          return decoded?.titleStyle || null;
        },
        renderHTML: () => ({}),
      },
      entries: {
        default: [],
        parseHTML: (el) => {
          const decoded = decodeTocPayload(el.getAttribute('data-toc-payload') || '');
          if (decoded) return decoded.entries;
          const lines = Array.from(el.querySelectorAll('.nf-toc-line'));
          return lines.map((line, idx) => {
            const hEl = line as HTMLElement;
            const titleText =
              hEl.getAttribute('data-toc-title') ||
              hEl.querySelector('.nf-toc-title')?.textContent?.trim() ||
              hEl.textContent?.trim() ||
              '';
            const pageText =
              hEl.getAttribute('data-toc-page') ||
              hEl.querySelector('.nf-toc-page')?.textContent?.trim() ||
              '';
            return {
              id: `toc-parsed-${idx + 1}`,
              title: titleText,
              level: clampTocLevel(Number(hEl.getAttribute('data-toc-level') || 1)),
              pageNumber: /^\d+$/.test(pageText) ? Number(pageText) : 1,
              pageLabel: pageText || undefined,
              anchorId: hEl.getAttribute('data-toc-anchor') || undefined,
              sourceHeadingId: hEl.getAttribute('data-toc-anchor') || undefined,
              leader: (hEl.getAttribute('data-toc-leader') as TocEntryItem['leader']) || undefined,
              indentMm: hEl.getAttribute('data-toc-indent-mm')
                ? Number(hEl.getAttribute('data-toc-indent-mm'))
                : undefined,
              fontFamily: hEl.style.fontFamily || undefined,
              fontSize: hEl.style.fontSize || undefined,
              color: hEl.style.color || undefined,
            };
          });
        },
        renderHTML: () => ({}),
      },
      style: {
        default: { ...DEFAULT_TOC_STYLE },
        parseHTML: (el) => {
          const decoded = decodeTocPayload(el.getAttribute('data-toc-payload') || '');
          return decoded?.style || { ...DEFAULT_TOC_STYLE };
        },
        renderHTML: () => ({}),
      },
      source: {
        default: 'novelforge',
        parseHTML: (el) => {
          const decoded = decodeTocPayload(el.getAttribute('data-toc-payload') || '');
          return decoded?.source || el.getAttribute('data-toc-source') || 'novelforge';
        },
        renderHTML: (attrs) => ({ 'data-toc-source': attrs.source || 'novelforge' }),
      },
      isStaticImported: {
        default: false,
        parseHTML: (el) => {
          const decoded = decodeTocPayload(el.getAttribute('data-toc-payload') || '');
          return Boolean(decoded?.isStaticImported);
        },
        renderHTML: () => ({}),
      },
      outdated: {
        default: false,
        parseHTML: (el) => {
          const decoded = decodeTocPayload(el.getAttribute('data-toc-payload') || '');
          return Boolean(decoded?.outdated);
        },
        renderHTML: () => ({}),
      },
      autoUpdate: {
        default: false,
        parseHTML: (el) => {
          const decoded = decodeTocPayload(el.getAttribute('data-toc-payload') || '');
          return Boolean(decoded?.autoUpdate);
        },
        renderHTML: () => ({}),
      },
      lastUpdatedAt: {
        default: null,
        parseHTML: (el) => {
          const decoded = decodeTocPayload(el.getAttribute('data-toc-payload') || '');
          return decoded?.lastUpdatedAt || null;
        },
        renderHTML: () => ({}),
      },
      sourceSignature: {
        default: null,
        parseHTML: (el) => {
          const decoded = decodeTocPayload(el.getAttribute('data-toc-payload') || '');
          return decoded?.sourceSignature || null;
        },
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-nf-toc-block="true"]' }, { tag: 'div.nf-toc-block' }];
  },

  renderHTML({ HTMLAttributes, node }) {
    const block = buildBlockDataFromNodeAttrs(node.attrs);
    const payload = encodeTocPayload(block);
    const cfg = block.style;

    const children: any[] = [];
    if (block.showTitle && block.title.trim()) {
      const titleCss: string[] = [];
      if (block.titleStyle?.fontFamily) titleCss.push(`font-family: ${block.titleStyle.fontFamily}`);
      if (block.titleStyle?.fontSize) titleCss.push(`font-size: ${block.titleStyle.fontSize}`);
      if (block.titleStyle?.color) titleCss.push(`color: ${block.titleStyle.color}`);
      if (block.titleStyle?.bold !== undefined) {
        titleCss.push(`font-weight: ${block.titleStyle.bold ? 700 : 400}`);
      }
      if (block.titleStyle?.alignment) titleCss.push(`text-align: ${block.titleStyle.alignment}`);
      children.push([
        'div',
        {
          class: 'nf-toc-block-title',
          'data-toc-heading': 'true',
          ...(titleCss.length ? { style: titleCss.join('; ') } : {}),
        },
        block.title,
      ]);
    }

    for (const entry of block.entries.filter((e) => e.level <= cfg.maxLevel)) {
      const level = clampTocLevel(entry.level);
      const indentMm =
        typeof entry.indentMm === 'number' && entry.indentMm >= 0
          ? entry.indentMm
          : (level - 1) * cfg.indentPerLevelMm;
      const leader = entry.leader || cfg.leaderStyle;
      const pageStr = entry.pageLabel || String(entry.pageNumber);
      const rowCss: string[] = [`margin-left: ${indentMm}mm`, `line-height: ${cfg.lineHeight}`];
      const ff = entry.fontFamily || cfg.fontFamily;
      const fs = entry.fontSize || (cfg.fontSizePt ? `${cfg.fontSizePt}pt` : '');
      const col = entry.color || cfg.color || '';
      if (ff) rowCss.push(`font-family: ${ff}`);
      if (fs) rowCss.push(`font-size: ${fs}`);
      if (col) rowCss.push(`color: ${col}`);
      if (entry.bold) rowCss.push('font-weight: 700');
      if (entry.italic) rowCss.push('font-style: italic');

      children.push([
        'p',
        {
          class: 'nf-toc-line',
          'data-toc-level': String(level),
          'data-toc-title': entry.title,
          'data-toc-page': pageStr,
          'data-toc-leader': leader,
          'data-toc-indent-mm': String(indentMm),
          ...(entry.anchorId || entry.sourceHeadingId
            ? { 'data-toc-anchor': entry.anchorId || entry.sourceHeadingId }
            : {}),
          style: rowCss.join('; '),
        },
        ['span', { class: 'nf-toc-title' }, entry.title],
        ['span', { class: 'nf-toc-dots', 'data-leader': leader }],
        ['span', { class: 'nf-toc-page' }, pageStr],
      ]);
    }

    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        class: 'nf-toc-block',
        'data-nf-toc-block': 'true',
        'data-toc-id': block.id,
        'data-toc-source': block.source,
        'data-toc-payload': payload,
      }),
      ...children,
    ];
  },

  addKeyboardShortcuts() {
    const runDelete = (direction: 'backspace' | 'delete') =>
      handleTocKeyboardDeletion({
        state: this.editor.state,
        dispatch: (tr) => this.editor.view.dispatch(tr),
        nodeName: this.name,
        direction,
        onRemoveToc: this.options.onRemoveToc,
        onAfterTocDeleted: this.options.onAfterTocDeleted,
      });
    return {
      Backspace: () => runDelete('backspace'),
      Delete: () => runDelete('delete'),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(TocBlockNodeView, {
      stopEvent: shouldStopTocNodeViewEvent,
    });
  },
});

// =============================================================================
// Legacy fallback node for standalone `.nf-toc-line` elements (backward compat)
// =============================================================================

const TocEntryNodeView: React.FC<NodeViewProps> = ({ node, selected, extension, getPos }) => {
  const level = clampTocLevel(Number(node.attrs.level) || 1);
  const title = String(node.attrs.title || '').trim();
  const page = String(node.attrs.page || '').trim();
  const anchor = String(node.attrs.anchor || '').trim();
  const leader = String(node.attrs.leader || 'none');
  const fontFamily = String(node.attrs.fontFamily || '');
  const fontSize = String(node.attrs.fontSize || '');
  const color = sanitizeTocColor(String(node.attrs.color || '')) || '';
  const indentMm = Number(node.attrs.indentMm);
  const effectiveIndentMm = Number.isFinite(indentMm) && indentMm >= 0 ? indentMm : (level - 1) * 6;
  const opts = extension.options as TocEntryExtensionOptions;

  return (
    <NodeViewWrapper
      as="div"
      className={`nf-toc-entry-wrapper group relative ${selected ? 'bg-[#477DAA]/8' : ''}`}
      contentEditable={false}
    >
      <p
        onClick={() => opts.onJumpToEntry?.({ anchor, title, page })}
        data-toc-level={level}
        data-toc-page={page}
        data-toc-anchor={anchor || undefined}
        data-toc-leader={leader}
        style={{
          paddingLeft: `${effectiveIndentMm}mm`,
          ...(fontFamily ? { fontFamily } : {}),
          ...(fontSize ? { fontSize } : {}),
          ...(color ? { color } : {}),
          ...(level === 1 ? { fontWeight: 600 } : {}),
        }}
        className="nf-toc-line"
      >
        <span className="nf-toc-title">{title}</span>
        <span className="nf-toc-dots" data-leader={leader} />
        {page && <span className="nf-toc-page">{page}</span>}
      </p>
      {opts.onRemoveToc && (
        <button
          type="button"
          title="Remover sumário"
          onClick={(e) => {
            e.stopPropagation();
            if (typeof getPos === 'function') {
              opts.onRemoveToc?.();
            } else {
              opts.onRemoveToc?.();
            }
          }}
          className="nf-toc-floating-ui no-print absolute right-1 top-1/2 hidden -translate-y-1/2 items-center gap-1 rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 shadow-sm hover:bg-rose-100 group-hover:inline-flex"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      )}
    </NodeViewWrapper>
  );
};

export const TocEntryNode = Node.create<TocEntryExtensionOptions>({
  name: 'tocEntry',
  priority: 100,
  group: 'block',
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return {
      onJumpToEntry: undefined,
      onOpenTocUpdate: undefined,
      onQuickUpdatePages: undefined,
      onQuickUpdateEntireToc: undefined,
      onRemoveToc: undefined,
      onAfterTocDeleted: undefined,
    };
  },

  addAttributes() {
    return {
      level: {
        default: 1,
        parseHTML: (el) => clampTocLevel(Number(el.getAttribute('data-toc-level') || 1)),
        renderHTML: (attrs) => ({ 'data-toc-level': String(attrs.level || 1) }),
      },
      title: {
        default: '',
        parseHTML: (el) => {
          const explicit = el.getAttribute('data-toc-title');
          if (explicit) return explicit;
          const titleSpan = el.querySelector('.nf-toc-title');
          if (titleSpan?.textContent) return titleSpan.textContent.trim();
          return (el.textContent || '').trim();
        },
        renderHTML: (attrs) => (attrs.title ? { 'data-toc-title': attrs.title } : {}),
      },
      page: {
        default: '',
        parseHTML: (el) => {
          const explicit = el.getAttribute('data-toc-page');
          if (explicit) return explicit;
          const pageSpan = el.querySelector('.nf-toc-page');
          return pageSpan?.textContent?.trim() || '';
        },
        renderHTML: (attrs) => (attrs.page ? { 'data-toc-page': attrs.page } : {}),
      },
      anchor: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-toc-anchor') || '',
        renderHTML: (attrs) => (attrs.anchor ? { 'data-toc-anchor': attrs.anchor } : {}),
      },
      leader: {
        default: 'none',
        parseHTML: (el) =>
          el.getAttribute('data-toc-leader') ||
          el.querySelector('.nf-toc-dots')?.getAttribute('data-leader') ||
          'none',
        renderHTML: (attrs) => ({ 'data-toc-leader': attrs.leader || 'none' }),
      },
      indentMm: {
        default: -1,
        parseHTML: (el) => {
          const attr = el.getAttribute('data-toc-indent-mm');
          if (attr !== null && attr !== '') {
            const v = Number(attr);
            if (Number.isFinite(v)) return v;
          }
          const ml = el.style.marginLeft || el.style.paddingLeft || '';
          if (ml.endsWith('mm')) return parseFloat(ml) || 0;
          return -1;
        },
        renderHTML: (attrs) =>
          typeof attrs.indentMm === 'number' && attrs.indentMm >= 0
            ? { 'data-toc-indent-mm': String(attrs.indentMm) }
            : {},
      },
      fontFamily: {
        default: '',
        parseHTML: (el) => el.style.fontFamily || '',
        renderHTML: () => ({}),
      },
      fontSize: {
        default: '',
        parseHTML: (el) => el.style.fontSize || '',
        renderHTML: () => ({}),
      },
      color: {
        default: '',
        parseHTML: (el) => sanitizeTocColor(el.style.color) || '',
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [
      { tag: 'p.nf-toc-line' },
      { tag: 'p[data-toc-level]' },
      { tag: 'div[data-toc-entry]' },
    ];
  },

  renderHTML({ HTMLAttributes, node }) {
    const level = clampTocLevel(Number(node.attrs.level) || 1);
    const title = String(node.attrs.title || '');
    const page = String(node.attrs.page || '');
    const leader = String(node.attrs.leader || 'none');
    const indentMm =
      typeof node.attrs.indentMm === 'number' && node.attrs.indentMm >= 0
        ? node.attrs.indentMm
        : (level - 1) * 6;
    const styleParts: string[] = [`padding-left: ${indentMm}mm`];
    if (node.attrs.fontFamily) styleParts.push(`font-family: ${node.attrs.fontFamily}`);
    if (node.attrs.fontSize) styleParts.push(`font-size: ${node.attrs.fontSize}`);
    const safeColor = sanitizeTocColor(String(node.attrs.color || ''));
    if (safeColor) styleParts.push(`color: ${safeColor}`);

    return [
      'p',
      mergeAttributes(HTMLAttributes, {
        class: 'nf-toc-line',
        style: styleParts.join('; '),
      }),
      ['span', { class: 'nf-toc-title' }, title],
      ['span', { class: 'nf-toc-dots', 'data-leader': leader }],
      ['span', { class: 'nf-toc-page' }, page],
    ];
  },

  addKeyboardShortcuts() {
    const runDelete = (direction: 'backspace' | 'delete') =>
      handleTocKeyboardDeletion({
        state: this.editor.state,
        dispatch: (tr) => this.editor.view.dispatch(tr),
        nodeName: this.name,
        direction,
        onRemoveToc: this.options.onRemoveToc ? () => this.options.onRemoveToc?.() : undefined,
        onAfterTocDeleted: this.options.onAfterTocDeleted,
      });
    return {
      Backspace: () => runDelete('backspace'),
      Delete: () => runDelete('delete'),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(TocEntryNodeView, {
      stopEvent: shouldStopTocNodeViewEvent,
    });
  },
});

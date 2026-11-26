import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import { TextStyle, FontSize, LineHeight } from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import Link from '@tiptap/extension-link';
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table';
import CharacterCount from '@tiptap/extension-character-count';
import Placeholder from '@tiptap/extension-placeholder';
import { ChevronLeft, ChevronRight, Repeat } from 'lucide-react';
import type {
  AnalysisResult,
  Chapter,
  DocumentImageModel,
  HoverHighlightSummary,
  HoverRepetitionScope,
  LiteraryStyleConfig,
  LiteraryStyleId,
  NamedEntity,
  NamedEntityCategory,
  NovelForgeSettings,
  SpeechScope,
  TocBlockData,
  TocLevel,
  TocStyleConfig,
  UploadedFontAsset,
  WritingMode,
} from '../../types/novelforge';
import { lookupSynonyms } from '../synonyms/synonymsPt';
import { analyzeWordAtOffset, collectAllIssueAnchors } from '../contextual-review/aggregateWordIssues';
import { ContextualReviewPopover, type ContextualPopoverState } from '../contextual-review/ContextualReviewPopover';
import { detectHoverRepetitionAtOffset } from '../word-hover-highlighting/hoverRepetitionDetector';
import { HoverHighlightExtension, hoverHighlightPluginKey } from '../word-hover-highlighting/HoverHighlightExtension';
import { resolveSpeechSynthesisVoice } from '../speech-settings/speechSettings';
import {
  buildSpeechUnits,
  createBrowserSpeechAdapter,
  NarrativeReaderController,
  type NarrativePlayerSnapshot,
} from '../text-to-speech/narrativeReaderEngine';
import { TtsHighlightExtension, ttsHighlightPluginKey } from '../text-to-speech/TtsHighlightExtension';
import { NarrativeReaderBar } from '../text-to-speech/NarrativeReaderBar';
import { createDefaultSectionConfig, getEffectiveSectionDimensionsPx } from '../section-management/sectionManager';
import {
  DEFAULT_TOC_STYLE,
  coalesceLegacyTocHtml,
  computeHeadingsSignature,
  createTocBlockData,
  extractTocFromPaginatedLayout,
  hasTocInHtml,
  isTocTitleHeading,
  removeTocFromHtml,
  updateEntireTocInHtml,
  updateTocBlockPagesOnly,
  updateTocBlockStructure,
  updateTocPageNumbersOnlyInHtml,
} from '../table-of-contents/tocBuilder';
import { TocOptionsModal } from '../table-of-contents/TocOptionsModal';
import { AnalysisDecorationsExtension, analysisPluginKey } from './AnalysisExtension';
import { EditorContextMenu, type ContextMenuState } from './ContextMenu';
import { FontPickerModal } from './FontPickerModal';
import { FormattingToolbar } from './FormattingToolbar';
import { ImageInsertModal } from './ImageInsertModal';
import { ImagePropertiesModal } from './ImagePropertiesModal';
import {
  PAGE_SHEET_GAP_PX,
  PaginatedLayoutExtension,
  paginatedLayoutPluginKey,
  type PaginatedLayoutSnapshot,
} from './PaginatedLayoutExtension';
import { EditorialShortcutsExtension, FootnoteNode, ParagraphFormatting, QuotedFontFamily, SectionBreakNode } from './ParagraphExtensions';
import { RichImageExtension } from './RichImageExtension';
import { TocBlockNode, TocEntryNode } from './TocEntryExtension';
import { formatCssFontFamily } from './fontCatalog';
import { computeFocusedSectionStatsFromDoc, resolveScrollFocusedCursorPos, type FocusedSectionStats } from './focusedSectionStats';
import { buildPmTextMapping } from './pmTextMapper';
import { MobileEditorToolbar, type MobileViewMode } from '../mobile/MobileEditorToolbar';
import { isTouchPrimary } from '../../platform/platform';

export interface NovelEditorHandle {
  jumpToOffset: (fromOffset: number, toOffset?: number) => void;
  jumpToPmPos: (pmPos: number) => void;
  jumpToPage: (pageNumber: number) => void;
  replaceRangeByTextOffset: (fromOffset: number, toOffset: number, replacement: string, expectedText?: string) => void;
  getSelectedText: () => { text: string; fromOffset: number; toOffset: number; contextBefore: string; contextAfter: string };
  replaceCurrentSelection: (replacement: string) => void;
  splitAtCursor: () => { firstHtml: string; secondHtml: string } | null;
  getPlainText: () => string;
  getHtml: () => string;
  getEditor: () => Editor | null;
  openTocModal: () => void;
  openFontPicker: () => void;
  openImageInsert: () => void;
  startNarrativeReader: () => void;
  applyParagraphAndPageLayout: (nextSettings: NovelForgeSettings) => void;
}

interface NovelEditorProps {
  projectId?: string;
  bookTitle?: string;
  chapter: Chapter;
  chapters: Chapter[];
  settings: NovelForgeSettings;
  styles: LiteraryStyleConfig[];
  mode: WritingMode;
  zoomPercent: number;
  showRuler: boolean;
  searchQuery: string;
  analysis: AnalysisResult | null;
  namedEntities: NamedEntity[];
  onContentChange: (html: string, plainText: string) => void;
  onCanonicalTextReady?: (chapterId: string, plainText: string) => void;
  onPaginationChange?: (snapshot: PaginatedLayoutSnapshot) => void;
  onAddToDictionary: (word: string) => void;
  onRegisterProperName: (term: string, category: NamedEntityCategory) => Promise<{ ok: boolean; error?: string }>;
  onAddAvoidWord: (word: string) => void;
  onIgnoreOnce: (ruleKey: string, excerpt?: string) => void;
  onIgnoreAll: (word: string) => void;
  onUpdateSettings: (partial: Partial<NovelForgeSettings>) => Promise<void>;
  onAddNote: (excerpt: string) => void;
  onAddBookmark: (excerpt: string, offset: number) => void;
  onOpenFindReplace: (initialQuery?: string) => void;
  onApplyStyleGlobally: (styleId: LiteraryStyleId) => void;
  onSubstituteDocumentFont?: (missingFont: string, replacementFont: string) => void;
  onAdvanceNextChapter?: () => void;
  onTocRemoved?: () => void;
  onFocusedSectionStatsChange?: (stats: FocusedSectionStats) => void;
  onPageRangesChange?: (ranges: Array<{ from: number; to: number; page: number }>) => void;
  isMobileLayout?: boolean;
  mobileViewMode?: MobileViewMode;
  onChangeMobileViewMode?: (mode: MobileViewMode) => void;
  onChangeZoom?: (nextZoom: number) => void;
}

function computeWordAnchorRect(
  view: Editor['view'],
  mapping: ReturnType<typeof buildPmTextMapping>,
  fromOffset: number,
  toOffset: number,
  fallbackX: number,
  fallbackY: number
): { left: number; right: number; top: number; bottom: number } {
  try {
    const docSize = view.state.doc.content.size;
    const range = toOffset > fromOffset ? mapping.toPmRange(fromOffset, toOffset) : null;
    const pmFrom = Math.max(1, Math.min(docSize, range ? range.from : mapping.toPmPos(fromOffset)));
    const pmTo = Math.max(1, Math.min(docSize, range ? range.to : pmFrom));
    const cStart = view.coordsAtPos(pmFrom);
    const cEnd = view.coordsAtPos(pmTo);
    return {
      left: Math.min(cStart.left, cEnd.left),
      right: Math.max(cStart.right, cEnd.right, cStart.left + 8),
      top: Math.min(cStart.top, cEnd.top),
      bottom: Math.max(cStart.bottom, cEnd.bottom),
    };
  } catch {
    return { left: fallbackX, right: fallbackX, top: fallbackY, bottom: fallbackY };
  }
}

function matchesWritingShortcut(e: KeyboardEvent, shortcutStr: string | undefined): boolean {
  if (!shortcutStr) return false;
  const parts = shortcutStr
    .split('+')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  if (parts.length === 0) return false;
  const keyPart = parts[parts.length - 1];
  const needsAlt = parts.includes('alt');
  const needsCtrl = parts.includes('ctrl') || parts.includes('control') || parts.includes('cmd') || parts.includes('meta');
  const needsShift = parts.includes('shift');
  return (
    e.altKey === needsAlt &&
    (e.ctrlKey || e.metaKey) === needsCtrl &&
    e.shiftKey === needsShift &&
    e.key.toLowerCase() === keyPart
  );
}

export const NovelEditor = React.forwardRef<NovelEditorHandle, NovelEditorProps>(
  (
    {
      projectId = 'default',
      bookTitle = 'Manuscrito',
      chapter,
      chapters,
      settings,
      styles,
      mode,
      zoomPercent,
      showRuler,
      searchQuery,
      analysis,
      namedEntities,
      onContentChange,
      onCanonicalTextReady,
      onPaginationChange,
      onAddToDictionary,
      onRegisterProperName,
      onAddAvoidWord,
      onIgnoreOnce,
      onIgnoreAll,
      onUpdateSettings,
      onAddNote,
      onAddBookmark,
      onOpenFindReplace,
      onApplyStyleGlobally,
      onSubstituteDocumentFont,
      onAdvanceNextChapter,
      onTocRemoved,
      onFocusedSectionStatsChange,
      onPageRangesChange,
      isMobileLayout = false,
      mobileViewMode = 'continuous',
      onChangeMobileViewMode,
      onChangeZoom,
    },
    ref
  ) => {
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
    const [contextualPopover, setContextualPopover] = useState<ContextualPopoverState | null>(null);
    const [hoverSummary, setHoverSummary] = useState<HoverHighlightSummary | null>(null);
    const [hoverJumpIdx, setHoverJumpIdx] = useState(0);
    const [showReaderBar, setShowReaderBar] = useState(false);
    const [footnoteCount, setFootnoteCount] = useState(1);
    const [showImageInsert, setShowImageInsert] = useState(false);
    const [editingImage, setEditingImage] = useState<{
      model: DocumentImageModel;
      updateAttrs: (next: Partial<DocumentImageModel>) => void;
      deleteNode: () => void;
    } | null>(null);
    const [showFontPicker, setShowFontPicker] = useState(false);
    const [showTocModal, setShowTocModal] = useState(false);
    const [footnoteModal, setFootnoteModal] = useState<{ kind: 'footnote' | 'endnote'; text: string } | null>(null);
    const [visiblePage, setVisiblePage] = useState<number>(1);

    const activeSections = useMemo(() => {
      if (chapter.documentModel?.sections && chapter.documentModel.sections.length > 0) {
        return chapter.documentModel.sections;
      }
      return [createDefaultSectionConfig(settings, 0)];
    }, [chapter.documentModel, settings]);

    const firstSectionDims = useMemo(
      () => getEffectiveSectionDimensionsPx(activeSections[0]),
      [activeSections]
    );

    const [layoutSnapshot, setLayoutSnapshot] = useState<PaginatedLayoutSnapshot>(() => ({
      totalPages: 1,
      currentPage: 1,
      slots: [
        {
          pageIndex: 0,
          globalPageNumber: activeSections[0].pageNumberStart ?? 1,
          pageNumberInSection: 1,
          sectionIndex: 0,
          section: activeSections[0],
          widthPx: firstSectionDims.widthPx,
          heightPx: firstSectionDims.heightPx,
          paddingTopPx: firstSectionDims.paddingTopPx,
          paddingBottomPx: firstSectionDims.paddingBottomPx,
          paddingLeftPx: firstSectionDims.paddingLeftPx,
          paddingRightPx: firstSectionDims.paddingRightPx,
          headerText: settings.headerText || '',
          footerText: settings.footerText || '',
          pageNumberLabel: settings.showPageNumbers ? '1' : '',
          footnotes: [],
        },
      ],
      headingLocations: [],
    }));

    const [speechSnap, setSpeechSnap] = useState<NarrativePlayerSnapshot>({
      status: 'idle',
      currentIndex: 0,
      totalUnits: 0,
      currentUnit: null,
      rate: settings.speechRate || 1.0,
      volume: settings.speechVolume ?? 1.0,
      voiceURI: settings.speechVoiceURI || '',
    });

    const lastChapterIdRef = useRef<string>(chapter.id);
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const hoverRafRef = useRef<number | null>(null);
    const lastHoverWordKeyRef = useRef<string>('');
    const hoverClearTimerRef = useRef<number | null>(null);
    const cachedPmMappingRef = useRef<{
      doc: any;
      includeTocText: boolean;
      mapping: ReturnType<typeof buildPmTextMapping>;
    } | null>(null);
    const lastFocusedStatsKeyRef = useRef<string>('');
    const suppressScrollSectionSyncUntilRef = useRef<number>(0);
    const handleCanvasScrollRef = useRef<(() => void) | null>(null);

    const analysisRef = useRef(analysis);
    analysisRef.current = analysis;
    const namedEntitiesRef = useRef(namedEntities);
    namedEntitiesRef.current = namedEntities;
    const chaptersRef = useRef(chapters);
    chaptersRef.current = chapters;
    const chapterIdRef = useRef(chapter.id);
    chapterIdRef.current = chapter.id;
    const settingsRef = useRef(settings);
    settingsRef.current = settings;
    const modeRef = useRef(mode);
    modeRef.current = mode;
    const speechStatusRef = useRef(speechSnap.status);
    speechStatusRef.current = speechSnap.status;
    const onPaginationChangeRef = useRef(onPaginationChange);
    onPaginationChangeRef.current = onPaginationChange;
    const [editingTocTarget, setEditingTocTarget] = useState<{ block: TocBlockData; pos: number } | null>(null);
    const handleQuickUpdateTocRef = useRef<(block?: TocBlockData, pos?: number) => void>(() => {});
    const handleQuickUpdateEntireTocRef = useRef<(block?: TocBlockData, pos?: number) => void>(() => {});
    const handleConvertStaticTocRef = useRef<(block: TocBlockData, pos: number) => void>(() => {});
    const handleToggleAutoUpdateRef = useRef<(block: TocBlockData, pos: number, enabled: boolean) => void>(() => {});
    const handleMoveTocBlockRef = useRef<(pos: number, direction: 'up' | 'down') => void>(() => {});
    const handleRemoveTocRef = useRef<(pos?: number) => void>(() => {});
    const handleOpenTocForBlockRef = useRef<(block: TocBlockData, pos: number) => void>(() => {});
    const getLiveHeadingsSignatureRef = useRef<(maxLevel: TocLevel) => string>(() => '');
    const handleJumpTocEntryRef = useRef<
      (attrs: { anchor?: string; sourceHeadingId?: string; title: string; page?: string; pmPos?: number; focusForEdit?: boolean }) => void
    >(() => {});

    const readerCtrlRef = useRef<NarrativeReaderController | null>(null);
    if (!readerCtrlRef.current) {
      readerCtrlRef.current = new NarrativeReaderController({
        adapter: createBrowserSpeechAdapter((uri) => resolveSpeechSynthesisVoice(uri)),
        onStateChange: (snap) => setSpeechSnap(snap),
      });
    }

    const issueAnchors = useMemo(() => collectAllIssueAnchors(analysis), [analysis]);

    const onCanonicalTextReadyRef = useRef(onCanonicalTextReady);
    onCanonicalTextReadyRef.current = onCanonicalTextReady;
    const onContentChangeRef = useRef(onContentChange);
    onContentChangeRef.current = onContentChange;
    const onTocRemovedRef = useRef(onTocRemoved);
    onTocRemovedRef.current = onTocRemoved;
    const onFocusedSectionStatsChangeRef = useRef(onFocusedSectionStatsChange);
    onFocusedSectionStatsChangeRef.current = onFocusedSectionStatsChange;
    const onPageRangesChangeRef = useRef(onPageRangesChange);
    onPageRangesChangeRef.current = onPageRangesChange;
    const lastPageRangesSigRef = useRef<string>('');

    const layoutSnapshotRef = useRef(layoutSnapshot);
    layoutSnapshotRef.current = layoutSnapshot;

    const getCachedPmMapping = useCallback((doc: any, includeTocText: boolean) => {
      const cached = cachedPmMappingRef.current;
      if (cached && cached.doc === doc && cached.includeTocText === includeTocText) {
        return cached.mapping;
      }
      const mapping = buildPmTextMapping(doc, { includeTocText });
      cachedPmMappingRef.current = { doc, includeTocText, mapping };
      return mapping;
    }, []);

    const emitFocusedSectionStats = useCallback((ed: Editor | null, overridePos?: number) => {
      if (!ed || ed.isDestroyed) return;
      const targetPos = typeof overridePos === 'number' ? overridePos : ed.state.selection.from;
      const stats = computeFocusedSectionStatsFromDoc(ed.state.doc, targetPos);
      const key = `${stats.hasSections ? 1 : 0}:${stats.sectionLevel}:${stats.sectionTitle}:${stats.wordCount}`;
      if (key !== lastFocusedStatsKeyRef.current) {
        lastFocusedStatsKeyRef.current = key;
        onFocusedSectionStatsChangeRef.current?.(stats);
      }
    }, []);

    const isImportedOriginal = Boolean(
      chapter.documentModel?.preserveOriginalFormatting ||
        chapter.documentModel?.sourceFormat === 'docx' ||
        chapter.documentModel?.sourceFormat === 'google-docs' ||
        chapter.documentModel?.sourceFormat === 'odt'
    );

    const editor = useEditor({
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3, 4, 5, 6] },
          link: false,
          underline: false,
        }),
        Underline,
        TextStyle,
        FontSize,
        LineHeight,
        Color,
        Highlight.configure({ multicolor: true }),
        QuotedFontFamily,
        TextAlign.configure({ types: ['heading', 'paragraph'] }),
        Subscript,
        Superscript,
        Link.configure({ openOnClick: false }),
        RichImageExtension.configure({
          onOpenImageProperties: (model, updateAttrs, deleteNode) => {
            setEditingImage({ model, updateAttrs, deleteNode });
          },
        }),
        Table.configure({ resizable: true }),
        TableRow,
        TableCell,
        TableHeader,
        CharacterCount,
        Placeholder.configure({
          placeholder:
            'Comece a escrever seu capítulo aqui... (Ctrl+H localizar · Clique em palavras marcadas para revisar · Botão direito para sinônimos)',
        }),
        ParagraphFormatting,
        EditorialShortcutsExtension,
        TocBlockNode.configure({
          onJumpToEntry: (attrs) => handleJumpTocEntryRef.current(attrs),
          onOpenTocUpdate: (block, pos) => handleOpenTocForBlockRef.current(block, pos),
          onQuickUpdatePages: (block, pos) => handleQuickUpdateTocRef.current(block, pos),
          onQuickUpdateEntireToc: (block, pos) => handleQuickUpdateEntireTocRef.current(block, pos),
          onConvertStaticToc: (block, pos) => handleConvertStaticTocRef.current(block, pos),
          onToggleAutoUpdate: (block, pos, enabled) => handleToggleAutoUpdateRef.current(block, pos, enabled),
          onMoveTocBlock: (pos, direction) => handleMoveTocBlockRef.current(pos, direction),
          onRemoveToc: (pos) => handleRemoveTocRef.current(pos),
          onAfterTocDeleted: () => {
            setEditingTocTarget(null);
            onTocRemovedRef.current?.();
          },
          getLiveHeadingsSignature: (maxLevel) => getLiveHeadingsSignatureRef.current(maxLevel),
        }),
        TocEntryNode.configure({
          onJumpToEntry: (attrs) => handleJumpTocEntryRef.current(attrs),
          onOpenTocUpdate: () => {
            setEditingTocTarget(null);
            setShowTocModal(true);
          },
          onQuickUpdatePages: () => handleQuickUpdateTocRef.current(),
          onQuickUpdateEntireToc: () => handleQuickUpdateEntireTocRef.current(),
          onRemoveToc: () => handleRemoveTocRef.current(),
          onAfterTocDeleted: () => {
            setEditingTocTarget(null);
            onTocRemovedRef.current?.();
          },
        }),
        SectionBreakNode,
        FootnoteNode,
        AnalysisDecorationsExtension,
        HoverHighlightExtension,
        TtsHighlightExtension,
        PaginatedLayoutExtension,
      ],
      content: coalesceLegacyTocHtml(chapter.contentHtml || '<p></p>'),
      editable: mode !== 'reading',
      editorProps: {
        attributes: {
          class: 'novelforge-prose focus:outline-none',
          spellcheck: 'false',
        },
        handleDOMEvents: {
          click: (view, event) => {
            if (event.button !== 0) return false;

            const targetEl = event.target instanceof HTMLElement ? event.target : null;
            // Unified TocBlockNode handles its own clicks, selection, floating controls, and link preview popover
            if (targetEl?.closest('[data-nf-toc-block="true"]')) {
              return false;
            }
            const tocEl = targetEl?.closest('.nf-toc-line') as HTMLElement | null;
            if (tocEl) {
              const anchor = tocEl.getAttribute('data-toc-anchor');
              const pageStr = tocEl.getAttribute('data-toc-page');
              if (anchor) {
                const targetDom = view.dom.querySelector(`[id="${CSS.escape(anchor)}"], [data-bookmark-id="${CSS.escape(anchor)}"]`);
                if (targetDom) {
                  targetDom.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  return true;
                }
              }
              const titleText = tocEl.querySelector('.nf-toc-title')?.textContent?.trim();
              if (titleText) {
                const headings = Array.from(view.dom.querySelectorAll('h1, h2, h3, h4, h5, h6, [data-outline-level]'));
                const matchedHeading = headings.find(
                  (h) => (h.textContent || '').trim().toLowerCase() === titleText.toLowerCase()
                );
                if (matchedHeading) {
                  matchedHeading.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  return true;
                }
              }
              if (pageStr && /^\d+$/.test(pageStr)) {
                const pageNum = Math.max(1, Number(pageStr));
                const sheetEl = scrollContainerRef.current?.querySelector(`[data-nf-sheet-page="${pageNum}"]`);
                sheetEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                return true;
              }
            }

            const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
            if (!coords) return false;
            const includeTocText = Boolean(settingsRef.current.analyzeTextInsideToc);
            const mapping = buildPmTextMapping(view.state.doc, { includeTocText });
            const clickedOffset = mapping.toTextOffset(coords.pos);

            if (speechStatusRef.current === 'playing' && readerCtrlRef.current) {
              readerCtrlRef.current.jumpToUnitAtOffset(clickedOffset);
              return false;
            }

            if (modeRef.current === 'reading' || modeRef.current === 'focus') {
              return false;
            }

            const { selection } = view.state;
            const selectedText =
              selection.to > selection.from
                ? view.state.doc.textBetween(selection.from, selection.to, ' ').trim()
                : '';

            const summary = analyzeWordAtOffset({
              text: mapping.text,
              offset: clickedOffset,
              analysis: analysisRef.current,
              namedEntities: namedEntitiesRef.current,
              selectedText: selectedText || undefined,
              selectionFrom: selectedText ? mapping.toTextOffset(selection.from) : undefined,
              selectionTo: selectedText ? mapping.toTextOffset(selection.to) : undefined,
            });

            if (summary && summary.issues.length > 0) {
              setContextualPopover({
                x: event.clientX,
                y: event.clientY,
                anchorRect: computeWordAnchorRect(
                  view,
                  mapping,
                  summary.from,
                  summary.to,
                  event.clientX,
                  event.clientY
                ),
                summary,
                mode: 'issues',
              });
            } else {
              setContextualPopover(null);
            }
            return false;
          },

          mousemove: (view, event) => {
            // Touch-first mobile/tablet devices rely on persistent highlights + tap review sheets (never hover)
            if (isTouchPrimary()) return false;
            if (hoverClearTimerRef.current) {
              window.clearTimeout(hoverClearTimerRef.current);
              hoverClearTimerRef.current = null;
            }
            if (hoverRafRef.current) {
              window.cancelAnimationFrame(hoverRafRef.current);
            }
            const cx = event.clientX;
            const cy = event.clientY;
            hoverRafRef.current = window.requestAnimationFrame(() => {
              const includeTocText = Boolean(settingsRef.current.analyzeTextInsideToc);
              const repEnabled =
                Boolean(settingsRef.current.analysisToggles.repetitions) && modeRef.current !== 'reading';
              if (!repEnabled) {
                if (lastHoverWordKeyRef.current) {
                  lastHoverWordKeyRef.current = '';
                  setHoverSummary(null);
                  view.dispatch(
                    view.state.tr
                      .setMeta(hoverHighlightPluginKey, { summary: null, includeTocText, enabled: false })
                      .setMeta('addToHistory', false)
                  );
                }
                return;
              }
              const coords = view.posAtCoords({ left: cx, top: cy });
              if (!coords) {
                if (lastHoverWordKeyRef.current) {
                  lastHoverWordKeyRef.current = '';
                  setHoverSummary(null);
                  view.dispatch(
                    view.state.tr
                      .setMeta(hoverHighlightPluginKey, { summary: null, includeTocText, enabled: true })
                      .setMeta('addToHistory', false)
                  );
                }
                return;
              }
              const mapping = getCachedPmMapping(view.state.doc, includeTocText);
              const offset = mapping.toTextOffset(coords.pos);
              const scope = settingsRef.current.hoverRepetitionScope ?? 'page';

              const rawBlockBounds = layoutSnapshotRef.current.blockPageBounds;
              let getPageForOffset: ((textOffset: number) => number) | undefined;
              if (rawBlockBounds && rawBlockBounds.length > 0) {
                const textPageRanges = rawBlockBounds.map((b) => ({
                  from: mapping.toTextOffset(b.pmFrom),
                  to: mapping.toTextOffset(b.pmTo),
                  page: b.page,
                }));
                getPageForOffset = (textOffset: number): number => {
                  let lo = 0;
                  let hi = textPageRanges.length - 1;
                  while (lo <= hi) {
                    const mid = (lo + hi) >> 1;
                    const r = textPageRanges[mid];
                    if (textOffset < r.from) {
                      hi = mid - 1;
                    } else if (textOffset > r.to) {
                      lo = mid + 1;
                    } else {
                      return r.page;
                    }
                  }
                  const nearest = textPageRanges[Math.max(0, Math.min(textPageRanges.length - 1, lo))];
                  return nearest?.page ?? 1;
                };
              }

              const runDetect = (candidateOffset: number) =>
                detectHoverRepetitionAtOffset({
                  text: mapping.text,
                  offset: candidateOffset,
                  scope,
                  getPageForOffset,
                  analysis: analysisRef.current,
                  allChapters: chaptersRef.current,
                  activeChapterId: chapterIdRef.current,
                  ignoreFunctionalWordsInRepetition: Boolean(settingsRef.current.ignoreFunctionalWordsInRepetition),
                  ignoredWords: settingsRef.current.ignoredWords,
                  ignoreRepetitionsInDialogue: settingsRef.current.ignoreRepetitionsInDialogue,
                  enabled: repEnabled,
                });

              let summary = runDetect(offset);
              if (!summary) {
                for (const delta of [1, -1]) {
                  const candOffset = offset + delta;
                  if (candOffset < 0 || candOffset > mapping.text.length) continue;
                  const candSummary = runDetect(candOffset);
                  if (!candSummary) continue;
                  const hoveredOcc =
                    candSummary.occurrences.find((o) => candOffset >= o.from && candOffset <= o.to) ?? null;
                  if (!hoveredOcc) continue;
                  const rect = computeWordAnchorRect(view, mapping, hoveredOcc.from, hoveredOcc.to, cx, cy);
                  if (cx >= rect.left - 3 && cx <= rect.right + 3 && cy >= rect.top - 2 && cy <= rect.bottom + 2) {
                    summary = candSummary;
                    break;
                  }
                }
              }

              const key = summary
                ? `${summary.normalized}:${summary.scope}:${summary.sameSentenceCount}:${summary.sameParagraphCount}:${summary.samePageCount}:${summary.occurrences
                    .map((o) => `${o.from}-${o.to}`)
                    .join(',')}`
                : '';
              if (key !== lastHoverWordKeyRef.current) {
                lastHoverWordKeyRef.current = key;
                setHoverSummary(summary);
                setHoverJumpIdx(0);
                view.dispatch(
                  view.state.tr
                    .setMeta(hoverHighlightPluginKey, { summary, includeTocText, enabled: true })
                    .setMeta('addToHistory', false)
                );
              }
            });
            return false;
          },

          mouseleave: (view) => {
            if (hoverRafRef.current) {
              window.cancelAnimationFrame(hoverRafRef.current);
              hoverRafRef.current = null;
            }
            hoverClearTimerRef.current = window.setTimeout(() => {
              if (lastHoverWordKeyRef.current) {
                const includeTocText = Boolean(settingsRef.current.analyzeTextInsideToc);
                lastHoverWordKeyRef.current = '';
                setHoverSummary(null);
                view.dispatch(view.state.tr.setMeta(hoverHighlightPluginKey, { summary: null, includeTocText }));
              }
            }, 450);
            return false;
          },

          contextmenu: (view, event) => {
            event.preventDefault();
            setContextualPopover(null);
            const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
            const pos = coords?.pos ?? view.state.selection.from;
            const { doc, selection } = view.state;
            const includeTocText = Boolean(settingsRef.current.analyzeTextInsideToc);
            const mapping = buildPmTextMapping(doc, { includeTocText });
            const clickedTextOffset = mapping.toTextOffset(pos);

            let wordFrom = clickedTextOffset;
            let wordTo = clickedTextOffset;
            let word = '';
            const selectedText = doc.textBetween(selection.from, selection.to, ' ').trim();

            if (selectedText && selectedText.length <= 80) {
              word = selectedText;
              wordFrom = mapping.toTextOffset(selection.from);
              wordTo = mapping.toTextOffset(selection.to);
            } else {
              const t = mapping.text;
              while (wordFrom > 0 && /[\p{L}\-']/u.test(t[wordFrom - 1] || '')) wordFrom--;
              while (wordTo < t.length && /[\p{L}\-']/u.test(t[wordTo] || '')) wordTo++;
              word = t.slice(wordFrom, wordTo).trim();
            }

            const t = mapping.text;
            let sStart = wordFrom;
            let sEnd = wordTo;
            while (sStart > 0 && !/[.!?\n]/.test(t[sStart - 1])) sStart--;
            while (sEnd < t.length && !/[.!?\n]/.test(t[sEnd])) sEnd++;
            const sentenceContext = t.slice(sStart, sEnd).trim();

            const spellIssue =
              analysisRef.current?.spellIssues.find((sp) => wordFrom >= sp.from - 1 && wordFrom <= sp.to + 1) ?? null;
            const grammarIssue =
              analysisRef.current?.grammarIssues.find(
                (gr) => clickedTextOffset >= gr.from && clickedTextOffset <= gr.to
              ) ?? null;

            const summary = analyzeWordAtOffset({
              text: t,
              offset: clickedTextOffset,
              analysis: analysisRef.current,
              namedEntities: namedEntitiesRef.current,
              selectedText: selectedText && selectedText.length <= 80 ? selectedText : undefined,
              selectionFrom: selectedText && selectedText.length <= 80 ? wordFrom : undefined,
              selectionTo: selectedText && selectedText.length <= 80 ? wordTo : undefined,
            });

            const targetFrom = grammarIssue && !selectedText ? grammarIssue.from : wordFrom;
            const targetTo = grammarIssue && !selectedText ? grammarIssue.to : wordTo;
            const synonyms = word ? lookupSynonyms(word, sentenceContext) : null;

            setContextMenu({
              x: event.clientX,
              y: event.clientY,
              anchorRect: computeWordAnchorRect(
                view,
                mapping,
                targetFrom,
                targetTo,
                event.clientX,
                event.clientY
              ),
              word,
              selectedText,
              sentenceContext,
              from: targetFrom,
              to: targetTo,
              spellIssue,
              grammarIssue,
              synonyms,
              summary,
              entityMatch: summary?.entityMatch ?? null,
            });
            return true;
          },

          keydown: (_view, event) => {
            const isModifierOnly =
              event.key === 'Shift' ||
              event.key === 'Control' ||
              event.key === 'Alt' ||
              event.key === 'Meta' ||
              event.key === 'CapsLock' ||
              event.key === 'NumLock';
            if (isModifierOnly) return false;
            const isTypingKey =
              event.key === 'Backspace' ||
              event.key === 'Delete' ||
              event.key === 'Enter' ||
              event.key === ' ' ||
              (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey);
            if (isTypingKey) {
              setContextualPopover(null);
              setContextMenu(null);
            }
            return false;
          },
        },
      },
      onCreate: ({ editor: ed }) => {
        const { text } = buildPmTextMapping(ed.state.doc, {
          includeTocText: Boolean(settingsRef.current.analyzeTextInsideToc),
        });
        onCanonicalTextReadyRef.current?.(chapterIdRef.current, text);
        emitFocusedSectionStats(ed);
      },
      onUpdate: ({ editor: ed }) => {
        setContextualPopover(null);
        setContextMenu(null);
        if (lastHoverWordKeyRef.current) {
          lastHoverWordKeyRef.current = '';
          setHoverSummary(null);
        }
        const html = ed.getHTML();
        const { text } = buildPmTextMapping(ed.state.doc, {
          includeTocText: Boolean(settingsRef.current.analyzeTextInsideToc),
        });
        onContentChangeRef.current(html, text);
        emitFocusedSectionStats(ed);
      },
    });

    const scale = zoomPercent / 100;

    // Sync editable mode and imported document CSS isolation class
    useEffect(() => {
      if (!editor) return;
      editor.setEditable(mode !== 'reading');
      editor.view.dom.classList.toggle('nf-doc-imported', isImportedOriginal);
    }, [editor, mode, isImportedOriginal]);

    // Sync chapter switch & emit canonical ProseMirror plainText immediately
    useEffect(() => {
      if (!editor) return;
      if (lastChapterIdRef.current !== chapter.id) {
        lastChapterIdRef.current = chapter.id;
        readerCtrlRef.current?.stop();
        setContextualPopover(null);
        setContextMenu(null);
        setHoverSummary(null);
        const normalizedHtml = coalesceLegacyTocHtml(chapter.contentHtml || '<p></p>');
        editor.commands.setContent(normalizedHtml, { emitUpdate: false });
        const { text } = buildPmTextMapping(editor.state.doc, {
          includeTocText: Boolean(settingsRef.current.analyzeTextInsideToc),
        });
        onCanonicalTextReadyRef.current?.(chapter.id, text);
        lastFocusedStatsKeyRef.current = '';
        emitFocusedSectionStats(editor);
      }
    }, [editor, chapter.id, chapter.contentHtml, emitFocusedSectionStats]);

    // Track focused H1/H2/H3 section word count on cursor movement
    useEffect(() => {
      if (!editor || editor.isDestroyed) return;
      emitFocusedSectionStats(editor);
      const handleSelUpdate = () => emitFocusedSectionStats(editor);
      editor.on('selectionUpdate', handleSelUpdate);
      return () => {
        editor.off('selectionUpdate', handleSelUpdate);
      };
    }, [editor, emitFocusedSectionStats]);

    // Re-emit canonical plainText whenever analyzeTextInsideToc preference changes
    useEffect(() => {
      if (!editor) return;
      const { text } = buildPmTextMapping(editor.state.doc, {
        includeTocText: Boolean(settings.analyzeTextInsideToc),
      });
      onCanonicalTextReadyRef.current?.(chapter.id, text);
    }, [editor, chapter.id, settings.analyzeTextInsideToc]);

    // Sync live paginated sheet layout configuration
    useEffect(() => {
      if (!editor) return;
      const tr = editor.state.tr.setMeta(paginatedLayoutPluginKey, {
        type: 'config',
        config: {
          sections: activeSections,
          footnotes: chapter.documentModel?.footnotes ?? [],
          bookTitle,
          chapterTitle: chapter.title,
          scale,
          gapPx: PAGE_SHEET_GAP_PX,
          onLayoutUpdate: (snap: PaginatedLayoutSnapshot) => {
            setLayoutSnapshot(snap);
            setVisiblePage((prev) => Math.min(snap.totalPages, Math.max(1, prev)));
            onPaginationChangeRef.current?.(snap);
          },
        },
      });
      editor.view.dispatch(tr.setMeta('addToHistory', false));
    }, [editor, activeSections, chapter.documentModel?.footnotes, chapter.title, bookTitle, scale]);

    // Emit merged text page ranges whenever visual layout pagination settles
    useEffect(() => {
      const bounds = layoutSnapshot.blockPageBounds;
      if (!editor || editor.isDestroyed || !bounds || bounds.length === 0) return;
      const includeTocText = Boolean(settings.analyzeTextInsideToc);
      const mapping = getCachedPmMapping(editor.state.doc, includeTocText);
      const merged: Array<{ from: number; to: number; page: number }> = [];
      for (const b of bounds) {
        const from = mapping.toTextOffset(b.pmFrom);
        const to = mapping.toTextOffset(b.pmTo);
        const prev = merged[merged.length - 1];
        if (prev && prev.page === b.page) {
          prev.to = Math.max(prev.to, to);
        } else {
          merged.push({ from, to, page: b.page });
        }
      }
      const sig = `${chapter.id}|${merged.map((r) => `${r.from}-${r.to}:${r.page}`).join(',')}`;
      if (sig !== lastPageRangesSigRef.current) {
        lastPageRangesSigRef.current = sig;
        onPageRangesChangeRef.current?.(merged);
      }
    }, [editor, chapter.id, layoutSnapshot.blockPageBounds, settings.analyzeTextInsideToc, getCachedPmMapping]);

    // Sync permanent review decorations
    useEffect(() => {
      if (!editor) return;
      const tr = editor.state.tr.setMeta(analysisPluginKey, {
        chapterId: chapter.id,
        analysis,
        mode,
        searchQuery,
        showSpell: mode !== 'reading' && settings.analysisToggles.spellcheck,
        showGrammar: mode !== 'reading' && settings.analysisToggles.grammar,
        showRepetitions: mode !== 'reading' && settings.analysisToggles.repetitions,
        showAdverbs: mode !== 'reading' && settings.analysisToggles.adverbs,
        showVices: mode !== 'reading' && settings.analysisToggles.vices,
        includeTocText: Boolean(settings.analyzeTextInsideToc),
      });
      editor.view.dispatch(tr.setMeta('addToHistory', false));
    }, [editor, chapter.id, analysis, mode, searchQuery, settings.analysisToggles, settings.analyzeTextInsideToc]);

    // Immediately clear hover repetition decorations & floating bar whenever repetition highlight is disabled
    useEffect(() => {
      if (!editor || editor.isDestroyed) return;
      const repEnabled = Boolean(settings.analysisToggles.repetitions) && mode !== 'reading';
      const includeTocText = Boolean(settings.analyzeTextInsideToc);
      if (!repEnabled) {
        if (hoverRafRef.current) {
          window.cancelAnimationFrame(hoverRafRef.current);
          hoverRafRef.current = null;
        }
        if (hoverClearTimerRef.current) {
          window.clearTimeout(hoverClearTimerRef.current);
          hoverClearTimerRef.current = null;
        }
        lastHoverWordKeyRef.current = '';
        setHoverSummary(null);
        editor.view.dispatch(
          editor.state.tr
            .setMeta(hoverHighlightPluginKey, { summary: null, includeTocText, enabled: false })
            .setMeta('addToHistory', false)
        );
      } else {
        editor.view.dispatch(
          editor.state.tr
            .setMeta(hoverHighlightPluginKey, { summary: hoverSummary, includeTocText, enabled: true })
            .setMeta('addToHistory', false)
        );
      }
    }, [editor, settings.analysisToggles.repetitions, settings.analyzeTextInsideToc, mode]);

    // Sync TTS active sentence/paragraph highlight
    useEffect(() => {
      if (!editor) return;
      const active =
        (speechSnap.status === 'playing' || speechSnap.status === 'paused') && Boolean(speechSnap.currentUnit);
      const unit = speechSnap.currentUnit;
      const tr = editor.state.tr.setMeta(ttsHighlightPluginKey, {
        active,
        sentenceFrom: unit?.from ?? 0,
        sentenceTo: unit?.to ?? 0,
        paraFrom: unit?.paraFrom ?? 0,
        paraTo: unit?.paraTo ?? 0,
      });
      editor.view.dispatch(tr);

      if (active && unit) {
        try {
          const { toPmPos } = buildPmTextMapping(editor.state.doc, {
            includeTocText: Boolean(settingsRef.current.analyzeTextInsideToc),
          });
          const pmPos = Math.max(1, Math.min(editor.state.doc.content.size, toPmPos(unit.from)));
          const domInfo = editor.view.domAtPos(pmPos);
          const targetEl = domInfo.node instanceof Element ? domInfo.node : domInfo.node.parentElement;
          targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch {
          // ignore transient pos resolution failure
        }
      }
    }, [editor, speechSnap]);

    // Configurable shortcut to open writing tools popover
    useEffect(() => {
      if (!editor) return;
      const onKeyDown = (e: KeyboardEvent) => {
        if (!matchesWritingShortcut(e, settings.writingToolsShortcut ?? 'Alt+m')) return;
        e.preventDefault();
        const { from, to } = editor.state.selection;
        const includeTocText = Boolean(settingsRef.current.analyzeTextInsideToc);
        const mapping = buildPmTextMapping(editor.state.doc, { includeTocText });
        const offset = mapping.toTextOffset(from);
        const selectedText = to > from ? editor.state.doc.textBetween(from, to, ' ').trim() : '';
        const summary = analyzeWordAtOffset({
          text: mapping.text,
          offset,
          analysis: analysisRef.current,
          namedEntities: namedEntitiesRef.current,
          selectedText: selectedText || undefined,
          selectionFrom: selectedText ? mapping.toTextOffset(from) : undefined,
          selectionTo: selectedText ? mapping.toTextOffset(to) : undefined,
        });
        if (!summary) return;
        const coords = editor.view.coordsAtPos(from);
        setContextualPopover({
          x: coords.left,
          y: coords.bottom,
          anchorRect: computeWordAnchorRect(
            editor.view,
            mapping,
            summary.from,
            summary.to,
            coords.left,
            coords.bottom
          ),
          summary,
          mode: summary.issues.length > 0 ? 'issues' : 'tools',
        });
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [editor, settings.writingToolsShortcut]);

    useEffect(() => {
      return () => {
        readerCtrlRef.current?.stop();
        if (hoverRafRef.current) window.cancelAnimationFrame(hoverRafRef.current);
        if (hoverClearTimerRef.current) window.clearTimeout(hoverClearTimerRef.current);
      };
    }, []);

    const jumpToOffset = useCallback(
      (fromOffset: number, toOffset?: number) => {
        if (!editor) return;
        const { toPmPos, toPmRange } = buildPmTextMapping(editor.state.doc, {
          includeTocText: Boolean(settingsRef.current.analyzeTextInsideToc),
        });
        if (toOffset !== undefined && toOffset > fromOffset) {
          const range = toPmRange(fromOffset, toOffset);
          if (range) {
            editor.chain().focus().setTextSelection(range).scrollIntoView().run();
            return;
          }
        }
        const from = Math.max(1, Math.min(editor.state.doc.content.size, toPmPos(fromOffset)));
        editor.chain().focus().setTextSelection({ from, to: from }).scrollIntoView().run();
      },
      [editor]
    );

    const scrollToWritingTop = useCallback(
      (pmPos: number, safeCursorPos: number) => {
        const container = scrollContainerRef.current;
        if (!container || !editor || editor.isDestroyed) return;
        let targetTop: number | null = null;
        try {
          const domNode = editor.view.nodeDOM(pmPos);
          if (domNode instanceof HTMLElement) {
            targetTop = domNode.getBoundingClientRect().top;
          }
        } catch {
          // ignore
        }
        if (targetTop === null) {
          try {
            targetTop = editor.view.coordsAtPos(safeCursorPos).top;
          } catch {
            // ignore
          }
        }
        if (targetTop === null) return;
        const containerRect = container.getBoundingClientRect();
        const topOffsetPx = 16;
        const nextScrollTop = Math.max(
          0,
          container.scrollTop + (targetTop - containerRect.top) - topOffsetPx
        );
        container.scrollTo({ top: nextScrollTop, behavior: 'auto' });
      },
      [editor]
    );

    const jumpToPmPos = useCallback(
      (pmPos: number) => {
        if (!editor || editor.isDestroyed) return;
        const safe = Math.max(1, Math.min(editor.state.doc.content.size, pmPos + 1));
        suppressScrollSectionSyncUntilRef.current = performance.now() + 180;
        const tr = editor.state.tr.setSelection(TextSelection.create(editor.state.doc, safe));
        editor.view.dispatch(tr);
        try {
          editor.view.dom.focus({ preventScroll: true });
        } catch {
          // ignore if preventScroll is unsupported
        }
        emitFocusedSectionStats(editor, safe);
        scrollToWritingTop(pmPos, safe);
        window.requestAnimationFrame(() => {
          if (!editor.isDestroyed) {
            scrollToWritingTop(pmPos, safe);
            emitFocusedSectionStats(editor, safe);
            handleCanvasScrollRef.current?.();
          }
        });
      },
      [editor, emitFocusedSectionStats, scrollToWritingTop]
    );

    const jumpToPage = useCallback((pageNumber: number) => {
      const sheetEl = scrollContainerRef.current?.querySelector(`[data-nf-sheet-page="${pageNumber}"]`);
      sheetEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, []);

    const replaceRangeByTextOffset = useCallback(
      (fromOffset: number, toOffset: number, replacement: string, expectedText?: string) => {
        if (!editor) return;
        const includeTocText = Boolean(settingsRef.current.analyzeTextInsideToc);
        const mapping = buildPmTextMapping(editor.state.doc, { includeTocText });
        let targetFrom = fromOffset;
        let targetTo = toOffset;

        if (expectedText && mapping.text.slice(targetFrom, targetTo) !== expectedText) {
          const findClosest = (haystack: string, needle: string): number => {
            if (!needle) return -1;
            const searchStart = Math.max(0, fromOffset - 2500);
            const searchEnd = Math.min(haystack.length, toOffset + 2500);
            let bestIdx = -1;
            let bestDist = Infinity;
            let idx = haystack.indexOf(needle, searchStart);
            while (idx !== -1 && idx <= searchEnd) {
              const d = Math.abs(idx - fromOffset);
              if (d < bestDist) {
                bestDist = d;
                bestIdx = idx;
              }
              idx = haystack.indexOf(needle, idx + 1);
            }
            return bestIdx;
          };
          let matchedIdx = findClosest(mapping.text, expectedText);
          if (matchedIdx === -1) {
            matchedIdx = findClosest(mapping.text.toLowerCase(), expectedText.toLowerCase());
          }
          if (matchedIdx === -1) {
            return;
          }
          targetFrom = matchedIdx;
          targetTo = matchedIdx + expectedText.length;
        }

        const range = targetTo > targetFrom ? mapping.toPmRange(targetFrom, targetTo) : null;
        const from = range ? range.from : Math.max(1, Math.min(editor.state.doc.content.size, mapping.toPmPos(targetFrom)));
        const to = range ? range.to : from;

        editor.commands.focus();
        const { state } = editor;
        let preservedMarks = state.doc.resolve(from).marks();
        if (preservedMarks.length === 0 && to > from) {
          state.doc.nodesBetween(from, to, (node) => {
            if (node.isText && node.marks.length > 0 && preservedMarks.length === 0) {
              preservedMarks = node.marks;
              return false;
            }
            return true;
          });
        }
        const tr = state.tr;
        if (replacement) {
          tr.replaceWith(from, to, state.schema.text(replacement, preservedMarks));
        } else {
          tr.delete(from, to);
        }
        editor.view.dispatch(tr.scrollIntoView());
      },
      [editor]
    );

    const handleRemoveWord = useCallback(
      (fromOffset: number, toOffset: number) => {
        if (!editor) return;
        const mapping = buildPmTextMapping(editor.state.doc, {
          includeTocText: Boolean(settingsRef.current.analyzeTextInsideToc),
        });
        const text = mapping.text;
        let delFrom = fromOffset;
        let delTo = toOffset;
        if (text[delTo] === ' ') {
          delTo++;
        } else if (delFrom > 0 && text[delFrom - 1] === ' ') {
          delFrom--;
        }
        const expectedSlice = text.slice(delFrom, delTo);
        replaceRangeByTextOffset(delFrom, delTo, '', expectedSlice || undefined);
      },
      [editor, replaceRangeByTextOffset]
    );

    const startSpeechFromCursor = useCallback(
      (overrideOffset?: number, explicitScope?: SpeechScope) => {
        if (!editor || !readerCtrlRef.current) return;
        const mapping = buildPmTextMapping(editor.state.doc, {
          includeTocText: Boolean(settingsRef.current.analyzeTextInsideToc),
        });
        const { from, to } = editor.state.selection;
        const selFromOffset = mapping.toTextOffset(from);
        const selToOffset = mapping.toTextOffset(to);
        const hasSelection = to > from && overrideOffset === undefined;
        const scope: SpeechScope = explicitScope ?? (hasSelection ? 'selection' : settings.speechScope ?? 'chapter');
        const cursorOffset = overrideOffset !== undefined ? overrideOffset : selFromOffset;

        let fullText = mapping.text;
        if (scope === 'volume') {
          const volChaps = chapters
            .filter((c) => c.volumeId === chapter.volumeId)
            .sort((a, b) => a.sortOrder - b.sortOrder);
          const idx = volChaps.findIndex((c) => c.id === chapter.id);
          if (idx >= 0) {
            const tailText = volChaps
              .slice(idx + 1)
              .map((c) => c.contentText)
              .filter(Boolean)
              .join('\n\n');
            if (tailText) fullText = `${mapping.text}\n\n${tailText}`;
          }
        } else if (scope === 'book') {
          const allChaps = [...chapters].sort((a, b) => a.sortOrder - b.sortOrder);
          const idx = allChaps.findIndex((c) => c.id === chapter.id);
          if (idx >= 0) {
            const tailText = allChaps
              .slice(idx + 1)
              .map((c) => c.contentText)
              .filter(Boolean)
              .join('\n\n');
            if (tailText) fullText = `${mapping.text}\n\n${tailText}`;
          }
        }

        const { units, startUnitIndex } = buildSpeechUnits({
          text: fullText,
          scope,
          cursorOffset,
          selectionRange: hasSelection ? { from: selFromOffset, to: selToOffset } : null,
        });

        setShowReaderBar(true);
        readerCtrlRef.current.start({
          units,
          startUnitIndex,
          rate: settings.speechRate || 1.0,
          volume: settings.speechVolume ?? 1.0,
          voiceURI: settings.speechVoiceURI || '',
          lang: settings.language,
        });
      },
      [editor, chapters, chapter.id, chapter.volumeId, settings]
    );

    useImperativeHandle(ref, () => ({
      jumpToOffset,
      jumpToPmPos,
      jumpToPage,
      replaceRangeByTextOffset,
      getSelectedText: () => {
        if (!editor) {
          return { text: '', fromOffset: 0, toOffset: 0, contextBefore: '', contextAfter: '' };
        }
        const { from, to } = editor.state.selection;
        const mapping = buildPmTextMapping(editor.state.doc, {
          includeTocText: Boolean(settingsRef.current.analyzeTextInsideToc),
        });
        const text = editor.state.doc.textBetween(from, to, '\n');
        const before = editor.state.doc.textBetween(Math.max(1, from - 300), from, '\n');
        const after = editor.state.doc.textBetween(to, Math.min(editor.state.doc.content.size, to + 300), '\n');
        const offsetBefore = mapping.toTextOffset(from);
        return {
          text,
          fromOffset: offsetBefore,
          toOffset: offsetBefore + text.length,
          contextBefore: before,
          contextAfter: after,
        };
      },
      replaceCurrentSelection: (replacement: string) => {
        if (!editor) return;
        editor.commands.focus();
        const { state } = editor;
        const { from, to } = state.selection;
        let preservedMarks = state.doc.resolve(from).marks();
        if (preservedMarks.length === 0 && to > from) {
          state.doc.nodesBetween(from, to, (node) => {
            if (node.isText && node.marks.length > 0 && preservedMarks.length === 0) {
              preservedMarks = node.marks;
              return false;
            }
            return true;
          });
        }
        const tr = state.tr;
        if (replacement) {
          tr.replaceWith(from, to, state.schema.text(replacement, preservedMarks));
        } else {
          tr.delete(from, to);
        }
        editor.view.dispatch(tr.scrollIntoView());
      },
      splitAtCursor: () => {
        if (!editor) return null;
        const html = editor.getHTML();
        const cursorTextLen = buildPmTextMapping(editor.state.doc, {
          includeTocText: Boolean(settingsRef.current.analyzeTextInsideToc),
        }).toTextOffset(editor.state.selection.from);
        const blocks = html.match(/<(?:p|h1|h2|h3|blockquote|ul|ol)[^>]*>[\s\S]*?<\/(?:p|h1|h2|h3|blockquote|ul|ol)>/gi) ?? [html];
        let acc = 0;
        let splitIdx = Math.max(1, Math.floor(blocks.length / 2));
        for (let i = 0; i < blocks.length; i++) {
          const stripped = blocks[i].replace(/<[^>]+>/g, '');
          acc += stripped.length + 1;
          if (acc >= cursorTextLen) {
            splitIdx = Math.max(1, i + 1);
            break;
          }
        }
        return {
          firstHtml: blocks.slice(0, splitIdx).join('') || '<p></p>',
          secondHtml: blocks.slice(splitIdx).join('') || '<p></p>',
        };
      },
      getPlainText: () => {
        if (!editor) return '';
        return buildPmTextMapping(editor.state.doc, {
          includeTocText: Boolean(settingsRef.current.analyzeTextInsideToc),
        }).text;
      },
      getHtml: () => editor?.getHTML() ?? '',
      getEditor: () => editor,
      openTocModal: () => setShowTocModal(true),
      openFontPicker: () => setShowFontPicker(true),
      openImageInsert: () => setShowImageInsert(true),
      startNarrativeReader: () => {
        setShowReaderBar(true);
        startSpeechFromCursor();
      },
      applyParagraphAndPageLayout: (nextSettings: NovelForgeSettings) => {
        if (!editor) return;
        const tr = editor.state.tr;
        const fontSizePx = nextSettings.fontSizePx || 17;
        const lineHeightVal =
          nextSettings.lineRule === 'exact'
            ? `${Math.round(fontSizePx * nextSettings.lineHeight * 10) / 10}px`
            : String(nextSettings.lineHeight);
        const textIndentVal = `${nextSettings.firstLineIndentEm ?? 0}em`;
        const marginTopVal = `${nextSettings.paragraphSpacingBeforePt ?? 0}pt`;
        const marginBottomVal = `${nextSettings.paragraphSpacingAfterEm ?? 0}em`;
        const marginLeftVal = `${nextSettings.paragraphIndentLeftCm ?? 0}cm`;
        const marginRightVal = `${nextSettings.paragraphIndentRightCm ?? 0}cm`;
        const textAlignVal = nextSettings.paragraphAlign || 'left';

        editor.state.doc.descendants((node, pos) => {
          if (node.type.name === 'tocBlock' || node.type.name === 'tocEntry') {
            return false;
          }
          if (node.type.name === 'paragraph' || node.type.name === 'heading') {
            tr.setNodeMarkup(pos, undefined, {
              ...node.attrs,
              lineHeight: lineHeightVal,
              lineRule: nextSettings.lineRule || 'auto',
              textIndent: node.type.name === 'paragraph' ? textIndentVal : node.attrs.textIndent,
              marginTop: marginTopVal,
              marginBottom: marginBottomVal,
              marginLeft: marginLeftVal,
              marginRight: marginRightVal,
              textAlign: node.type.name === 'paragraph' ? textAlignVal : node.attrs.textAlign,
            });
          }
          return true;
        });

        if (tr.docChanged) {
          editor.view.dispatch(tr);
        }
      },
    }));

    const handleToggleSpeak = () => {
      if (showReaderBar && (speechSnap.status === 'playing' || speechSnap.status === 'paused')) {
        readerCtrlRef.current?.stop();
        setShowReaderBar(false);
        return;
      }
      setShowReaderBar(true);
      startSpeechFromCursor();
    };

    const handleNavigateIssue = (direction: 'prev' | 'next', currentFrom: number) => {
      const currentAnalysis = analysisRef.current;
      const anchors = collectAllIssueAnchors(currentAnalysis);
      if (!editor || anchors.length === 0) return;
      let target = anchors[0];
      if (direction === 'next') {
        target = anchors.find((a) => a.from > currentFrom) ?? anchors[0];
      } else {
        const prevs = anchors.filter((a) => a.from < currentFrom);
        target = prevs[prevs.length - 1] ?? anchors[anchors.length - 1];
      }
      jumpToOffset(target.from, target.to);
      const mapping = buildPmTextMapping(editor.state.doc, {
        includeTocText: Boolean(settingsRef.current.analyzeTextInsideToc),
      });
      const nextSummary = analyzeWordAtOffset({
        text: mapping.text,
        offset: target.from,
        analysis: currentAnalysis,
        namedEntities: namedEntitiesRef.current,
      });
      if (nextSummary) {
        const pmPos = Math.max(1, Math.min(editor.state.doc.content.size, mapping.toPmPos(target.from)));
        const coords = editor.view.coordsAtPos(pmPos);
        setContextualPopover({
          x: coords.left,
          y: coords.bottom,
          anchorRect: computeWordAnchorRect(
            editor.view,
            mapping,
            target.from,
            target.to,
            coords.left,
            coords.bottom
          ),
          summary: nextSummary,
          mode: 'issues',
        });
      }
    };

    const handleInsertFootnote = (kind: 'footnote' | 'endnote') => {
      if (!editor) return;
      setFootnoteModal({ kind, text: '' });
    };

    const commitFootnoteModal = (e: React.FormEvent) => {
      e.preventDefault();
      if (!editor || !footnoteModal || !footnoteModal.text.trim()) {
        setFootnoteModal(null);
        return;
      }
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'footnoteMarker',
          attrs: { kind: footnoteModal.kind, noteText: footnoteModal.text.trim(), num: footnoteCount },
        })
        .run();
      setFootnoteCount((n) => n + 1);
      setFootnoteModal(null);
    };

    const liveTocEntries = useMemo(
      () => extractTocFromPaginatedLayout(layoutSnapshot.headingLocations, layoutSnapshot.slots, chapter.id, 6),
      [layoutSnapshot, chapter.id]
    );

    getLiveHeadingsSignatureRef.current = (maxLevel: TocLevel) =>
      computeHeadingsSignature(liveTocEntries, maxLevel);

    const hasExistingToc = useMemo(() => {
      if (editor && !editor.isDestroyed) {
        let found = false;
        editor.state.doc.descendants((n) => {
          if (n.type.name === 'tocBlock' || n.type.name === 'tocEntry') {
            found = true;
            return false;
          }
          return true;
        });
        if (found) return true;
      }
      return Boolean(chapter.documentModel?.hasImportedToc) || hasTocInHtml(chapter.contentHtml || '');
    }, [editor, chapter.contentHtml, chapter.documentModel?.hasImportedToc]);

    const toTocNodeAttrs = (block: TocBlockData) => ({
      tocId: block.id,
      title: block.title,
      showTitle: block.showTitle,
      titleStyle: block.titleStyle ?? null,
      entries: block.entries,
      style: block.style,
      source: block.source,
      isStaticImported: Boolean(block.isStaticImported),
      outdated: Boolean(block.outdated),
      autoUpdate: Boolean(block.autoUpdate),
      lastUpdatedAt: block.lastUpdatedAt ?? new Date().toISOString(),
      sourceSignature: block.sourceSignature ?? null,
    });

    const findTocBlockInDoc = useCallback(
      (preferredPos?: number): { pos: number; node: any; block: TocBlockData } | null => {
        if (!editor || editor.isDestroyed) return null;
        if (typeof preferredPos === 'number' && preferredPos >= 0) {
          const direct = editor.state.doc.nodeAt(preferredPos);
          if (direct && direct.type.name === 'tocBlock') {
            return {
              pos: preferredPos,
              node: direct,
              block: {
                id: String(direct.attrs.tocId || 'toc-block-1'),
                title: String(direct.attrs.title ?? 'Sumário'),
                showTitle: direct.attrs.showTitle !== false,
                titleStyle: direct.attrs.titleStyle || undefined,
                entries: Array.isArray(direct.attrs.entries) ? direct.attrs.entries : [],
                style: { ...DEFAULT_TOC_STYLE, ...(direct.attrs.style || {}) },
                source: direct.attrs.source || 'novelforge',
                isStaticImported: Boolean(direct.attrs.isStaticImported),
                outdated: Boolean(direct.attrs.outdated),
                autoUpdate: Boolean(direct.attrs.autoUpdate),
                lastUpdatedAt: direct.attrs.lastUpdatedAt || undefined,
                sourceSignature: direct.attrs.sourceSignature || undefined,
              },
            };
          }
        }
        let match: { pos: number; node: any; block: TocBlockData } | null = null;
        editor.state.doc.descendants((node, pos) => {
          if (node.type.name === 'tocBlock' && !match) {
            match = {
              pos,
              node,
              block: {
                id: String(node.attrs.tocId || 'toc-block-1'),
                title: String(node.attrs.title ?? 'Sumário'),
                showTitle: node.attrs.showTitle !== false,
                titleStyle: node.attrs.titleStyle || undefined,
                entries: Array.isArray(node.attrs.entries) ? node.attrs.entries : [],
                style: { ...DEFAULT_TOC_STYLE, ...(node.attrs.style || {}) },
                source: node.attrs.source || 'novelforge',
                isStaticImported: Boolean(node.attrs.isStaticImported),
                outdated: Boolean(node.attrs.outdated),
                autoUpdate: Boolean(node.attrs.autoUpdate),
                lastUpdatedAt: node.attrs.lastUpdatedAt || undefined,
                sourceSignature: node.attrs.sourceSignature || undefined,
              },
            };
            return false;
          }
          return true;
        });
        return match;
      },
      [editor]
    );

    const handleUpdateTocPagesOnly = useCallback(
      (explicitBlock?: TocBlockData, explicitPos?: number) => {
        if (!editor) return;
        const found = findTocBlockInDoc(explicitPos ?? editingTocTarget?.pos);
        if (found) {
          const sourceBlock = explicitBlock ?? found.block;
          const { block: nextBlock } = updateTocBlockPagesOnly(sourceBlock, liveTocEntries);
          const tr = editor.state.tr.setNodeMarkup(found.pos, undefined, toTocNodeAttrs(nextBlock));
          try {
            tr.setSelection(NodeSelection.create(tr.doc, found.pos));
          } catch {
            // ignore if selection fails
          }
          editor.view.dispatch(tr);
          return;
        }
        const currentHtml = editor.getHTML();
        const { html: updatedHtml, updatedCount } = updateTocPageNumbersOnlyInHtml(currentHtml, liveTocEntries);
        if (updatedCount > 0 && updatedHtml !== currentHtml) {
          editor.commands.setContent(updatedHtml, { emitUpdate: true });
        }
      },
      [editor, findTocBlockInDoc, editingTocTarget?.pos, liveTocEntries]
    );

    const handleUpdateEntireToc = useCallback(
      (style?: Partial<TocStyleConfig>, explicitBlock?: TocBlockData, explicitPos?: number) => {
        if (!editor) return;
        const found = findTocBlockInDoc(explicitPos ?? editingTocTarget?.pos);
        if (found) {
          const sourceBlock = explicitBlock ?? found.block;
          const nextBlock = updateTocBlockStructure(sourceBlock, liveTocEntries, style);
          const tr = editor.state.tr.setNodeMarkup(found.pos, undefined, toTocNodeAttrs(nextBlock));
          try {
            tr.setSelection(NodeSelection.create(tr.doc, found.pos));
          } catch {
            // ignore if selection fails
          }
          editor.view.dispatch(tr);
          return;
        }
        const currentHtml = editor.getHTML();
        const { html: updatedHtml } = updateEntireTocInHtml(currentHtml, liveTocEntries, style);
        editor.commands.setContent(updatedHtml, { emitUpdate: true });
      },
      [editor, findTocBlockInDoc, editingTocTarget?.pos, liveTocEntries]
    );

    const handleConvertStaticToc = useCallback(
      (block: TocBlockData, pos: number) => {
        if (!editor) return;
        const nextBlock = updateTocBlockStructure(
          { ...block, isStaticImported: false },
          liveTocEntries
        );
        const found = findTocBlockInDoc(pos);
        if (found) {
          const tr = editor.state.tr.setNodeMarkup(found.pos, undefined, toTocNodeAttrs(nextBlock));
          try {
            tr.setSelection(NodeSelection.create(tr.doc, found.pos));
          } catch {
            // ignore
          }
          editor.view.dispatch(tr);
        }
      },
      [editor, findTocBlockInDoc, liveTocEntries]
    );

    const handleToggleAutoUpdate = useCallback(
      (block: TocBlockData, pos: number, enabled: boolean) => {
        if (!editor) return;
        const found = findTocBlockInDoc(pos);
        if (!found) return;
        const nextBlock: TocBlockData = {
          ...block,
          autoUpdate: enabled,
          style: { ...block.style, autoUpdate: enabled },
        };
        const tr = editor.state.tr.setNodeMarkup(found.pos, undefined, toTocNodeAttrs(nextBlock));
        try {
          tr.setSelection(NodeSelection.create(tr.doc, found.pos));
        } catch {
          // ignore
        }
        editor.view.dispatch(tr);
      },
      [editor, findTocBlockInDoc]
    );

    const handleMoveTocBlock = useCallback(
      (pos: number, direction: 'up' | 'down') => {
        if (!editor || pos < 0) return;
        const doc = editor.state.doc;
        const siblings: Array<{ pos: number; node: any }> = [];
        doc.forEach((child, offset) => {
          siblings.push({ pos: offset, node: child });
        });
        const idx = siblings.findIndex((s) => s.pos === pos && s.node.type.name === 'tocBlock');
        if (idx < 0) return;
        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= siblings.length) return;

        const tocItem = siblings[idx];
        const tr = editor.state.tr;
        if (direction === 'up') {
          const prevItem = siblings[targetIdx];
          tr.delete(tocItem.pos, tocItem.pos + tocItem.node.nodeSize);
          tr.insert(prevItem.pos, tocItem.node);
        } else {
          const nextItem = siblings[targetIdx];
          const insertPos = nextItem.pos + nextItem.node.nodeSize - tocItem.node.nodeSize;
          tr.delete(tocItem.pos, tocItem.pos + tocItem.node.nodeSize);
          tr.insert(insertPos, tocItem.node);
        }
        editor.view.dispatch(tr);
      },
      [editor]
    );

    const handleRemoveToc = useCallback(
      (explicitPos?: number) => {
        if (!editor) return;
        const doc = editor.state.doc;
        const topLevel: Array<{ pos: number; node: any }> = [];
        doc.forEach((node, offset) => {
          topLevel.push({ pos: offset, node });
        });

        const deleteIndices = new Set<number>();
        const targetPos = typeof explicitPos === 'number' && explicitPos >= 0 ? explicitPos : editingTocTarget?.pos;
        const hasExactTarget =
          typeof targetPos === 'number' &&
          topLevel.some((item) => item.node.type.name === 'tocBlock' && item.pos === targetPos);

        topLevel.forEach((item, idx) => {
          const isTocNode =
            item.node.type.name === 'tocBlock' ||
            item.node.type.name === 'tocEntry' ||
            Boolean(item.node.attrs?.tocLevel);
          if (!isTocNode) return;
          if (hasExactTarget && item.node.type.name === 'tocBlock' && item.pos !== targetPos) {
            return;
          }
          deleteIndices.add(idx);

          let back = idx - 1;
          let emptySkipped = 0;
          while (back >= 0) {
            const prevNode = topLevel[back].node;
            const prevType = prevNode.type.name;
            const prevText = (prevNode.textContent || '').trim();
            const isHeadingLike = prevType === 'paragraph' || prevType === 'heading';
            if (isHeadingLike && (prevNode.attrs?.isTocHeading === 'true' || isTocTitleHeading(prevText))) {
              deleteIndices.add(back);
              break;
            }
            if (isHeadingLike && !prevText && emptySkipped < 2) {
              emptySkipped++;
              back--;
              continue;
            }
            break;
          }

          if (back >= 0 && deleteIndices.has(back)) {
            for (let k = back + 1; k < idx; k++) deleteIndices.add(k);
          }

          if (idx + 1 < topLevel.length) {
            const nextNode = topLevel[idx + 1].node;
            if (nextNode.type.name === 'sectionBreak' && nextNode.attrs?.kind === 'page') {
              deleteIndices.add(idx + 1);
            }
          }
        });

        if (deleteIndices.size === 0) {
          topLevel.forEach((item, idx) => {
            if (
              item.node.type.name === 'tocBlock' ||
              item.node.type.name === 'tocEntry' ||
              Boolean(item.node.attrs?.tocLevel) ||
              item.node.attrs?.isTocHeading === 'true'
            ) {
              deleteIndices.add(idx);
            }
          });
        }

        if (deleteIndices.size > 0) {
          const sortedDesc = Array.from(deleteIndices).sort((a, b) => b - a);
          const minPos = Math.min(...sortedDesc.map((i) => topLevel[i].pos));
          const tr = editor.state.tr;
          for (const idx of sortedDesc) {
            const { pos, node } = topLevel[idx];
            tr.delete(pos, pos + node.nodeSize);
          }
          if (tr.doc.childCount === 0) {
            tr.insert(0, editor.state.schema.nodes.paragraph.create());
          }
          try {
            const safeCaret = Math.max(0, Math.min(tr.doc.content.size, minPos));
            tr.setSelection(TextSelection.near(tr.doc.resolve(safeCaret), -1));
          } catch {
            // ignore if selection cannot be resolved
          }
          editor.view.dispatch(tr);
          editor.view.focus();
          setEditingTocTarget(null);
          onTocRemovedRef.current?.();
          return;
        }

        const nestedRanges: Array<{ from: number; to: number }> = [];
        doc.descendants((node, pos) => {
          if (
            node.type.name === 'tocBlock' ||
            node.type.name === 'tocEntry' ||
            Boolean(node.attrs?.tocLevel) ||
            node.attrs?.isTocHeading === 'true'
          ) {
            nestedRanges.push({ from: pos, to: pos + node.nodeSize });
            return false;
          }
          return true;
        });

        if (nestedRanges.length > 0) {
          const minFrom = Math.min(...nestedRanges.map((r) => r.from));
          const tr = editor.state.tr;
          for (const r of nestedRanges.sort((a, b) => b.from - a.from)) {
            tr.delete(r.from, r.to);
          }
          if (tr.doc.childCount === 0) {
            tr.insert(0, editor.state.schema.nodes.paragraph.create());
          }
          try {
            const safeCaret = Math.max(0, Math.min(tr.doc.content.size, minFrom));
            tr.setSelection(TextSelection.near(tr.doc.resolve(safeCaret), -1));
          } catch {
            // ignore
          }
          editor.view.dispatch(tr);
          editor.view.focus();
          setEditingTocTarget(null);
          onTocRemovedRef.current?.();
          return;
        }

        const currentHtml = editor.getHTML();
        const cleaned = removeTocFromHtml(currentHtml);
        if (cleaned !== currentHtml) {
          editor.commands.setContent(cleaned, { emitUpdate: true });
        }
        setEditingTocTarget(null);
        onTocRemovedRef.current?.();
      },
      [editor, editingTocTarget?.pos]
    );

    // Optional auto-update for TOC blocks when autoUpdate is enabled and pagination settles
    useEffect(() => {
      if (!editor || editor.isDestroyed || liveTocEntries.length === 0) return;
      const found = findTocBlockInDoc();
      if (!found) return;
      const autoEnabled = Boolean(found.block.autoUpdate || settings.autoUpdateToc);
      if (!autoEnabled || found.block.isStaticImported) return;
      const liveSig = computeHeadingsSignature(liveTocEntries, found.block.style.maxLevel);
      if (!liveSig || liveSig === found.block.sourceSignature) return;

      const timer = window.setTimeout(() => {
        const latest = findTocBlockInDoc(found.pos);
        if (!latest || editor.isDestroyed) return;
        const nextBlock =
          latest.block.source !== 'novelforge'
            ? updateTocBlockPagesOnly(latest.block, liveTocEntries).block
            : updateTocBlockStructure(latest.block, liveTocEntries);
        const tr = editor.state.tr
          .setNodeMarkup(latest.pos, undefined, toTocNodeAttrs(nextBlock))
          .setMeta('addToHistory', false);
        editor.view.dispatch(tr);
      }, 650);

      return () => window.clearTimeout(timer);
    }, [editor, liveTocEntries, findTocBlockInDoc, settings.autoUpdateToc]);

    handleQuickUpdateTocRef.current = (block, pos) => handleUpdateTocPagesOnly(block, pos);
    handleQuickUpdateEntireTocRef.current = (block, pos) => handleUpdateEntireToc(undefined, block, pos);
    handleConvertStaticTocRef.current = handleConvertStaticToc;
    handleToggleAutoUpdateRef.current = handleToggleAutoUpdate;
    handleMoveTocBlockRef.current = handleMoveTocBlock;
    handleRemoveTocRef.current = handleRemoveToc;
    handleOpenTocForBlockRef.current = (block, pos) => {
      setEditingTocTarget({ block, pos });
      setShowTocModal(true);
    };

    handleJumpTocEntryRef.current = ({ anchor, sourceHeadingId, title, page, pmPos, focusForEdit }) => {
      if (editor) {
        if (typeof pmPos === 'number' && pmPos >= 0 && pmPos < editor.state.doc.content.size) {
          jumpToPmPos(pmPos);
          if (focusForEdit) editor.commands.focus();
          return;
        }
        const targetAnchor = anchor || sourceHeadingId;
        if (targetAnchor) {
          const locByAnchor = layoutSnapshot.headingLocations.find(
            (h) => h.anchorId === targetAnchor || h.headingId === targetAnchor
          );
          if (locByAnchor) {
            jumpToPmPos(locByAnchor.pmPos);
            if (focusForEdit) editor.commands.focus();
            return;
          }
          const targetDom = editor.view.dom.querySelector(
            `[id="${CSS.escape(targetAnchor)}"], [data-bookmark-id="${CSS.escape(targetAnchor)}"]`
          );
          if (targetDom) {
            const container = scrollContainerRef.current;
            if (container) {
              const nextTop = Math.max(0, container.scrollTop + (targetDom.getBoundingClientRect().top - container.getBoundingClientRect().top) - 16);
              container.scrollTo({ top: nextTop, behavior: 'auto' });
            } else {
              targetDom.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
            return;
          }
        }
        if (title) {
          const normTitle = title.trim().toLowerCase();
          const matchedLoc = layoutSnapshot.headingLocations.find(
            (h) => h.text.trim().toLowerCase() === normTitle
          );
          if (matchedLoc) {
            jumpToPmPos(matchedLoc.pmPos);
            if (focusForEdit) editor.commands.focus();
            return;
          }
          const headings = Array.from(editor.view.dom.querySelectorAll('h1, h2, h3, h4, h5, h6, [data-outline-level]'));
          const matchedHeading = headings.find(
            (h) => (h.textContent || '').trim().toLowerCase() === normTitle
          );
          if (matchedHeading) {
            const container = scrollContainerRef.current;
            if (container) {
              const nextTop = Math.max(0, container.scrollTop + (matchedHeading.getBoundingClientRect().top - container.getBoundingClientRect().top) - 16);
              container.scrollTo({ top: nextTop, behavior: 'auto' });
            } else {
              matchedHeading.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
            return;
          }
        }
      }
      if (page && /^\d+$/.test(page)) {
        jumpToPage(Math.max(1, Number(page)));
      }
    };

    const handleInsertNewToc = useCallback(
      (style: TocStyleConfig) => {
        if (!editor) return;
        const block = createTocBlockData(liveTocEntries, style, 'novelforge');
        editor
          .chain()
          .focus()
          .insertContent([
            { type: 'tocBlock', attrs: toTocNodeAttrs(block) },
            { type: 'sectionBreak', attrs: { kind: 'page' } },
          ])
          .run();
      },
      [editor, liveTocEntries]
    );

    const handleSelectFontFromLibrary = useCallback(
      (fontFamily: string) => {
        if (!editor) return;
        editor.chain().focus().setFontFamily(fontFamily).run();
        const nextRecents = [
          fontFamily,
          ...(settings.recentFonts || []).filter((f) => f.toLowerCase() !== fontFamily.toLowerCase()),
        ].slice(0, 10);
        onUpdateSettings({ recentFonts: nextRecents }).catch(() => {});
      },
      [editor, settings.recentFonts, onUpdateSettings]
    );

    const handleToggleFavoriteFont = useCallback(
      (fontFamily: string) => {
        const prev = settings.favoriteFonts || [];
        const exists = prev.some((f) => f.toLowerCase() === fontFamily.toLowerCase());
        const next = exists
          ? prev.filter((f) => f.toLowerCase() !== fontFamily.toLowerCase())
          : [...prev, fontFamily];
        onUpdateSettings({ favoriteFonts: next }).catch(() => {});
      },
      [settings.favoriteFonts, onUpdateSettings]
    );

    const handleUploadFontAsset = useCallback(
      async (asset: UploadedFontAsset) => {
        const prev = settings.uploadedFonts || [];
        const next = [
          asset,
          ...prev.filter((u) => u.family.toLowerCase() !== asset.family.toLowerCase()),
        ];
        await onUpdateSettings({ uploadedFonts: next });
      },
      [settings.uploadedFonts, onUpdateSettings]
    );

    const sortedChapters = useMemo(() => [...chapters].sort((a, b) => a.sortOrder - b.sortOrder), [chapters]);
    const activeChapterIndex = sortedChapters.findIndex((c) => c.id === chapter.id);
    const hasNextChapter = activeChapterIndex >= 0 && activeChapterIndex < sortedChapters.length - 1;

    const firstSlot = layoutSnapshot.slots[0];
    const maxSheetWidthPx = useMemo(
      () => Math.max(...layoutSnapshot.slots.map((s) => s.widthPx), firstSectionDims.widthPx),
      [layoutSnapshot.slots, firstSectionDims.widthPx]
    );
    const totalStackHeightPx = useMemo(
      () =>
        layoutSnapshot.slots.reduce((sum, s, i) => sum + s.heightPx + (i < layoutSnapshot.slots.length - 1 ? PAGE_SHEET_GAP_PX : 0), 0),
      [layoutSnapshot.slots]
    );

    const docDefaults = chapter.documentModel?.docDefaults;
    const dynamicStyleVars = {
      fontFamily: formatCssFontFamily(
        isImportedOriginal ? docDefaults?.fontFamily || 'Calibri, Arial, sans-serif' : settings.editorFont
      ),
      fontSize: isImportedOriginal
        ? `${docDefaults?.fontSizePt ?? 11}pt`
        : `${settings.fontSizePx}px`,
      letterSpacing: isImportedOriginal
        ? `${docDefaults?.letterSpacingPt ?? 0}pt`
        : `${settings.letterSpacingPx}px`,
      '--nf-line-height': isImportedOriginal
        ? String(docDefaults?.lineHeight ?? 1.15)
        : settings.lineRule === 'exact'
          ? `${Math.round((settings.fontSizePx || 17) * settings.lineHeight * 10) / 10}px`
          : String(settings.lineHeight),
      '--nf-first-indent': isImportedOriginal
        ? `${docDefaults?.firstLineIndentMm ?? 0}mm`
        : `${settings.firstLineIndentEm}em`,
      '--nf-para-before': isImportedOriginal
        ? `${docDefaults?.spaceBeforePt ?? 0}pt`
        : `${settings.paragraphSpacingBeforePt ?? 0}pt`,
      '--nf-para-after': isImportedOriginal
        ? `${docDefaults?.spaceAfterPt ?? 0}pt`
        : `${settings.paragraphSpacingAfterEm}em`,
      '--nf-para-left': isImportedOriginal
        ? '0cm'
        : `${settings.paragraphIndentLeftCm ?? 0}cm`,
      '--nf-para-right': isImportedOriginal
        ? '0cm'
        : `${settings.paragraphIndentRightCm ?? 0}cm`,
      '--nf-para-align': isImportedOriginal
        ? 'left'
        : (settings.paragraphAlign || 'left'),
      '--nf-page-h': `${firstSectionDims.heightPx}px`,
      '--nf-sheet-w': `${firstSlot.widthPx}px`,
      '--nf-sheet-h': `${firstSlot.heightPx}px`,
      '--nf-pad-top': `${firstSlot.paddingTopPx}px`,
      '--nf-pad-bottom': `${firstSlot.paddingBottomPx}px`,
      '--nf-pad-left': `${firstSlot.paddingLeftPx}px`,
      '--nf-pad-right': `${firstSlot.paddingRightPx}px`,
      '--nf-hl-rep-moderate': settings.highlightColors.repModerate,
      '--nf-hl-rep-high': settings.highlightColors.repHigh,
      '--nf-hl-rep-excessive': settings.highlightColors.repExcessive,
      '--nf-hl-adverb': settings.highlightColors.adverb,
      '--nf-hl-vice': settings.highlightColors.vice,
    } as React.CSSProperties;

    const sheetOffsets = useMemo(() => {
      const tops: number[] = [];
      let acc = 0;
      for (const s of layoutSnapshot.slots) {
        tops.push(acc);
        acc += s.heightPx + PAGE_SHEET_GAP_PX;
      }
      return tops;
    }, [layoutSnapshot.slots]);

    const handleCanvasScroll = useCallback(() => {
      const el = scrollContainerRef.current;
      if (!el || sheetOffsets.length === 0) return;
      const viewMidUnscaled = (el.scrollTop + el.clientHeight * 0.35 - 28) / Math.max(0.4, scale);
      let nextPage = 1;
      for (let i = 0; i < sheetOffsets.length; i++) {
        if (viewMidUnscaled >= sheetOffsets[i] - PAGE_SHEET_GAP_PX / 2) {
          nextPage = i + 1;
        } else {
          break;
        }
      }
      if (nextPage !== visiblePage) {
        setVisiblePage(nextPage);
        onPaginationChangeRef.current?.({
          ...layoutSnapshot,
          currentPage: nextPage,
        });
      }

      if (editor && !editor.isDestroyed && performance.now() >= suppressScrollSectionSyncUntilRef.current) {
        const containerTop = el.getBoundingClientRect().top;
        const activationLinePx = containerTop + Math.min(200, Math.max(110, el.clientHeight * 0.28));
        const structuralHeadings = layoutSnapshot.headingLocations.filter(
          (h) => h.level >= 1 && h.level <= 3 && !isTocTitleHeading(h.text)
        );
        if (structuralHeadings.length > 0) {
          const measuredHeadings: Array<{ pmPos: number; level: number; topPx: number }> = [];
          for (const h of structuralHeadings) {
            try {
              const domNode = editor.view.nodeDOM(h.pmPos);
              let topPx: number | null =
                domNode instanceof HTMLElement ? domNode.getBoundingClientRect().top : null;
              if (topPx === null) {
                topPx = editor.view.coordsAtPos(Math.min(editor.state.doc.content.size, h.pmPos + 1)).top;
              }
              measuredHeadings.push({
                pmPos: h.pmPos,
                level: h.level,
                topPx,
              });
            } catch {
              // ignore transient detached node
            }
          }
          if (measuredHeadings.length > 0) {
            const scrollCursorPos = resolveScrollFocusedCursorPos(measuredHeadings, activationLinePx);
            emitFocusedSectionStats(editor, scrollCursorPos);
          }
        }
      }
    }, [sheetOffsets, scale, visiblePage, layoutSnapshot, editor, emitFocusedSectionStats]);

    handleCanvasScrollRef.current = handleCanvasScroll;

    const [mobileContainerWidth, setMobileContainerWidth] = useState<number>(() =>
      typeof window !== 'undefined' ? window.innerWidth : 390
    );

    useEffect(() => {
      if (!isMobileLayout) return;
      const updateWidth = () => {
        const w = scrollContainerRef.current?.clientWidth || window.innerWidth;
        if (w > 0) setMobileContainerWidth(w);
      };
      updateWidth();
      window.addEventListener('resize', updateWidth);
      const onVvResize = () => {
        updateWidth();
        // Keep active caret visible above Android virtual keyboard without remounting editor
        if (editor && !editor.isDestroyed && editor.isFocused) {
          window.requestAnimationFrame(() => {
            try {
              editor.view.dispatch(editor.state.tr.scrollIntoView().setMeta('addToHistory', false));
            } catch {
              // ignore transient selection states
            }
          });
        }
      };
      window.visualViewport?.addEventListener('resize', onVvResize);
      return () => {
        window.removeEventListener('resize', updateWidth);
        window.visualViewport?.removeEventListener('resize', onVvResize);
      };
    }, [isMobileLayout, editor]);

    const useContinuousMobileCanvas = isMobileLayout && mobileViewMode === 'continuous';
    const effectiveScale =
      isMobileLayout && !useContinuousMobileCanvas && maxSheetWidthPx > 0
        ? Math.max(0.35, Math.min(1.6, ((mobileContainerWidth - 20) / maxSheetWidthPx) * (zoomPercent / 100)))
        : scale;

    return (
      <div className="relative flex h-full flex-col overflow-hidden">
        {mode !== 'reading' && mode !== 'focus' && (
          isMobileLayout ? (
            <MobileEditorToolbar
              editor={editor}
              settings={settings}
              mobileViewMode={mobileViewMode}
              onChangeMobileViewMode={(m) => onChangeMobileViewMode?.(m)}
              zoomPercent={zoomPercent}
              onChangeZoom={(z) => onChangeZoom?.(z)}
              isSpeaking={speechSnap.status === 'playing'}
              onToggleSpeak={handleToggleSpeak}
              onOpenFindReplace={() => onOpenFindReplace()}
              onOpenFontPicker={() => setShowFontPicker(true)}
              onOpenInsertImage={() => setShowImageInsert(true)}
              onOpenTocModal={() => setShowTocModal(true)}
              onInsertFootnote={handleInsertFootnote}
              onUpdateSettings={onUpdateSettings}
            />
          ) : (
            <FormattingToolbar
              editor={editor}
              settings={settings}
              docDefaults={isImportedOriginal ? docDefaults : undefined}
              styles={styles}
              hasExistingToc={hasExistingToc}
              isSpeaking={speechSnap.status === 'playing'}
              onToggleSpeak={handleToggleSpeak}
              onOpenFindReplace={() => onOpenFindReplace()}
              onOpenFontPicker={() => setShowFontPicker(true)}
              onOpenInsertImage={() => setShowImageInsert(true)}
              onOpenTocModal={() => setShowTocModal(true)}
              onInsertFootnote={handleInsertFootnote}
              onApplyStyleGlobally={onApplyStyleGlobally}
            />
          )
        )}

        {showReaderBar && (
          <NarrativeReaderBar
            snapshot={speechSnap}
            scope={settings.speechScope ?? 'chapter'}
            hasNextChapter={hasNextChapter}
            onChangeScope={(sc) => {
              onUpdateSettings({ speechScope: sc }).catch(() => {});
              if (speechSnap.status === 'playing' || speechSnap.status === 'paused') {
                startSpeechFromCursor(undefined, sc);
              }
            }}
            onPlayFromCursor={() => startSpeechFromCursor()}
            onPause={() => readerCtrlRef.current?.pause()}
            onResume={() => readerCtrlRef.current?.resume()}
            onStop={() => readerCtrlRef.current?.stop()}
            onRestart={() => readerCtrlRef.current?.restart()}
            onPrevSentence={() => readerCtrlRef.current?.prevSentence()}
            onNextSentence={() => readerCtrlRef.current?.nextSentence()}
            onPrevParagraph={() => readerCtrlRef.current?.prevParagraph()}
            onNextParagraph={() => readerCtrlRef.current?.nextParagraph()}
            onChangeRate={(r) => {
              readerCtrlRef.current?.setRate(r);
              onUpdateSettings({ speechRate: r }).catch(() => {});
            }}
            onChangeVolume={(v) => {
              readerCtrlRef.current?.setVolume(v);
              onUpdateSettings({ speechVolume: v }).catch(() => {});
            }}
            onChangeVoice={(uri) => {
              readerCtrlRef.current?.setVoiceURI(uri);
              onUpdateSettings({ speechVoiceURI: uri }).catch(() => {});
            }}
            onAdvanceNextChapter={() => {
              onAdvanceNextChapter?.();
            }}
            onClose={() => {
              readerCtrlRef.current?.stop();
              setShowReaderBar(false);
            }}
          />
        )}

        {!isMobileLayout && showRuler && mode !== 'reading' && mode !== 'focus' && (
          <div className="no-print nf-surface nf-border flex items-center justify-between border-b px-4 py-1">
            <div className="w-24 text-[10px] font-mono-tabular nf-muted-text">
              Pág. {visiblePage} / {layoutSnapshot.totalPages}
            </div>
            <div
              style={{ width: `${Math.round(maxSheetWidthPx * scale)}px` }}
              className="nf-surface-alt nf-border relative flex h-5 items-end justify-between rounded-sm border px-2 text-[9px] font-mono-tabular nf-muted-text"
            >
              {Array.from({ length: 16 }, (_, idx) => (
                <div key={idx} className="flex flex-col items-center">
                  <span>{idx}</span>
                  <div className="h-1.5 w-px bg-sky-400/35" />
                </div>
              ))}
              <div
                title={`Margem esquerda: ${firstSlot.section.margins.leftMm}mm`}
                style={{ left: `${Math.round(firstSlot.paddingLeftPx * scale)}px` }}
                className="absolute top-0 h-full w-0.5 bg-sky-400/70"
              />
              <div
                title={`Margem direita: ${firstSlot.section.margins.rightMm}mm`}
                style={{ right: `${Math.round(firstSlot.paddingRightPx * scale)}px` }}
                className="absolute top-0 h-full w-0.5 bg-sky-400/70"
              />
            </div>
            <div className="w-24 text-right text-[10px] font-mono-tabular nf-muted-text">
              {firstSlot.section.pageSize}
            </div>
          </div>
        )}

        {/* §29 Discreet Dynamic Hover Repetition Indicator & Occurrence Navigator */}
        {settings.analysisToggles.repetitions && mode !== 'reading' && hoverSummary && (
          <div
            onMouseEnter={() => {
              if (hoverClearTimerRef.current) {
                window.clearTimeout(hoverClearTimerRef.current);
                hoverClearTimerRef.current = null;
              }
            }}
            onMouseLeave={() => {
              if (editor && lastHoverWordKeyRef.current) {
                const includeTocText = Boolean(settingsRef.current.analyzeTextInsideToc);
                lastHoverWordKeyRef.current = '';
                setHoverSummary(null);
                editor.view.dispatch(
                  editor.state.tr.setMeta(hoverHighlightPluginKey, { summary: null, includeTocText })
                );
              }
            }}
            className="no-print nf-modal-glass fixed bottom-10 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-2.5 rounded-lg px-3.5 py-1.5 text-[11px]"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--nf-cat-repetition)' }}>
              <Repeat className="h-3.5 w-3.5" />
              {hoverSummary.word} — {hoverSummary.totalInScope} ocorrências
            </span>
            <span className="nf-muted-text">
              Frase: {hoverSummary.sameSentenceCount} · Parágrafo: {hoverSummary.sameParagraphCount} · Página:{' '}
              {hoverSummary.samePageCount}
              {hoverSummary.otherPagesCount > 0 ? ` · Outras pág.: ${hoverSummary.otherPagesCount}` : ''}
            </span>
            <select
              aria-label="Escopo de realce"
              value={hoverSummary.scope}
              onChange={(e) => {
                const nextScope = e.target.value as HoverRepetitionScope;
                onUpdateSettings({ hoverRepetitionScope: nextScope }).catch(() => {});
              }}
              className="nf-input rounded px-1.5 py-0.5 text-[10px]"
            >
              <option value="sentence">Frase atual</option>
              <option value="paragraph">Parágrafo atual</option>
              <option value="page">Página atual</option>
              <option value="chapter">Capítulo</option>
              <option value="document">Documento</option>
              <option value="project">Projeto</option>
            </select>
            {hoverSummary.occurrences.length > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Ocorrência anterior"
                  onClick={() => {
                    const prev =
                      (hoverJumpIdx - 1 + hoverSummary.occurrences.length) % hoverSummary.occurrences.length;
                    setHoverJumpIdx(prev);
                    const occ = hoverSummary.occurrences[prev];
                    jumpToOffset(occ.from, occ.to);
                  }}
                  className="nf-border rounded border p-0.5 hover:bg-sky-500/15"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono-tabular text-[10px] nf-muted-text">
                  {hoverJumpIdx + 1}/{hoverSummary.occurrences.length}
                </span>
                <button
                  type="button"
                  title="Próxima ocorrência"
                  onClick={() => {
                    const next = (hoverJumpIdx + 1) % hoverSummary.occurrences.length;
                    setHoverJumpIdx(next);
                    const occ = hoverSummary.occurrences[next];
                    jumpToOffset(occ.from, occ.to);
                  }}
                  className="nf-border rounded border p-0.5 hover:bg-sky-500/15"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Default Continuous Paginated Paper Sheet Canvas (or Touch-First Continuous Mobile Sheet) */}
        <div
          ref={scrollContainerRef}
          onScroll={handleCanvasScroll}
          className={`flex-1 overflow-y-auto overscroll-contain ${
            useContinuousMobileCanvas ? 'px-0 py-0 sm:px-4 sm:py-4' : isMobileLayout ? 'px-2 py-3' : 'px-4 py-7 sm:px-8'
          } ${mode === 'focus' ? 'nf-focus-mode' : ''}`}
        >
          {useContinuousMobileCanvas ? (
            <div
              style={{
                ...dynamicStyleVars,
                fontSize: `${Math.round((settings.fontSizePx || 17) * (zoomPercent / 100))}px`,
                color: isImportedOriginal
                  ? (docDefaults?.color || '#111827')
                  : 'var(--nf-page-ink, #111827)',
              }}
              className="nf-mobile-continuous-sheet min-h-full"
            >
              <EditorContent editor={editor} />
            </div>
          ) : (
            <div className="mx-auto flex justify-center">
              <div
                style={{
                  width: `${Math.round(maxSheetWidthPx * effectiveScale)}px`,
                  minHeight: `${Math.round(totalStackHeightPx * effectiveScale)}px`,
                }}
                className="relative shrink-0"
              >
                <div
                  style={{
                    width: `${maxSheetWidthPx}px`,
                    minHeight: `${totalStackHeightPx}px`,
                    transform: `scale(${effectiveScale})`,
                    transformOrigin: 'top left',
                    ...dynamicStyleVars,
                  }}
                  className="relative"
                >
                {/* Crisp White Paper Sheet Backgrounds with Real Margins, Headers, Footers & Footnotes */}
                <div className="pointer-events-none absolute inset-0 select-none" aria-hidden="true">
                  {layoutSnapshot.slots.map((slot, idx) => {
                    const topPx = sheetOffsets[idx] ?? 0;
                    const alignCls = (align: 'left' | 'center' | 'right') =>
                      align === 'left' ? 'text-left' : align === 'center' ? 'text-center' : 'text-right';
                    return (
                      <div
                        key={`sheet-${slot.pageIndex}`}
                        data-nf-sheet-page={slot.globalPageNumber}
                        style={{
                          position: 'absolute',
                          top: `${topPx}px`,
                          left: '50%',
                          transform: 'translateX(-50%)',
                          width: `${slot.widthPx}px`,
                          height: `${slot.heightPx}px`,
                          ...(chapter.documentModel?.pageBgColor
                            ? { backgroundColor: chapter.documentModel.pageBgColor }
                            : {}),
                        }}
                        className="nf-page-sheet-card overflow-hidden"
                      >
                        {/* Header region — faithful to original document, NO artificial divider lines */}
                        {(slot.headerHtml || slot.headerText) && (
                          <div
                            style={{
                              top: `${Math.max(
                                6,
                                Math.round((slot.section.margins.headerDistanceMm ?? 12.5) * 3.7795)
                              )}px`,
                              left: `${slot.paddingLeftPx}px`,
                              right: `${slot.paddingRightPx}px`,
                              ...(slot.section.header.fontFamily
                                ? { fontFamily: formatCssFontFamily(slot.section.header.fontFamily) }
                                : docDefaults?.fontFamily
                                  ? { fontFamily: formatCssFontFamily(docDefaults.fontFamily) }
                                  : {}),
                              ...(slot.section.header.fontSizePt
                                ? { fontSize: `${slot.section.header.fontSizePt}pt` }
                                : { fontSize: '9.5pt' }),
                              ...(slot.section.header.color
                                ? { color: slot.section.header.color }
                                : { color: '#64748b' }),
                            }}
                            className={`nf-hf-rich absolute ${
                              slot.section.header.hasBorderBottom && !slot.headerHtml
                                ? 'border-b border-slate-300/80 pb-1'
                                : ''
                            } ${alignCls(slot.section.header.alignment)}`}
                          >
                            {slot.headerHtml ? (
                              <div
                                dangerouslySetInnerHTML={{
                                  __html: slot.headerHtml.replace(/<script[\s\S]*?<\/script>/gi, ''),
                                }}
                              />
                            ) : (
                              slot.headerText
                            )}
                          </div>
                        )}

                        {/* Page Footnotes + Footer + Page Number region — faithful to original document */}
                        <div
                          style={{
                            bottom: `${Math.max(
                              6,
                              Math.round((slot.section.margins.footerDistanceMm ?? 12.5) * 3.7795)
                            )}px`,
                            left: `${slot.paddingLeftPx}px`,
                            right: `${slot.paddingRightPx}px`,
                          }}
                          className="absolute flex flex-col gap-1.5"
                        >
                          {slot.footnotes.length > 0 && (
                            <div className="border-t border-slate-300/70 pt-1 text-[10px] leading-snug text-slate-500">
                              {slot.footnotes.map((fn) => (
                                <div key={fn.id}>
                                  <span className="font-semibold">[{fn.num}]</span> {fn.text}
                                </div>
                              ))}
                            </div>
                          )}

                          {(slot.footerHtml || slot.footerText || slot.pageNumberLabel) && (
                            <div
                              style={{
                                ...(slot.section.footer.fontFamily
                                  ? { fontFamily: formatCssFontFamily(slot.section.footer.fontFamily) }
                                  : docDefaults?.fontFamily
                                    ? { fontFamily: formatCssFontFamily(docDefaults.fontFamily) }
                                    : {}),
                                ...(slot.section.footer.fontSizePt
                                  ? { fontSize: `${slot.section.footer.fontSizePt}pt` }
                                  : { fontSize: '9.5pt' }),
                                ...(slot.section.footer.color
                                  ? { color: slot.section.footer.color }
                                  : { color: '#64748b' }),
                              }}
                              className={`nf-hf-rich flex items-center justify-between ${
                                slot.section.footer.hasBorderTop && !slot.footerHtml
                                  ? 'border-t border-slate-300/80 pt-1'
                                  : ''
                              }`}
                            >
                              {slot.footerHtml ? (
                                <div
                                  className={`flex-1 ${alignCls(slot.section.footer.alignment)}`}
                                  dangerouslySetInnerHTML={{
                                    __html: slot.footerHtml.replace(/<script[\s\S]*?<\/script>/gi, ''),
                                  }}
                                />
                              ) : (
                                <span
                                  className={`flex-1 ${alignCls(slot.section.footer.alignment)}`}
                                >
                                  {slot.footerText}
                                </span>
                              )}
                              {slot.pageNumberLabel &&
                                !slot.footerHtml &&
                                !/\{PAGE\}/i.test(
                                  `${slot.section.footer.defaultText || ''}${slot.section.footer.firstPageText || ''}${slot.section.footer.evenPageText || ''}`
                                ) && (
                                  <span className="ml-3 font-mono-tabular font-medium text-slate-500">
                                    {slot.pageNumberLabel}
                                  </span>
                                )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Live Editable ProseMirror Layer Directly on Paper Sheets */}
                <div
                  style={{
                    width: `${firstSlot.widthPx}px`,
                    margin: '0 auto',
                    paddingTop: `${firstSlot.paddingTopPx}px`,
                    paddingLeft: `${firstSlot.paddingLeftPx}px`,
                    paddingRight: `${firstSlot.paddingRightPx}px`,
                    color: isImportedOriginal
                      ? (docDefaults?.color || '#111827')
                      : 'var(--nf-page-ink, #111827)',
                  }}
                  className={`relative z-10${
                    settings.analysisToggles.repetitions && mode !== 'reading' && hoverSummary
                      ? ' nf-hover-focus-active'
                      : ''
                  }`}
                >
                  <EditorContent editor={editor} />
                </div>
              </div>
            </div>
          </div>
          )}
        </div>

        {contextualPopover && (
          <ContextualReviewPopover
            popover={contextualPopover}
            totalIssueCount={issueAnchors.length}
            onClose={() => setContextualPopover(null)}
            onReplaceText={replaceRangeByTextOffset}
            onRemoveWord={handleRemoveWord}
            onJumpToOffset={jumpToOffset}
            onNavigateIssue={handleNavigateIssue}
            onIgnoreOccurrence={(ruleKey, excerpt) => onIgnoreOnce(ruleKey, excerpt)}
            onIgnoreWord={onIgnoreAll}
            onIgnoreCategory={(catKey) => onIgnoreOnce(catKey)}
            onAddToDictionary={onAddToDictionary}
            onRegisterProperName={onRegisterProperName}
            onAddAvoidWord={onAddAvoidWord}
          />
        )}

        {contextMenu && (
          <EditorContextMenu
            menu={contextMenu}
            onClose={() => setContextMenu(null)}
            onReplaceText={(from, to, replacement, expectedText) =>
              replaceRangeByTextOffset(
                from,
                to,
                replacement,
                expectedText ?? (contextMenu.selectedText || contextMenu.word || undefined)
              )
            }
            onAddToDictionary={onAddToDictionary}
            onRegisterProperName={onRegisterProperName}
            onAddAvoidWord={onAddAvoidWord}
            onIgnoreOnce={(ruleKey) => onIgnoreOnce(ruleKey)}
            onIgnoreAll={onIgnoreAll}
            onJumpToOffset={jumpToOffset}
            onQueryOccurrencesInDoc={(term) => onOpenFindReplace(term)}
            onSpeakSelection={(offset, selected) => {
              startSpeechFromCursor(offset, selected ? 'selection' : undefined);
            }}
            onAddNote={onAddNote}
            onAddBookmark={onAddBookmark}
          />
        )}

        {/* Professional Image Insertion Modal */}
        {showImageInsert && editor && (
          <ImageInsertModal
            projectId={projectId}
            onInsert={(model) => {
              editor.chain().focus().insertRichImage(model).run();
              setShowImageInsert(false);
            }}
            onClose={() => setShowImageInsert(false)}
          />
        )}

        {/* Post-Insertion Image Properties & Crop Modal */}
        {editingImage && (
          <ImagePropertiesModal
            projectId={projectId}
            image={editingImage.model}
            onApply={(patch) => {
              editingImage.updateAttrs(patch);
              setEditingImage(null);
            }}
            onDelete={() => {
              editingImage.deleteNode();
              setEditingImage(null);
            }}
            onClose={() => setEditingImage(null)}
          />
        )}

        {/* Professional Font Library Modal */}
        {showFontPicker && editor && (
          <FontPickerModal
            currentFont={editor.getAttributes('textStyle').fontFamily || settings.editorFont}
            selectedSampleText={
              editor.state.selection.to > editor.state.selection.from
                ? editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, ' ')
                : ''
            }
            documentFonts={chapter.documentModel?.usedFonts || []}
            recentFonts={settings.recentFonts || []}
            favoriteFonts={settings.favoriteFonts || []}
            uploadedFonts={settings.uploadedFonts || []}
            customFonts={settings.customFonts || []}
            onSelectFont={handleSelectFontFromLibrary}
            onSubstituteFont={onSubstituteDocumentFont}
            onToggleFavorite={handleToggleFavoriteFont}
            onUploadFont={handleUploadFontAsset}
            onClose={() => setShowFontPicker(false)}
          />
        )}

        {/* Sumário & Real Page Update Modal */}
        {showTocModal && (
          <TocOptionsModal
            hasExistingToc={hasExistingToc}
            entries={liveTocEntries}
            initialStyle={
              editingTocTarget?.block.style ??
              chapter.documentModel?.tocStyle ??
              DEFAULT_TOC_STYLE
            }
            onUpdatePageNumbersOnly={() =>
              handleUpdateTocPagesOnly(editingTocTarget?.block, editingTocTarget?.pos)
            }
            onUpdateEntireToc={(nextStyle) =>
              handleUpdateEntireToc(nextStyle, editingTocTarget?.block, editingTocTarget?.pos)
            }
            onInsertNewToc={handleInsertNewToc}
            onRemoveToc={() => handleRemoveToc(editingTocTarget?.pos)}
            onJumpToEntry={(entry) => {
              if (typeof entry.pmPos === 'number') {
                jumpToPmPos(entry.pmPos);
              } else {
                jumpToPage(entry.pageNumber);
              }
            }}
            onClose={() => {
              setShowTocModal(false);
              setEditingTocTarget(null);
            }}
          />
        )}

        {/* Inline Footnote / Endnote Modal (replaces window.prompt) */}
        {footnoteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <form
              onSubmit={commitFootnoteModal}
              className="nf-modal-glass w-full max-w-md rounded-xl p-5 text-xs"
            >
              <h3 className="text-sm font-semibold">
                {footnoteModal.kind === 'footnote' ? 'Inserir Nota de Rodapé' : 'Inserir Nota de Fim'}
              </h3>
              <textarea
                autoFocus
                rows={3}
                value={footnoteModal.text}
                onChange={(e) => setFootnoteModal({ ...footnoteModal, text: e.target.value })}
                placeholder="Digite o texto da nota..."
                className="nf-input mt-3 w-full rounded-lg p-2.5 text-xs"
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFootnoteModal(null)}
                  className="nf-muted-text rounded px-3 py-1.5 hover:text-[var(--nf-text)]"
                >
                  Cancelar
                </button>
                <button type="submit" className="nf-btn-primary rounded-lg px-4 py-1.5 font-semibold">
                  Inserir nota
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }
);
NovelEditor.displayName = 'NovelEditor';

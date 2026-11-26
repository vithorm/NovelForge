import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Cloud,
  Download,
  Eye,
  FileText,
  Focus,
  Home,
  Layers,
  ListTree,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  Pause,
  PenLine,
  Play,
  Ruler,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Target,
  Timer,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BookmarkItem,
  Chapter,
  ChapterVersion,
  CharacterSheet,
  DocumentModel,
  DocxImportReport,
  ExportConfig,
  LiteraryStyleConfig,
  LiteraryStyleId,
  NamedEntity,
  NamedEntityCategory,
  NovelForgeSettings,
  ProductivitySession,
  Project,
  ProjectDriveSync,
  ProjectStructureType,
  RevisionComment,
  Scene,
  TimelineEvent,
  Volume,
  WorldEntry,
  WritingHabitRule,
  WritingMode,
  WritingNote,
} from './types/novelforge';
import { NovelEditor, type NovelEditorHandle } from './modules/editor/NovelEditor';
import { FindReplaceModal } from './modules/editor/FindReplaceModal';
import type { FocusedSectionStats } from './modules/editor/focusedSectionStats';
import { detectMissingDocumentFonts, injectUploadedFontsCss, preloadDocumentGoogleFonts } from './modules/editor/fontCatalog';
import type { PaginatedLayoutSnapshot } from './modules/editor/PaginatedLayoutExtension';
import { ImportReportModal } from './modules/docx-import/ImportReportModal';
import { GoogleDocsModal } from './modules/google-docs-integration/GoogleDocsModal';
import {
  isGoogleDriveAuthExpiredError,
  updateExistingGoogleDocFromChapter,
  upsertGoogleDriveProjectBackup,
} from './modules/google-docs-integration/googleDocsHelper';
import {
  getGoogleAccessToken,
  handleAndroidOAuthDeepLink,
  invalidateCachedGoogleToken,
} from './modules/google-docs-integration/googleWorkspaceAuth';
import { ExportModal } from './modules/import-export/ExportModal';
import { LiteraryAssistantPanel, type AssistantTabId } from './modules/literary-assistant/LiteraryAssistantPanel';
import { MobileBottomSheet } from './modules/mobile/MobileBottomSheet';
import type { MobileViewMode } from './modules/mobile/MobileEditorToolbar';
import { useManuscriptAnalysis } from './modules/nlp/useManuscriptAnalysis';
import { SectionLayoutModal } from './modules/page-layout/SectionLayoutModal';
import { ProductivityModal } from './modules/productivity/ProductivityModal';
import {
  formatTimerClock,
  getElapsedSeconds,
  handleOpenProductivityModal,
  loadPersistedTimerState,
  resetTimer as createResetTimerState,
  savePersistedTimerState,
  toggleTimer as toggleTimerState,
  type ProductivityTimerState,
} from './modules/productivity/productivityTimer';
import { LeftSidebar, type LeftSidebarTab } from './modules/projects/LeftSidebar';
import { ProjectHome, type ImportProjectConfig } from './modules/projects/ProjectHome';
import { createDefaultSectionConfig } from './modules/section-management/sectionManager';
import { SettingsModal, type SettingsTab } from './modules/settings/SettingsModal';
import { useViewportProfile } from './platform/platform';
import { registerAndroidLifecycle, syncAndroidSystemChrome } from './platform/nativeBridge';

interface ProjectListItem extends Project {
  totalWords: number;
  chapterCount: number;
}

interface ProjectBundle {
  project: Project;
  volumes: Volume[];
  chapters: Chapter[];
  scenes: Scene[];
  characters: CharacterSheet[];
  worldbuilding: WorldEntry[];
  timeline: TimelineEvent[];
  notes: WritingNote[];
  bookmarks: BookmarkItem[];
  habits: WritingHabitRule[];
  productivity: ProductivitySession[];
  ignoredRules: Array<{ id: string; rule_key: string; context_excerpt: string }>;
  personalDictionary: Array<{ word: string; language: string }>;
  namedEntities: NamedEntity[];
  versions: ChapterVersion[];
  revisionComments: RevisionComment[];
}

function countWords(text: string): number {
  const trimmed = (text || '').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function htmlToStructuredPlainText(html: string): string {
  return (html || '')
    .replace(/<\/(h[1-6]|p|li|blockquote|div|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export default function App() {
  const [settings, setSettings] = useState<NovelForgeSettings | null>(null);
  const [styles, setStyles] = useState<LiteraryStyleConfig[]>([]);
  const [projects, setProjects] = useState<ProjectListItem[]>([]);
  const [bundle, setBundle] = useState<ProjectBundle | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string>('');
  const [canonicalText, setCanonicalText] = useState<string>('');

  const [mode, setMode] = useState<WritingMode>('writing');
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [showRuler, setShowRuler] = useState<boolean>(true);
  const [leftOpen, setLeftOpen] = useState<boolean>(true);
  const [rightOpen, setRightOpen] = useState<boolean>(true);
  const [rightWidth, setRightWidth] = useState<number>(340);
  const [leftTab, setLeftTab] = useState<LeftSidebarTab>('manuscript');
  const [assistantTab, setAssistantTab] = useState<AssistantTabId>('overview');
  const [aiExcerpt, setAiExcerpt] = useState<string>('');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'unsaved'>('saved');

  // Modals
  const [showSettings, setShowSettings] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('typography');
  const [showExport, setShowExport] = useState(false);
  const [showGoogleDocs, setShowGoogleDocs] = useState(false);
  const [showProductivity, setShowProductivity] = useState(false);
  const [showSectionLayout, setShowSectionLayout] = useState(false);
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [importReport, setImportReport] = useState<DocxImportReport | null>(null);
  const [dismissedMissingFontsBanner, setDismissedMissingFontsBanner] = useState<string>('');
  const [fontLoadVersion, setFontLoadVersion] = useState(0);
  const [cloudSyncState, setCloudSyncState] = useState<'idle' | 'syncing' | 'synced' | 'needs_auth' | 'error'>('idle');
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);

  // Mobile & Tablet Responsive Shell State
  const viewport = useViewportProfile();
  const [mobileViewMode, setMobileViewMode] = useState<MobileViewMode>('continuous');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileAssistantOpen, setMobileAssistantOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showHomeSettings, setShowHomeSettings] = useState(false);

  // Pagination & Session Metrics
  const [paginationSnap, setPaginationSnap] = useState<PaginatedLayoutSnapshot | null>(null);
  const [pageRanges, setPageRanges] = useState<Array<{ from: number; to: number; page: number }>>([]);
  const [focusedSectionStats, setFocusedSectionStats] = useState<FocusedSectionStats | null>(null);
  const [sessionAddedWords, setSessionAddedWords] = useState(0);
  const [sessionDeletedWords, setSessionDeletedWords] = useState(0);
  const [timerState, setTimerState] = useState<ProductivityTimerState>(() => loadPersistedTimerState());
  const [timerNowMs, setTimerNowMs] = useState<number>(() => Date.now());
  const timerStateRef = useRef<ProductivityTimerState>(timerState);
  timerStateRef.current = timerState;
  const lastWordCountRef = useRef<number>(0);
  const saveTimerRef = useRef<number | null>(null);
  const driveSyncTimerRef = useRef<number | null>(null);
  const pendingCloudSyncRef = useRef<{ chapterId: string; html: string; plainText: string } | null>(null);
  const cloudSyncInFlightRef = useRef<boolean>(false);
  const queuedCloudSyncRef = useRef<{ chapterId: string; html: string; plainText: string } | null>(null);
  const flushSaveShortcutRef = useRef<() => void>(() => {});
  const bundleRef = useRef<ProjectBundle | null>(null);
  bundleRef.current = bundle;
  const settingsRef = useRef<NovelForgeSettings | null>(settings);
  settingsRef.current = settings;
  const activeChapterIdRef = useRef<string>('');
  activeChapterIdRef.current = activeChapterId;
  const saveStateRef = useRef<'saved' | 'saving' | 'unsaved'>('saved');
  saveStateRef.current = saveState;
  const editorRef = useRef<NovelEditorHandle | null>(null);

  useEffect(() => {
    savePersistedTimerState(timerState);
  }, [timerState]);

  // Wall-clock tick for productivity timer (never drifts when minimized or unfocused)
  useEffect(() => {
    if (!timerState.running) return;
    setTimerNowMs(Date.now());
    const id = window.setInterval(() => setTimerNowMs(Date.now()), 500);
    const onWake = () => setTimerNowMs(Date.now());
    window.addEventListener('focus', onWake);
    document.addEventListener('visibilitychange', onWake);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', onWake);
      document.removeEventListener('visibilitychange', onWake);
    };
  }, [timerState.running]);

  const timerElapsedSec = getElapsedSeconds(timerState, timerNowMs);

  const handleToggleTimer = useCallback(() => {
    const now = Date.now();
    setTimerNowMs(now);
    setTimerState((prev) => toggleTimerState(prev, now));
  }, []);

  const handleResetTimer = useCallback(() => {
    const now = Date.now();
    setTimerNowMs(now);
    setTimerState(createResetTimerState());
  }, []);

  // Opening "Produtividade & Metas" pauses the running timer WITHOUT resetting elapsed time
  const openProductivityModal = useCallback(() => {
    const now = Date.now();
    setTimerNowMs(now);
    setTimerState((prev) => handleOpenProductivityModal(prev, now));
    setShowProductivity(true);
  }, []);

  // Reset pageRanges whenever active chapter changes so old pagination never bleeds across chapters
  useEffect(() => {
    setPageRanges([]);
  }, [activeChapterId]);

  // Sync UI Theme (Grafite Editorial default), custom accent/UI overrides, Paper Sheet appearance, and uploaded @font-face CSS
  useEffect(() => {
    if (!settings) return;
    const html = document.documentElement;
    const uiTheme = settings.uiTheme || 'graphite';
    html.dataset.nfTheme = uiTheme;
    html.dataset.nfPage = settings.pageAppearance || 'white';
    if (uiTheme === 'arctic_blue' || uiTheme === 'warm_parchment') {
      html.classList.remove('dark');
    } else {
      html.classList.add('dark');
    }
    if (settings.customAccentColor && /^#[0-9a-fA-F]{3,8}$/.test(settings.customAccentColor.trim())) {
      const hex = settings.customAccentColor.trim();
      html.style.setProperty('--nf-accent', hex);
      html.style.setProperty('--nf-accent-hover', hex);
      html.style.setProperty('--nf-cyan', hex);
      html.style.setProperty('--nf-accent-soft', `${hex}2e`);
    } else {
      html.style.removeProperty('--nf-accent');
      html.style.removeProperty('--nf-accent-hover');
      html.style.removeProperty('--nf-cyan');
      html.style.removeProperty('--nf-accent-soft');
    }
    if (settings.customUiBg && /^#[0-9a-fA-F]{3,8}$/.test(settings.customUiBg.trim())) {
      html.style.setProperty('--nf-bg', settings.customUiBg.trim());
    } else {
      html.style.removeProperty('--nf-bg');
    }
    if (settings.pageAppearance === 'custom') {
      html.style.setProperty('--nf-page-custom-bg', settings.customPageBg || '#FBF9F4');
      html.style.setProperty('--nf-page-custom-ink', settings.customPageText || '#18181B');
    }
    injectUploadedFontsCss(settings.uploadedFonts || []);

    const isLight = uiTheme === 'arctic_blue' || uiTheme === 'warm_parchment';
    const chromeBg =
      settings.customUiBg && /^#[0-9a-fA-F]{6}$/.test(settings.customUiBg.trim())
        ? settings.customUiBg.trim()
        : isLight
          ? '#F3F6FA'
          : '#111317';
    syncAndroidSystemChrome(!isLight, chromeBg).catch(() => {});
  }, [settings]);

  // Initial load: settings, styles, and project list
  const loadProjectsList = useCallback(async () => {
    const res = await fetch('/api/projects');
    if (res.ok) {
      const data = await res.json();
      setProjects(data.projects || []);
    }
  }, []);

  useEffect(() => {
    Promise.all([
      fetch('/api/settings').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/projects').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([settingsData, projectsData]) => {
        if (settingsData?.settings) {
          setSettings(settingsData.settings);
          setStyles(settingsData.styles || []);
          setRightWidth(settingsData.settings.assistantPanelWidth || 340);
          setShowRuler(settingsData.settings.showRuler !== false);
        }
        if (projectsData?.projects) {
          setProjects(projectsData.projects);
        }
      })
      .catch(() => {});
  }, []);

  const openProject = useCallback(
    async (
      projectId: string,
      preferredChapterId?: string,
      options?: { preserveLiveEditorText?: boolean }
    ) => {
      const res = await fetch(`/api/projects/${projectId}`);
      if (!res.ok) return;
      const data: ProjectBundle = await res.json();
      const sorted = [...data.chapters].sort((a, b) => a.sortOrder - b.sortOrder);
      const target =
        (preferredChapterId ? sorted.find((c) => c.id === preferredChapterId) : null) ||
        sorted[0] ||
        null;

      const liveText = options?.preserveLiveEditorText ? editorRef.current?.getPlainText() : undefined;
      const liveHtml = options?.preserveLiveEditorText ? editorRef.current?.getHtml() : undefined;

      if (options?.preserveLiveEditorText && target && liveText !== undefined) {
        const mergedBundle: ProjectBundle = {
          ...data,
          chapters: data.chapters.map((ch) =>
            ch.id === target.id
              ? {
                  ...ch,
                  contentText: liveText,
                  ...(liveHtml !== undefined ? { contentHtml: liveHtml } : {}),
                  wordCount: countWords(liveText),
                }
              : ch
          ),
        };
        setBundle(mergedBundle);
        setActiveChapterId(target.id);
        setCanonicalText(liveText);
        lastWordCountRef.current = countWords(liveText);
        return;
      }

      setBundle(data);
      setActiveChapterId(target?.id || '');
      setCanonicalText(target?.contentText || '');
      lastWordCountRef.current = target?.wordCount ?? 0;
      setDismissedMissingFontsBanner('');
    },
    []
  );

  const refreshActiveBundle = useCallback(
    async (keepChapterId?: string, options?: { preserveLiveEditorText?: boolean }) => {
      if (!bundle) return;
      await openProject(bundle.project.id, keepChapterId ?? activeChapterId, options);
      await loadProjectsList();
    },
    [bundle, activeChapterId, openProject, loadProjectsList]
  );

  const activeChapter = useMemo(() => {
    if (!bundle) return null;
    return bundle.chapters.find((c) => c.id === activeChapterId) ?? bundle.chapters[0] ?? null;
  }, [bundle, activeChapterId]);

  const personalWords = useMemo(
    () => (bundle?.personalDictionary || []).map((d) => d.word),
    [bundle?.personalDictionary]
  );

  const ignoredRuleKeys = useMemo(
    () => (bundle?.ignoredRules || []).map((r) => r.rule_key),
    [bundle?.ignoredRules]
  );

  const { analysis, dictReady, isAnalyzing, clearCacheAndReanalyze } = useManuscriptAnalysis({
    chapterId: activeChapter?.id ?? null,
    text: canonicalText,
    settings,
    personalWords,
    ignoredRuleKeys,
    habits: bundle?.habits ?? [],
    namedEntities: bundle?.namedEntities ?? [],
    pageRanges,
  });

  // Automatically load Google Docs fonts used by the active imported document (e.g., Comfortaa)
  useEffect(() => {
    const used = activeChapter?.documentModel?.usedFonts;
    if (!used || used.length === 0) return;
    preloadDocumentGoogleFonts(used, settings?.uploadedFonts || []);
  }, [activeChapter?.id, activeChapter?.documentModel?.usedFonts, settings?.uploadedFonts]);

  useEffect(() => {
    const onFontsLoaded = () => setFontLoadVersion((v) => v + 1);
    window.addEventListener('nf-fonts-loaded', onFontsLoaded);
    return () => window.removeEventListener('nf-fonts-loaded', onFontsLoaded);
  }, []);

  const missingDocumentFonts = useMemo(() => {
    void fontLoadVersion;
    if (!activeChapter?.documentModel?.usedFonts?.length) return [];
    return detectMissingDocumentFonts(
      activeChapter.documentModel.usedFonts,
      settings?.uploadedFonts || []
    );
  }, [activeChapter?.documentModel?.usedFonts, settings?.uploadedFonts, fontLoadVersion]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        flushSaveShortcutRef.current();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'h' || e.key.toLowerCase() === 'f')) {
        e.preventDefault();
        setShowFindReplace(true);
      } else if (e.altKey && e.key === '1') {
        e.preventDefault();
        setMode('writing');
      } else if (e.altKey && e.key === '2') {
        e.preventDefault();
        setMode('review');
        setRightOpen(true);
      } else if (e.altKey && e.key === '3') {
        e.preventDefault();
        setMode('reading');
      } else if (e.altKey && e.key === '4') {
        e.preventDefault();
        setMode((m) => (m === 'focus' ? 'writing' : 'focus'));
      } else if (e.key === 'Escape' && (mode === 'fullscreen' || mode === 'focus')) {
        setMode('writing');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode]);

  const handleUpdateSettings = useCallback(async (partial: Partial<NovelForgeSettings>) => {
    // Apply optimistic local update immediately so visual toggles (e.g., disabling repetitions) react in 0ms
    setSettings((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ...partial,
        analysisToggles: partial.analysisToggles
          ? { ...prev.analysisToggles, ...partial.analysisToggles }
          : prev.analysisToggles,
        marginMm: partial.marginMm ? { ...prev.marginMm, ...partial.marginMm } : prev.marginMm,
        repetitionThresholds: partial.repetitionThresholds
          ? { ...prev.repetitionThresholds, ...partial.repetitionThresholds }
          : prev.repetitionThresholds,
        highlightColors: partial.highlightColors
          ? { ...prev.highlightColors, ...partial.highlightColors }
          : prev.highlightColors,
      };
    });
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partial),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
    }
  }, []);

  const handleUpdateStyles = useCallback(async (nextStyles: LiteraryStyleConfig[]) => {
    const res = await fetch('/api/styles', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ styles: nextStyles }),
    });
    if (res.ok) {
      const data = await res.json();
      setStyles(data.styles || nextStyles);
    }
  }, []);

  // Project CRUD
  const handleCreateProject = useCallback(
    async (input: {
      name: string;
      genre: string;
      synopsis: string;
      wordGoal: number;
      template: 'light_novel' | 'novel' | 'short_story' | 'blank';
      structureType?: ProjectStructureType;
      storagePath?: string;
    }) => {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (res.ok) {
        const created = await res.json();
        await loadProjectsList();
        if (created?.project?.id) {
          await openProject(created.project.id);
        }
      }
    },
    [loadProjectsList, openProject]
  );

  // Uploads inline base64 images from imported DOCX/HTML to persistent /api/media/<projectId>/ storage
  // so payloads stay small (never hitting body size limits) and image references remain persistent.
  const persistImportedMediaAssets = useCallback(
    async (
      projectId: string,
      html: string,
      documentModel?: DocumentModel
    ): Promise<{ html: string; documentModel?: DocumentModel }> => {
      const dataUrlToUrl = new Map<string, string>();
      const uploadOne = async (dataUrl: string, fileNameHint = 'imported-image.png'): Promise<string> => {
        if (!dataUrl.startsWith('data:image/')) return dataUrl;
        const cached = dataUrlToUrl.get(dataUrl);
        if (cached) return cached;
        const mimeMatch = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/i);
        const mimeType = mimeMatch?.[1]?.toLowerCase() || 'image/png';
        try {
          const res = await fetch('/api/media/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              projectId,
              fileName: fileNameHint,
              mimeType,
              dataBase64: dataUrl,
            }),
          });
          if (res.ok) {
            const uploaded = await res.json();
            if (uploaded?.url) {
              dataUrlToUrl.set(dataUrl, uploaded.url);
              return uploaded.url;
            }
          }
        } catch {
          // Keep original data URL as fallback if upload fails
        }
        return dataUrl;
      };

      // Collect all distinct data:image/... strings in HTML, documentModel.images, and header/footer HTML
      const dataUrlRe = /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g;
      const foundUrls = new Set<string>();
      for (const m of html.match(dataUrlRe) || []) foundUrls.add(m);
      for (const img of documentModel?.images || []) {
        if (img.src?.startsWith('data:image/')) foundUrls.add(img.src);
      }
      for (const sec of documentModel?.sections || []) {
        for (const hf of [
          sec.header.defaultHtml,
          sec.header.firstPageHtml,
          sec.header.evenPageHtml,
          sec.footer.defaultHtml,
          sec.footer.firstPageHtml,
          sec.footer.evenPageHtml,
        ]) {
          if (!hf) continue;
          for (const m of hf.match(dataUrlRe) || []) foundUrls.add(m);
        }
      }

      if (foundUrls.size === 0) {
        return { html, documentModel };
      }

      let idx = 0;
      for (const du of foundUrls) {
        idx++;
        const extMatch = du.match(/^data:image\/([a-zA-Z0-9+-]+)/i);
        const rawExt = (extMatch?.[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
        await uploadOne(du, `import-img-${idx}.${rawExt}`);
      }

      const replaceAllDataUrls = (str: string): string =>
        str.replace(dataUrlRe, (match) => dataUrlToUrl.get(match) ?? match);

      const nextHtml = replaceAllDataUrls(html);
      const nextModel: DocumentModel | undefined = documentModel
        ? {
            ...documentModel,
            images: documentModel.images?.map((img) => ({
              ...img,
              src: dataUrlToUrl.get(img.src) ?? img.src,
            })),
            sections: documentModel.sections.map((sec) => ({
              ...sec,
              header: {
                ...sec.header,
                defaultHtml: sec.header.defaultHtml ? replaceAllDataUrls(sec.header.defaultHtml) : sec.header.defaultHtml,
                firstPageHtml: sec.header.firstPageHtml ? replaceAllDataUrls(sec.header.firstPageHtml) : sec.header.firstPageHtml,
                evenPageHtml: sec.header.evenPageHtml ? replaceAllDataUrls(sec.header.evenPageHtml) : sec.header.evenPageHtml,
              },
              footer: {
                ...sec.footer,
                defaultHtml: sec.footer.defaultHtml ? replaceAllDataUrls(sec.footer.defaultHtml) : sec.footer.defaultHtml,
                firstPageHtml: sec.footer.firstPageHtml ? replaceAllDataUrls(sec.footer.firstPageHtml) : sec.footer.firstPageHtml,
                evenPageHtml: sec.footer.evenPageHtml ? replaceAllDataUrls(sec.footer.evenPageHtml) : sec.footer.evenPageHtml,
              },
            })),
          }
        : undefined;

      return { html: nextHtml, documentModel: nextModel };
    },
    []
  );

  const handleImportAsProject = useCallback(
    async (
      title: string,
      html: string,
      documentModel?: DocumentModel,
      docxReport?: DocxImportReport,
      config?: Partial<ImportProjectConfig>
    ) => {
      const createRes = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: title,
          genre: config?.genre || 'Manuscrito Importado',
          synopsis:
            config?.synopsis ||
            (docxReport
              ? `Importado de ${docxReport.fileName}`
              : 'Documento importado para o NovelForge'),
          wordGoal: config?.wordGoal || 50000,
          template: 'blank',
          structureType: config?.structureType || 'single_volume',
          storagePath: config?.storagePath || '',
        }),
      });
      if (!createRes.ok) {
        const err = await createRes.json().catch(() => ({}));
        throw new Error(err.error || 'Falha ao criar projeto para o documento importado.');
      }
      const created = await createRes.json();
      const projectId: string | undefined = created?.project?.id;
      const firstChapter = created.chapters?.[0];
      if (projectId && firstChapter) {
        const adjustedModel =
          documentModel && config?.preserveOriginalFormatting === false
            ? { ...documentModel, preserveOriginalFormatting: false }
            : documentModel;
        const persisted = await persistImportedMediaAssets(projectId, html, adjustedModel);
        const plainText = htmlToStructuredPlainText(persisted.html);
        const patchRes = await fetch(`/api/chapters/${firstChapter.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            contentHtml: persisted.html,
            contentText: plainText,
            wordCount: countWords(plainText),
            documentModel: persisted.documentModel ?? null,
          }),
        });
        if (!patchRes.ok) {
          const err = await patchRes.json().catch(() => ({}));
          throw new Error(err.error || `Falha ao salvar o conteúdo completo do documento (HTTP ${patchRes.status}).`);
        }
      }
      await loadProjectsList();
      if (projectId) {
        await openProject(projectId, firstChapter?.id);
        if (docxReport) setImportReport(docxReport);
      }
    },
    [loadProjectsList, openProject, persistImportedMediaAssets]
  );

  const handleImportProjectBundleFromDrive = useCallback(
    async (
      bundleObj: Record<string, any>,
      driveMeta?: { fileId: string; fileName: string; enableAutoSave?: boolean }
    ) => {
      const res = await fetch('/api/projects/import-bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bundle: bundleObj,
          driveSync: driveMeta
            ? {
                provider: 'google_drive',
                projectFileId: driveMeta.fileId,
                projectFileName: driveMeta.fileName,
                autoSaveEnabled: Boolean(driveMeta.enableAutoSave),
                lastSyncedAt: new Date().toISOString(),
              }
            : undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Falha ao restaurar projeto do Google Drive.');
      }
      const data = await res.json();
      await loadProjectsList();
      if (data?.project?.id) {
        await openProject(data.project.id);
      }
    },
    [loadProjectsList, openProject]
  );

  const handleRenameProject = useCallback(
    async (projectId: string, newName: string) => {
      const clean = newName.trim();
      if (!clean) return;
      const res = await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: clean }),
      });
      if (res.ok) {
        setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, name: clean } : p)));
        setBundle((prev) =>
          prev && prev.project.id === projectId
            ? { ...prev, project: { ...prev.project, name: clean } }
            : prev
        );
        await loadProjectsList();
      }
    },
    [loadProjectsList]
  );

  const handleDeleteProject = useCallback(
    async (projectId: string) => {
      await fetch(`/api/projects/${projectId}`, { method: 'DELETE' });
      if (bundle?.project.id === projectId) {
        setBundle(null);
      }
      await loadProjectsList();
    },
    [bundle?.project.id, loadProjectsList]
  );

  const executeCloudAutoSave = useCallback(
    async (chapterId: string, html: string, plainText: string) => {
      if (cloudSyncInFlightRef.current) {
        queuedCloudSyncRef.current = { chapterId, html, plainText };
        return;
      }

      const currentBundle = bundleRef.current;
      if (!currentBundle) return;
      const targetChapter = currentBundle.chapters.find((c) => c.id === chapterId);
      const shouldSyncDoc = Boolean(
        targetChapter?.documentModel?.driveDocId && targetChapter.documentModel?.driveAutoSave
      );
      const shouldSyncProject = Boolean(
        currentBundle.project.driveSync?.projectFileId && currentBundle.project.driveSync?.autoSaveEnabled
      );
      if (!shouldSyncDoc && !shouldSyncProject) return;

      const token = await getGoogleAccessToken();
      if (!token) {
        setCloudSyncState('needs_auth');
        setCloudSyncError('Sessão do Google não conectada — clique no botão Drive para reconectar.');
        return;
      }

      cloudSyncInFlightRef.current = true;
      const projectId = currentBundle.project.id;
      const currentSettings = settingsRef.current;
      setCloudSyncState('syncing');
      setCloudSyncError(null);
      const nowIso = new Date().toISOString();

      try {
        if (shouldSyncDoc && targetChapter?.documentModel?.driveDocId) {
          const updatedChapter: Chapter = {
            ...targetChapter,
            contentHtml: html,
            contentText: plainText,
            wordCount: countWords(plainText),
          };
          const exportConfig: ExportConfig = {
            format: 'docx',
            scope: 'chapter',
            chapterId: targetChapter.id,
            pageSize: currentSettings?.pageSize ?? 'A4',
            marginMm: currentSettings?.marginMm ?? { top: 25, bottom: 25, left: 25, right: 25 },
            fontFamily: currentSettings?.editorFont ?? 'Georgia',
            fontSizePt: 11,
            lineHeight: currentSettings?.lineHeight ?? 1.5,
            firstLineIndentCm: 1.25,
            includeTableOfContents: false,
            includePageNumbers: currentSettings?.showPageNumbers ?? true,
            startChaptersOnNewPage: false,
            headerText: currentSettings?.headerText || currentBundle.project.name,
            footerText: currentSettings?.footerText || '',
          };
          const syncResult = await updateExistingGoogleDocFromChapter({
            accessToken: token,
            documentId: targetChapter.documentModel.driveDocId,
            chapter: updatedChapter,
            project: currentBundle.project,
            config: exportConfig,
            mimeType: targetChapter.documentModel.driveDocMimeType,
          });
          const syncedAt = syncResult.modifiedTime || nowIso;
          const nextDocModel: DocumentModel = {
            ...targetChapter.documentModel,
            driveLastSyncedAt: syncedAt,
          };
          await fetch(`/api/chapters/${chapterId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ documentModel: nextDocModel }),
          }).catch(() => {});
          setBundle((prev) =>
            prev
              ? {
                  ...prev,
                  chapters: prev.chapters.map((ch) =>
                    ch.id === chapterId ? { ...ch, documentModel: nextDocModel } : ch
                  ),
                }
              : prev
          );
        }
        if (shouldSyncProject && currentBundle.project.driveSync?.projectFileId) {
          const projRes = await fetch(`/api/projects/${projectId}`);
          if (projRes.ok) {
            const latestBundle = await projRes.json();
            await upsertGoogleDriveProjectBackup({
              accessToken: token,
              bundle: latestBundle,
              existingFileId: currentBundle.project.driveSync.projectFileId,
              fileName: currentBundle.project.driveSync.projectFileName,
            });
            const nextDriveSync: ProjectDriveSync = {
              ...currentBundle.project.driveSync,
              lastSyncedAt: nowIso,
            };
            await fetch(`/api/projects/${projectId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ driveSync: nextDriveSync }),
            }).catch(() => {});
            setBundle((prev) =>
              prev && prev.project.id === projectId
                ? { ...prev, project: { ...prev.project, driveSync: nextDriveSync } }
                : prev
            );
          }
        }
        if (
          pendingCloudSyncRef.current &&
          pendingCloudSyncRef.current.chapterId === chapterId &&
          pendingCloudSyncRef.current.html === html
        ) {
          pendingCloudSyncRef.current = null;
        }
        setLastCloudSyncAt(new Date().toISOString());
        setCloudSyncState('synced');
        setCloudSyncError(null);
      } catch (err) {
        if (isGoogleDriveAuthExpiredError(err)) {
          invalidateCachedGoogleToken();
          setCloudSyncState('needs_auth');
          setCloudSyncError(err.message);
        } else {
          setCloudSyncState('error');
          setCloudSyncError((err as Error)?.message || 'Erro ao sincronizar com o Google Drive.');
        }
      } finally {
        cloudSyncInFlightRef.current = false;
        const nextQueued = queuedCloudSyncRef.current;
        if (nextQueued) {
          queuedCloudSyncRef.current = null;
          void executeCloudAutoSave(nextQueued.chapterId, nextQueued.html, nextQueued.plainText);
        }
      }
    },
    []
  );

  const scheduleCloudAutoSave = useCallback(
    (chapterId: string, html: string, plainText: string) => {
      const currentBundle = bundleRef.current;
      if (!currentBundle) return;
      const targetChapter = currentBundle.chapters.find((c) => c.id === chapterId);
      const shouldSyncDoc = Boolean(
        targetChapter?.documentModel?.driveDocId && targetChapter.documentModel?.driveAutoSave
      );
      const shouldSyncProject = Boolean(
        currentBundle.project.driveSync?.projectFileId && currentBundle.project.driveSync?.autoSaveEnabled
      );
      if (!shouldSyncDoc && !shouldSyncProject) return;

      pendingCloudSyncRef.current = { chapterId, html, plainText };
      if (driveSyncTimerRef.current) window.clearTimeout(driveSyncTimerRef.current);
      driveSyncTimerRef.current = window.setTimeout(() => {
        driveSyncTimerRef.current = null;
        void executeCloudAutoSave(chapterId, html, plainText);
      }, 1400);
    },
    [executeCloudAutoSave]
  );

  const flushPendingCloudSync = useCallback(async () => {
    const pending = pendingCloudSyncRef.current;
    if (!pending) return;
    if (driveSyncTimerRef.current) {
      window.clearTimeout(driveSyncTimerRef.current);
      driveSyncTimerRef.current = null;
    }
    await executeCloudAutoSave(pending.chapterId, pending.html, pending.plainText);
  }, [executeCloudAutoSave]);

  // Content Autosave
  const persistChapterContent = useCallback(
    async (chapterId: string, html: string, plainText: string) => {
      setSaveState('saving');
      try {
        const res = await fetch(`/api/chapters/${chapterId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contentHtml: html,
            contentText: plainText,
            wordCount: countWords(plainText),
          }),
        });
        if (res.ok) {
          setSaveState('saved');
          scheduleCloudAutoSave(chapterId, html, plainText);
        }
      } catch {
        setSaveState('unsaved');
      }
    },
    [scheduleCloudAutoSave]
  );

  const handleContentChange = useCallback(
    (html: string, plainText: string) => {
      if (!activeChapter) return;
      const wc = countWords(plainText);
      const delta = wc - lastWordCountRef.current;
      if (delta > 0) setSessionAddedWords((v) => v + delta);
      else if (delta < 0) setSessionDeletedWords((v) => v + Math.abs(delta));
      lastWordCountRef.current = wc;

      setCanonicalText(plainText);
      setSaveState('unsaved');
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              chapters: prev.chapters.map((ch) =>
                ch.id === activeChapter.id
                  ? { ...ch, contentHtml: html, contentText: plainText, wordCount: wc }
                  : ch
              ),
            }
          : prev
      );

      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      const targetId = activeChapter.id;
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        persistChapterContent(targetId, html, plainText);
      }, 900);
    },
    [activeChapter, persistChapterContent]
  );

  const flushPendingSave = useCallback(async () => {
    const chId = activeChapterIdRef.current;
    if (!chId || !editorRef.current) return;
    if (!saveTimerRef.current && saveStateRef.current !== 'unsaved') return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const html = editorRef.current.getHtml();
    const plainText = editorRef.current.getPlainText();
    await persistChapterContent(chId, html, plainText);
  }, [persistChapterContent]);

  flushSaveShortcutRef.current = () => {
    const chId = activeChapterIdRef.current;
    if (!chId || !editorRef.current) return;
    const html = editorRef.current.getHtml();
    const plainText = editorRef.current.getPlainText();
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    void persistChapterContent(chId, html, plainText).then(() => {
      pendingCloudSyncRef.current = { chapterId: chId, html, plainText };
      return flushPendingCloudSync();
    });
  };

  const handleReturnHome = useCallback(async () => {
    await flushPendingSave();
    await flushPendingCloudSync();
    setMobileNavOpen(false);
    setMobileAssistantOpen(false);
    setMobileMenuOpen(false);
    setBundle(null);
    await loadProjectsList();
  }, [flushPendingSave, flushPendingCloudSync, loadProjectsList]);

  // Android native lifecycle: hardware back button, app background autosave flush, OAuth deep link
  const uiModalsRef = useRef({
    showSettings: false,
    showHomeSettings: false,
    showExport: false,
    showGoogleDocs: false,
    showProductivity: false,
    showSectionLayout: false,
    showFindReplace: false,
    mobileAssistantOpen: false,
    mobileNavOpen: false,
    mobileMenuOpen: false,
    hasImportReport: false,
  });
  uiModalsRef.current = {
    showSettings,
    showHomeSettings,
    showExport,
    showGoogleDocs,
    showProductivity,
    showSectionLayout,
    showFindReplace,
    mobileAssistantOpen,
    mobileNavOpen,
    mobileMenuOpen,
    hasImportReport: Boolean(importReport),
  };

  useEffect(() => {
    return registerAndroidLifecycle({
      onBackButton: () => {
        const m = uiModalsRef.current;
        if (m.showFindReplace) {
          setShowFindReplace(false);
          return true;
        }
        if (m.showSectionLayout) {
          setShowSectionLayout(false);
          return true;
        }
        if (m.showProductivity) {
          setShowProductivity(false);
          return true;
        }
        if (m.showGoogleDocs) {
          setShowGoogleDocs(false);
          return true;
        }
        if (m.showExport) {
          setShowExport(false);
          return true;
        }
        if (m.showSettings) {
          setShowSettings(false);
          return true;
        }
        if (m.showHomeSettings) {
          setShowHomeSettings(false);
          return true;
        }
        if (m.hasImportReport) {
          setImportReport(null);
          return true;
        }
        if (m.mobileAssistantOpen) {
          setMobileAssistantOpen(false);
          return true;
        }
        if (m.mobileNavOpen) {
          setMobileNavOpen(false);
          return true;
        }
        if (m.mobileMenuOpen) {
          setMobileMenuOpen(false);
          return true;
        }
        if (bundleRef.current) {
          handleReturnHome().catch(() => {});
          return true;
        }
        return false;
      },
      onAppPause: () => {
        savePersistedTimerState(timerStateRef.current);
        flushPendingSave().catch(() => {});
      },
      onAppResume: () => {
        setTimerNowMs(Date.now());
      },
      onAppUrlOpen: (url) => {
        handleAndroidOAuthDeepLink(url);
      },
    });
  }, [flushPendingSave, handleReturnHome]);

  const handleSubstituteDocumentFont = useCallback(
    (missingFont: string, replacementFont: string) => {
      if (!activeChapter || !editorRef.current) return;
      const ed = editorRef.current.getEditor();
      if (!ed) return;
      const currentHtml = ed.getHTML();
      const escaped = missingFont.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const nextHtml = currentHtml.replace(
        new RegExp(`font-family:\\s*['"]?${escaped}['"]?`, 'gi'),
        `font-family: '${replacementFont}'`
      );
      ed.commands.setContent(nextHtml, { emitUpdate: true });

      if (activeChapter.documentModel) {
        const nextModel: DocumentModel = {
          ...activeChapter.documentModel,
          usedFonts: (activeChapter.documentModel.usedFonts || []).map((f) =>
            f.toLowerCase() === missingFont.toLowerCase() ? replacementFont : f
          ),
          docDefaults: activeChapter.documentModel.docDefaults
            ? {
                ...activeChapter.documentModel.docDefaults,
                fontFamily:
                  activeChapter.documentModel.docDefaults.fontFamily?.toLowerCase() ===
                  missingFont.toLowerCase()
                    ? replacementFont
                    : activeChapter.documentModel.docDefaults.fontFamily,
              }
            : undefined,
        };
        fetch(`/api/chapters/${activeChapter.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ documentModel: nextModel }),
        })
          .then(() => {
            setBundle((prev) =>
              prev
                ? {
                    ...prev,
                    chapters: prev.chapters.map((c) =>
                      c.id === activeChapter.id ? { ...c, documentModel: nextModel } : c
                    ),
                  }
                : prev
            );
          })
          .catch(() => {});
      }
    },
    [activeChapter]
  );

  const handleSaveDocumentModel = useCallback(
    async (nextModel: DocumentModel) => {
      if (!activeChapter) return;
      await fetch(`/api/chapters/${activeChapter.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentModel: nextModel }),
      });
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              chapters: prev.chapters.map((c) =>
                c.id === activeChapter.id ? { ...c, documentModel: nextModel } : c
              ),
            }
          : prev
      );
    },
    [activeChapter]
  );

  const handleTocRemoved = useCallback(() => {
    if (activeChapter && editorRef.current) {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const html = editorRef.current.getHtml();
      const plainText = editorRef.current.getPlainText();
      persistChapterContent(activeChapter.id, html, plainText).catch(() => {});
    }
    if (!activeChapter?.documentModel) return;
    if (!activeChapter.documentModel.hasImportedToc && (!activeChapter.documentModel.tocEntries || activeChapter.documentModel.tocEntries.length === 0)) {
      return;
    }
    const nextModel: DocumentModel = {
      ...activeChapter.documentModel,
      hasImportedToc: false,
      tocEntries: [],
    };
    handleSaveDocumentModel(nextModel).catch(() => {});
  }, [activeChapter, handleSaveDocumentModel, persistChapterContent]);

  const handleApplyLayoutToChapter = useCallback(
    async (draft: NovelForgeSettings) => {
      await handleUpdateSettings(draft);
      if (!activeChapter) return;

      const baseSection =
        activeChapter.documentModel?.sections?.[0] ?? createDefaultSectionConfig(draft, 0);
      const updatedSection = createDefaultSectionConfig(draft, 0);
      const nextSection = {
        ...baseSection,
        pageSize: updatedSection.pageSize,
        widthMm: updatedSection.widthMm,
        heightMm: updatedSection.heightMm,
        orientation: updatedSection.orientation,
        margins: updatedSection.margins,
      };
      const existingSections = activeChapter.documentModel?.sections ?? [];
      const nextSections =
        existingSections.length > 0
          ? [nextSection, ...existingSections.slice(1)]
          : [nextSection];

      const nextModel: DocumentModel = {
        ...(activeChapter.documentModel ?? {
          styles: [],
          tocEntries: [],
          footnotes: [],
          sourceFormat: 'novelforge',
        }),
        sections: nextSections,
        docDefaults: {
          ...(activeChapter.documentModel?.docDefaults ?? {}),
          fontFamily: activeChapter.documentModel?.docDefaults?.fontFamily || draft.editorFont,
          fontSizePt:
            activeChapter.documentModel?.docDefaults?.fontSizePt ??
            Math.round(draft.fontSizePx * 0.75 * 10) / 10,
          lineHeight: draft.lineHeight,
          spaceBeforePt: draft.paragraphSpacingBeforePt ?? 0,
        },
      };

      await handleSaveDocumentModel(nextModel);
      editorRef.current?.applyParagraphAndPageLayout(draft);
    },
    [activeChapter, handleSaveDocumentModel, handleUpdateSettings]
  );

  const handleUpdateChapterDriveLink = useCallback(
    async (
      chapterId: string,
      driveMeta: {
        driveDocId?: string;
        driveDocName?: string;
        driveDocMimeType?: string;
        driveAutoSave?: boolean;
        driveLastSyncedAt?: string;
      } | null
    ) => {
      const target = bundle?.chapters.find((c) => c.id === chapterId);
      if (!target || !settings) return;
      const baseModel: DocumentModel = target.documentModel ?? {
        sections: [createDefaultSectionConfig(settings, 0)],
        styles: [],
        tocEntries: [],
        footnotes: [],
        sourceFormat: 'google-docs',
      };
      const nextModel: DocumentModel = {
        ...baseModel,
        driveDocId: driveMeta?.driveDocId,
        driveDocName: driveMeta?.driveDocName,
        driveDocMimeType: driveMeta?.driveDocMimeType,
        driveAutoSave: driveMeta?.driveAutoSave,
        driveLastSyncedAt: driveMeta?.driveLastSyncedAt,
      };
      await fetch(`/api/chapters/${chapterId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentModel: nextModel }),
      });
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              chapters: prev.chapters.map((c) =>
                c.id === chapterId ? { ...c, documentModel: nextModel } : c
              ),
            }
          : prev
      );
    },
    [bundle?.chapters, settings]
  );

  const handleUpdateProjectDriveSync = useCallback(
    async (driveSync: ProjectDriveSync | null) => {
      if (!bundle) return;
      const res = await fetch(`/api/projects/${bundle.project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driveSync }),
      });
      if (res.ok) {
        setBundle((prev) =>
          prev
            ? { ...prev, project: { ...prev.project, driveSync } }
            : prev
        );
        loadProjectsList().catch(() => {});
      }
    },
    [bundle, loadProjectsList]
  );

  const handleApplyStyleGlobally = useCallback(
    (styleId: LiteraryStyleId) => {
      const ed = editorRef.current?.getEditor();
      const style = styles.find((s) => s.id === styleId);
      if (!ed || !style) return;
      ed.chain()
        .focus()
        .selectAll()
        .setFontFamily(style.fontFamily)
        .setFontSize(style.fontSize)
        .updateAttributes('paragraph', {
          lineHeight: String(style.lineHeight),
          lineRule: 'auto',
          textIndent: style.textIndent,
          marginBottom: style.marginBottom,
          literaryStyle: styleId,
        })
        .run();
    },
    [styles]
  );

  const handleSelectChapter = useCallback(
    (chapterId: string, jumpOffset?: number, jumpOffsetEnd?: number) => {
      if (!bundle) return;
      const target = bundle.chapters.find((c) => c.id === chapterId);
      if (!target) return;
      if (chapterId !== activeChapterIdRef.current) {
        void flushPendingSave().then(() => flushPendingCloudSync());
      }
      setActiveChapterId(chapterId);
      setCanonicalText(target.contentText || '');
      lastWordCountRef.current = target.wordCount ?? 0;
      setDismissedMissingFontsBanner('');
      if (typeof jumpOffset === 'number') {
        window.setTimeout(() => {
          editorRef.current?.jumpToOffset(jumpOffset, jumpOffsetEnd);
        }, 120);
      }
    },
    [bundle, flushPendingCloudSync, flushPendingSave]
  );

  const handleImportChapterIntoProject = useCallback(
    async (
      title: string,
      html: string,
      documentModel?: DocumentModel,
      docxReport?: DocxImportReport
    ) => {
      if (!bundle) return;
      const volumeId = bundle.volumes[0]?.id;
      if (!volumeId) return;

      const persisted = await persistImportedMediaAssets(bundle.project.id, html, documentModel);
      const plainText = htmlToStructuredPlainText(persisted.html);

      // If the project only has the untouched default blank/placeholder "Capítulo 1",
      // replace it in place instead of keeping an unwanted empty "Capítulo 1".
      const onlyChapter = bundle.chapters.length === 1 ? bundle.chapters[0] : null;
      const onlyTextNorm = (onlyChapter?.contentText || '').replace(/\s+/g, ' ').trim();
      const isUntouchedPlaceholder =
        Boolean(onlyChapter) &&
        onlyChapter!.title === 'Capítulo 1' &&
        (onlyTextNorm === '' ||
          onlyTextNorm === 'Capítulo 1 Comece aqui o primeiro capítulo do seu romance.');

      if (isUntouchedPlaceholder && onlyChapter) {
        const patchRes = await fetch(`/api/chapters/${onlyChapter.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            contentHtml: persisted.html,
            contentText: plainText,
            wordCount: countWords(plainText),
            documentModel: persisted.documentModel ?? null,
          }),
        });
        if (!patchRes.ok) {
          throw new Error(`Falha ao gravar documento importado (HTTP ${patchRes.status}).`);
        }
        editorRef.current?.getEditor()?.commands.setContent(persisted.html, { emitUpdate: false });
        const syncedText = editorRef.current?.getPlainText() ?? plainText;
        setCanonicalText(syncedText);
        await refreshActiveBundle(onlyChapter.id, { preserveLiveEditorText: true });
        const postRefreshText = editorRef.current?.getPlainText();
        if (postRefreshText !== undefined) setCanonicalText(postRefreshText);
        if (docxReport) setImportReport(docxReport);
        return;
      }

      const res = await fetch('/api/chapters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: bundle.project.id,
          volumeId,
          title,
          contentHtml: persisted.html,
          contentText: plainText,
          documentModel: persisted.documentModel ?? null,
        }),
      });
      if (!res.ok) {
        throw new Error(`Falha ao criar capítulo importado (HTTP ${res.status}).`);
      }
      const created = await res.json();
      const newChapterId: string | undefined = created?.id || created?.chapter?.id;
      await refreshActiveBundle(newChapterId);
      if (docxReport) setImportReport(docxReport);
    },
    [bundle, persistImportedMediaAssets, refreshActiveBundle]
  );

  const handleReplaceChapterContent = useCallback(
    async (chapterId: string, html: string, documentModel?: DocumentModel) => {
      const persisted = bundle?.project.id
        ? await persistImportedMediaAssets(bundle.project.id, html, documentModel)
        : { html, documentModel };
      const plainText = htmlToStructuredPlainText(persisted.html);
      const res = await fetch(`/api/chapters/${chapterId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contentHtml: persisted.html,
          contentText: plainText,
          wordCount: countWords(plainText),
          ...(persisted.documentModel ? { documentModel: persisted.documentModel } : {}),
        }),
      });
      if (!res.ok) {
        throw new Error(`Falha ao substituir conteúdo do capítulo (HTTP ${res.status}).`);
      }
      if (chapterId === activeChapterId) {
        editorRef.current?.getEditor()?.commands.setContent(persisted.html, { emitUpdate: false });
        const syncedText = editorRef.current?.getPlainText() ?? plainText;
        setCanonicalText(syncedText);
      }
      await refreshActiveBundle(chapterId, { preserveLiveEditorText: chapterId === activeChapterId });
      if (chapterId === activeChapterId) {
        const postRefreshText = editorRef.current?.getPlainText();
        if (postRefreshText !== undefined) setCanonicalText(postRefreshText);
      }
    },
    [activeChapterId, bundle?.project.id, persistImportedMediaAssets, refreshActiveBundle]
  );

  const handleAddToDictionary = useCallback(
    async (word: string) => {
      if (!bundle || !settings) return;
      const clean = word.trim();
      if (!clean) return;
      const prevDict = bundle.personalDictionary;
      const nextEntry = { word: clean, language: settings.language };
      const alreadyPresent = prevDict.some((d) => d.word.toLowerCase() === clean.toLowerCase());
      const nextDict = alreadyPresent ? prevDict : [...prevDict, nextEntry];

      setBundle((prev) => (prev ? { ...prev, personalDictionary: nextDict } : prev));
      clearCacheAndReanalyze({
        personalWords: nextDict.map((d) => d.word),
        text: editorRef.current?.getPlainText() ?? canonicalText,
      });

      try {
        const res = await fetch('/api/dictionary/personal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(nextEntry),
        });
        if (!res.ok) {
          setBundle((prev) => (prev ? { ...prev, personalDictionary: prevDict } : prev));
          clearCacheAndReanalyze({
            personalWords: prevDict.map((d) => d.word),
            text: editorRef.current?.getPlainText() ?? canonicalText,
          });
        }
      } catch {
        setBundle((prev) => (prev ? { ...prev, personalDictionary: prevDict } : prev));
        clearCacheAndReanalyze({
          personalWords: prevDict.map((d) => d.word),
          text: editorRef.current?.getPlainText() ?? canonicalText,
        });
      }
    },
    [bundle, settings, canonicalText, clearCacheAndReanalyze]
  );

  const handleRegisterProperName = useCallback(
    async (term: string, category: NamedEntityCategory): Promise<{ ok: boolean; error?: string }> => {
      if (!bundle) {
        return { ok: false, error: 'Nenhum projeto ativo.' };
      }
      const cleanTerm = term.trim();
      if (!cleanTerm) {
        return { ok: false, error: 'Informe um termo válido.' };
      }

      const prevEntities = bundle.namedEntities;
      const optimisticId = `tmp-ne-${Date.now()}`;
      const optimisticEntity = {
        id: optimisticId,
        projectId: bundle.project.id,
        term: cleanTerm,
        officialSpelling: cleanTerm,
        category,
        variations: [],
        notes: 'Cadastrado pelo editor',
        approved: true,
        caseSensitive: false,
        createdAt: new Date().toISOString(),
      };
      const nextOptimistic = prevEntities.some(
        (e) => e.term.trim().toLowerCase() === cleanTerm.toLowerCase() && e.approved
      )
        ? prevEntities
        : [...prevEntities, optimisticEntity];

      setBundle((prev) => (prev ? { ...prev, namedEntities: nextOptimistic } : prev));
      clearCacheAndReanalyze({
        namedEntities: nextOptimistic,
        text: editorRef.current?.getPlainText() ?? canonicalText,
      });

      try {
        const res = await fetch('/api/named-entities', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectId: bundle.project.id,
            term: cleanTerm,
            officialSpelling: cleanTerm,
            category,
            variations: [],
            approved: true,
            notes: 'Cadastrado pelo editor',
          }),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          setBundle((prev) => (prev ? { ...prev, namedEntities: prevEntities } : prev));
          clearCacheAndReanalyze({
            namedEntities: prevEntities,
            text: editorRef.current?.getPlainText() ?? canonicalText,
          });
          return {
            ok: false,
            error: errBody.error || `Erro HTTP ${res.status} ao cadastrar nome próprio.`,
          };
        }
        const savedEntity = await res.json();
        setBundle((prev) => {
          if (!prev) return prev;
          const withoutTemp = prev.namedEntities.filter((e) => e.id !== optimisticId);
          const exists = withoutTemp.some((e) => e.id === savedEntity.id);
          const reconciled = exists
            ? withoutTemp.map((e) => (e.id === savedEntity.id ? savedEntity : e))
            : [...withoutTemp, savedEntity];
          return { ...prev, namedEntities: reconciled };
        });
        return { ok: true };
      } catch (err) {
        setBundle((prev) => (prev ? { ...prev, namedEntities: prevEntities } : prev));
        clearCacheAndReanalyze({
          namedEntities: prevEntities,
          text: editorRef.current?.getPlainText() ?? canonicalText,
        });
        return {
          ok: false,
          error: (err as Error).message || 'Falha de rede ao cadastrar nome próprio.',
        };
      }
    },
    [bundle, canonicalText, clearCacheAndReanalyze]
  );

  // Loading state
  if (!settings) {
    return (
      <div className="nf-bg-app flex h-screen items-center justify-center text-sm nf-muted-text">
        Carregando NovelForge...
      </div>
    );
  }

  // Project Library Screen
  if (!bundle || !activeChapter) {
    return (
      <>
        <ProjectHome
          projects={projects}
          onOpenProject={(id) => openProject(id)}
          onCreateProject={handleCreateProject}
          onImportAsProject={handleImportAsProject}
          onImportProjectBundleFromDrive={handleImportProjectBundleFromDrive}
          onRenameProject={handleRenameProject}
          onDeleteProject={handleDeleteProject}
          onOpenSettings={() => setShowHomeSettings(true)}
        />
        {showHomeSettings && (
          <SettingsModal
            projectId=""
            initialTab="typography"
            settings={settings}
            styles={styles}
            personalDictionary={[]}
            onUpdateSettings={handleUpdateSettings}
            onUpdateStyles={handleUpdateStyles}
            onAddPersonalWord={async () => {}}
            onRemovePersonalWord={async () => {}}
            onClose={() => setShowHomeSettings(false)}
          />
        )}
      </>
    );
  }

  const totalBookWords = bundle.chapters.reduce((sum, ch) => sum + (ch.wordCount || 0), 0);
  const usingFocusedSectionCount =
    bundle.project.structureType !== 'chapters' && Boolean(focusedSectionStats?.hasSections);
  const displayedChapterWords = usingFocusedSectionCount
    ? focusedSectionStats!.wordCount
    : activeChapter.wordCount;
  const showSidebars = !viewport.isMobileLayout && mode !== 'focus' && mode !== 'fullscreen';
  const totalReviewCount = analysis
    ? analysis.spellIssues.length +
      analysis.grammarIssues.length +
      (analysis.repetitionGroups?.length ?? analysis.repetitions.length) +
      analysis.vices.length
    : 0;

  return (
    <div className="nf-bg-app flex h-dvh flex-col overflow-hidden text-[var(--nf-text)]">
      {/* Mobile Compact App Bar (Touch-First Android / Smartphone / Portrait Tablet) */}
      {viewport.isMobileLayout && mode !== 'focus' && (
        <header className="no-print nf-surface nf-border nf-pt-safe flex shrink-0 items-center justify-between gap-2 border-b px-2 py-1.5 text-xs">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <button
              type="button"
              title="Voltar para a biblioteca"
              aria-label="Voltar para a biblioteca"
              onClick={() => handleReturnHome()}
              className="nf-muted-text flex h-10 w-10 shrink-0 items-center justify-center rounded-lg active:bg-[var(--nf-elevated)]"
            >
              <Home className="h-4.5 w-4.5" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-semibold leading-tight text-[var(--nf-text)]">
                {bundle.project.name}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] nf-muted-text">
                <span className="truncate">{activeChapter.title}</span>
                <span>·</span>
                <span className="shrink-0">
                  {saveState === 'saving' ? 'Salvando...' : saveState === 'unsaved' ? 'Alterado' : 'Salvo'}
                </span>
                <span className="shrink-0 font-mono-tabular">
                  · {displayedChapterWords.toLocaleString('pt-BR')} pal.
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {(timerState.running || timerElapsedSec > 0) && (
              <button
                type="button"
                onClick={openProductivityModal}
                title="Cronômetro ativo (toque para abrir metas)"
                className="nf-border inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-mono-tabular text-[var(--nf-text)] active:bg-[var(--nf-elevated)]"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    timerState.running ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span>{formatTimerClock(timerElapsedSec)}</span>
              </button>
            )}
            <button
              type="button"
              title="Exportar / Compartilhar"
              aria-label="Exportar ou compartilhar"
              onClick={() => setShowExport(true)}
              className="nf-muted-text flex h-10 w-10 shrink-0 items-center justify-center rounded-lg active:bg-[var(--nf-elevated)]"
            >
              <Download className="h-4 w-4" />
            </button>
          </div>
        </header>
      )}

      {/* Desktop Top Editorial Command Bar */}
      {!viewport.isMobileLayout && mode !== 'focus' && (
        <header className="no-print nf-surface nf-border flex h-11 shrink-0 items-center justify-between gap-2 border-b px-3 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              title={leftOpen ? 'Recolher painel esquerdo' : 'Abrir painel esquerdo'}
              onClick={() => setLeftOpen((v) => !v)}
              className="nf-muted-text rounded p-1.5 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
            >
              {leftOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
            </button>
            <button
              type="button"
              title="Voltar para a tela inicial"
              aria-label="Voltar para a tela inicial"
              onClick={() => handleReturnHome()}
              className="nf-muted-text inline-flex items-center gap-1 rounded px-1.5 py-1 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
            >
              <Home className="h-3.5 w-3.5" />
            </button>
            <span className="h-3.5 w-px bg-[var(--nf-border)]" aria-hidden="true" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate font-semibold">{bundle.project.name}</span>
                <span className="nf-muted-text">/</span>
                <span className="nf-muted-text truncate">{activeChapter.title}</span>
              </div>
            </div>
            <span className="nf-muted-text hidden text-[10px] sm:inline">
              · {saveState === 'saving' ? 'Salvando...' : saveState === 'unsaved' ? 'Alterado' : 'Salvo'}
            </span>
          </div>

          {/* Writing Mode Switcher */}
          <div className="nf-surface-alt nf-border hidden items-center gap-0.5 rounded-lg border p-0.5 md:flex">
            {(
              [
                { id: 'writing' as const, label: 'Escrita', icon: PenLine },
                { id: 'review' as const, label: 'Revisão', icon: Sparkles },
                { id: 'reading' as const, label: 'Leitura', icon: Eye },
                { id: 'focus' as const, label: 'Foco', icon: Focus },
              ]
            ).map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMode(m.id);
                    if (m.id === 'review') setRightOpen(true);
                  }}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[#477DAA] text-[#E8EDF3]'
                      : 'nf-muted-text hover:text-[var(--nf-text)]'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-1">
            <div className="nf-border hidden items-center gap-0.5 rounded border px-1 py-0.5 lg:flex">
              <button
                type="button"
                title="Diminuir zoom"
                onClick={() => setZoomPercent((z) => Math.max(60, z - 10))}
                className="nf-muted-text rounded p-0.5 hover:text-[var(--nf-text)]"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-9 text-center font-mono-tabular text-[10px]">{zoomPercent}%</span>
              <button
                type="button"
                title="Aumentar zoom"
                onClick={() => setZoomPercent((z) => Math.min(180, z + 10))}
                className="nf-muted-text rounded p-0.5 hover:text-[var(--nf-text)]"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              title="Mostrar/ocultar régua"
              onClick={() => {
                const next = !showRuler;
                setShowRuler(next);
                handleUpdateSettings({ showRuler: next }).catch(() => {});
              }}
              className={`rounded p-1.5 ${
                showRuler
                  ? 'bg-[#242B35] text-[#78B5C8]'
                  : 'nf-muted-text hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]'
              }`}
            >
              <Ruler className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              title="Atualizar ou configurar sumário"
              onClick={() => editorRef.current?.openTocModal()}
              className="nf-border nf-muted-text hidden items-center gap-1 rounded border px-2 py-1 text-[11px] hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)] xl:inline-flex"
            >
              <ListTree className="h-3.5 w-3.5 text-[#78B5C8]" />
              Sumário
            </button>

            <button
              type="button"
              title="Layout de Página, Margens e Parágrafos"
              onClick={() => {
                setSettingsInitialTab('layout');
                setShowSettings(true);
              }}
              className="nf-muted-text rounded p-1.5 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
            >
              <Layers className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              title={
                cloudSyncState === 'needs_auth'
                  ? 'Google Drive — clique para reconectar e retomar sincronização automática'
                  : cloudSyncState === 'error'
                    ? `Google Drive — erro na última sincronização: ${cloudSyncError || 'tente novamente'}`
                    : cloudSyncState === 'syncing'
                      ? 'Google Drive — enviando alterações...'
                      : bundle.project.driveSync?.autoSaveEnabled || activeChapter.documentModel?.driveAutoSave
                        ? 'Google Docs & Drive (Atualização automática ativa)'
                        : 'Google Docs & Drive'
              }
              onClick={() => setShowGoogleDocs(true)}
              className={`relative inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-[11px] hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)] ${
                cloudSyncState === 'needs_auth'
                  ? 'text-amber-400'
                  : cloudSyncState === 'error'
                    ? 'text-rose-400'
                    : bundle.project.driveSync?.autoSaveEnabled || activeChapter.documentModel?.driveAutoSave
                      ? 'text-sky-400'
                      : 'nf-muted-text'
              }`}
            >
              <Cloud className="h-3.5 w-3.5 shrink-0" />
              {(bundle.project.driveSync?.autoSaveEnabled ||
                activeChapter.documentModel?.driveAutoSave ||
                cloudSyncState === 'error' ||
                cloudSyncState === 'needs_auth') && (
                <span className="hidden items-center gap-1 font-medium sm:inline-flex">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      cloudSyncState === 'needs_auth'
                        ? 'bg-amber-400'
                        : cloudSyncState === 'error'
                          ? 'bg-rose-400'
                          : cloudSyncState === 'syncing'
                            ? 'animate-pulse bg-sky-400'
                            : 'bg-emerald-400'
                    }`}
                  />
                  <span>
                    {cloudSyncState === 'needs_auth'
                      ? 'Reconectar Drive'
                      : cloudSyncState === 'error'
                        ? 'Erro Drive'
                        : cloudSyncState === 'syncing'
                          ? 'Salvando no Drive...'
                          : cloudSyncState === 'synced' && lastCloudSyncAt
                            ? `Drive ${new Date(lastCloudSyncAt).toLocaleTimeString('pt-BR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}`
                            : 'Drive ativo'}
                  </span>
                </span>
              )}
            </button>

            <button
              type="button"
              title="Importar / Exportar (DOCX, PDF, ODT, RTF, MD, TXT)"
              onClick={() => setShowExport(true)}
              className="nf-muted-text rounded p-1.5 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
            >
              <Download className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              title="Produtividade & Metas"
              onClick={openProductivityModal}
              className={`relative rounded p-1.5 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)] ${
                timerState.running ? 'text-emerald-400' : 'nf-muted-text'
              }`}
            >
              <Target className="h-3.5 w-3.5" />
              {(timerState.running || timerElapsedSec > 0) && (
                <span
                  className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${
                    timerState.running ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
              )}
            </button>

            <button
              type="button"
              title="Configurações"
              onClick={() => {
                setSettingsInitialTab('typography');
                setShowSettings(true);
              }}
              className="nf-muted-text rounded p-1.5 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              title={mode === 'fullscreen' ? 'Sair de tela cheia' : 'Tela cheia'}
              onClick={() => setMode((m) => (m === 'fullscreen' ? 'writing' : 'fullscreen'))}
              className="nf-muted-text rounded p-1.5 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
            >
              {mode === 'fullscreen' ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>

            {!rightOpen && (
              <button
                type="button"
                title="Abrir Assistente Literário"
                onClick={() => setRightOpen(true)}
                className="nf-muted-text rounded p-1.5 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
              >
                <PanelRightOpen className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>
      )}

      {/* Focus mode exit pill */}
      {mode === 'focus' && (
        <button
          type="button"
          onClick={() => setMode('writing')}
          className="nf-modal-glass fixed right-4 top-4 z-50 rounded-lg px-3 py-1.5 text-xs font-medium hover:border-[#5D91BC]"
        >
          Sair do Modo Foco (Esc)
        </button>
      )}

      {/* Explicit Missing Document Fonts Banner (never silently substituting!) */}
      {missingDocumentFonts.length > 0 &&
        dismissedMissingFontsBanner !== activeChapter.id &&
        mode !== 'focus' && (
          <div className="no-print nf-border flex flex-wrap items-center justify-between gap-2 border-b bg-[#242B35] px-4 py-1.5 text-[11px]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#78B5C8]" />
              <span>
                Este documento usa fonte(s) não instalada(s) neste dispositivo:{' '}
                <strong>{missingDocumentFonts.join(', ')}</strong>. A referência original foi mantida sem substituição silenciosa.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => editorRef.current?.openFontPicker()}
                className="inline-flex items-center gap-1 rounded bg-[#477DAA] px-2.5 py-0.5 text-[11px] font-medium text-[#E8EDF3] hover:bg-[#5D91BC]"
              >
                <Type className="h-3 w-3" />
                Escolher substituta ou importar fonte
              </button>
              <button
                type="button"
                onClick={() => setDismissedMissingFontsBanner(activeChapter.id)}
                className="nf-muted-text hover:text-[var(--nf-text)]"
              >
                Fechar
              </button>
            </div>
          </div>
        )}

      {/* Main 3-Column Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {showSidebars && leftOpen && (
          <LeftSidebar
            project={bundle.project}
            volumes={bundle.volumes}
            chapters={bundle.chapters}
            scenes={bundle.scenes}
            characters={bundle.characters}
            namedEntities={bundle.namedEntities}
            personalWords={personalWords}
            worldbuilding={bundle.worldbuilding}
            timeline={bundle.timeline}
            notes={bundle.notes}
            bookmarks={bundle.bookmarks}
            versions={bundle.versions}
            revisionComments={bundle.revisionComments}
            activeChapterId={activeChapter.id}
            activeTab={leftTab}
            headingLocations={paginationSnap?.headingLocations ?? []}
            onJumpToPmPos={(pos) => editorRef.current?.jumpToPmPos(pos)}
            onChangeTab={setLeftTab}
            onBackToLibrary={() => {
              setBundle(null);
              loadProjectsList();
            }}
            onSelectChapter={handleSelectChapter}
            onCreateVolume={async (title) => {
              await fetch('/api/volumes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ projectId: bundle.project.id, title }),
              });
              await refreshActiveBundle();
            }}
            onCreateChapter={async (volumeId, title) => {
              const res = await fetch('/api/chapters', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ projectId: bundle.project.id, volumeId, title }),
              });
              if (res.ok) {
                const data = await res.json();
                await refreshActiveBundle(data.chapter?.id);
              }
            }}
            onRenameChapter={async (chapterId, title) => {
              await fetch(`/api/chapters/${chapterId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title }),
              });
              await refreshActiveBundle();
            }}
            onDuplicateChapter={async (chapterId) => {
              const res = await fetch(`/api/chapters/${chapterId}/duplicate`, { method: 'POST' });
              if (res.ok) {
                const data = await res.json();
                await refreshActiveBundle(data.chapter?.id);
              }
            }}
            onDeleteChapter={async (chapterId) => {
              await fetch(`/api/chapters/${chapterId}`, { method: 'DELETE' });
              await refreshActiveBundle();
            }}
            onSplitChapter={async () => {
              const split = editorRef.current?.splitAtCursor();
              if (!split) return;
              await fetch(`/api/chapters/${activeChapter.id}/split`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  firstHtml: split.firstHtml,
                  secondHtml: split.secondHtml,
                  newTitle: `${activeChapter.title} (Parte 2)`,
                }),
              });
              await refreshActiveBundle();
            }}
            onMergeNextChapter={async (chapterId) => {
              await fetch(`/api/chapters/${chapterId}/merge-next`, { method: 'POST' });
              await refreshActiveBundle(chapterId);
            }}
            onReorderChapters={async (items) => {
              await fetch('/api/chapters/reorder', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ items }),
              });
              await refreshActiveBundle();
            }}
            onCreateScene={async (chapterId, title) => {
              await fetch('/api/scenes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ chapterId, title }),
              });
              await refreshActiveBundle();
            }}
            onSaveCharacter={async (char) => {
              if (char.id) {
                await fetch(`/api/characters/${char.id}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(char),
                });
              } else {
                await fetch('/api/characters', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(char),
                });
              }
              await refreshActiveBundle();
            }}
            onDeleteCharacter={async (id) => {
              await fetch(`/api/characters/${id}`, { method: 'DELETE' });
              await refreshActiveBundle();
            }}
            onCreateEntity={async (input) => {
              const res = await fetch('/api/named-entities', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ projectId: bundle.project.id, ...input }),
              });
              if (!res.ok) {
                const errBody = await res.json().catch(() => ({}));
                throw new Error(errBody.error || 'Falha ao cadastrar nome próprio.');
              }
              const saved = await res.json();
              const nextEntities = [...bundle.namedEntities, saved];
              setBundle((prev) => (prev ? { ...prev, namedEntities: nextEntities } : prev));
              clearCacheAndReanalyze({
                namedEntities: nextEntities,
                text: editorRef.current?.getPlainText() ?? canonicalText,
              });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onUpdateEntity={async (id, input) => {
              const res = await fetch(`/api/named-entities/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(input),
              });
              if (!res.ok) {
                const errBody = await res.json().catch(() => ({}));
                throw new Error(errBody.error || 'Falha ao atualizar nome próprio.');
              }
              const updated = await res.json().catch(() => null);
              const nextEntities = bundle.namedEntities.map((e) =>
                e.id === id ? (updated && updated.id ? updated : { ...e, ...input }) : e
              );
              setBundle((prev) => (prev ? { ...prev, namedEntities: nextEntities } : prev));
              clearCacheAndReanalyze({
                namedEntities: nextEntities,
                text: editorRef.current?.getPlainText() ?? canonicalText,
              });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onDeleteEntity={async (id) => {
              await fetch(`/api/named-entities/${id}`, { method: 'DELETE' });
              const nextEntities = bundle.namedEntities.filter((e) => e.id !== id);
              setBundle((prev) => (prev ? { ...prev, namedEntities: nextEntities } : prev));
              clearCacheAndReanalyze({
                namedEntities: nextEntities,
                text: editorRef.current?.getPlainText() ?? canonicalText,
              });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onImportEntities={async (items) => {
              const res = await fetch('/api/named-entities/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ projectId: bundle.project.id, items }),
              });
              if (!res.ok) {
                const errBody = await res.json().catch(() => ({}));
                throw new Error(errBody.error || 'Falha ao importar nomes próprios.');
              }
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
              clearCacheAndReanalyze({ text: editorRef.current?.getPlainText() ?? canonicalText });
            }}
            onJumpToTermInSearch={(term) => {
              setSearchQuery(term);
              setShowFindReplace(true);
            }}
            onSaveWorldEntry={async (entry) => {
              if (entry.id) {
                await fetch(`/api/worldbuilding/${entry.id}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(entry),
                });
              } else {
                await fetch('/api/worldbuilding', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(entry),
                });
              }
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onDeleteWorldEntry={async (id) => {
              await fetch(`/api/worldbuilding/${id}`, { method: 'DELETE' });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onCreateTimelineEvent={async (ev) => {
              await fetch('/api/timeline', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(ev),
              });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onDeleteTimelineEvent={async (id) => {
              await fetch(`/api/timeline/${id}`, { method: 'DELETE' });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onCreateNote={async (note) => {
              await fetch('/api/notes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(note),
              });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onDeleteNote={async (id) => {
              await fetch(`/api/notes/${id}`, { method: 'DELETE' });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onDeleteBookmark={async (id) => {
              await fetch(`/api/bookmarks/${id}`, { method: 'DELETE' });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onToggleCommentResolved={async (id, resolved) => {
              await fetch(`/api/revision-comments/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ resolved }),
              });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onCreateVersionSnapshot={async (label) => {
              await fetch(`/api/chapters/${activeChapter.id}/versions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ label }),
              });
              await refreshActiveBundle();
            }}
            onRestoreVersion={async (versionId) => {
              const res = await fetch(`/api/versions/${versionId}/restore`, { method: 'POST' });
              if (res.ok) {
                const data = await res.json();
                if (data.chapter?.contentHtml) {
                  editorRef.current?.getEditor()?.commands.setContent(data.chapter.contentHtml, { emitUpdate: false });
                  setCanonicalText(editorRef.current?.getPlainText() ?? data.chapter.contentText ?? '');
                }
                await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
                const postRestoreText = editorRef.current?.getPlainText();
                if (postRestoreText !== undefined) setCanonicalText(postRestoreText);
              }
            }}
          />
        )}

        {/* Center Paginated Paper Canvas */}
        <main className="min-w-0 flex-1 overflow-hidden">
          <NovelEditor
            ref={editorRef}
            projectId={bundle.project.id}
            bookTitle={bundle.project.name}
            chapter={activeChapter}
            chapters={bundle.chapters}
            settings={settings}
            styles={styles}
            mode={mode}
            zoomPercent={zoomPercent}
            showRuler={showRuler}
            isMobileLayout={viewport.isMobileLayout}
            mobileViewMode={mobileViewMode}
            onChangeMobileViewMode={setMobileViewMode}
            onChangeZoom={setZoomPercent}
            searchQuery={searchQuery}
            analysis={analysis}
            namedEntities={bundle.namedEntities}
            onContentChange={handleContentChange}
            onCanonicalTextReady={(chId, text) => {
              if (chId === activeChapter.id) setCanonicalText(text);
            }}
            onPaginationChange={setPaginationSnap}
            onPageRangesChange={setPageRanges}
            onAddToDictionary={handleAddToDictionary}
            onRegisterProperName={handleRegisterProperName}
            onAddAvoidWord={async (word) => {
              const res = await fetch('/api/habits', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  projectId: bundle.project.id,
                  term: word,
                  category: 'Termo Proibido',
                  severity: 'medium',
                  suggestion: 'Termo adicionado à lista de vícios/evitar',
                  isRegex: false,
                }),
              });
              if (res.ok) {
                const created = await res.json().catch(() => null);
                const habitObj = created?.habit || created;
                if (habitObj?.id) {
                  const nextHabits = [...bundle.habits, habitObj];
                  setBundle((prev) => (prev ? { ...prev, habits: nextHabits } : prev));
                  clearCacheAndReanalyze({
                    habits: nextHabits,
                    text: editorRef.current?.getPlainText() ?? canonicalText,
                  });
                }
              }
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onIgnoreOnce={async (ruleKey, excerpt) => {
              const optimisticRule = { id: `tmp-${Date.now()}`, rule_key: ruleKey, context_excerpt: excerpt || '' };
              const nextIgnored = bundle.ignoredRules.some((r) => r.rule_key === ruleKey)
                ? bundle.ignoredRules
                : [...bundle.ignoredRules, optimisticRule];
              setBundle((prev) => (prev ? { ...prev, ignoredRules: nextIgnored } : prev));
              clearCacheAndReanalyze({
                ignoredRuleKeys: nextIgnored.map((r) => r.rule_key),
                text: editorRef.current?.getPlainText() ?? canonicalText,
              });
              await fetch('/api/ignored-rules', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  projectId: bundle.project.id,
                  ruleKey,
                  contextExcerpt: excerpt || '',
                }),
              });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onIgnoreAll={async (word) => {
              const next = Array.from(new Set([...(settings.ignoredWords || []), word.toLowerCase()]));
              const nextSettings = { ...settings, ignoredWords: next };
              setSettings(nextSettings);
              clearCacheAndReanalyze({
                settings: nextSettings,
                text: editorRef.current?.getPlainText() ?? canonicalText,
              });
              await handleUpdateSettings({ ignoredWords: next });
            }}
            onUpdateSettings={handleUpdateSettings}
            onAddNote={async (excerpt) => {
              await fetch('/api/notes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  projectId: bundle.project.id,
                  targetType: 'chapter',
                  targetId: activeChapter.id,
                  title: 'Anotação de trecho',
                  content: excerpt,
                  color: 'slate',
                }),
              });
              setLeftTab('notes');
              setLeftOpen(true);
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onAddBookmark={async (excerpt, offset) => {
              await fetch('/api/bookmarks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  projectId: bundle.project.id,
                  chapterId: activeChapter.id,
                  label: excerpt.slice(0, 40) || 'Marcador',
                  excerpt,
                  positionOffset: offset,
                }),
              });
              setLeftTab('notes');
              setLeftOpen(true);
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onOpenFindReplace={(q) => {
              if (q !== undefined) setSearchQuery(q);
              setShowFindReplace(true);
            }}
            onApplyStyleGlobally={handleApplyStyleGlobally}
            onSubstituteDocumentFont={handleSubstituteDocumentFont}
            onAdvanceNextChapter={() => {
              const sorted = [...bundle.chapters].sort((a, b) => a.sortOrder - b.sortOrder);
              const idx = sorted.findIndex((c) => c.id === activeChapter.id);
              if (idx >= 0 && idx < sorted.length - 1) {
                handleSelectChapter(sorted[idx + 1].id);
              }
            }}
            onTocRemoved={handleTocRemoved}
            onFocusedSectionStatsChange={setFocusedSectionStats}
          />
        </main>

        {/* Right Literary Assistant Panel */}
        {showSidebars && rightOpen && (
          <LiteraryAssistantPanel
            width={rightWidth}
            onResizeWidth={(w) => {
              setRightWidth(w);
              handleUpdateSettings({ assistantPanelWidth: w }).catch(() => {});
            }}
            onCollapse={() => setRightOpen(false)}
            activeTab={assistantTab}
            onChangeTab={setAssistantTab}
            analysis={analysis}
            isAnalyzing={isAnalyzing}
            dictReady={dictReady}
            chapters={bundle.chapters}
            activeChapterId={activeChapter.id}
            settings={settings}
            habits={bundle.habits}
            aiInitialExcerpt={aiExcerpt}
            onUpdateSettings={handleUpdateSettings}
            onJumpToOffset={(from, to) => editorRef.current?.jumpToOffset(from, to)}
            onReplaceOffset={(from, to, replacement, expectedText) =>
              editorRef.current?.replaceRangeByTextOffset(from, to, replacement, expectedText)
            }
            onAddToDictionary={handleAddToDictionary}
            onRegisterProperName={handleRegisterProperName}
            onIgnoreRule={async (ruleKey, excerpt) => {
              const optimisticRule = { id: `tmp-${Date.now()}`, rule_key: ruleKey, context_excerpt: excerpt || '' };
              const nextIgnored = bundle.ignoredRules.some((r) => r.rule_key === ruleKey)
                ? bundle.ignoredRules
                : [...bundle.ignoredRules, optimisticRule];
              setBundle((prev) => (prev ? { ...prev, ignoredRules: nextIgnored } : prev));
              clearCacheAndReanalyze({
                ignoredRuleKeys: nextIgnored.map((r) => r.rule_key),
                text: editorRef.current?.getPlainText() ?? canonicalText,
              });
              await fetch('/api/ignored-rules', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  projectId: bundle.project.id,
                  ruleKey,
                  contextExcerpt: excerpt || '',
                }),
              });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onIgnoreWord={async (word) => {
              const next = Array.from(new Set([...(settings.ignoredWords || []), word.toLowerCase()]));
              const nextSettings = { ...settings, ignoredWords: next };
              setSettings(nextSettings);
              clearCacheAndReanalyze({
                settings: nextSettings,
                text: editorRef.current?.getPlainText() ?? canonicalText,
              });
              await handleUpdateSettings({ ignoredWords: next });
            }}
            onCreateHabit={async (habit) => {
              const res = await fetch('/api/habits', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ projectId: bundle.project.id, ...habit }),
              });
              if (res.ok) {
                const created = await res.json().catch(() => null);
                const habitObj = created?.habit || created;
                if (habitObj?.id) {
                  const nextHabits = [...bundle.habits, habitObj];
                  setBundle((prev) => (prev ? { ...prev, habits: nextHabits } : prev));
                  clearCacheAndReanalyze({
                    habits: nextHabits,
                    text: editorRef.current?.getPlainText() ?? canonicalText,
                  });
                }
              }
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onUpdateHabit={async (habit) => {
              const nextHabits = bundle.habits.map((h) => (h.id === habit.id ? habit : h));
              setBundle((prev) => (prev ? { ...prev, habits: nextHabits } : prev));
              clearCacheAndReanalyze({
                habits: nextHabits,
                text: editorRef.current?.getPlainText() ?? canonicalText,
              });
              await fetch(`/api/habits/${habit.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(habit),
              });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onToggleHabit={async (habit) => {
              const nextHabits = bundle.habits.map((h) =>
                h.id === habit.id ? { ...h, enabled: !h.enabled } : h
              );
              setBundle((prev) => (prev ? { ...prev, habits: nextHabits } : prev));
              clearCacheAndReanalyze({
                habits: nextHabits,
                text: editorRef.current?.getPlainText() ?? canonicalText,
              });
              await fetch(`/api/habits/${habit.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ enabled: !habit.enabled }),
              });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onDeleteHabit={async (id) => {
              const nextHabits = bundle.habits.filter((h) => h.id !== id);
              setBundle((prev) => (prev ? { ...prev, habits: nextHabits } : prev));
              clearCacheAndReanalyze({
                habits: nextHabits,
                text: editorRef.current?.getPlainText() ?? canonicalText,
              });
              await fetch(`/api/habits/${id}`, { method: 'DELETE' });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            }}
            onImportHabits={async (items) => {
              await fetch('/api/habits/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ projectId: bundle.project.id, items }),
              });
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
              clearCacheAndReanalyze({ text: editorRef.current?.getPlainText() ?? canonicalText });
            }}
            onGetSelection={() => {
              const sel = editorRef.current?.getSelectedText();
              return sel
                ? { text: sel.text, contextBefore: sel.contextBefore, contextAfter: sel.contextAfter }
                : { text: '', contextBefore: '', contextAfter: '' };
            }}
            onApplyAiSuggestion={(newText) => {
              editorRef.current?.replaceCurrentSelection(newText);
            }}
          />
        )}
      </div>

      {/* Desktop Bottom Editorial Status Bar */}
      {!viewport.isMobileLayout && mode !== 'focus' && (
        <footer className="no-print nf-surface nf-border flex h-7 shrink-0 items-center justify-between border-t px-4 text-[11px] nf-muted-text">
          <div className="flex items-center gap-4 font-mono-tabular">
            <span>
              Página {paginationSnap?.currentPage ?? 1} de {paginationSnap?.totalPages ?? 1}
            </span>
            <span
              title={
                usingFocusedSectionCount
                  ? `Seção em foco: ${focusedSectionStats?.sectionTitle || ''}`
                  : undefined
              }
            >
              Capítulo: {displayedChapterWords.toLocaleString('pt-BR')} palavras
            </span>
            <span className="hidden sm:inline">
              Livro: {totalBookWords.toLocaleString('pt-BR')} / {bundle.project.wordGoal.toLocaleString('pt-BR')} pal.
            </span>
          </div>
          <div className="flex items-center gap-3">
            {analysis && (
              <span className="hidden md:inline font-mono-tabular">
                {analysis.spellIssues.length} ort. · {analysis.grammarIssues.length} gram. ·{' '}
                {analysis.repetitionGroups?.length ?? analysis.repetitions.length} rep.
              </span>
            )}
            <span className="font-mono-tabular">
              Sessão: +{sessionAddedWords} / -{sessionDeletedWords}
            </span>
          </div>
        </footer>
      )}

      {/* Mobile Fixed Thumb-Zone Bottom Navigation Bar (hidden while virtual keyboard is open or in focus mode) */}
      {viewport.isMobileLayout && !viewport.keyboardOpen && mode !== 'focus' && (
        <nav
          aria-label="Navegação do manuscrito"
          className="no-print nf-surface nf-border nf-pb-safe grid shrink-0 grid-cols-4 border-t"
        >
          <button
            type="button"
            onClick={() => {
              setMobileAssistantOpen(false);
              setMobileMenuOpen(false);
              setMobileNavOpen(true);
            }}
            className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium nf-muted-text active:bg-[var(--nf-elevated)] active:text-[var(--nf-text)]"
          >
            <BookOpen className="h-4.5 w-4.5" />
            <span>Livro</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setMobileMenuOpen(false);
              setMobileAssistantOpen(true);
            }}
            className="relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium nf-muted-text active:bg-[var(--nf-elevated)] active:text-[var(--nf-text)]"
          >
            <Sparkles className="h-4.5 w-4.5 text-[#78B5C8]" />
            <span>Revisão</span>
            {totalReviewCount > 0 && (
              <span className="absolute right-3 top-1.5 rounded-full bg-[#477DAA] px-1.5 py-0.2 font-mono-tabular text-[9px] font-semibold text-white">
                {totalReviewCount > 99 ? '99+' : totalReviewCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={openProductivityModal}
            className="relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium nf-muted-text active:bg-[var(--nf-elevated)] active:text-[var(--nf-text)]"
          >
            <Target className={`h-4.5 w-4.5 ${timerState.running ? 'text-emerald-400' : ''}`} />
            <span>Metas</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setMobileAssistantOpen(false);
              setMobileMenuOpen(true);
            }}
            className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium nf-muted-text active:bg-[var(--nf-elevated)] active:text-[var(--nf-text)]"
          >
            <SlidersHorizontal className="h-4.5 w-4.5" />
            <span>Opções</span>
          </button>
        </nav>
      )}

      {/* Mobile Bottom Sheet: Book Structure, Chapters, Characters, Entities, World, Timeline, Notes, Versions */}
      <MobileBottomSheet
        open={viewport.isMobileLayout && mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        title="Livro & Estrutura"
        subtitle={`${bundle.project.name} · ${totalBookWords.toLocaleString('pt-BR')} palavras`}
        heightClass="h-[84dvh]"
        noPadding
      >
        <LeftSidebar
          fullWidth
          project={bundle.project}
          volumes={bundle.volumes}
          chapters={bundle.chapters}
          scenes={bundle.scenes}
          characters={bundle.characters}
          namedEntities={bundle.namedEntities}
          personalWords={personalWords}
          worldbuilding={bundle.worldbuilding}
          timeline={bundle.timeline}
          notes={bundle.notes}
          bookmarks={bundle.bookmarks}
          versions={bundle.versions}
          revisionComments={bundle.revisionComments}
          activeChapterId={activeChapter.id}
          activeTab={leftTab}
          headingLocations={paginationSnap?.headingLocations ?? []}
          onJumpToPmPos={(pos) => {
            setMobileNavOpen(false);
            window.setTimeout(() => editorRef.current?.jumpToPmPos(pos), 80);
          }}
          onChangeTab={setLeftTab}
          onBackToLibrary={() => handleReturnHome()}
          onSelectChapter={(chapterId, jumpOffset) => {
            handleSelectChapter(chapterId, jumpOffset);
            setMobileNavOpen(false);
          }}
          onCreateVolume={async (title) => {
            await fetch('/api/volumes', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ projectId: bundle.project.id, title }),
            });
            await refreshActiveBundle();
          }}
          onCreateChapter={async (volumeId, title) => {
            const res = await fetch('/api/chapters', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ projectId: bundle.project.id, volumeId, title }),
            });
            if (res.ok) {
              const data = await res.json();
              await refreshActiveBundle(data.chapter?.id);
            }
          }}
          onRenameChapter={async (chapterId, title) => {
            await fetch(`/api/chapters/${chapterId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ title }),
            });
            await refreshActiveBundle();
          }}
          onDuplicateChapter={async (chapterId) => {
            const res = await fetch(`/api/chapters/${chapterId}/duplicate`, { method: 'POST' });
            if (res.ok) {
              const data = await res.json();
              await refreshActiveBundle(data.chapter?.id);
            }
          }}
          onDeleteChapter={async (chapterId) => {
            await fetch(`/api/chapters/${chapterId}`, { method: 'DELETE' });
            await refreshActiveBundle();
          }}
          onSplitChapter={async () => {
            const split = editorRef.current?.splitAtCursor();
            if (!split) return;
            await fetch(`/api/chapters/${activeChapter.id}/split`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                firstHtml: split.firstHtml,
                secondHtml: split.secondHtml,
                newTitle: `${activeChapter.title} (Parte 2)`,
              }),
            });
            await refreshActiveBundle();
          }}
          onMergeNextChapter={async (chapterId) => {
            await fetch(`/api/chapters/${chapterId}/merge-next`, { method: 'POST' });
            await refreshActiveBundle(chapterId);
          }}
          onReorderChapters={async (items) => {
            await fetch('/api/chapters/reorder', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ items }),
            });
            await refreshActiveBundle();
          }}
          onCreateScene={async (chapterId, title) => {
            await fetch('/api/scenes', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ chapterId, title }),
            });
            await refreshActiveBundle();
          }}
          onSaveCharacter={async (char) => {
            if (char.id) {
              await fetch(`/api/characters/${char.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(char),
              });
            } else {
              await fetch('/api/characters', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(char),
              });
            }
            await refreshActiveBundle();
          }}
          onDeleteCharacter={async (id) => {
            await fetch(`/api/characters/${id}`, { method: 'DELETE' });
            await refreshActiveBundle();
          }}
          onCreateEntity={async (input) => {
            const res = await fetch('/api/named-entities', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ projectId: bundle.project.id, ...input }),
            });
            if (!res.ok) {
              const errBody = await res.json().catch(() => ({}));
              throw new Error(errBody.error || 'Falha ao cadastrar nome próprio.');
            }
            const saved = await res.json();
            const nextEntities = [...bundle.namedEntities, saved];
            setBundle((prev) => (prev ? { ...prev, namedEntities: nextEntities } : prev));
            clearCacheAndReanalyze({
              namedEntities: nextEntities,
              text: editorRef.current?.getPlainText() ?? canonicalText,
            });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onUpdateEntity={async (id, input) => {
            const res = await fetch(`/api/named-entities/${id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(input),
            });
            if (!res.ok) {
              const errBody = await res.json().catch(() => ({}));
              throw new Error(errBody.error || 'Falha ao atualizar nome próprio.');
            }
            const updated = await res.json().catch(() => null);
            const nextEntities = bundle.namedEntities.map((e) =>
              e.id === id ? (updated && updated.id ? updated : { ...e, ...input }) : e
            );
            setBundle((prev) => (prev ? { ...prev, namedEntities: nextEntities } : prev));
            clearCacheAndReanalyze({
              namedEntities: nextEntities,
              text: editorRef.current?.getPlainText() ?? canonicalText,
            });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onDeleteEntity={async (id) => {
            await fetch(`/api/named-entities/${id}`, { method: 'DELETE' });
            const nextEntities = bundle.namedEntities.filter((e) => e.id !== id);
            setBundle((prev) => (prev ? { ...prev, namedEntities: nextEntities } : prev));
            clearCacheAndReanalyze({
              namedEntities: nextEntities,
              text: editorRef.current?.getPlainText() ?? canonicalText,
            });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onImportEntities={async (items) => {
            const res = await fetch('/api/named-entities/import', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ projectId: bundle.project.id, items }),
            });
            if (!res.ok) {
              const errBody = await res.json().catch(() => ({}));
              throw new Error(errBody.error || 'Falha ao importar nomes próprios.');
            }
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            clearCacheAndReanalyze({ text: editorRef.current?.getPlainText() ?? canonicalText });
          }}
          onJumpToTermInSearch={(term) => {
            setMobileNavOpen(false);
            setSearchQuery(term);
            setShowFindReplace(true);
          }}
          onSaveWorldEntry={async (entry) => {
            if (entry.id) {
              await fetch(`/api/worldbuilding/${entry.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(entry),
              });
            } else {
              await fetch('/api/worldbuilding', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(entry),
              });
            }
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onDeleteWorldEntry={async (id) => {
            await fetch(`/api/worldbuilding/${id}`, { method: 'DELETE' });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onCreateTimelineEvent={async (ev) => {
            await fetch('/api/timeline', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(ev),
            });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onDeleteTimelineEvent={async (id) => {
            await fetch(`/api/timeline/${id}`, { method: 'DELETE' });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onCreateNote={async (note) => {
            await fetch('/api/notes', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(note),
            });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onDeleteNote={async (id) => {
            await fetch(`/api/notes/${id}`, { method: 'DELETE' });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onDeleteBookmark={async (id) => {
            await fetch(`/api/bookmarks/${id}`, { method: 'DELETE' });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onToggleCommentResolved={async (id, resolved) => {
            await fetch(`/api/revision-comments/${id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ resolved }),
            });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onCreateVersionSnapshot={async (label) => {
            await fetch(`/api/chapters/${activeChapter.id}/versions`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ label }),
            });
            await refreshActiveBundle();
          }}
          onRestoreVersion={async (versionId) => {
            const res = await fetch(`/api/versions/${versionId}/restore`, { method: 'POST' });
            if (res.ok) {
              const data = await res.json();
              if (data.chapter?.contentHtml) {
                editorRef.current?.getEditor()?.commands.setContent(data.chapter.contentHtml, { emitUpdate: false });
                setCanonicalText(editorRef.current?.getPlainText() ?? data.chapter.contentText ?? '');
              }
              await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
              const postRestoreText = editorRef.current?.getPlainText();
              if (postRestoreText !== undefined) setCanonicalText(postRestoreText);
            }
          }}
        />
      </MobileBottomSheet>

      {/* Mobile Bottom Sheet: Literary Assistant (Spellcheck, Grammar, Repetitions, Adverbs, Vices, Synonyms, X-Ray) */}
      <MobileBottomSheet
        open={viewport.isMobileLayout && mobileAssistantOpen}
        onClose={() => setMobileAssistantOpen(false)}
        title="Assistente Literário"
        subtitle={dictReady ? 'Dicionário pt-BR offline ativo' : 'Carregando dicionário pt-BR...'}
        heightClass="h-[82dvh]"
        noPadding
      >
        <LiteraryAssistantPanel
          width={viewport.width}
          fullWidth
          onResizeWidth={() => {}}
          onCollapse={() => setMobileAssistantOpen(false)}
          activeTab={assistantTab}
          onChangeTab={setAssistantTab}
          analysis={analysis}
          isAnalyzing={isAnalyzing}
          dictReady={dictReady}
          chapters={bundle.chapters}
          activeChapterId={activeChapter.id}
          settings={settings}
          habits={bundle.habits}
          aiInitialExcerpt={aiExcerpt}
          onUpdateSettings={handleUpdateSettings}
          onJumpToOffset={(from, to) => {
            setMobileAssistantOpen(false);
            window.setTimeout(() => editorRef.current?.jumpToOffset(from, to), 90);
          }}
          onReplaceOffset={(from, to, replacement, expectedText) =>
            editorRef.current?.replaceRangeByTextOffset(from, to, replacement, expectedText)
          }
          onAddToDictionary={handleAddToDictionary}
          onRegisterProperName={handleRegisterProperName}
          onIgnoreRule={async (ruleKey, excerpt) => {
            const optimisticRule = { id: `tmp-${Date.now()}`, rule_key: ruleKey, context_excerpt: excerpt || '' };
            const nextIgnored = bundle.ignoredRules.some((r) => r.rule_key === ruleKey)
              ? bundle.ignoredRules
              : [...bundle.ignoredRules, optimisticRule];
            setBundle((prev) => (prev ? { ...prev, ignoredRules: nextIgnored } : prev));
            clearCacheAndReanalyze({
              ignoredRuleKeys: nextIgnored.map((r) => r.rule_key),
              text: editorRef.current?.getPlainText() ?? canonicalText,
            });
            await fetch('/api/ignored-rules', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                projectId: bundle.project.id,
                ruleKey,
                contextExcerpt: excerpt || '',
              }),
            });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onIgnoreWord={async (word) => {
            const next = Array.from(new Set([...(settings.ignoredWords || []), word.toLowerCase()]));
            const nextSettings = { ...settings, ignoredWords: next };
            setSettings(nextSettings);
            clearCacheAndReanalyze({
              settings: nextSettings,
              text: editorRef.current?.getPlainText() ?? canonicalText,
            });
            await handleUpdateSettings({ ignoredWords: next });
          }}
          onCreateHabit={async (habit) => {
            const res = await fetch('/api/habits', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ projectId: bundle.project.id, ...habit }),
            });
            if (res.ok) {
              const created = await res.json().catch(() => null);
              const habitObj = created?.habit || created;
              if (habitObj?.id) {
                const nextHabits = [...bundle.habits, habitObj];
                setBundle((prev) => (prev ? { ...prev, habits: nextHabits } : prev));
                clearCacheAndReanalyze({
                  habits: nextHabits,
                  text: editorRef.current?.getPlainText() ?? canonicalText,
                });
              }
            }
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onUpdateHabit={async (habit) => {
            const nextHabits = bundle.habits.map((h) => (h.id === habit.id ? habit : h));
            setBundle((prev) => (prev ? { ...prev, habits: nextHabits } : prev));
            clearCacheAndReanalyze({
              habits: nextHabits,
              text: editorRef.current?.getPlainText() ?? canonicalText,
            });
            await fetch(`/api/habits/${habit.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(habit),
            });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onToggleHabit={async (habit) => {
            const nextHabits = bundle.habits.map((h) =>
              h.id === habit.id ? { ...h, enabled: !h.enabled } : h
            );
            setBundle((prev) => (prev ? { ...prev, habits: nextHabits } : prev));
            clearCacheAndReanalyze({
              habits: nextHabits,
              text: editorRef.current?.getPlainText() ?? canonicalText,
            });
            await fetch(`/api/habits/${habit.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ enabled: !habit.enabled }),
            });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onDeleteHabit={async (id) => {
            const nextHabits = bundle.habits.filter((h) => h.id !== id);
            setBundle((prev) => (prev ? { ...prev, habits: nextHabits } : prev));
            clearCacheAndReanalyze({
              habits: nextHabits,
              text: editorRef.current?.getPlainText() ?? canonicalText,
            });
            await fetch(`/api/habits/${id}`, { method: 'DELETE' });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onImportHabits={async (items) => {
            await fetch('/api/habits/import', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ projectId: bundle.project.id, items }),
            });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
            clearCacheAndReanalyze({ text: editorRef.current?.getPlainText() ?? canonicalText });
          }}
          onGetSelection={() => {
            const sel = editorRef.current?.getSelectedText();
            return sel
              ? { text: sel.text, contextBefore: sel.contextBefore, contextAfter: sel.contextAfter }
              : { text: '', contextBefore: '', contextAfter: '' };
          }}
          onApplyAiSuggestion={(newText) => {
            editorRef.current?.replaceCurrentSelection(newText);
            setMobileAssistantOpen(false);
          }}
        />
      </MobileBottomSheet>

      {/* Mobile Bottom Sheet: Quick Actions, Modes, Drive, Export, Layout & Settings */}
      <MobileBottomSheet
        open={viewport.isMobileLayout && mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="Opções do Manuscrito"
        subtitle={`Página ${paginationSnap?.currentPage ?? 1} de ${paginationSnap?.totalPages ?? 1} · Sessão +${sessionAddedWords} / -${sessionDeletedWords}`}
      >
        <div className="space-y-4">
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider nf-muted-text">
              Modo de escrita
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'writing' as const, label: 'Escrita', icon: PenLine },
                  { id: 'review' as const, label: 'Revisão', icon: Sparkles },
                  { id: 'reading' as const, label: 'Leitura', icon: Eye },
                  { id: 'focus' as const, label: 'Foco total', icon: Focus },
                ]
              ).map((m) => {
                const Icon = m.icon;
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setMode(m.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-xs font-medium ${
                      active
                        ? 'border-[#477DAA] bg-[#477DAA] text-white'
                        : 'nf-border text-[var(--nf-text)] active:bg-[var(--nf-elevated)]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileViewMode((v) => (v === 'continuous' ? 'paginated' : 'continuous'));
                setMobileMenuOpen(false);
              }}
              className="nf-border flex min-h-[48px] items-center gap-2 rounded-xl border px-3 text-left text-xs font-medium text-[var(--nf-text)] active:bg-[var(--nf-elevated)]"
            >
              <FileText className="h-4 w-4 shrink-0 text-[#78B5C8]" />
              <span>{mobileViewMode === 'continuous' ? 'Modo Paginado' : 'Modo Contínuo'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setShowExport(true);
              }}
              className="nf-border flex min-h-[48px] items-center gap-2 rounded-xl border px-3 text-left text-xs font-medium text-[var(--nf-text)] active:bg-[var(--nf-elevated)]"
            >
              <Download className="h-4 w-4 shrink-0 text-[#78B5C8]" />
              <span>Exportar / Share</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setShowGoogleDocs(true);
              }}
              className="nf-border flex min-h-[48px] items-center gap-2 rounded-xl border px-3 text-left text-xs font-medium text-[var(--nf-text)] active:bg-[var(--nf-elevated)]"
            >
              <Cloud className="h-4 w-4 shrink-0 text-sky-400" />
              <span>Google Drive</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                editorRef.current?.openTocModal();
              }}
              className="nf-border flex min-h-[48px] items-center gap-2 rounded-xl border px-3 text-left text-xs font-medium text-[var(--nf-text)] active:bg-[var(--nf-elevated)]"
            >
              <ListTree className="h-4 w-4 shrink-0 text-[#78B5C8]" />
              <span>Sumário</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setSettingsInitialTab('layout');
                setShowSettings(true);
              }}
              className="nf-border flex min-h-[48px] items-center gap-2 rounded-xl border px-3 text-left text-xs font-medium text-[var(--nf-text)] active:bg-[var(--nf-elevated)]"
            >
              <Layers className="h-4 w-4 shrink-0 text-[#78B5C8]" />
              <span>Layout & Página</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setSettingsInitialTab('typography');
                setShowSettings(true);
              }}
              className="nf-border flex min-h-[48px] items-center gap-2 rounded-xl border px-3 text-left text-xs font-medium text-[var(--nf-text)] active:bg-[var(--nf-elevated)]"
            >
              <Settings className="h-4 w-4 shrink-0 text-[#78B5C8]" />
              <span>Configurações</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleReturnHome()}
            className="nf-border flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border text-xs font-medium nf-muted-text active:bg-[var(--nf-elevated)]"
          >
            <Home className="h-4 w-4" />
            Voltar à Biblioteca de Projetos
          </button>
        </div>
      </MobileBottomSheet>

      {/* Desktop Discrete Floating Productivity Timer Indicator (visible outside Productivity & Goals modal) */}
      {!viewport.isMobileLayout && !showProductivity && (timerState.running || timerElapsedSec > 0) && (
        <div
          data-testid="nf-floating-timer"
          className="no-print nf-modal-glass fixed bottom-10 right-4 z-40 flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] shadow-lg"
        >
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              timerState.running ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'
            }`}
            title={timerState.running ? 'Cronômetro em andamento' : 'Cronômetro pausado'}
          />
          <Timer className="h-3.5 w-3.5 shrink-0 nf-muted-text" />
          <span className="font-mono-tabular font-semibold tracking-tight text-[var(--nf-text)]">
            {formatTimerClock(timerElapsedSec)}
          </span>
          <span className="hidden sm:inline text-[10px] nf-muted-text">
            {timerState.running ? 'Em andamento' : 'Pausado'}
          </span>
          <button
            type="button"
            title={timerState.running ? 'Pausar cronômetro' : 'Retomar cronômetro'}
            aria-label={timerState.running ? 'Pausar cronômetro' : 'Retomar cronômetro'}
            onClick={handleToggleTimer}
            className="nf-border rounded border p-1 hover:bg-[var(--nf-elevated)] text-[var(--nf-text)]"
          >
            {timerState.running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
          <button
            type="button"
            title="Abrir Produtividade & Metas (pausa o cronômetro sem zerar)"
            onClick={openProductivityModal}
            className="nf-border inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium hover:bg-[var(--nf-elevated)] text-[var(--nf-text)]"
          >
            <Target className="h-3 w-3 text-[#78B5C8]" />
            <span>Metas</span>
          </button>
        </div>
      )}

      {/* Modals */}
      {showSettings && (
        <SettingsModal
          projectId={bundle.project.id}
          activeProject={bundle.project}
          activeDocumentModel={activeChapter.documentModel}
          initialTab={settingsInitialTab}
          settings={settings}
          styles={styles}
          personalDictionary={bundle.personalDictionary}
          onUpdateSettings={handleUpdateSettings}
          onUpdateStyles={handleUpdateStyles}
          onApplyLayoutToChapter={handleApplyLayoutToChapter}
          onOpenSectionLayout={() => setShowSectionLayout(true)}
          onAddPersonalWord={async (word) => {
            const clean = word.trim();
            if (!clean) return;
            const nextEntry = { word: clean, language: settings.language };
            const nextDict = bundle.personalDictionary.some(
              (d) => d.word.toLowerCase() === clean.toLowerCase()
            )
              ? bundle.personalDictionary
              : [...bundle.personalDictionary, nextEntry];
            setBundle((prev) => (prev ? { ...prev, personalDictionary: nextDict } : prev));
            clearCacheAndReanalyze({
              personalWords: nextDict.map((d) => d.word),
              text: editorRef.current?.getPlainText() ?? canonicalText,
            });
            await fetch('/api/dictionary/personal', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(nextEntry),
            });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onRemovePersonalWord={async (word) => {
            const nextDict = bundle.personalDictionary.filter(
              (d) => d.word.toLowerCase() !== word.toLowerCase()
            );
            setBundle((prev) => (prev ? { ...prev, personalDictionary: nextDict } : prev));
            clearCacheAndReanalyze({
              personalWords: nextDict.map((d) => d.word),
              text: editorRef.current?.getPlainText() ?? canonicalText,
            });
            await fetch(`/api/dictionary/personal/${encodeURIComponent(word)}`, { method: 'DELETE' });
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onProjectStorageUpdated={async () => {
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: true });
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showExport && (
        <ExportModal
          project={bundle.project}
          chapters={bundle.chapters}
          activeChapterId={activeChapter.id}
          settings={settings}
          onImportChapter={handleImportChapterIntoProject}
          onClose={() => setShowExport(false)}
        />
      )}

      {showGoogleDocs && (
        <GoogleDocsModal
          project={bundle.project}
          activeChapter={activeChapter}
          chapters={bundle.chapters}
          settings={settings}
          onCreateChapterFromImport={async (title, html, docModel) => {
            await handleImportChapterIntoProject(title, html, docModel);
          }}
          onReplaceChapterContent={handleReplaceChapterContent}
          onUpdateChapterDriveLink={handleUpdateChapterDriveLink}
          onUpdateProjectDriveSync={handleUpdateProjectDriveSync}
          onGetProjectBundleForDrive={async () => {
            const res = await fetch(`/api/projects/${bundle.project.id}`);
            if (!res.ok) return null;
            return await res.json();
          }}
          onAuthReconnected={() => {
            setCloudSyncState('idle');
            setCloudSyncError(null);
            if (pendingCloudSyncRef.current) {
              void flushPendingCloudSync();
            }
          }}
          cloudSyncState={cloudSyncState}
          cloudSyncError={cloudSyncError}
          onClose={() => setShowGoogleDocs(false)}
        />
      )}

      {showProductivity && (
        <ProductivityModal
          project={bundle.project}
          chapters={bundle.chapters}
          sessions={bundle.productivity}
          settings={settings}
          sessionNetWords={sessionAddedWords - sessionDeletedWords}
          sessionAddedWords={sessionAddedWords}
          sessionDeletedWords={sessionDeletedWords}
          elapsedSec={timerElapsedSec}
          running={timerState.running}
          onToggleRunning={handleToggleTimer}
          onResetTimer={handleResetTimer}
          onSaveSession={async (durationSeconds) => {
            await fetch('/api/productivity', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                projectId: bundle.project.id,
                wordsAdded: sessionAddedWords,
                wordsDeleted: sessionDeletedWords,
                netWords: sessionAddedWords - sessionDeletedWords,
                durationSeconds,
              }),
            });
            await refreshActiveBundle();
          }}
          onUpdateGoals={async (goals) => {
            await handleUpdateSettings(goals);
          }}
          onClose={() => setShowProductivity(false)}
        />
      )}

      {showSectionLayout && (
        <SectionLayoutModal
          chapterTitle={activeChapter.title}
          documentModel={activeChapter.documentModel}
          settings={settings}
          onSaveDocumentModel={handleSaveDocumentModel}
          onClose={() => setShowSectionLayout(false)}
        />
      )}

      {showFindReplace && (
        <FindReplaceModal
          chapters={bundle.chapters}
          activeChapterId={activeChapter.id}
          query={searchQuery}
          onChangeQuery={setSearchQuery}
          onJumpToMatch={(chapterId, fromOffset, toOffset) => {
            if (chapterId === activeChapter.id) {
              editorRef.current?.jumpToOffset(fromOffset, toOffset);
            } else {
              handleSelectChapter(chapterId, fromOffset, toOffset);
            }
          }}
          onReplaceInChapter={async (chapterId, find, replaceWith, caseSensitive) => {
            const target = bundle.chapters.find((c) => c.id === chapterId);
            if (!target) return 0;
            const flags = caseSensitive ? 'g' : 'gi';
            const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
            const matches = target.contentText.match(re)?.length ?? 0;
            if (matches === 0) return 0;
            const nextHtml = target.contentHtml.replace(re, replaceWith);
            const nextText = target.contentText.replace(re, replaceWith);
            await fetch(`/api/chapters/${chapterId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contentHtml: nextHtml,
                contentText: nextText,
                wordCount: countWords(nextText),
              }),
            });
            if (chapterId === activeChapter.id) {
              editorRef.current?.getEditor()?.commands.setContent(nextHtml, { emitUpdate: false });
              setCanonicalText(editorRef.current?.getPlainText() ?? nextText);
            }
            await refreshActiveBundle(activeChapter.id, { preserveLiveEditorText: chapterId === activeChapter.id });
            if (chapterId === activeChapter.id) {
              const postFindReplaceText = editorRef.current?.getPlainText();
              if (postFindReplaceText !== undefined) setCanonicalText(postFindReplaceText);
            }
            return matches;
          }}
          onClose={() => setShowFindReplace(false)}
        />
      )}

      {importReport && (
        <ImportReportModal report={importReport} onClose={() => setImportReport(null)} />
      )}
    </div>
  );
}

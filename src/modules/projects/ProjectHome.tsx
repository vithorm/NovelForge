import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Cloud,
  Feather,
  FileText,
  FileUp,
  FolderOpen,
  Layers,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  DocumentModel,
  DocxImportReport,
  Project,
  ProjectStructureType,
} from '../../types/novelforge';
import { convertFileToChapterDraft } from '../document-conversion/documentConversion';
import {
  fetchGoogleDriveDocumentContent,
  fetchGoogleDriveProjectBackup,
  isGoogleDriveAuthExpiredError,
  listGoogleDriveDocuments,
  listGoogleDriveProjectBackups,
  NF_BACKUP_SUFFIX,
  type GoogleDriveDocItem,
} from '../google-docs-integration/googleDocsHelper';
import { openGoogleDrivePicker } from '../google-docs-integration/googlePicker';
import {
  getGoogleAccessToken,
  initGoogleAuth,
  invalidateCachedGoogleToken,
  signInGoogleWorkspace,
  signOutGoogleWorkspace,
} from '../google-docs-integration/googleWorkspaceAuth';
import { InAppDialog, type InAppDialogConfig } from '../../components/InAppDialog';

interface ProjectListItem extends Project {
  totalWords: number;
  chapterCount: number;
}

export interface ImportProjectConfig {
  genre: string;
  synopsis: string;
  wordGoal: number;
  structureType: ProjectStructureType;
  storagePath: string;
  preserveOriginalFormatting: boolean;
}

interface PendingImportDraft {
  fileName: string;
  title: string;
  html: string;
  documentModel?: DocumentModel;
  docxReport?: DocxImportReport;
  detectedWordCount: number;
  detectedHeadingCount: number;
  genre: string;
  synopsis: string;
  wordGoal: number;
  structureType: ProjectStructureType;
  storagePath: string;
  preserveOriginalFormatting: boolean;
}

interface ProjectHomeProps {
  projects: ProjectListItem[];
  onOpenProject: (projectId: string) => void;
  onCreateProject: (input: {
    name: string;
    genre: string;
    synopsis: string;
    wordGoal: number;
    template: 'light_novel' | 'novel' | 'short_story' | 'blank';
    structureType?: ProjectStructureType;
    storagePath?: string;
  }) => Promise<void>;
  onImportAsProject: (
    title: string,
    html: string,
    documentModel?: DocumentModel,
    docxReport?: DocxImportReport,
    config?: Partial<ImportProjectConfig>
  ) => Promise<void>;
  onImportProjectBundleFromDrive?: (
    bundleObj: Record<string, any>,
    driveMeta?: { fileId: string; fileName: string; enableAutoSave?: boolean }
  ) => Promise<void>;
  onRenameProject?: (projectId: string, newName: string) => Promise<void>;
  onOpenSettings?: () => void;
  onDeleteProject: (projectId: string) => Promise<void>;
}

const STRUCTURE_OPTIONS: Array<{
  id: ProjectStructureType;
  label: string;
  desc: string;
  icon: typeof BookOpen;
}> = [
  {
    id: 'single_volume',
    label: 'Volume único completo',
    desc: 'Um único arquivo contendo todos os capítulos do volume.',
    icon: BookOpen,
  },
  {
    id: 'chapters',
    label: 'Por capítulos',
    desc: 'Cada capítulo separado na árvore da biblioteca.',
    icon: Layers,
  },
  {
    id: 'full_book',
    label: 'Livro inteiro',
    desc: 'Obra completa unificada em um único manuscrito.',
    icon: FileText,
  },
];

function structureLabel(type?: ProjectStructureType): string {
  if (type === 'single_volume') return 'Volume único';
  if (type === 'full_book') return 'Livro inteiro';
  return 'Por capítulos';
}

function inspectDraftStats(html: string): { wordCount: number; headingCount: number } {
  const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const wordCount = plain ? plain.split(/\s+/).length : 0;
  const headingMatches = html.match(/<h[1-3][^>]*>[\s\S]*?<\/h[1-3]>/gi) || [];
  const chapterHeadings = headingMatches.filter((h) => {
    const t = h.replace(/<[^>]+>/g, '').trim().toLowerCase();
    return t && !/^(?:índice|indice|sumário|sumario|table of contents)\s*:?$/i.test(t);
  });
  return { wordCount, headingCount: chapterHeadings.length };
}

export const ProjectHome: React.FC<ProjectHomeProps> = ({
  projects,
  onOpenProject,
  onCreateProject,
  onImportAsProject,
  onImportProjectBundleFromDrive,
  onRenameProject,
  onOpenSettings,
  onDeleteProject,
}) => {
  const [showNew, setShowNew] = useState(projects.length === 0);
  const [projectSearch, setProjectSearch] = useState('');
  const [showGuide, setShowGuide] = useState(() => {
    try {
      return localStorage.getItem('nf_onboarding_dismissed') !== '1';
    } catch {
      return true;
    }
  });
  const [name, setName] = useState('');
  const [genre, setGenre] = useState('Romance');
  const [synopsis, setSynopsis] = useState('');
  const [wordGoal, setWordGoal] = useState(80000);
  const [template, setTemplate] = useState<'novel' | 'short_story' | 'blank'>('novel');
  const [structureType, setStructureType] = useState<ProjectStructureType>('chapters');
  const [activeDialog, setActiveDialog] = useState<InAppDialogConfig | null>(null);
  const [storagePath, setStoragePath] = useState('');
  const [busy, setBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImportDraft | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Google Drive home browser state (in-memory OAuth token only)
  const [showDriveModal, setShowDriveModal] = useState(false);
  const [driveTab, setDriveTab] = useState<'docs' | 'backups'>('docs');
  const [driveNeedsAuth, setDriveNeedsAuth] = useState(true);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [driveQuery, setDriveQuery] = useState('');
  const [driveDocs, setDriveDocs] = useState<GoogleDriveDocItem[]>([]);
  const [driveBackups, setDriveBackups] = useState<GoogleDriveDocItem[]>([]);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [enableDriveAutoSaveImport, setEnableDriveAutoSaveImport] = useState(true);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user) => {
        setGoogleUser(user);
        setDriveNeedsAuth(false);
      },
      () => {
        setGoogleUser(null);
        setDriveNeedsAuth(true);
        setDriveDocs([]);
        setDriveBackups([]);
      }
    );
    return unsubscribe;
  }, []);

  const handleHomeDriveError = (err: unknown) => {
    if (isGoogleDriveAuthExpiredError(err)) {
      invalidateCachedGoogleToken();
      setDriveNeedsAuth(true);
      setDriveError(err.message);
      return;
    }
    setDriveError((err as Error)?.message || 'Erro ao acessar o Google Drive.');
  };

  const refreshDriveFiles = async (q = driveQuery) => {
    const token = await getGoogleAccessToken();
    if (!token) {
      setDriveNeedsAuth(true);
      return;
    }
    setDriveBusy(true);
    setDriveError(null);
    try {
      const [docsList, backupsList] = await Promise.all([
        listGoogleDriveDocuments(token, q),
        listGoogleDriveProjectBackups(token, q),
      ]);
      setDriveDocs(docsList);
      setDriveBackups(backupsList);
    } catch (err) {
      handleHomeDriveError(err);
    } finally {
      setDriveBusy(false);
    }
  };

  useEffect(() => {
    if (showDriveModal && !driveNeedsAuth) {
      refreshDriveFiles('').catch(() => {});
    }
  }, [showDriveModal, driveNeedsAuth]);

  const handleHomeGoogleSignIn = async () => {
    setDriveBusy(true);
    setDriveError(null);
    try {
      const res = await signInGoogleWorkspace();
      setGoogleUser(res.user);
      setDriveNeedsAuth(false);
      await refreshDriveFiles('');
    } catch (err) {
      setDriveError(`Falha ao autenticar no Google: ${(err as Error).message}`);
    } finally {
      setDriveBusy(false);
    }
  };

  const handleOpenDriveDocAsProject = async (doc: GoogleDriveDocItem) => {
    const token = await getGoogleAccessToken();
    if (!token) {
      setDriveNeedsAuth(true);
      return;
    }
    setDriveBusy(true);
    setDriveError(null);
    try {
      const parsed = await fetchGoogleDriveDocumentContent(token, doc);
      const { wordCount, headingCount } = inspectDraftStats(parsed.html);
      const inferredStructure: ProjectStructureType =
        headingCount >= 2 || /vol\.?\s*\d+|volume/i.test(parsed.title) ? 'single_volume' : 'chapters';
      const suggestedGoal = Math.max(80000, Math.ceil((wordCount + 5000) / 5000) * 5000);
      const linkedModel: DocumentModel = {
        ...(parsed.documentModel ?? {
          sections: [],
          styles: [],
          tocEntries: [],
          footnotes: [],
          sourceFormat: 'google-docs',
        }),
        driveDocId: doc.id,
        driveDocName: doc.name,
        driveDocMimeType: doc.mimeType,
        driveAutoSave: enableDriveAutoSaveImport,
        driveLastSyncedAt: new Date().toISOString(),
      };
      setShowDriveModal(false);
      setPendingImport({
        fileName: `${doc.name} (Google Drive)`,
        title: parsed.title || doc.name,
        html: parsed.html,
        documentModel: linkedModel,
        docxReport: parsed.docxReport,
        detectedWordCount: wordCount,
        detectedHeadingCount: headingCount,
        genre: 'Romance',
        synopsis: `Importado do Google Drive (${doc.name})`,
        wordGoal: suggestedGoal,
        structureType: inferredStructure,
        storagePath: '',
        preserveOriginalFormatting: true,
      });
    } catch (err) {
      handleHomeDriveError(err);
    } finally {
      setDriveBusy(false);
    }
  };

  const handleRestoreBackupFromDrive = async (backupDoc: GoogleDriveDocItem) => {
    if (!onImportProjectBundleFromDrive) return;
    const token = await getGoogleAccessToken();
    if (!token) {
      setDriveNeedsAuth(true);
      return;
    }
    setDriveBusy(true);
    setDriveError(null);
    try {
      const bundle = await fetchGoogleDriveProjectBackup(token, backupDoc.id);
      await onImportProjectBundleFromDrive(bundle, {
        fileId: backupDoc.id,
        fileName: backupDoc.name,
        enableAutoSave: enableDriveAutoSaveImport,
      });
      setShowDriveModal(false);
    } catch (err) {
      handleHomeDriveError(err);
    } finally {
      setDriveBusy(false);
    }
  };

  const handlePickFileFromDrive = async () => {
    const token = await getGoogleAccessToken();
    if (!token) {
      setDriveNeedsAuth(true);
      return;
    }
    setDriveBusy(true);
    setDriveError(null);
    try {
      const picked = await openGoogleDrivePicker({
        accessToken: token,
        mode: driveTab === 'backups' ? 'backups' : 'documents',
        title:
          driveTab === 'backups'
            ? 'Escolha um backup de projeto (.nfbackup.json) no Google Drive'
            : 'Escolha um Google Doc ou arquivo .docx no seu Google Drive',
      });
      if (!picked) return;
      if (picked.name.toLowerCase().endsWith(NF_BACKUP_SUFFIX)) {
        await handleRestoreBackupFromDrive(picked);
      } else {
        await handleOpenDriveDocAsProject(picked);
      }
    } catch (err) {
      handleHomeDriveError(err);
    } finally {
      setDriveBusy(false);
    }
  };

  const pickDesktopDirectory = async (onPicked: (dir: string) => void) => {
    const desktop = (window as unknown as {
      novelforgeDesktop?: { selectDirectory?: () => Promise<string | null> };
    }).novelforgeDesktop;
    if (desktop?.selectDirectory) {
      const selected = await desktop.selectDirectory();
      if (selected) onPicked(selected);
    }
  };

  const hasDesktopPicker = Boolean(
    (window as unknown as { novelforgeDesktop?: { selectDirectory?: () => Promise<string | null> } })
      .novelforgeDesktop?.selectDirectory
  );

  const dismissGuide = () => {
    setShowGuide(false);
    try {
      localStorage.setItem('nf_onboarding_dismissed', '1');
    } catch {
      // ignore
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onCreateProject({
        name: name.trim(),
        genre,
        synopsis,
        wordGoal,
        template,
        structureType,
        storagePath: storagePath.trim(),
      });
    } finally {
      setBusy(false);
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setImportError(null);
    try {
      const res = await convertFileToChapterDraft(file);
      const { wordCount, headingCount } = inspectDraftStats(res.html);
      const inferredStructure: ProjectStructureType =
        headingCount >= 2 || /vol\.?\s*\d+|volume/i.test(res.title) ? 'single_volume' : 'chapters';
      const suggestedGoal = Math.max(
        80000,
        Math.ceil((wordCount + 5000) / 5000) * 5000
      );
      setPendingImport({
        fileName: file.name,
        title: res.title,
        html: res.html,
        documentModel: res.documentModel,
        docxReport: res.docxReport,
        detectedWordCount: wordCount,
        detectedHeadingCount: headingCount,
        genre: 'Romance',
        synopsis: res.docxReport
          ? `Importado de ${res.docxReport.fileName}`
          : `Importado de ${file.name}`,
        wordGoal: suggestedGoal,
        structureType: inferredStructure,
        storagePath: '',
        preserveOriginalFormatting: true,
      });
    } catch (err) {
      setImportError((err as Error)?.message || 'Falha ao importar o documento.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleConfirmPendingImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingImport || !pendingImport.title.trim()) return;
    setBusy(true);
    setImportError(null);
    try {
      await onImportAsProject(
        pendingImport.title.trim(),
        pendingImport.html,
        pendingImport.documentModel,
        pendingImport.docxReport,
        {
          genre: pendingImport.genre.trim() || 'Manuscrito Importado',
          synopsis: pendingImport.synopsis.trim(),
          wordGoal: pendingImport.wordGoal || 50000,
          structureType: pendingImport.structureType,
          storagePath: pendingImport.storagePath.trim(),
          preserveOriginalFormatting: pendingImport.preserveOriginalFormatting,
        }
      );
      setPendingImport(null);
    } catch (err) {
      setImportError((err as Error)?.message || 'Falha ao criar o projeto importado.');
    } finally {
      setBusy(false);
    }
  };

  const filteredProjects = projectSearch.trim()
    ? projects.filter((p) => {
        const q = projectSearch.trim().toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          (p.genre || '').toLowerCase().includes(q) ||
          (p.synopsis || '').toLowerCase().includes(q)
        );
      })
    : projects;

  return (
    <div className="nf-app-bg min-h-screen nf-pt-safe nf-pb-safe">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-12">
        <div className="flex flex-col justify-between gap-5 border-b nf-border pb-6 sm:pb-8 md:flex-row md:items-end">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-3.5">
                <img
                  src="/logo-novelforge.png"
                  alt="NovelForge"
                  width={48}
                  height={48}
                  className="h-11 w-11 shrink-0 rounded-xl border nf-border object-cover shadow-sm sm:h-12 sm:w-12"
                />
                <div>
                  <p className="nf-accent-text text-xs font-medium tracking-wide">
                    Estúdio Editorial Literário
                  </p>
                  <h1 className="mt-0.5 font-display text-3xl font-bold leading-none tracking-tight sm:text-4xl">
                    NovelForge
                  </h1>
                </div>
              </div>
              <p className="nf-muted-text mt-3 max-w-2xl text-sm leading-relaxed">
                Ambiente dedicado para romances, novelas e contos em português. Edição paginada direta, controle real de
                ortografia, repetições, vícios de escrita, fichas de mundo e exportação editorial sem distrações.
              </p>
            </div>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                title="Configurações"
                aria-label="Abrir configurações"
                className="nf-surface nf-border flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border hover:opacity-90 md:hidden"
              >
                <Settings className="h-5 w-5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".docx,.odt,.rtf,.html,.htm,.md,.markdown,.txt"
              className="hidden"
              onChange={handleFileImport}
            />
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                title="Configurações do Estúdio"
                className="nf-surface hidden min-h-[40px] items-center gap-2 rounded-lg border nf-border px-3.5 py-2 text-xs font-medium hover:opacity-90 whitespace-nowrap md:inline-flex"
              >
                <Settings className="h-4 w-4" />
                Configurações
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowDriveModal(true)}
              className="nf-surface inline-flex min-h-[44px] items-center gap-2 rounded-lg border nf-border px-3.5 py-2 text-xs font-medium hover:opacity-90 whitespace-nowrap sm:min-h-[38px]"
            >
              <Cloud className="h-4 w-4 text-sky-400" />
              Google Drive
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
              className="nf-surface inline-flex min-h-[44px] items-center gap-2 rounded-lg border nf-border px-3.5 py-2 text-xs font-medium hover:opacity-90 whitespace-nowrap sm:min-h-[38px]"
            >
              <FileUp className="h-4 w-4" />
              {busy && !pendingImport ? 'Lendo arquivo...' : 'Importar'}
            </button>
            <button
              type="button"
              onClick={() => setShowNew(true)}
              className="nf-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap sm:min-h-[38px]"
            >
              <Plus className="h-4 w-4" />
              Novo Manuscrito
            </button>
          </div>
        </div>

        {importError && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            <span>Erro ao importar documento: {importError}</span>
            <button
              type="button"
              onClick={() => setImportError(null)}
              className="rounded p-1 hover:bg-rose-500/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {showGuide && (
          <div className="nf-surface mt-6 rounded-xl border nf-border p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-semibold">
                  Guia Rápido do Estúdio
                </h2>
                <div className="nf-muted-text mt-2 grid gap-3 text-xs md:grid-cols-3">
                  <div>
                    <span className="font-semibold text-[var(--nf-text)]">1. Estrutura & Universo: </span>
                    Organize volumes únicos, capítulos, cenas, fichas de personagens, universo e linha do tempo com pasta dedicada por história.
                  </div>
                  <div>
                    <span className="font-semibold text-[var(--nf-text)]">2. Assistente pt-BR offline: </span>
                    Ortografia VERO, gramática contextual, repetições de palavras e frases, diálogos com travessão (<code>---</code> → <code>—</code>) e sinônimos.
                  </div>
                  <div>
                    <span className="font-semibold text-[var(--nf-text)]">3. Word & Google Docs: </span>
                    Importe <code>.docx</code> ou <code>.odt</code> configurando estrutura, meta de palavras e pasta antes de abrir no estúdio.
                  </div>
                </div>
              </div>
              <button
                type="button"
                title="Dispensar guia"
                onClick={dismissGuide}
                className="nf-muted-text rounded p-1 hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {showNew && (
          <form
            onSubmit={handleCreate}
            className="nf-surface mt-8 rounded-xl border nf-border p-6 shadow-sm"
          >
            <div className="flex items-center justify-between border-b nf-border pb-4">
              <div className="flex items-center gap-2 font-display text-lg font-semibold">
                <Feather className="nf-accent-text h-5 w-5" />
                Criar Novo Projeto Literário
              </div>
              {projects.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowNew(false)}
                  className="nf-muted-text text-xs hover:text-[var(--nf-text)]"
                >
                  Cancelar
                </button>
              )}
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div>
                <label className="nf-muted-text mb-1 block text-xs font-medium">
                  Título da obra
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Crônicas da Lâmina Cinzenta"
                  className="nf-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="nf-muted-text mb-1 block text-xs font-medium">
                  Modelo de projeto
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {(
                    [
                      { id: 'novel', label: 'Romance' },
                      { id: 'short_story', label: 'Conto' },
                      { id: 'blank', label: 'Em branco' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTemplate(t.id);
                        setWordGoal(t.id === 'short_story' ? 7500 : 80000);
                        if (t.id === 'novel') setGenre('Romance');
                        if (t.id === 'short_story') setGenre('Conto');
                      }}
                      className={`rounded-md border px-2.5 py-2 font-medium transition-colors ${
                        template === t.id
                          ? 'border-[var(--nf-accent)] bg-[var(--nf-accent-soft)] text-[var(--nf-text)]'
                          : 'nf-border nf-muted-text hover:opacity-90'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="nf-muted-text mb-1.5 block text-xs font-medium">
                  Tipo de estrutura do arquivo
                </label>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {STRUCTURE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = structureType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStructureType(opt.id)}
                        className={`flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                          active
                            ? 'border-[var(--nf-accent)] bg-[var(--nf-accent-soft)]'
                            : 'nf-border nf-surface-alt hover:opacity-90'
                        }`}
                      >
                        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'nf-accent-text' : 'nf-muted-text'}`} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">{opt.label}</div>
                          <div className="nf-muted-text mt-0.5 text-[11px] leading-snug">{opt.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="nf-muted-text mb-1 block text-xs font-medium">
                  Gênero / Subgênero
                </label>
                <input
                  type="text"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="nf-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="nf-muted-text mb-1 block text-xs font-medium">
                  Meta de palavras total
                </label>
                <input
                  type="number"
                  min={500}
                  step={500}
                  value={wordGoal}
                  onChange={(e) => setWordGoal(Number(e.target.value) || 50000)}
                  className="nf-input w-full rounded-lg px-3 py-2 text-sm font-mono-tabular"
                />
              </div>

              <div className="md:col-span-2">
                <label className="nf-muted-text mb-1 block text-xs font-medium">
                  Pasta de salvamento da história (opcional — padrão na pasta do app)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={storagePath}
                    onChange={(e) => setStoragePath(e.target.value)}
                    placeholder="Padrão automático: pasta do app (data/stories/...)"
                    className="nf-input flex-1 rounded-lg px-3 py-2 font-mono-tabular text-xs"
                  />
                  {hasDesktopPicker && (
                    <button
                      type="button"
                      onClick={() => pickDesktopDirectory(setStoragePath)}
                      className="nf-surface-alt nf-border inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs hover:opacity-90"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Escolher pasta
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="nf-muted-text mb-1 block text-xs font-medium">
                  Sinopse breve
                </label>
                <textarea
                  rows={2}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Premissa central, arco do volume ou conflito principal..."
                  className="nf-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                disabled={busy || !name.trim()}
                className="nf-btn-primary rounded-lg px-5 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {busy ? 'Criando...' : 'Abrir no Estúdio'}
              </button>
            </div>
          </form>
        )}

        <div className="mt-8 sm:mt-10">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-lg font-semibold">
              Seus Manuscritos ({filteredProjects.length})
            </h2>
            {projects.length > 0 && (
              <div className="relative w-full sm:w-72">
                <Search className="nf-muted-text pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                <input
                  type="search"
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                  placeholder="Buscar manuscritos..."
                  aria-label="Buscar manuscritos"
                  className="nf-input h-11 w-full rounded-lg pl-9 pr-3 text-xs sm:h-9"
                />
              </div>
            )}
          </div>

          {projects.length === 0 ? (
            <div className="nf-border nf-muted-text rounded-xl border border-dashed p-10 text-center text-sm">
              Nenhum manuscrito criado ainda. Preencha o formulário acima ou importe um arquivo `.docx`, `.odt`, `.rtf`, `.md` ou `.txt`.
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="nf-border nf-muted-text rounded-xl border border-dashed p-8 text-center text-sm">
              Nenhum manuscrito corresponde a &ldquo;{projectSearch}&rdquo;.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((p) => {
                const pct = p.wordGoal > 0 ? Math.min(100, Math.round((p.totalWords / p.wordGoal) * 100)) : 0;
                return (
                  <div
                    key={p.id}
                    className="nf-surface group flex flex-col justify-between rounded-xl border nf-border p-5 transition-colors hover:border-[var(--nf-accent)]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-semibold">
                          {p.name}
                        </h3>
                        <div className="flex shrink-0 items-center gap-0.5">
                          {onRenameProject && (
                            <button
                              type="button"
                              title="Renomear projeto"
                              aria-label={`Renomear ${p.name}`}
                              onClick={() => {
                                setActiveDialog({
                                  kind: 'prompt',
                                  title: 'Renomear manuscrito',
                                  description: 'Informe o novo título para esta obra.',
                                  defaultValue: p.name,
                                  placeholder: 'Título da obra',
                                  confirmLabel: 'Salvar nome',
                                  cancelLabel: 'Cancelar',
                                  onSubmit: (val) => {
                                    const nextName = (val || '').trim();
                                    if (nextName && nextName !== p.name) {
                                      onRenameProject(p.id, nextName);
                                    }
                                  },
                                });
                              }}
                              className="nf-muted-text flex h-9 w-9 items-center justify-center rounded-lg transition-opacity hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)] sm:h-7 sm:w-7 sm:opacity-0 sm:group-hover:opacity-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="Excluir projeto"
                            aria-label={`Excluir ${p.name}`}
                            onClick={() => {
                              setActiveDialog({
                                kind: 'confirm',
                                title: 'Excluir manuscrito permanentemente?',
                                description: `O projeto "${p.name}" e todos os seus capítulos serão removidos localmente. Esta ação não pode ser desfeita.`,
                                confirmLabel: 'Excluir manuscrito',
                                cancelLabel: 'Cancelar',
                                danger: true,
                                onConfirm: () => onDeleteProject(p.id),
                              });
                            }}
                            className="nf-muted-text flex h-9 w-9 items-center justify-center rounded-lg transition-opacity hover:bg-red-950/40 hover:text-red-400 sm:h-7 sm:w-7 sm:opacity-0 sm:group-hover:opacity-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="nf-muted-text mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <span>{p.genre}</span>
                        <span aria-hidden="true">·</span>
                        <span>{structureLabel(p.structureType)}</span>
                        {p.structureType === 'chapters' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{p.chapterCount} cap.</span>
                          </>
                        )}
                        {p.driveSync?.autoSaveEnabled && (
                          <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-400">
                            <Cloud className="h-3 w-3" />
                            Drive Auto-Save
                          </span>
                        )}
                      </div>

                      {p.synopsis && (
                        <p className="nf-muted-text mt-3 line-clamp-2 text-xs leading-relaxed">
                          {p.synopsis}
                        </p>
                      )}
                    </div>

                    <div className="nf-border mt-5 border-t pt-4">
                      <div className="nf-muted-text mb-1.5 flex items-center justify-between text-[11px] font-mono-tabular">
                        <span>{p.totalWords.toLocaleString('pt-BR')} palavras</span>
                        <span>{pct}% da meta</span>
                      </div>
                      <div className="nf-surface-alt h-1.5 w-full overflow-hidden rounded-sm">
                        <div className="h-full bg-[var(--nf-accent)]" style={{ width: `${pct}%` }} />
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenProject(p.id)}
                        className="nf-btn-primary mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium sm:min-h-[36px]"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        Continuar escrevendo
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Pre-Import Project Configuration Modal */}
      {pendingImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmPendingImport}
            className="nf-modal-glass flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl"
          >
            <div className="nf-border flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="font-display text-base font-semibold">
                  Configurar Projeto Importado
                </h2>
                <p className="nf-muted-text mt-0.5 text-[11px]">
                  Arquivo: <span className="font-mono-tabular text-[var(--nf-text)]">{pendingImport.fileName}</span>
                  {' · '}
                  <span className="font-mono-tabular">{pendingImport.detectedWordCount.toLocaleString('pt-BR')}</span> palavras
                  {pendingImport.detectedHeadingCount > 0 && (
                    <>
                      {' · '}
                      <span className="font-mono-tabular">{pendingImport.detectedHeadingCount}</span> títulos detectados
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="nf-muted-text rounded p-1 hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-xs">
              <div>
                <label className="nf-muted-text mb-1 block font-medium">
                  Título da obra / projeto
                </label>
                <input
                  type="text"
                  required
                  value={pendingImport.title}
                  onChange={(e) => setPendingImport({ ...pendingImport, title: e.target.value })}
                  className="nf-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="nf-muted-text mb-1.5 block font-medium">
                  A que tipo de projeto este arquivo corresponde?
                </label>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {STRUCTURE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = pendingImport.structureType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPendingImport({ ...pendingImport, structureType: opt.id })}
                        className={`flex items-start gap-2 rounded-lg border p-3 text-left transition-colors ${
                          active
                            ? 'border-[var(--nf-accent)] bg-[var(--nf-accent-soft)]'
                            : 'nf-border nf-surface-alt hover:opacity-90'
                        }`}
                      >
                        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'nf-accent-text' : 'nf-muted-text'}`} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">{opt.label}</div>
                          <div className="nf-muted-text mt-0.5 text-[10px] leading-snug">{opt.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="nf-muted-text mb-1 block font-medium">
                    Gênero / Categoria
                  </label>
                    <input
                      type="text"
                      value={pendingImport.genre}
                      onChange={(e) => setPendingImport({ ...pendingImport, genre: e.target.value })}
                      placeholder="Ex.: Romance · Fantasia"
                      className="nf-input w-full rounded-lg px-3 py-2 text-xs"
                    />
                </div>
                <div>
                  <label className="nf-muted-text mb-1 block font-medium">
                    Meta de palavras total
                  </label>
                  <input
                    type="number"
                    min={500}
                    step={500}
                    value={pendingImport.wordGoal}
                    onChange={(e) =>
                      setPendingImport({ ...pendingImport, wordGoal: Number(e.target.value) || 50000 })
                    }
                    className="nf-input w-full rounded-lg px-3 py-2 font-mono-tabular text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="nf-muted-text mb-1 block font-medium">
                  Sinopse / Descrição
                </label>
                <textarea
                  rows={2}
                  value={pendingImport.synopsis}
                  onChange={(e) => setPendingImport({ ...pendingImport, synopsis: e.target.value })}
                  className="nf-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="nf-muted-text mb-1 block font-medium">
                  Pasta onde salvar os arquivos desta história
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={pendingImport.storagePath}
                    onChange={(e) => setPendingImport({ ...pendingImport, storagePath: e.target.value })}
                    placeholder="Padrão automático: pasta do app (data/stories/...)"
                    className="nf-input flex-1 rounded-lg px-3 py-2 font-mono-tabular text-xs"
                  />
                  {hasDesktopPicker && (
                    <button
                      type="button"
                      onClick={() =>
                        pickDesktopDirectory((dir) =>
                          setPendingImport((prev) => (prev ? { ...prev, storagePath: dir } : prev))
                        )
                      }
                      className="nf-surface-alt nf-border inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs hover:opacity-90"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Escolher
                    </button>
                  )}
                </div>
                <p className="nf-muted-text mt-1 text-[10px]">
                  Deixe em branco para salvar automaticamente na pasta padrão do NovelForge (alterável depois em Configurações).
                </p>
              </div>

              <label className="nf-surface-alt nf-border flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={pendingImport.preserveOriginalFormatting}
                  onChange={(e) =>
                    setPendingImport({ ...pendingImport, preserveOriginalFormatting: e.target.checked })
                  }
                />
                <span>
                  <span className="font-medium">Preservar formatação original do Word / Google Docs</span>
                  <span className="nf-muted-text block text-[10px]">
                    Mantém fontes, tamanhos, espaçamentos, margens, cabeçalhos, rodapés e imagens exatamente como no documento original.
                  </span>
                </span>
              </label>

              {pendingImport.documentModel?.driveDocId && (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={Boolean(pendingImport.documentModel.driveAutoSave)}
                    onChange={(e) =>
                      setPendingImport({
                        ...pendingImport,
                        documentModel: {
                          ...pendingImport.documentModel!,
                          driveAutoSave: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>
                    <span className="font-medium text-sky-200">
                      Atualizar automaticamente no Google Drive ao editar
                    </span>
                    <span className="nf-muted-text block text-[10px]">
                      Envia suas alterações automaticamente para "{pendingImport.documentModel.driveDocName || pendingImport.title}" no seu Google Drive.
                    </span>
                  </span>
                </label>
              )}
            </div>

            <div className="nf-border flex items-center justify-end gap-2 border-t px-6 py-3.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingImport(null)}
                className="nf-muted-text rounded-lg px-4 py-2 text-xs hover:bg-white/5"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy || !pendingImport.title.trim()}
                className="nf-btn-primary inline-flex items-center gap-1.5 rounded-lg px-5 py-2 text-xs font-semibold disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {busy ? 'Importando...' : 'Criar e Abrir Projeto'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Google Drive Browser & Project Restore Modal */}
      {showDriveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="nf-modal-glass flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl">
            <div className="nf-border flex items-center justify-between border-b px-6 py-4">
              <div className="flex items-center gap-2">
                <Cloud className="h-5 w-5 text-sky-400" />
                <div>
                  <h2 className="font-display text-base font-semibold">
                    Google Drive &amp; Projetos na Nuvem
                  </h2>
                  <p className="nf-muted-text text-[11px]">
                    Abra documentos do Google Docs para editar com salvamento automático ou restaure um projeto salvo (.nfbackup.json).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDriveModal(false)}
                className="nf-muted-text rounded p-1 hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-6 text-xs">
              {driveNeedsAuth ? (
                <div className="nf-surface-alt nf-border flex flex-col items-start justify-between gap-3 rounded-lg border p-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="font-semibold">Conectar conta Google Drive</div>
                    <div className="nf-muted-text mt-0.5 text-[11px]">
                      A autenticação permanece somente em memória durante esta sessão.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={driveBusy}
                    onClick={handleHomeGoogleSignIn}
                    className="gsi-material-button shrink-0"
                  >
                    <div className="gsi-material-button-state" />
                    <div className="gsi-material-button-content-wrapper">
                      <div className="gsi-material-button-icon">
                        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                          <path fill="none" d="M0 0h48v48H0z" />
                        </svg>
                      </div>
                      <span className="gsi-material-button-contents">
                        {driveBusy ? 'Conectando...' : 'Sign in with Google'}
                      </span>
                    </div>
                  </button>
                </div>
              ) : (
                <>
                  <div className="nf-surface-alt nf-border flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5">
                    <div>
                      <span className="font-semibold text-emerald-400">
                        Conectado: {googleUser?.displayName || googleUser?.email || 'Conta Google'}
                      </span>
                      {googleUser?.email && (
                        <span className="nf-muted-text ml-2 text-[11px]">{googleUser.email}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await signOutGoogleWorkspace();
                        setGoogleUser(null);
                        setDriveNeedsAuth(true);
                      }}
                      className="nf-border inline-flex items-center gap-1 rounded border px-2 py-1 hover:bg-white/5"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Desconectar
                    </button>
                  </div>

                  <label className="nf-surface-alt nf-border flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2">
                    <input
                      type="checkbox"
                      checked={enableDriveAutoSaveImport}
                      onChange={(e) => setEnableDriveAutoSaveImport(e.target.checked)}
                    />
                    <span>
                      Ativar salvamento automático na nuvem (Google Drive / Docs) ao abrir este item
                    </span>
                  </label>

                  <div className="nf-border flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/5 px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">Escolher arquivo no Google Drive</div>
                      <div className="nf-muted-text text-[10px]">
                        Usa a permissão mínima (drive.file): o app só acessa os arquivos que você selecionar pelo Google Picker.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={driveBusy}
                      onClick={handlePickFileFromDrive}
                      className="nf-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-medium"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      {driveTab === 'backups' ? 'Escolher backup (.nfbackup.json)' : 'Escolher no Google Drive'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDriveTab('docs')}
                        className={`rounded-md px-3 py-1.5 font-medium ${
                          driveTab === 'docs'
                            ? 'bg-[var(--nf-accent-soft)] text-[var(--nf-text)] ring-1 ring-[var(--nf-accent)]'
                            : 'nf-muted-text hover:text-[var(--nf-text)]'
                        }`}
                      >
                        Docs vinculados ({driveDocs.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDriveTab('backups')}
                        className={`rounded-md px-3 py-1.5 font-medium ${
                          driveTab === 'backups'
                            ? 'bg-[var(--nf-accent-soft)] text-[var(--nf-text)] ring-1 ring-[var(--nf-accent)]'
                            : 'nf-muted-text hover:text-[var(--nf-text)]'
                        }`}
                      >
                        Projetos Salvos ({driveBackups.length})
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <Search className="nf-muted-text pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5" />
                        <input
                          type="search"
                          value={driveQuery}
                          onChange={(e) => setDriveQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') refreshDriveFiles(driveQuery).catch(() => {});
                          }}
                          placeholder="Filtrar vinculados..."
                          className="nf-input rounded-lg py-1.5 pl-8 pr-2.5 text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={driveBusy}
                        onClick={() => refreshDriveFiles(driveQuery)}
                        className="nf-border inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 hover:bg-white/5"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${driveBusy ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                  </div>

                  <div className="nf-border max-h-64 divide-y divide-white/10 overflow-y-auto rounded-lg border">
                    {driveBusy ? (
                      <div className="nf-muted-text p-4 text-center">Carregando arquivos autorizados do Google Drive...</div>
                    ) : driveTab === 'docs' ? (
                      driveDocs.length === 0 ? (
                        <div className="nf-muted-text p-4 text-center">
                          Nenhum arquivo vinculado ainda. Clique em <strong>“Escolher no Google Drive”</strong> acima para abrir qualquer Google Doc ou .docx da sua conta.
                        </div>
                      ) : (
                        driveDocs.map((doc) => (
                          <div
                            key={doc.id}
                            className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-white/5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-medium">{doc.name}</div>
                              {doc.modifiedTime && (
                                <div className="nf-muted-text text-[10px]">
                                  Atualizado em {new Date(doc.modifiedTime).toLocaleString('pt-BR')}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={driveBusy}
                              onClick={() => handleOpenDriveDocAsProject(doc)}
                              className="nf-btn-primary shrink-0 rounded px-3 py-1 text-[11px] font-medium"
                            >
                              Abrir no NovelForge
                            </button>
                          </div>
                        ))
                      )
                    ) : driveBackups.length === 0 ? (
                      <div className="nf-muted-text p-4 text-center">
                        Nenhum projeto completo (.nfbackup.json) encontrado no Google Drive.
                      </div>
                    ) : (
                      driveBackups.map((bk) => (
                        <div
                          key={bk.id}
                          className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-white/5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">{bk.name}</div>
                            {bk.modifiedTime && (
                              <div className="nf-muted-text text-[10px]">
                                Backup em {new Date(bk.modifiedTime).toLocaleString('pt-BR')}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={driveBusy}
                            onClick={() => handleRestoreBackupFromDrive(bk)}
                            className="nf-btn-primary shrink-0 rounded px-3 py-1 text-[11px] font-medium"
                          >
                            Restaurar &amp; Abrir
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}

              {driveError && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-2.5 text-rose-200">
                  {driveError}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <InAppDialog dialog={activeDialog} onClose={() => setActiveDialog(null)} />
    </div>
  );
};

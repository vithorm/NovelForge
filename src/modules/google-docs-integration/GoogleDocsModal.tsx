import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  CheckCircle2,
  CloudUpload,
  Download,
  FileText,
  FileUp,
  FolderOpen,
  Info,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  Chapter,
  DocumentModel,
  ExportConfig,
  NovelForgeSettings,
  Project,
  ProjectDriveSync,
} from '../../types/novelforge';
import { exportFaithfulDocxBlob } from '../docx-export/ooxmlExporter';
import { triggerBlobDownload } from '../import-export/documentIo';
import { createDefaultSectionConfig } from '../section-management/sectionManager';
import {
  createGoogleDocFromChapter,
  detectSyncConflict,
  DOCX_MIME,
  fetchGoogleDriveDocumentContent,
  getGoogleDriveFileMetadata,
  GOOGLE_DOC_MIME,
  GOOGLE_WORKSPACE_SYNC_NOTE,
  importGoogleDocsExportFile,
  isGoogleDriveAuthExpiredError,
  listGoogleDriveDocuments,
  updateExistingGoogleDocFromChapter,
  upsertGoogleDriveProjectBackup,
  type GoogleDriveDocItem,
  type SyncConflictCheckResult,
} from './googleDocsHelper';
import {
  getGoogleAccessToken,
  initGoogleAuth,
  invalidateCachedGoogleToken,
  signInGoogleWorkspace,
  signOutGoogleWorkspace,
} from './googleWorkspaceAuth';
import { openGoogleDrivePicker } from './googlePicker';

interface GoogleDocsModalProps {
  project: Project;
  activeChapter: Chapter | null;
  chapters: Chapter[];
  settings: NovelForgeSettings;
  onCreateChapterFromImport: (title: string, html: string, documentModel?: DocumentModel) => Promise<void>;
  onReplaceChapterContent: (chapterId: string, html: string, documentModel?: DocumentModel) => Promise<void>;
  onUpdateChapterDriveLink?: (
    chapterId: string,
    driveMeta: {
      driveDocId?: string;
      driveDocName?: string;
      driveDocMimeType?: string;
      driveAutoSave?: boolean;
      driveLastSyncedAt?: string;
    } | null
  ) => Promise<void>;
  onUpdateProjectDriveSync?: (driveSync: ProjectDriveSync | null) => Promise<void>;
  onGetProjectBundleForDrive?: () => Promise<Record<string, any> | null>;
  onAuthReconnected?: () => void;
  cloudSyncState?: 'idle' | 'syncing' | 'synced' | 'needs_auth' | 'error';
  cloudSyncError?: string | null;
  onClose: () => void;
}

type PendingRemoteMutation =
  | { kind: 'create'; chapter: Chapter; enableAutoSave?: boolean }
  | { kind: 'update'; chapter: Chapter; targetDoc: GoogleDriveDocItem; enableAutoSave?: boolean }
  | { kind: 'enable_doc_autosave'; chapter: Chapter; docId: string; docName: string; mimeType?: string }
  | { kind: 'project_backup'; enableAutoSave: boolean };

export const GoogleDocsModal: React.FC<GoogleDocsModalProps> = ({
  project,
  activeChapter,
  chapters,
  settings,
  onCreateChapterFromImport,
  onReplaceChapterContent,
  onUpdateChapterDriveLink,
  onUpdateProjectDriveSync,
  onGetProjectBundleForDrive,
  onAuthReconnected,
  cloudSyncState,
  cloudSyncError,
  onClose,
}) => {
  const [needsAuth, setNeedsAuth] = useState(true);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [driveDocs, setDriveDocs] = useState<GoogleDriveDocItem[]>([]);
  const [driveQuery, setDriveQuery] = useState('');
  const [loadingDocs, setLoadingDocs] = useState(false);

  const [pendingImport, setPendingImport] = useState<{
    title: string;
    html: string;
    documentModel?: DocumentModel;
    conflict: SyncConflictCheckResult | null;
    sourceDoc?: GoogleDriveDocItem;
  } | null>(null);

  const [pendingRemoteWrite, setPendingRemoteWrite] = useState<PendingRemoteMutation | null>(null);
  const [enableAutoSaveOnCreate, setEnableAutoSaveOnCreate] = useState(true);
  const [enableAutoSaveOnImport, setEnableAutoSaveOnImport] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const buildChapterExportConfig = (chapter: Chapter): ExportConfig => ({
    format: 'docx',
    scope: 'chapter',
    chapterId: chapter.id,
    pageSize: settings.pageSize,
    marginMm: settings.marginMm,
    fontFamily: settings.editorFont,
    fontSizePt: 11,
    lineHeight: settings.lineHeight,
    firstLineIndentCm: 1.25,
    includeTableOfContents: false,
    includePageNumbers: settings.showPageNumbers,
    startChaptersOnNewPage: false,
    headerText: settings.headerText || project.name,
    footerText: settings.footerText || '',
  });

  const handleDriveError = (err: unknown) => {
    if (isGoogleDriveAuthExpiredError(err)) {
      invalidateCachedGoogleToken();
      setNeedsAuth(true);
      setPendingRemoteWrite(null);
      setErrorMsg(err.message);
      return;
    }
    setErrorMsg((err as Error)?.message || 'Erro ao comunicar com o Google Drive.');
  };

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user) => {
        setGoogleUser(user);
        setNeedsAuth(false);
      },
      () => {
        setGoogleUser(null);
        setNeedsAuth(true);
        setDriveDocs([]);
      }
    );
    return unsubscribe;
  }, []);

  const loadDriveDocs = async (queryText = driveQuery) => {
    const token = await getGoogleAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setLoadingDocs(true);
    setErrorMsg(null);
    try {
      const files = await listGoogleDriveDocuments(token, queryText);
      setDriveDocs(files);
    } catch (err) {
      handleDriveError(err);
    } finally {
      setLoadingDocs(false);
    }
  };

  useEffect(() => {
    if (!needsAuth) {
      loadDriveDocs('').catch(() => {});
    }
  }, [needsAuth]);

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setErrorMsg(null);
    try {
      const res = await signInGoogleWorkspace();
      setGoogleUser(res.user);
      setNeedsAuth(false);
      onAuthReconnected?.();
      await loadDriveDocs('');
    } catch (err) {
      setErrorMsg(`Falha ao autenticar no Google: ${(err as Error).message}`);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGoogleWorkspace();
    setGoogleUser(null);
    setNeedsAuth(true);
    setDriveDocs([]);
    setPendingRemoteWrite(null);
    setStatusMsg('Sessão Google desconectada com segurança.');
  };

  const handleImportFromDrive = async (doc: GoogleDriveDocItem) => {
    const token = await getGoogleAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const parsed = await fetchGoogleDriveDocumentContent(token, doc);
      const conflict = activeChapter
        ? detectSyncConflict({
            localChapter: activeChapter,
            incomingText: parsed.plainText,
            incomingUpdatedAt: doc.modifiedTime || new Date().toISOString(),
          })
        : null;
      const linkedModel: DocumentModel = {
        ...(parsed.documentModel ?? {
          sections: [createDefaultSectionConfig(settings, 0)],
          styles: [],
          tocEntries: [],
          footnotes: [],
          sourceFormat: 'google-docs',
        }),
        driveDocId: doc.id,
        driveDocName: doc.name,
        driveDocMimeType: doc.mimeType,
        driveAutoSave: false,
        driveLastSyncedAt: doc.modifiedTime || new Date().toISOString(),
      };
      setEnableAutoSaveOnImport(true);
      setPendingImport({
        title: parsed.title,
        html: parsed.html,
        documentModel: linkedModel,
        conflict,
        sourceDoc: doc,
      });
    } catch (err) {
      handleDriveError(err);
    } finally {
      setBusy(false);
    }
  };

  const handlePullLinkedDocFromDrive = async () => {
    if (!activeChapter?.documentModel?.driveDocId) return;
    const token = await getGoogleAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const meta = await getGoogleDriveFileMetadata(token, activeChapter.documentModel.driveDocId);
      await handleImportFromDrive(meta);
    } catch (err) {
      handleDriveError(err);
    } finally {
      setBusy(false);
    }
  };

  const handlePickFromGoogleDrive = async (intent: 'import' | 'update') => {
    const token = await getGoogleAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const picked = await openGoogleDrivePicker({
        accessToken: token,
        mode: 'documents',
        title:
          intent === 'update'
            ? 'Escolha o Google Doc ou .docx para atualizar no Drive'
            : 'Escolha um Google Doc ou .docx do seu Google Drive',
      });
      if (!picked) return;
      if (intent === 'update' && activeChapter) {
        setPendingRemoteWrite({
          kind: 'update',
          chapter: activeChapter,
          targetDoc: picked,
          enableAutoSave: true,
        });
      } else {
        await handleImportFromDrive(picked);
        await loadDriveDocs(driveQuery);
      }
    } catch (err) {
      handleDriveError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRemoteWrite = async () => {
    if (!pendingRemoteWrite) return;
    const token = await getGoogleAccessToken();
    if (!token) {
      setNeedsAuth(true);
      setPendingRemoteWrite(null);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const nowIso = new Date().toISOString();
      if (pendingRemoteWrite.kind === 'create') {
        const config = buildChapterExportConfig(pendingRemoteWrite.chapter);
        const res = await createGoogleDocFromChapter({
          accessToken: token,
          project,
          chapter: pendingRemoteWrite.chapter,
          config,
        });
        await onUpdateChapterDriveLink?.(pendingRemoteWrite.chapter.id, {
          driveDocId: res.documentId,
          driveDocName: `${project.name} - ${pendingRemoteWrite.chapter.title}`,
          driveDocMimeType: GOOGLE_DOC_MIME,
          driveAutoSave: Boolean(pendingRemoteWrite.enableAutoSave),
          driveLastSyncedAt: nowIso,
        });
        setStatusMsg(
          `Novo Google Doc criado e vinculado para "${pendingRemoteWrite.chapter.title}" (ID: ${res.documentId}).`
        );
        await loadDriveDocs(driveQuery);
      } else if (pendingRemoteWrite.kind === 'update') {
        const config = buildChapterExportConfig(pendingRemoteWrite.chapter);
        const updated = await updateExistingGoogleDocFromChapter({
          accessToken: token,
          documentId: pendingRemoteWrite.targetDoc.id,
          chapter: pendingRemoteWrite.chapter,
          project,
          config,
          mimeType: pendingRemoteWrite.targetDoc.mimeType,
        });
        await onUpdateChapterDriveLink?.(pendingRemoteWrite.chapter.id, {
          driveDocId: pendingRemoteWrite.targetDoc.id,
          driveDocName: pendingRemoteWrite.targetDoc.name,
          driveDocMimeType: pendingRemoteWrite.targetDoc.mimeType,
          driveAutoSave:
            pendingRemoteWrite.enableAutoSave ??
            Boolean(pendingRemoteWrite.chapter.documentModel?.driveAutoSave),
          driveLastSyncedAt: updated.modifiedTime || nowIso,
        });
        const kindLabel = pendingRemoteWrite.targetDoc.mimeType === DOCX_MIME ? 'DOCX' : 'Google Doc';
        setStatusMsg(
          `Arquivo ${kindLabel} "${pendingRemoteWrite.targetDoc.name}" atualizado no Google Drive com formatação preservada.`
        );
        await loadDriveDocs(driveQuery);
      } else if (pendingRemoteWrite.kind === 'enable_doc_autosave') {
        const config = buildChapterExportConfig(pendingRemoteWrite.chapter);
        const updated = await updateExistingGoogleDocFromChapter({
          accessToken: token,
          documentId: pendingRemoteWrite.docId,
          chapter: pendingRemoteWrite.chapter,
          project,
          config,
          mimeType: pendingRemoteWrite.mimeType || pendingRemoteWrite.chapter.documentModel?.driveDocMimeType,
        });
        await onUpdateChapterDriveLink?.(pendingRemoteWrite.chapter.id, {
          driveDocId: pendingRemoteWrite.docId,
          driveDocName: pendingRemoteWrite.docName,
          driveDocMimeType: pendingRemoteWrite.mimeType || pendingRemoteWrite.chapter.documentModel?.driveDocMimeType,
          driveAutoSave: true,
          driveLastSyncedAt: updated.modifiedTime || nowIso,
        });
        setStatusMsg(`Atualização automática no Google Drive ativada para "${pendingRemoteWrite.docName}".`);
      } else if (pendingRemoteWrite.kind === 'project_backup') {
        const bundle = await onGetProjectBundleForDrive?.();
        if (!bundle) {
          throw new Error('Não foi possível obter os dados completos do projeto para backup.');
        }
        const saved = await upsertGoogleDriveProjectBackup({
          accessToken: token,
          bundle,
          existingFileId: project.driveSync?.projectFileId,
          fileName: project.driveSync?.projectFileName,
        });
        await onUpdateProjectDriveSync?.({
          provider: 'google_drive',
          projectFileId: saved.fileId,
          projectFileName: saved.fileName,
          autoSaveEnabled: pendingRemoteWrite.enableAutoSave,
          lastSyncedAt: nowIso,
          accountEmail: googleUser?.email || undefined,
        });
        setStatusMsg(
          pendingRemoteWrite.enableAutoSave
            ? `Projeto salvo em "${saved.fileName}" no Google Drive com salvamento automático na nuvem ativo.`
            : `Backup "${saved.fileName}" atualizado no Google Drive.`
        );
      }
      setPendingRemoteWrite(null);
    } catch (err) {
      handleDriveError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const parsed = await importGoogleDocsExportFile(file);
      const conflict = activeChapter
        ? detectSyncConflict({
            localChapter: activeChapter,
            incomingText: parsed.plainText,
            incomingUpdatedAt: new Date(file.lastModified).toISOString(),
          })
        : null;
      setPendingImport({
        title: parsed.title,
        html: parsed.html,
        documentModel: parsed.documentModel,
        conflict,
      });
    } catch (err) {
      setErrorMsg(`Erro ao ler arquivo: ${(err as Error).message}`);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleExportForGoogleDocs = async () => {
    setBusy(true);
    try {
      const config: ExportConfig = {
        format: 'docx',
        scope: activeChapter ? 'chapter' : 'book',
        chapterId: activeChapter?.id,
        pageSize: settings.pageSize,
        marginMm: settings.marginMm,
        fontFamily: settings.editorFont,
        fontSizePt: 11,
        lineHeight: settings.lineHeight,
        firstLineIndentCm: 1.25,
        includeTableOfContents: true,
        includePageNumbers: settings.showPageNumbers,
        startChaptersOnNewPage: true,
        headerText: settings.headerText || project.name,
        footerText: settings.footerText || '',
      };
      const targetChapters = activeChapter ? [activeChapter] : chapters;
      const { blob, fileName } = await exportFaithfulDocxBlob(project, targetChapters, config);
      triggerBlobDownload(blob, fileName);
      setStatusMsg(`Pacote "${fileName}" gerado com formatação preservada para abrir no Google Docs.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="nf-modal-glass flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl">
        <div className="nf-border flex items-center justify-between border-b px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">
              Integração Google Docs &amp; Drive
            </h2>
            <p className="nf-muted-text text-xs">
              Vincule arquivos .docx ou Google Docs direto do seu Google Drive com atualização automática preservando a formatação.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="nf-muted-text rounded p-1 hover:bg-sky-500/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-6 text-xs">
          <div className="nf-surface-alt nf-border flex items-start gap-2.5 rounded-lg border p-3">
            <ShieldCheck className="nf-accent-text mt-0.5 h-4 w-4 shrink-0" />
            <span>{GOOGLE_WORKSPACE_SYNC_NOTE}</span>
          </div>

          {(cloudSyncState === 'error' || cloudSyncState === 'needs_auth') && cloudSyncError && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-400/50 bg-amber-950/40 p-3 text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <div className="font-semibold">
                  {cloudSyncState === 'needs_auth'
                    ? 'Sincronização automática aguardando reconexão'
                    : 'Falha na última sincronização automática com o Google Drive'}
                </div>
                <p className="mt-0.5 text-[11px]">{cloudSyncError}</p>
              </div>
            </div>
          )}

          <details className="nf-surface-alt nf-border rounded-lg border px-3 py-2">
            <summary className="flex cursor-pointer items-center gap-2 font-medium text-[11px] select-none">
              <Info className="h-3.5 w-3.5 text-sky-400 shrink-0" />
              <span>Como funciona (100% gratuito, privado com Google Picker e sem banco de dados)</span>
            </summary>
            <div className="nf-muted-text mt-2 space-y-1.5 text-[11px] leading-relaxed">
              <p>
                • <strong>Privacidade máxima (escopo mínimo <code>drive.file</code>):</strong> o NovelForge não lê sua conta inteira — ele acessa apenas os arquivos que você escolher na janela oficial do <strong>Google Picker</strong> ou criar pelo app.
              </p>
              <p>
                • <strong>Sem banco de dados pago:</strong> seus projetos são gravados no SQLite local do seu computador e sincronizados diretamente nos seus arquivos do <strong>Google Drive gratuito</strong>.
              </p>
              <p>
                • <strong>Formatação preservada:</strong> ao editar um <code>.docx</code> ou <strong>Google Doc</strong> vinculado, o NovelForge atualiza o mesmo arquivo mantendo títulos, negrito, itálico, fontes, margens e imagens.
              </p>
              <p>
                • <strong>Segurança de sessão (~1 hora):</strong> o token do Google fica apenas na memória RAM. Quando expirar, basta clicar no ícone de nuvem para reconectar sem perder nada.
              </p>
            </div>
          </details>

          {/* Firebase Google Workspace Auth Card */}
          <div className="nf-surface-alt nf-border rounded-lg border p-4">
            {needsAuth ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="font-semibold">Conectar Google Docs e Google Drive</div>
                  <div className="nf-muted-text mt-0.5 text-[11px]">
                    O token fica apenas em memória durante a sessão atual e nunca é gravado em disco.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleGoogleSignIn}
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
                      {authBusy ? 'Conectando...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-emerald-500">
                      Conectado como {googleUser?.displayName || googleUser?.email || 'Conta Google'}
                    </div>
                    {googleUser?.email && (
                      <div className="nf-muted-text text-[11px]">{googleUser.email}</div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeChapter && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setPendingRemoteWrite({
                            kind: 'create',
                            chapter: activeChapter,
                            enableAutoSave: enableAutoSaveOnCreate,
                          })
                        }
                        className="nf-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium"
                      >
                        <CloudUpload className="h-3.5 w-3.5" />
                        Enviar capítulo para novo Google Doc
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="nf-border inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 hover:bg-sky-500/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sair
                    </button>
                  </div>
                </div>

                {/* Active Chapter Google Drive / Docs Auto-Save Status */}
                {activeChapter?.documentModel?.driveDocId && (
                  <div className="nf-border flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-sky-500/10 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-semibold text-sky-200 truncate">
                        <span className="truncate">
                          Capítulo vinculado: {activeChapter.documentModel.driveDocName || activeChapter.documentModel.driveDocId}
                        </span>
                        <span className="shrink-0 rounded border border-sky-400/30 bg-sky-500/15 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-sky-300">
                          {activeChapter.documentModel.driveDocMimeType === DOCX_MIME ? 'DOCX' : 'Google Doc'}
                        </span>
                      </div>
                      <div className="nf-muted-text text-[10px]">
                        {activeChapter.documentModel.driveAutoSave
                          ? 'Atualização automática ativa neste arquivo do Drive durante a edição.'
                          : 'Vinculado ao Google Drive (atualização automática pausada).'}
                        {activeChapter.documentModel.driveLastSyncedAt &&
                          ` · Última sinc.: ${new Date(activeChapter.documentModel.driveLastSyncedAt).toLocaleString('pt-BR')}`}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeChapter.documentModel.driveAutoSave ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            onUpdateChapterDriveLink?.(activeChapter.id, {
                              ...activeChapter.documentModel,
                              driveAutoSave: false,
                            })
                          }
                          className="nf-border rounded border px-2 py-1 text-[11px] hover:bg-white/5"
                        >
                          Pausar auto-save
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setPendingRemoteWrite({
                              kind: 'enable_doc_autosave',
                              chapter: activeChapter,
                              docId: activeChapter.documentModel!.driveDocId!,
                              docName: activeChapter.documentModel!.driveDocName || activeChapter.title,
                              mimeType: activeChapter.documentModel!.driveDocMimeType,
                            })
                          }
                          className="nf-btn-primary rounded px-2.5 py-1 text-[11px] font-medium"
                        >
                          Ativar auto-save
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setPendingRemoteWrite({
                            kind: 'update',
                            chapter: activeChapter,
                            targetDoc: {
                              id: activeChapter.documentModel!.driveDocId!,
                              name: activeChapter.documentModel!.driveDocName || activeChapter.title,
                              mimeType:
                                activeChapter.documentModel!.driveDocMimeType || GOOGLE_DOC_MIME,
                            },
                            enableAutoSave: Boolean(activeChapter.documentModel?.driveAutoSave),
                          })
                        }
                        className="nf-border rounded border px-2 py-1 text-[11px] hover:bg-white/5"
                      >
                        Enviar agora
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handlePullLinkedDocFromDrive}
                        title="Baixar a versão mais recente salva no Google Drive com verificação de conflito"
                        className="nf-border inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] hover:bg-white/5"
                      >
                        <ArrowDownToLine className="h-3 w-3" />
                        Puxar do Drive
                      </button>
                    </div>
                  </div>
                )}

                {/* Full Project Google Drive Backup & Auto-Save */}
                {onGetProjectBundleForDrive && onUpdateProjectDriveSync && (
                  <div className="nf-border flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">
                        Backup &amp; Auto-Save do Projeto Completo no Google Drive
                      </div>
                      <div className="nf-muted-text text-[10px]">
                        {project.driveSync?.projectFileId
                          ? `${project.driveSync.projectFileName || 'Projeto.nfbackup.json'} · ${
                              project.driveSync.autoSaveEnabled
                                ? 'Auto-save na nuvem ATIVO'
                                : 'Sincronização manual'
                            }${
                              project.driveSync.lastSyncedAt
                                ? ` · Último backup: ${new Date(project.driveSync.lastSyncedAt).toLocaleString('pt-BR')}`
                                : ''
                            }`
                          : 'Salve o projeto inteiro (.nfbackup.json) no Google Drive para editar com salvamento automático na nuvem.'}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {project.driveSync?.autoSaveEnabled ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            onUpdateProjectDriveSync({
                              provider: 'google_drive',
                              ...project.driveSync,
                              autoSaveEnabled: false,
                            })
                          }
                          className="nf-border rounded border px-2.5 py-1 text-[11px] hover:bg-white/5"
                        >
                          Pausar auto-save na nuvem
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingRemoteWrite({ kind: 'project_backup', enableAutoSave: true })}
                          className="nf-btn-primary rounded px-2.5 py-1 text-[11px] font-medium"
                        >
                          Salvar &amp; Ativar Auto-Save no Drive
                        </button>
                      )}
                      {project.driveSync?.projectFileId && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setPendingRemoteWrite({
                              kind: 'project_backup',
                              enableAutoSave: Boolean(project.driveSync?.autoSaveEnabled),
                            })
                          }
                          className="nf-border rounded border px-2.5 py-1 text-[11px] hover:bg-white/5"
                        >
                          Enviar backup agora
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Google Picker Primary File Selector (minimal drive.file scope) */}
                <div className="nf-border flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/5 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">Abrir ou vincular arquivo do Google Drive</div>
                    <div className="nf-muted-text text-[10px]">
                      Use o seletor oficial do Google para autorizar e abrir qualquer Google Doc ou .docx das suas pastas.
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handlePickFromGoogleDrive('import')}
                      className="nf-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-medium"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Escolher no Google Drive
                    </button>
                    {activeChapter && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handlePickFromGoogleDrive('update')}
                        className="nf-border inline-flex items-center gap-1 rounded-lg border border-sky-500/40 px-2.5 py-1.5 text-[11px] text-sky-400 hover:bg-sky-500/15"
                      >
                        <CloudUpload className="h-3.5 w-3.5" />
                        Vincular p/ atualizar
                      </button>
                    )}
                  </div>
                </div>

                {/* Authorized / Recent NovelForge Drive Files */}
                <div className="space-y-1.5">
                  <div className="nf-muted-text text-[10px] font-medium uppercase tracking-wider">
                    Arquivos já abertos ou criados pelo NovelForge
                  </div>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="nf-muted-text pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5" />
                      <input
                        type="search"
                        value={driveQuery}
                        onChange={(e) => setDriveQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') loadDriveDocs(driveQuery).catch(() => {});
                        }}
                        placeholder="Filtrar arquivos já vinculados..."
                        className="nf-input w-full rounded-lg py-1.5 pl-8 pr-2.5 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={loadingDocs}
                      onClick={() => loadDriveDocs(driveQuery)}
                      className="nf-border inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 hover:bg-sky-500/10"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingDocs ? 'animate-spin' : ''}`} />
                      Atualizar
                    </button>
                  </div>
                </div>

                <div className="nf-border max-h-48 divide-y divide-sky-500/15 overflow-y-auto rounded-lg border">
                  {loadingDocs ? (
                    <div className="nf-muted-text p-3 text-center">Carregando arquivos autorizados do Google Drive...</div>
                  ) : driveDocs.length === 0 ? (
                    <div className="nf-muted-text p-3 text-center">
                      Nenhum arquivo vinculado ainda. Clique em <strong>“Escolher no Google Drive”</strong> acima para abrir qualquer Google Doc ou .docx da sua conta.
                    </div>
                  ) : (
                    driveDocs.map((doc) => {
                      const isDocx = doc.mimeType === DOCX_MIME;
                      return (
                        <div
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 hover:bg-sky-500/10"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 font-medium truncate">
                              <FileText className="nf-accent-text h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{doc.name}</span>
                              <span className="shrink-0 rounded border border-white/15 px-1 py-0.5 text-[9px] uppercase tracking-wider opacity-70">
                                {isDocx ? 'DOCX' : 'Doc'}
                              </span>
                            </div>
                            {doc.modifiedTime && (
                              <div className="nf-muted-text text-[10px]">
                                Atualizado em {new Date(doc.modifiedTime).toLocaleString('pt-BR')}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleImportFromDrive(doc)}
                              className="nf-border rounded border px-2 py-1 text-[11px] font-medium hover:bg-sky-500/15"
                            >
                              Importar
                            </button>
                            {activeChapter && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  setPendingRemoteWrite({
                                    kind: 'update',
                                    chapter: activeChapter,
                                    targetDoc: doc,
                                    enableAutoSave: true,
                                  })
                                }
                                className="nf-border rounded border border-sky-500/40 px-2 py-1 text-[11px] text-sky-400 hover:bg-sky-500/15"
                              >
                                Atualizar no Drive
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Mandatory Explicit Confirmation Dialog before any Google Drive/Docs write */}
          {pendingRemoteWrite && (
            <div className="space-y-3 rounded-lg border border-sky-400/50 bg-sky-500/10 p-4">
              <div className="flex items-start gap-2 font-semibold text-sky-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <span>
                  {pendingRemoteWrite.kind === 'create'
                    ? `Confirmar criação de novo documento no Google Drive para "${pendingRemoteWrite.chapter.title}"?`
                    : pendingRemoteWrite.kind === 'update'
                      ? `Confirmar atualização de "${pendingRemoteWrite.targetDoc.name}" no Google Drive com o conteúdo de "${pendingRemoteWrite.chapter.title}"?`
                      : pendingRemoteWrite.kind === 'enable_doc_autosave'
                        ? `Ativar atualização automática direta no arquivo "${pendingRemoteWrite.docName}" no Google Drive?`
                        : `Confirmar gravação do projeto "${project.name}" no Google Drive (.nfbackup.json)?`}
                </span>
              </div>
              <p className="nf-muted-text text-[11px]">
                {pendingRemoteWrite.kind === 'create'
                  ? 'Um novo Google Doc será salvo na sua conta Google Drive com a formatação completa deste capítulo.'
                  : pendingRemoteWrite.kind === 'update'
                    ? 'O arquivo remoto no Google Drive será atualizado mantendo o mesmo link/ID e preservando estilos, títulos, margens e formatação.'
                    : pendingRemoteWrite.kind === 'enable_doc_autosave'
                      ? 'As próximas edições neste capítulo serão enviadas automaticamente para o arquivo vinculado no Google Drive enquanto você estiver autenticado.'
                      : pendingRemoteWrite.enableAutoSave
                        ? 'O arquivo completo do projeto (.nfbackup.json) será salvo no seu Google Drive e atualizado automaticamente após suas edições.'
                        : 'O backup completo do projeto (.nfbackup.json) será enviado para a sua conta Google Drive.'}
              </p>
              {pendingRemoteWrite.kind === 'create' && (
                <label className="flex items-center gap-2 text-[11px]">
                  <input
                    type="checkbox"
                    checked={enableAutoSaveOnCreate}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setEnableAutoSaveOnCreate(checked);
                      setPendingRemoteWrite({ ...pendingRemoteWrite, enableAutoSave: checked });
                    }}
                  />
                  <span>Manter salvamento automático vinculado a este Google Doc após criar</span>
                </label>
              )}
              {pendingRemoteWrite.kind === 'update' && (
                <label className="flex items-center gap-2 text-[11px]">
                  <input
                    type="checkbox"
                    checked={Boolean(pendingRemoteWrite.enableAutoSave)}
                    onChange={(e) =>
                      setPendingRemoteWrite({
                        ...pendingRemoteWrite,
                        enableAutoSave: e.target.checked,
                      })
                    }
                  />
                  <span>Manter atualização automática neste arquivo do Google Drive após enviar</span>
                </label>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPendingRemoteWrite(null)}
                  className="nf-border rounded-lg border px-3 py-1.5 hover:bg-white/5"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmRemoteWrite}
                  className="nf-btn-primary rounded-lg px-3.5 py-1.5 font-semibold"
                >
                  {busy ? 'Enviando...' : 'Confirmar envio'}
                </button>
              </div>
            </div>
          )}

          {/* Offline / Local DOCX & HTML Transfer */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="nf-border flex cursor-pointer flex-col items-start gap-1.5 rounded-lg border p-4 hover:border-sky-500/60 hover:bg-sky-500/10">
              <FileUp className="nf-accent-text h-5 w-5" />
              <span className="font-semibold">Importar arquivo do Google Docs</span>
              <span className="nf-muted-text text-[11px]">
                Aceita arquivo .docx ou .html exportado via Google Docs (Arquivo → Fazer download).
              </span>
              <input
                type="file"
                accept=".docx,.html,.htm"
                className="hidden"
                disabled={busy}
                onChange={handleFileChange}
              />
            </label>

            <button
              type="button"
              disabled={busy || chapters.length === 0}
              onClick={handleExportForGoogleDocs}
              className="nf-border flex flex-col items-start gap-1.5 rounded-lg border p-4 text-left hover:border-sky-500/60 hover:bg-sky-500/10 disabled:opacity-50"
            >
              <Download className="nf-accent-text h-5 w-5" />
              <span className="font-semibold">Exportar DOCX para Google Docs</span>
              <span className="nf-muted-text text-[11px]">
                Gera .docx com estilos, títulos, margens, notas e cabeçalhos compatíveis com Google Docs.
              </span>
            </button>
          </div>

          {pendingImport && (
            <div className="space-y-3 rounded-lg border border-sky-400/50 bg-sky-500/10 p-4">
              <div className="font-semibold">
                Documento pronto: "{pendingImport.title}"
              </div>

              {pendingImport.conflict?.hasConflict ? (
                <div className="flex items-start gap-2 rounded border border-rose-400/50 bg-rose-950/40 p-2.5 text-rose-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <div className="font-semibold">Conflito detectado com o capítulo atual</div>
                    <p className="mt-0.5 text-[11px]">{pendingImport.conflict.reason}</p>
                    <p className="mt-1 font-mono-tabular text-[10px]">
                      Local: {pendingImport.conflict.localWords} pal. · Importado: {pendingImport.conflict.incomingWords} pal.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  Sem conflitos com o capítulo ativo.
                </div>
              )}

              {pendingImport.sourceDoc && (
                <label className="flex cursor-pointer items-center gap-2 text-[11px]">
                  <input
                    type="checkbox"
                    checked={enableAutoSaveOnImport}
                    onChange={(e) => setEnableAutoSaveOnImport(e.target.checked)}
                  />
                  <span>
                    Ativar atualização automática neste arquivo do Google Drive ("{pendingImport.sourceDoc.name}") após importar
                  </span>
                </label>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const finalModel = pendingImport.documentModel
                      ? {
                          ...pendingImport.documentModel,
                          driveAutoSave: pendingImport.sourceDoc ? enableAutoSaveOnImport : false,
                        }
                      : undefined;
                    await onCreateChapterFromImport(
                      pendingImport.title,
                      pendingImport.html,
                      finalModel
                    );
                    setStatusMsg(
                      pendingImport.sourceDoc && enableAutoSaveOnImport
                        ? `Novo capítulo "${pendingImport.title}" criado e vinculado com atualização automática no Google Drive.`
                        : `Novo capítulo "${pendingImport.title}" criado sem alterar o rascunho atual.`
                    );
                    setPendingImport(null);
                  }}
                  className="nf-btn-primary rounded-lg px-3 py-1.5 font-semibold"
                >
                  Criar como novo capítulo (Seguro)
                </button>
                {activeChapter && (
                  <button
                    type="button"
                    onClick={async () => {
                      const finalModel = pendingImport.documentModel
                        ? {
                            ...pendingImport.documentModel,
                            driveAutoSave: pendingImport.sourceDoc ? enableAutoSaveOnImport : false,
                          }
                        : undefined;
                      await onReplaceChapterContent(
                        activeChapter.id,
                        pendingImport.html,
                        finalModel
                      );
                      setStatusMsg(
                        pendingImport.sourceDoc && enableAutoSaveOnImport
                          ? `Capítulo "${activeChapter.title}" atualizado com atualização automática ativa no Google Drive.`
                          : `Capítulo "${activeChapter.title}" atualizado com confirmação explícita.`
                      );
                      setPendingImport(null);
                    }}
                    className="rounded-lg border border-rose-400/60 bg-rose-950/40 px-3 py-1.5 font-medium text-rose-200 hover:bg-rose-900/50"
                  >
                    Substituir "{activeChapter.title}"
                  </button>
                )}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-rose-400/50 bg-rose-950/40 p-2.5 text-rose-200">
              {errorMsg}
            </div>
          )}

          {statusMsg && (
            <div className="rounded-lg border border-emerald-400/40 bg-emerald-950/40 p-2.5 text-emerald-200">
              {statusMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

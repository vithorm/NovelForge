import type { Chapter, DocxImportReport, DocumentModel, ExportConfig, Project } from '../../types/novelforge';
import { buildFaithfulDocxBuffer } from '../docx-export/ooxmlExporter';
import { parseDocxPackage } from '../docx-import/ooxmlParser';
import { createDefaultSectionConfig } from '../section-management/sectionManager';

export const GOOGLE_WORKSPACE_SYNC_NOTE =
  'Usa somente a permissão mínima do Google Drive (drive.file) com Google Picker: o NovelForge acessa apenas os arquivos que você escolher abrir ou criar pelo app. Toda gravação remota exige confirmação explícita.';

export interface SyncConflictCheckResult {
  hasConflict: boolean;
  reason: string;
  localWords: number;
  incomingWords: number;
  localUpdatedAt: string;
  incomingTimestamp: string;
}


function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function htmlToStructuredPlainText(html: string): string {
  return html
    .replace(/<\/(h[1-6]|p|li|blockquote|div|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function buildGoogleDocsFallbackModel(): DocumentModel {
  return {
    sections: [createDefaultSectionConfig(undefined, 0)],
    styles: [],
    tocEntries: [],
    footnotes: [],
    docDefaults: {
      fontFamily: 'Arial',
      fontSizePt: 11,
      lineHeight: 1.15,
      spaceAfterPt: 0,
      firstLineIndentMm: 0,
    },
    preserveOriginalFormatting: true,
    sourceFormat: 'google-docs',
    importedAt: new Date().toISOString(),
  };
}

/**
 * Sanitizes and normalizes an HTML export from Google Docs, preserving structural headings,
 * paragraph alignment, bold/italic/underline, lists, tables, and page breaks while stripping scripts/trackers.
 */
export function sanitizeGoogleDocsHtml(rawHtml: string): string {
  const withoutDangerous = rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<head[\s\S]*?<\/head>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');

  const bodyMatch = withoutDangerous.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  let body = bodyMatch ? bodyMatch[1] : withoutDangerous;

  body = body.replace(
    /<hr[^>]*style=["'][^"']*page-break-before\s*:\s*always[^"']*["'][^>]*\/?>/gi,
    '<div data-section-break="page">Quebra de Página</div>'
  );

  body = body.replace(/href="https:\/\/www\.google\.com\/url\?q=([^"&]+)[^"]*"/gi, (_m, target) => {
    try {
      const decoded = decodeURIComponent(target);
      if (/^https?:\/\//i.test(decoded)) {
        return `href="${escapeHtml(decoded)}"`;
      }
    } catch {
      // ignore invalid encoding
    }
    return 'href="#"';
  });

  return body.trim() || '<p></p>';
}

export async function importGoogleDocsExportFile(file: File): Promise<{
  title: string;
  html: string;
  plainText: string;
  documentModel?: DocumentModel;
  docxReport?: DocxImportReport;
  detectedFormat: 'docx' | 'html';
}> {
  const baseTitle = file.name.replace(/\.[^.]+$/, '') || 'Documento Google Docs';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'html';

  if (ext === 'docx') {
    const buffer = await file.arrayBuffer();
    const parsed = await parseDocxPackage(buffer, file.name);
    return {
      title: parsed.title,
      html: parsed.html,
      plainText: htmlToStructuredPlainText(parsed.html),
      documentModel: { ...parsed.documentModel, sourceFormat: 'google-docs', preserveOriginalFormatting: true },
      docxReport: parsed.report,
      detectedFormat: 'docx',
    };
  }

  const rawHtml = await file.text();
  const cleanHtml = sanitizeGoogleDocsHtml(rawHtml);
  return {
    title: baseTitle,
    html: cleanHtml,
    plainText: htmlToStructuredPlainText(cleanHtml),
    documentModel: buildGoogleDocsFallbackModel(),
    detectedFormat: 'html',
  };
}

/**
 * Checks whether replacing an existing chapter with an imported Google Docs version
 * would overwrite newer or divergent local edits.
 */
export function detectSyncConflict(params: {
  localChapter: Chapter;
  incomingText: string;
  incomingUpdatedAt?: string;
}): SyncConflictCheckResult {
  const { localChapter, incomingText } = params;
  const localNormalized = (localChapter.contentText || '').trim();
  const incomingNormalized = incomingText.trim();
  const localWords = localNormalized ? localNormalized.split(/\s+/).length : 0;
  const incomingWords = incomingNormalized ? incomingNormalized.split(/\s+/).length : 0;
  const incomingTimestamp = params.incomingUpdatedAt || new Date().toISOString();

  if (!localNormalized || localNormalized === incomingNormalized) {
    return {
      hasConflict: false,
      reason: 'Nenhuma divergência detectada.',
      localWords,
      incomingWords,
      localUpdatedAt: localChapter.updatedAt,
      incomingTimestamp,
    };
  }

  const localTime = new Date(localChapter.updatedAt).getTime();
  const incomingTime = new Date(incomingTimestamp).getTime();

  if (!Number.isNaN(localTime) && !Number.isNaN(incomingTime) && localTime > incomingTime) {
    return {
      hasConflict: true,
      reason:
        'A versão local no NovelForge foi editada mais recentemente que o documento recebido. Confirmar antes de substituir.',
      localWords,
      incomingWords,
      localUpdatedAt: localChapter.updatedAt,
      incomingTimestamp,
    };
  }

  return {
    hasConflict: true,
    reason: `O capítulo local (${localWords} palavras) possui conteúdo diferente do documento importado (${incomingWords} palavras).`,
    localWords,
    incomingWords,
    localUpdatedAt: localChapter.updatedAt,
    incomingTimestamp,
  };
}

export const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export class GoogleDriveAuthExpiredError extends Error {
  readonly status = 401;
  constructor(
    message = 'Sessão do Google expirada (duração de ~1 hora). Clique em "Sign in with Google" para reconectar — suas alterações locais continuam salvas.'
  ) {
    super(message);
    this.name = 'GoogleDriveAuthExpiredError';
  }
}

export function isGoogleDriveAuthExpiredError(err: unknown): err is GoogleDriveAuthExpiredError {
  return (
    err instanceof GoogleDriveAuthExpiredError ||
    (typeof err === 'object' &&
      err !== null &&
      ((err as { name?: string }).name === 'GoogleDriveAuthExpiredError' ||
        (err as { status?: number }).status === 401))
  );
}

function throwIfAuthExpired(res: Response): void {
  if (res.status === 401) {
    throw new GoogleDriveAuthExpiredError();
  }
}

export interface GoogleDriveDocItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

function buildFallbackExportContext(
  chapter: Chapter,
  project?: Project,
  config?: ExportConfig
): { project: Project; config: ExportConfig } {
  const docDefaults = chapter.documentModel?.docDefaults;
  const firstSection = chapter.documentModel?.sections?.[0];
  const nowIso = new Date().toISOString();

  const resolvedProject: Project = project ?? {
    id: chapter.projectId || 'drive-sync-project',
    name: chapter.title || 'Manuscrito',
    genre: 'Literatura',
    synopsis: '',
    tags: [],
    status: 'drafting',
    structureType: 'chapters',
    wordGoal: 50000,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const sectionPageSize = firstSection?.pageSize;
  const resolvedPageSize: ExportConfig['pageSize'] =
    sectionPageSize === 'A5' || sectionPageSize === 'Letter' || sectionPageSize === 'LightNovel'
      ? sectionPageSize
      : 'A4';

  const resolvedConfig: ExportConfig = config ?? {
    format: 'docx',
    scope: 'chapter',
    chapterId: chapter.id,
    pageSize: resolvedPageSize,
    marginMm: {
      top: firstSection?.margins?.topMm ?? 25,
      bottom: firstSection?.margins?.bottomMm ?? 25,
      left: firstSection?.margins?.leftMm ?? 25,
      right: firstSection?.margins?.rightMm ?? 25,
    },
    fontFamily: docDefaults?.fontFamily || 'Georgia',
    fontSizePt: docDefaults?.fontSizePt || 11,
    lineHeight: docDefaults?.lineHeight || 1.5,
    firstLineIndentCm:
      typeof docDefaults?.firstLineIndentMm === 'number'
        ? Number((docDefaults.firstLineIndentMm / 10).toFixed(2))
        : 1.25,
    includeTableOfContents: false,
    includePageNumbers: firstSection?.showPageNumbers ?? true,
    startChaptersOnNewPage: false,
    headerText: firstSection?.header?.defaultText || resolvedProject.name,
    footerText: firstSection?.footer?.defaultText || '',
  };

  return { project: resolvedProject, config: resolvedConfig };
}

export async function getGoogleDriveFileMetadata(
  accessToken: string,
  fileId: string
): Promise<GoogleDriveDocItem> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,modifiedTime,webViewLink`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  throwIfAuthExpired(res);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Não foi possível consultar os metadados no Google Drive (${res.status}): ${errText.slice(0, 160)}`);
  }
  return (await res.json()) as GoogleDriveDocItem;
}

export async function listGoogleDriveDocuments(
  accessToken: string,
  searchQuery = ''
): Promise<GoogleDriveDocItem[]> {
  const baseQuery =
    `(mimeType='${GOOGLE_DOC_MIME}' or mimeType='${DOCX_MIME}') and trashed=false and 'me' in owners`;
  const cleanSearch = searchQuery.trim().replace(/'/g, "\\'");
  const q = cleanSearch ? `${baseQuery} and name contains '${cleanSearch}'` : baseQuery;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&orderBy=modifiedTime%20desc&pageSize=25&fields=files(id,name,mimeType,modifiedTime,webViewLink)`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  throwIfAuthExpired(res);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Falha ao listar Google Drive (${res.status}): ${errText.slice(0, 160)}`);
  }
  const data = (await res.json()) as { files?: GoogleDriveDocItem[] };
  return data.files ?? [];
}

export async function fetchGoogleDriveDocumentContent(
  accessToken: string,
  file: GoogleDriveDocItem
): Promise<{
  title: string;
  html: string;
  plainText: string;
  documentModel?: DocumentModel;
  docxReport?: DocxImportReport;
}> {
  if (file.mimeType === GOOGLE_DOC_MIME) {
    const exportDocxUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(DOCX_MIME)}`;
    const docxRes = await fetch(exportDocxUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    throwIfAuthExpired(docxRes);
    if (docxRes.ok) {
      const buffer = await docxRes.arrayBuffer();
      const parsed = await parseDocxPackage(buffer, `${file.name}.docx`);
      return {
        title: parsed.title || file.name,
        html: parsed.html,
        plainText: htmlToStructuredPlainText(parsed.html),
        documentModel: { ...parsed.documentModel, sourceFormat: 'google-docs', preserveOriginalFormatting: true },
        docxReport: parsed.report,
      };
    }

    const exportHtmlUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text%2Fhtml`;
    const htmlRes = await fetch(exportHtmlUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    throwIfAuthExpired(htmlRes);
    if (!htmlRes.ok) {
      throw new Error(`Não foi possível ler o Google Doc (${htmlRes.status}).`);
    }
    const cleanHtml = sanitizeGoogleDocsHtml(await htmlRes.text());
    return {
      title: file.name,
      html: cleanHtml,
      plainText: htmlToStructuredPlainText(cleanHtml),
      documentModel: buildGoogleDocsFallbackModel(),
    };
  }

  const mediaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`;
  const res = await fetch(mediaUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  throwIfAuthExpired(res);
  if (!res.ok) {
    throw new Error(`Não foi possível baixar o arquivo DOCX do Drive (${res.status}).`);
  }
  const buffer = await res.arrayBuffer();
  const parsed = await parseDocxPackage(buffer, file.name);
  return {
    title: parsed.title || file.name.replace(/\.docx$/i, ''),
    html: parsed.html,
    plainText: htmlToStructuredPlainText(parsed.html),
    documentModel: { ...parsed.documentModel, sourceFormat: 'google-docs', preserveOriginalFormatting: true },
    docxReport: parsed.report,
  };
}

export async function createGoogleDocFromChapter(params: {
  accessToken: string;
  project: Project;
  chapter: Chapter;
  config: ExportConfig;
}): Promise<{ documentId: string; webViewLink: string }> {
  const { accessToken, project, chapter, config } = params;
  const docxBuffer = await buildFaithfulDocxBuffer(project, [chapter], config);
  const metadata = {
    name: `${project.name} - ${chapter.title}`,
    mimeType: GOOGLE_DOC_MIME,
  };

  const boundary = `novelforge_${Date.now()}`;
  const encoder = new TextEncoder();
  const part1 = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: ${DOCX_MIME}\r\n\r\n`
  );
  const part2 = new Uint8Array(docxBuffer);
  const part3 = encoder.encode(`\r\n--${boundary}--`);

  const body = new Uint8Array(part1.length + part2.length + part3.length);
  body.set(part1, 0);
  body.set(part2, part1.length);
  body.set(part3, part1.length + part2.length);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  throwIfAuthExpired(uploadRes);

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '');
    throw new Error(
      `Falha ao criar Google Doc no Google Drive (${uploadRes.status})${
        errText ? `: ${errText.slice(0, 140)}` : ''
      }.`
    );
  }

  const uploaded = (await uploadRes.json()) as { id: string; webViewLink?: string };
  return {
    documentId: uploaded.id,
    webViewLink: uploaded.webViewLink || `https://docs.google.com/document/d/${uploaded.id}/edit`,
  };
}

function buildMultipartRelatedBody(
  metadata: Record<string, unknown>,
  mediaContentType: string,
  mediaBytes: Uint8Array
): { boundary: string; body: Uint8Array<ArrayBuffer> } {
  const boundary = `novelforge_sync_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const encoder = new TextEncoder();
  const part1 = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: ${mediaContentType}\r\n\r\n`
  );
  const part3 = encoder.encode(`\r\n--${boundary}--`);
  const buffer = new ArrayBuffer(part1.length + mediaBytes.length + part3.length);
  const body = new Uint8Array(buffer);
  body.set(part1, 0);
  body.set(mediaBytes, part1.length);
  body.set(part3, part1.length + mediaBytes.length);
  return { boundary, body };
}

function buildCleanGoogleDocsHtmlPayload(chapter: Chapter): Uint8Array {
  const htmlBody = (chapter.contentHtml || '').trim() || `<p>${escapeHtml(chapter.contentText || '')}</p>`;
  const fullHtml =
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8" /><title>${escapeHtml(
      chapter.title || 'Manuscrito'
    )}</title></head><body>${htmlBody}</body></html>`;
  return new TextEncoder().encode(fullHtml);
}

/**
 * Updates an existing Google Drive file (both native Google Docs AND .docx files) in-place:
 * - For `.docx` files: uploads faithful OOXML `.docx` binary via `PATCH ...?uploadType=media`.
 * - For native Google Docs (`application/vnd.google-apps.document`): uploads via `PATCH ...?uploadType=multipart`
 *   converting the faithful OOXML `.docx` in-place (preserving file ID, headings, bold/italic/underline, fonts,
 *   margins, images, headers/footers), with automatic UTF-8 HTML multipart fallback if DOCX conversion fails.
 * Uses strictly the non-sensitive `drive.file` scope (works on files created by NovelForge or selected via Google Picker).
 */
export async function updateExistingGoogleDocFromChapter(params: {
  accessToken: string;
  documentId: string;
  chapter: Chapter;
  project?: Project;
  config?: ExportConfig;
  mimeType?: string;
}): Promise<{ modifiedTime?: string; webViewLink?: string }> {
  const { accessToken, documentId, chapter } = params;
  const isDocxTarget = params.mimeType === DOCX_MIME;
  const { project: resolvedProject, config: resolvedConfig } = buildFallbackExportContext(
    chapter,
    params.project,
    params.config
  );

  if (isDocxTarget) {
    const docxBuffer = await buildFaithfulDocxBuffer(resolvedProject, [chapter], resolvedConfig);
    const patchUrl = `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
      documentId
    )}?uploadType=media&fields=id,name,modifiedTime,webViewLink`;

    const mediaRes = await fetch(patchUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': DOCX_MIME,
      },
      body: new Uint8Array(docxBuffer),
    });
    throwIfAuthExpired(mediaRes);

    if (!mediaRes.ok) {
      const errText = await mediaRes.text().catch(() => '');
      if (mediaRes.status === 403 || mediaRes.status === 404) {
        throw new Error(
          `Sem permissão para atualizar este arquivo no Google Drive (${mediaRes.status}). Selecione o arquivo novamente pelo botão "Escolher no Google Drive" para reautorizar o acesso.`
        );
      }
      throw new Error(
        `Não foi possível atualizar o arquivo .docx no Google Drive (${mediaRes.status})${
          errText ? `: ${errText.slice(0, 140)}` : ''
        }.`
      );
    }

    const updated = (await mediaRes.json().catch(() => ({}))) as {
      modifiedTime?: string;
      webViewLink?: string;
    };
    return {
      modifiedTime: updated.modifiedTime || new Date().toISOString(),
      webViewLink: updated.webViewLink,
    };
  }

  // Native Google Doc: use multipart/related upload so Google Drive reliably converts and updates in-place
  const multipartUrl = `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
    documentId
  )}?uploadType=multipart&fields=id,name,modifiedTime,webViewLink`;

  let primaryError: string | null = null;
  try {
    const docxBuffer = await buildFaithfulDocxBuffer(resolvedProject, [chapter], resolvedConfig);
    const { boundary, body } = buildMultipartRelatedBody({}, DOCX_MIME, new Uint8Array(docxBuffer));
    const docxRes = await fetch(multipartUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    throwIfAuthExpired(docxRes);

    if (docxRes.ok) {
      const updated = (await docxRes.json().catch(() => ({}))) as {
        modifiedTime?: string;
        webViewLink?: string;
      };
      return {
        modifiedTime: updated.modifiedTime || new Date().toISOString(),
        webViewLink: updated.webViewLink,
      };
    }

    const errText = await docxRes.text().catch(() => '');
    if (docxRes.status === 403 || docxRes.status === 404) {
      throw new Error(
        `Sem permissão para atualizar este Google Doc (${docxRes.status}). Selecione o arquivo novamente pelo botão "Escolher no Google Drive" para reautorizar o acesso.`
      );
    }
    primaryError = `HTTP ${docxRes.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`;
  } catch (err) {
    if (isGoogleDriveAuthExpiredError(err)) throw err;
    const msg = (err as Error)?.message || '';
    if (msg.includes('Sem permissão para atualizar')) throw err;
    primaryError = msg || 'Falha na conversão DOCX';
  }

  // Automatic semantic HTML multipart fallback for native Google Docs
  const htmlBytes = buildCleanGoogleDocsHtmlPayload(chapter);
  const { boundary: htmlBoundary, body: htmlBody } = buildMultipartRelatedBody(
    {},
    'text/html; charset=UTF-8',
    htmlBytes
  );
  const htmlRes = await fetch(multipartUrl, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${htmlBoundary}`,
    },
    body: htmlBody,
  });
  throwIfAuthExpired(htmlRes);

  if (!htmlRes.ok) {
    const errText = await htmlRes.text().catch(() => '');
    if (htmlRes.status === 403 || htmlRes.status === 404) {
      throw new Error(
        `Sem permissão para atualizar este Google Doc (${htmlRes.status}). Selecione o arquivo novamente pelo botão "Escolher no Google Drive" para reautorizar o acesso.`
      );
    }
    throw new Error(
      `Não foi possível atualizar o Google Doc no Google Drive (${htmlRes.status}${
        primaryError ? `; DOCX: ${primaryError}` : ''
      })${errText ? `: ${errText.slice(0, 120)}` : ''}.`
    );
  }

  const updated = (await htmlRes.json().catch(() => ({}))) as {
    modifiedTime?: string;
    webViewLink?: string;
  };
  return {
    modifiedTime: updated.modifiedTime || new Date().toISOString(),
    webViewLink: updated.webViewLink,
  };
}

export const NF_BACKUP_SUFFIX = '.nfbackup.json';

export async function listGoogleDriveProjectBackups(
  accessToken: string,
  searchQuery = ''
): Promise<GoogleDriveDocItem[]> {
  const baseQuery = `name contains '${NF_BACKUP_SUFFIX}' and trashed=false and 'me' in owners`;
  const cleanSearch = searchQuery.trim().replace(/'/g, "\\'");
  const q = cleanSearch ? `${baseQuery} and name contains '${cleanSearch}'` : baseQuery;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&orderBy=modifiedTime%20desc&pageSize=25&fields=files(id,name,mimeType,modifiedTime,webViewLink)`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  throwIfAuthExpired(res);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Falha ao listar projetos no Google Drive (${res.status}): ${errText.slice(0, 160)}`);
  }
  const data = (await res.json()) as { files?: GoogleDriveDocItem[] };
  return data.files ?? [];
}

export async function fetchGoogleDriveProjectBackup(
  accessToken: string,
  fileId: string
): Promise<Record<string, any>> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  throwIfAuthExpired(res);
  if (!res.ok) {
    throw new Error(`Falha ao baixar projeto do Google Drive (${res.status}).`);
  }
  const parsed = await res.json();
  if (!parsed || typeof parsed !== 'object' || !parsed.project) {
    throw new Error('O arquivo selecionado não contém um backup válido do NovelForge.');
  }
  return parsed;
}

export async function upsertGoogleDriveProjectBackup(params: {
  accessToken: string;
  bundle: Record<string, any>;
  existingFileId?: string;
  fileName?: string;
}): Promise<{ fileId: string; fileName: string; webViewLink?: string }> {
  const { accessToken, bundle, existingFileId } = params;
  const rawProjectName = String(bundle?.project?.name || 'Projeto-NovelForge')
    .replace(/[<>:"/\\|?*]+/g, ' ')
    .trim();
  const safeName = params.fileName
    ? params.fileName.endsWith(NF_BACKUP_SUFFIX)
      ? params.fileName
      : `${params.fileName}${NF_BACKUP_SUFFIX}`
    : `${rawProjectName || 'Projeto-NovelForge'}${NF_BACKUP_SUFFIX}`;

  const jsonPayload = JSON.stringify(bundle);
  const boundary = `novelforge_proj_${Date.now()}`;
  const metadata = existingFileId
    ? { name: safeName }
    : { name: safeName, mimeType: 'application/json' };

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonPayload}\r\n` +
    `--${boundary}--`;

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,name,webViewLink`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink';

  const res = await fetch(url, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  throwIfAuthExpired(res);

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Falha ao salvar projeto no Google Drive (${res.status}): ${errText.slice(0, 160)}`);
  }

  const data = (await res.json()) as { id: string; name?: string; webViewLink?: string };
  return {
    fileId: data.id,
    fileName: data.name || safeName,
    webViewLink: data.webViewLink,
  };
}


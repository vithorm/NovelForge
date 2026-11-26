import { lookupSynonyms } from '../modules/synonyms/synonymsPt';
import {
  countWordsMobile,
  getMobileDatabase,
  stripHtmlMobile,
  type MobileDatabase,
} from './mobileDatabase';
import { isAndroidNative } from './platform';

function makeJsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function sanitizeSvgContent(rawSvg: string): string {
  return rawSvg
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');
}

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const ALLOWED_FONT_EXTS: Record<string, { format: 'truetype' | 'opentype' | 'woff' | 'woff2'; mime: string }> = {
  '.ttf': { format: 'truetype', mime: 'font/ttf' },
  '.otf': { format: 'opentype', mime: 'font/otf' },
  '.woff': { format: 'woff', mime: 'font/woff' },
  '.woff2': { format: 'woff2', mime: 'font/woff2' },
};

/**
 * Pure offline in-process request handler mirroring server/routes.ts 1:1
 * so Android runs 100% locally without Express or Node.js.
 */
export async function handleLocalApiRequest(
  rawUrl: string,
  init: RequestInit | undefined,
  dbOverride?: MobileDatabase,
  rawFetch?: typeof fetch
): Promise<Response> {
  const db = dbOverride ?? (await getMobileDatabase());
  const method = (init?.method || 'GET').toUpperCase();
  const parsedUrl = new URL(rawUrl, 'http://novelforge.local');
  const pathname = parsedUrl.pathname.replace(/^\/api/, '') || '/';

  let body: Record<string, any> = {};
  if (init?.body && typeof init.body === 'string') {
    try {
      body = JSON.parse(init.body);
    } catch {
      body = {};
    }
  }

  // 1. Offline pt-BR Hunspell dictionary bundled in dist/dictionaries/
  if (method === 'GET' && /^\/dictionary\/[^/]+$/.test(pathname)) {
    const fetcher = rawFetch ?? globalThis.fetch.bind(globalThis);
    try {
      const [affRes, dicRes] = await Promise.all([
        fetcher('/dictionaries/pt_BR.aff'),
        fetcher('/dictionaries/pt_BR.dic'),
      ]);
      if (!affRes.ok || !dicRes.ok) {
        return makeJsonResponse({ error: 'Dicionário offline pt-BR não encontrado nos assets.' }, 404);
      }
      const [aff, dic] = await Promise.all([affRes.text(), dicRes.text()]);
      return makeJsonResponse({ aff, dic });
    } catch {
      return makeJsonResponse({ error: 'Falha ao carregar dicionário offline pt-BR.' }, 404);
    }
  }

  // 2. Settings & Styles
  if (method === 'GET' && pathname === '/settings') {
    return makeJsonResponse({ settings: db.getSettings(), styles: db.getStyles() });
  }

  if (method === 'PUT' && pathname === '/settings') {
    const current = db.getSettings();
    const uiThemeChanged = typeof body.uiTheme === 'string' && body.uiTheme.length > 0;
    const nextUiTheme = uiThemeChanged ? body.uiTheme : current.uiTheme;
    const isLightUiTheme = nextUiTheme === 'arctic_blue' || nextUiTheme === 'warm_parchment';
    const next = {
      ...current,
      ...body,
      uiTheme: nextUiTheme,
      uiThemeCustomized: uiThemeChanged ? true : Boolean(current.uiThemeCustomized),
      repetitionScopeCustomized:
        typeof body.repetitionScope === 'string' && body.repetitionScope.length > 0
          ? true
          : Boolean(current.repetitionScopeCustomized),
      functionalRepetitionCustomized:
        typeof body.ignoreFunctionalWordsInRepetition === 'boolean'
          ? true
          : Boolean(current.functionalRepetitionCustomized),
      theme: isLightUiTheme ? 'light' : body.theme ?? (uiThemeChanged ? 'dark' : current.theme),
      marginMm: { ...current.marginMm, ...(body.marginMm || {}) },
      repetitionThresholds: { ...current.repetitionThresholds, ...(body.repetitionThresholds || {}) },
      analysisToggles: { ...current.analysisToggles, ...(body.analysisToggles || {}) },
      highlightColors: { ...current.highlightColors, ...(body.highlightColors || {}) },
      modeShortcuts: { ...current.modeShortcuts, ...(body.modeShortcuts || {}) },
    };
    await db.saveSettings(next);
    return makeJsonResponse({ settings: next });
  }

  if (method === 'PUT' && pathname === '/styles') {
    const styles = Array.isArray(body.styles) ? body.styles : db.getStyles();
    await db.saveStyles(styles);
    return makeJsonResponse({ styles });
  }

  // 3. Projects
  if (method === 'GET' && pathname === '/projects') {
    return makeJsonResponse({ projects: db.listProjects() });
  }

  if (method === 'POST' && pathname === '/projects') {
    const { name, genre, synopsis, wordGoal, template, structureType, storagePath } = body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return makeJsonResponse({ error: 'Nome do projeto é obrigatório.' }, 400);
    }
    const created = await db.createProject({ name, genre, synopsis, wordGoal, template, structureType, storagePath });
    return makeJsonResponse(created, 201);
  }

  if (method === 'POST' && pathname === '/projects/import-bundle') {
    const { bundle, overrideName, driveSync } = body;
    if (!bundle || typeof bundle !== 'object' || !bundle.project) {
      return makeJsonResponse({ error: 'Pacote de projeto (.nfbackup.json) inválido.' }, 400);
    }
    const result = await db.importProjectBundle(bundle, {
      overrideName: typeof overrideName === 'string' ? overrideName : undefined,
      driveSync: driveSync !== undefined ? driveSync : undefined,
    });
    return makeJsonResponse(result, 201);
  }

  const projSearchMatch = pathname.match(/^\/projects\/([^/]+)\/search$/);
  if (method === 'GET' && projSearchMatch) {
    const projectId = decodeURIComponent(projSearchMatch[1]);
    const q = (parsedUrl.searchParams.get('q') || '').trim();
    if (!q) return makeJsonResponse({ matches: [] });
    const chapters = db.queryAll<{ id: string; title: string; volume_id: string; content_text: string }>(
      'SELECT id, title, volume_id, content_text FROM chapters WHERE project_id = ? ORDER BY sort_order ASC',
      [projectId]
    );
    const lowerQ = q.toLowerCase();
    const matches: Array<{ chapterId: string; chapterTitle: string; excerpt: string; index: number; count: number }> = [];
    for (const ch of chapters) {
      const lowerText = ch.content_text.toLowerCase();
      let idx = lowerText.indexOf(lowerQ);
      let count = 0;
      let firstIdx = -1;
      while (idx !== -1) {
        if (firstIdx === -1) firstIdx = idx;
        count++;
        idx = lowerText.indexOf(lowerQ, idx + lowerQ.length);
      }
      if (count > 0) {
        const start = Math.max(0, firstIdx - 45);
        const end = Math.min(ch.content_text.length, firstIdx + q.length + 65);
        matches.push({
          chapterId: ch.id,
          chapterTitle: ch.title,
          excerpt: (start > 0 ? '...' : '') + ch.content_text.slice(start, end) + (end < ch.content_text.length ? '...' : ''),
          index: firstIdx,
          count,
        });
      }
    }
    return makeJsonResponse({ matches });
  }

  const projStorageMatch = pathname.match(/^\/projects\/([^/]+)\/storage(\/sync)?$/);
  if (projStorageMatch) {
    const projectId = decodeURIComponent(projStorageMatch[1]);
    const bundle = db.getProjectBundle(projectId);
    if (!bundle) return makeJsonResponse({ error: 'Projeto não encontrado.' }, 404);
    if (method === 'PUT') {
      const rawPath = body.useDefault ? '' : String(body.storagePath ?? '').trim();
      await db.runAndFlush('UPDATE projects SET storage_path = ?, updated_at = ? WHERE id = ?', [
        rawPath,
        new Date().toISOString(),
        projectId,
      ]);
      const updated = db.getProjectBundle(projectId);
      return makeJsonResponse({
        project: updated?.project,
        synced: {
          syncedPath: rawPath || 'Armazenamento interno Android (NovelForge SQLite)',
          filesWritten: updated?.chapters.length ?? 0,
          syncedAt: new Date().toISOString(),
        },
      });
    }
    return makeJsonResponse({
      synced: {
        syncedPath: 'Armazenamento interno Android (NovelForge SQLite)',
        filesWritten: bundle.chapters.length,
        syncedAt: new Date().toISOString(),
      },
    });
  }

  if (method === 'GET' && pathname === '/storage/info') {
    const projects = db.listProjects().map((p) => ({
      id: p.id,
      name: p.name,
      structureType: p.structureType || 'chapters',
      storagePath: p.storagePath || '',
      resolvedPath: 'Armazenamento interno Android / NovelForge SQLite',
      isDefault: true,
      exists: true,
    }));
    return makeJsonResponse({
      appDataDir: 'Android Internal Data (SQLite)',
      defaultStoriesDir: 'Android Internal Data / NovelForge',
      projects,
    });
  }

  const projIdMatch = pathname.match(/^\/projects\/([^/]+)$/);
  if (projIdMatch) {
    const projectId = decodeURIComponent(projIdMatch[1]);
    if (method === 'GET') {
      const bundle = db.getProjectBundle(projectId);
      if (!bundle) return makeJsonResponse({ error: 'Projeto não encontrado.' }, 404);
      return makeJsonResponse(bundle);
    }
    if (method === 'PATCH') {
      const existing = db.queryAll('SELECT id FROM projects WHERE id = ?', [projectId]);
      if (existing.length === 0) return makeJsonResponse({ error: 'Projeto não encontrado.' }, 404);
      const now = new Date().toISOString();
      const { name, synopsis, genre, tags, wordGoal, status, structureType, storagePath, driveSync } = body;
      await db.runBatch((raw) => {
        if (typeof name === 'string' && name.trim()) {
          raw.run('UPDATE projects SET name = ?, updated_at = ? WHERE id = ?', [name.trim(), now, projectId]);
        }
        if (typeof synopsis === 'string') raw.run('UPDATE projects SET synopsis = ?, updated_at = ? WHERE id = ?', [synopsis, now, projectId]);
        if (typeof genre === 'string') raw.run('UPDATE projects SET genre = ?, updated_at = ? WHERE id = ?', [genre, now, projectId]);
        if (Array.isArray(tags)) raw.run('UPDATE projects SET tags_json = ?, updated_at = ? WHERE id = ?', [JSON.stringify(tags), now, projectId]);
        if (typeof wordGoal === 'number') raw.run('UPDATE projects SET word_goal = ?, updated_at = ? WHERE id = ?', [wordGoal, now, projectId]);
        if (typeof status === 'string') raw.run('UPDATE projects SET status = ?, updated_at = ? WHERE id = ?', [status, now, projectId]);
        if (typeof structureType === 'string' && ['chapters', 'single_volume', 'full_book'].includes(structureType)) {
          raw.run('UPDATE projects SET structure_type = ?, updated_at = ? WHERE id = ?', [structureType, now, projectId]);
        }
        if (typeof storagePath === 'string') {
          raw.run('UPDATE projects SET storage_path = ?, updated_at = ? WHERE id = ?', [storagePath.trim(), now, projectId]);
        }
        if (driveSync !== undefined) {
          raw.run('UPDATE projects SET drive_sync_json = ?, updated_at = ? WHERE id = ?', [
            driveSync ? JSON.stringify(driveSync) : null,
            now,
            projectId,
          ]);
        }
      });
      const bundle = db.getProjectBundle(projectId);
      return makeJsonResponse({ project: bundle?.project });
    }
    if (method === 'DELETE') {
      await db.deleteProject(projectId);
      return makeJsonResponse({ deleted: true });
    }
  }

  // 4. Volumes
  if (method === 'POST' && pathname === '/volumes') {
    const { projectId, title } = body;
    const id = generateUuid();
    const maxRow = db.queryAll<{ m: number | null }>('SELECT MAX(sort_order) as m FROM volumes WHERE project_id = ?', [projectId])[0];
    const sortOrder = (maxRow?.m ?? -1) + 1;
    const finalTitle = title || `Volume ${sortOrder + 1}`;
    await db.runAndFlush('INSERT INTO volumes (id, project_id, title, sort_order) VALUES (?, ?, ?, ?)', [id, projectId, finalTitle, sortOrder]);
    return makeJsonResponse({ id, projectId, title: finalTitle, sortOrder }, 201);
  }
  const volMatch = pathname.match(/^\/volumes\/([^/]+)$/);
  if (volMatch) {
    const volId = decodeURIComponent(volMatch[1]);
    if (method === 'PATCH' && typeof body.title === 'string') {
      await db.runAndFlush('UPDATE volumes SET title = ? WHERE id = ?', [body.title, volId]);
      return makeJsonResponse({ updated: true });
    }
    if (method === 'DELETE') {
      await db.runBatch((raw) => {
        const chs = db.queryAll<{ id: string }>('SELECT id FROM chapters WHERE volume_id = ?', [volId]);
        for (const c of chs) {
          raw.run('DELETE FROM scenes WHERE chapter_id = ?', [c.id]);
          raw.run('DELETE FROM chapter_versions WHERE chapter_id = ?', [c.id]);
          raw.run('DELETE FROM recovery_snapshots WHERE chapter_id = ?', [c.id]);
        }
        raw.run('DELETE FROM chapters WHERE volume_id = ?', [volId]);
        raw.run('DELETE FROM volumes WHERE id = ?', [volId]);
      });
      return makeJsonResponse({ deleted: true });
    }
  }

  // 5. Chapters
  if (method === 'POST' && pathname === '/chapters') {
    const { projectId, volumeId, title, contentHtml, documentModel } = body;
    const id = generateUuid();
    const now = new Date().toISOString();
    const maxRow = db.queryAll<{ m: number | null }>('SELECT MAX(sort_order) as m FROM chapters WHERE volume_id = ?', [volumeId])[0];
    const sortOrder = (maxRow?.m ?? -1) + 1;
    const finalTitle = title || `Capítulo ${sortOrder + 1}`;
    const html = typeof contentHtml === 'string' ? contentHtml : `<h1>${finalTitle}</h1><p></p>`;
    const text = stripHtmlMobile(html);
    const wordCount = countWordsMobile(text);
    const docModelJson = documentModel ? JSON.stringify(documentModel) : null;
    await db.runAndFlush(
      `INSERT INTO chapters (id, project_id, volume_id, title, content_html, content_text, word_count, sort_order, document_model_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, projectId, volumeId, finalTitle, html, text, wordCount, sortOrder, docModelJson, now, now]
    );
    return makeJsonResponse(
      {
        id,
        chapter: { id },
        projectId,
        volumeId,
        title: finalTitle,
        contentHtml: html,
        contentText: text,
        wordCount,
        sortOrder,
        documentModel: documentModel || null,
        createdAt: now,
        updatedAt: now,
      },
      201
    );
  }

  if (method === 'POST' && pathname === '/chapters/reorder') {
    const items: Array<{ id: string; volumeId: string; sortOrder: number }> = Array.isArray(body.items) ? body.items : [];
    await db.runBatch((raw) => {
      for (const item of items) {
        raw.run('UPDATE chapters SET volume_id = ?, sort_order = ? WHERE id = ?', [item.volumeId, item.sortOrder, item.id]);
      }
    });
    return makeJsonResponse({ reordered: true });
  }

  const chActionMatch = pathname.match(/^\/chapters\/([^/]+)\/(duplicate|split|merge-next|versions)$/);
  if (chActionMatch && method === 'POST') {
    const chId = decodeURIComponent(chActionMatch[1]);
    const action = chActionMatch[2];
    if (action === 'duplicate') {
      const src = db.queryAll<any>('SELECT * FROM chapters WHERE id = ?', [chId])[0];
      if (!src) return makeJsonResponse({ error: 'Capítulo não encontrado.' }, 404);
      const id = generateUuid();
      const now = new Date().toISOString();
      const title = `${src.title} (Cópia)`;
      await db.runAndFlush(
        `INSERT INTO chapters (id, project_id, volume_id, title, content_html, content_text, word_count, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, src.project_id, src.volume_id, title, src.content_html, src.content_text, src.word_count, src.sort_order + 1, now, now]
      );
      return makeJsonResponse({ id, chapter: { id }, title }, 201);
    }
    if (action === 'split') {
      const src = db.queryAll<any>('SELECT * FROM chapters WHERE id = ?', [chId])[0];
      if (!src) return makeJsonResponse({ error: 'Capítulo não encontrado.' }, 404);
      const now = new Date().toISOString();
      const firstHtml = body.firstHtml || '<p></p>';
      const firstText = stripHtmlMobile(firstHtml);
      const secHtml = body.secondHtml || '<p></p>';
      const secText = stripHtmlMobile(secHtml);
      const newId = generateUuid();
      const newTitle = body.secondTitle || body.newTitle || `${src.title} — Parte 2`;
      await db.runBatch((raw) => {
        raw.run('UPDATE chapters SET content_html = ?, content_text = ?, word_count = ?, updated_at = ? WHERE id = ?', [
          firstHtml,
          firstText,
          countWordsMobile(firstText),
          now,
          chId,
        ]);
        raw.run(
          `INSERT INTO chapters (id, project_id, volume_id, title, content_html, content_text, word_count, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [newId, src.project_id, src.volume_id, newTitle, secHtml, secText, countWordsMobile(secText), src.sort_order + 1, now, now]
        );
      });
      return makeJsonResponse({ newChapterId: newId }, 201);
    }
    if (action === 'merge-next') {
      const current = db.queryAll<any>('SELECT * FROM chapters WHERE id = ?', [chId])[0];
      if (!current) return makeJsonResponse({ error: 'Capítulo não encontrado.' }, 404);
      const next = db.queryAll<any>(
        'SELECT * FROM chapters WHERE project_id = ? AND volume_id = ? AND sort_order > ? ORDER BY sort_order ASC LIMIT 1',
        [current.project_id, current.volume_id, current.sort_order]
      )[0];
      if (!next) return makeJsonResponse({ error: 'Não há próximo capítulo neste volume para mesclar.' }, 400);
      const mergedHtml = `${current.content_html}<hr />${next.content_html}`;
      const mergedText = stripHtmlMobile(mergedHtml);
      const now = new Date().toISOString();
      await db.runBatch((raw) => {
        raw.run('UPDATE chapters SET content_html = ?, content_text = ?, word_count = ?, updated_at = ? WHERE id = ?', [
          mergedHtml,
          mergedText,
          countWordsMobile(mergedText),
          now,
          current.id,
        ]);
        raw.run('DELETE FROM chapters WHERE id = ?', [next.id]);
      });
      return makeJsonResponse({ merged: true, removedChapterId: next.id });
    }
    if (action === 'versions') {
      const ch = db.queryAll<{ content_html: string; word_count: number }>('SELECT content_html, word_count FROM chapters WHERE id = ?', [chId])[0];
      if (!ch) return makeJsonResponse({ error: 'Capítulo não encontrado.' }, 404);
      const id = generateUuid();
      const now = new Date().toISOString();
      const label = body.label || `Versão ${new Date().toLocaleTimeString('pt-BR')}`;
      await db.runAndFlush(
        'INSERT INTO chapter_versions (id, chapter_id, label, content_html, word_count, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [id, chId, label, ch.content_html, ch.word_count, now]
      );
      return makeJsonResponse({ id, chapterId: chId, label, contentHtml: ch.content_html, wordCount: ch.word_count, createdAt: now }, 201);
    }
  }

  const chIdMatch = pathname.match(/^\/chapters\/([^/]+)$/);
  if (chIdMatch) {
    const chId = decodeURIComponent(chIdMatch[1]);
    if (method === 'PATCH') {
      const existing = db.queryAll<{ id: string; project_id: string }>('SELECT id, project_id FROM chapters WHERE id = ?', [chId]);
      if (existing.length === 0) return makeJsonResponse({ error: 'Capítulo não encontrado.' }, 404);
      const now = new Date().toISOString();
      const { title, contentHtml, volumeId, documentModel } = body;
      let wordCount: number | undefined;
      await db.runBatch((raw) => {
        if (typeof title === 'string') raw.run('UPDATE chapters SET title = ?, updated_at = ? WHERE id = ?', [title, now, chId]);
        if (typeof volumeId === 'string') raw.run('UPDATE chapters SET volume_id = ?, updated_at = ? WHERE id = ?', [volumeId, now, chId]);
        if (documentModel !== undefined) {
          raw.run('UPDATE chapters SET document_model_json = ?, updated_at = ? WHERE id = ?', [
            documentModel ? JSON.stringify(documentModel) : null,
            now,
            chId,
          ]);
        }
        if (typeof contentHtml === 'string') {
          const text = stripHtmlMobile(contentHtml);
          wordCount = countWordsMobile(text);
          raw.run('UPDATE chapters SET content_html = ?, content_text = ?, word_count = ?, updated_at = ? WHERE id = ?', [
            contentHtml,
            text,
            wordCount,
            now,
            chId,
          ]);
          raw.run('INSERT OR REPLACE INTO recovery_snapshots (chapter_id, content_html, content_text, updated_at) VALUES (?, ?, ?, ?)', [
            chId,
            contentHtml,
            text,
            now,
          ]);
        }
        raw.run('UPDATE projects SET updated_at = ? WHERE id = ?', [now, existing[0].project_id]);
      });
      return makeJsonResponse({ saved: true, updatedAt: now, wordCount });
    }
    if (method === 'DELETE') {
      await db.runBatch((raw) => {
        raw.run('DELETE FROM scenes WHERE chapter_id = ?', [chId]);
        raw.run('DELETE FROM chapter_versions WHERE chapter_id = ?', [chId]);
        raw.run('DELETE FROM revision_comments WHERE chapter_id = ?', [chId]);
        raw.run('DELETE FROM recovery_snapshots WHERE chapter_id = ?', [chId]);
        raw.run('DELETE FROM chapters WHERE id = ?', [chId]);
      });
      return makeJsonResponse({ deleted: true });
    }
  }

  const verRestoreMatch = pathname.match(/^\/versions\/([^/]+)\/restore$/);
  if (method === 'POST' && verRestoreMatch) {
    const verId = decodeURIComponent(verRestoreMatch[1]);
    const ver = db.queryAll<{ chapter_id: string; content_html: string; word_count: number }>(
      'SELECT chapter_id, content_html, word_count FROM chapter_versions WHERE id = ?',
      [verId]
    )[0];
    if (!ver) return makeJsonResponse({ error: 'Versão não encontrada.' }, 404);
    const now = new Date().toISOString();
    const text = stripHtmlMobile(ver.content_html);
    await db.runAndFlush('UPDATE chapters SET content_html = ?, content_text = ?, word_count = ?, updated_at = ? WHERE id = ?', [
      ver.content_html,
      text,
      ver.word_count,
      now,
      ver.chapter_id,
    ]);
    return makeJsonResponse({
      restored: true,
      contentHtml: ver.content_html,
      chapter: { contentHtml: ver.content_html, contentText: text },
    });
  }

  const recMatch = pathname.match(/^\/recovery\/([^/]+)$/);
  if (method === 'GET' && recMatch) {
    const snap = db.queryAll('SELECT * FROM recovery_snapshots WHERE chapter_id = ?', [decodeURIComponent(recMatch[1])])[0];
    return makeJsonResponse({ snapshot: snap ?? null });
  }

  // 6. Scenes, Characters, Worldbuilding, Timeline, Notes, Bookmarks, Comments
  if (method === 'POST' && pathname === '/scenes') {
    const id = generateUuid();
    const maxRow = db.queryAll<{ m: number | null }>('SELECT MAX(sort_order) as m FROM scenes WHERE chapter_id = ?', [body.chapterId])[0];
    const sortOrder = (maxRow?.m ?? -1) + 1;
    await db.runAndFlush('INSERT INTO scenes (id, chapter_id, title, summary, content_html, sort_order, status) VALUES (?, ?, ?, ?, ?, ?, ?)', [
      id,
      body.chapterId,
      body.title || 'Nova Cena',
      body.summary || '',
      '',
      sortOrder,
      body.status || 'draft',
    ]);
    return makeJsonResponse({ id, chapterId: body.chapterId, title: body.title || 'Nova Cena', sortOrder }, 201);
  }
  const sceneMatch = pathname.match(/^\/scenes\/([^/]+)$/);
  if (sceneMatch) {
    const id = decodeURIComponent(sceneMatch[1]);
    if (method === 'PATCH') {
      await db.runBatch((raw) => {
        if (typeof body.title === 'string') raw.run('UPDATE scenes SET title = ? WHERE id = ?', [body.title, id]);
        if (typeof body.summary === 'string') raw.run('UPDATE scenes SET summary = ? WHERE id = ?', [body.summary, id]);
        if (typeof body.status === 'string') raw.run('UPDATE scenes SET status = ? WHERE id = ?', [body.status, id]);
      });
      return makeJsonResponse({ updated: true });
    }
    if (method === 'DELETE') {
      await db.runAndFlush('DELETE FROM scenes WHERE id = ?', [id]);
      return makeJsonResponse({ deleted: true });
    }
  }

  if (method === 'POST' && pathname === '/characters') {
    const id = generateUuid();
    await db.runAndFlush(
      `INSERT INTO characters (id, project_id, name, age, appearance, personality, history, abilities, relations, goals, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, body.projectId, body.name || 'Novo Personagem', body.age || '', body.appearance || '', body.personality || '', body.history || '', body.abilities || '', body.relations || '', body.goals || '', body.notes || '']
    );
    return makeJsonResponse({ id, ...body }, 201);
  }
  const charMatch = pathname.match(/^\/characters\/([^/]+)$/);
  if (charMatch) {
    const id = decodeURIComponent(charMatch[1]);
    if (method === 'PATCH') {
      await db.runAndFlush(
        `UPDATE characters SET name=?, age=?, appearance=?, personality=?, history=?, abilities=?, relations=?, goals=?, notes=? WHERE id=?`,
        [body.name || '', body.age || '', body.appearance || '', body.personality || '', body.history || '', body.abilities || '', body.relations || '', body.goals || '', body.notes || '', id]
      );
      return makeJsonResponse({ updated: true });
    }
    if (method === 'DELETE') {
      await db.runAndFlush('DELETE FROM characters WHERE id = ?', [id]);
      return makeJsonResponse({ deleted: true });
    }
  }

  if (method === 'POST' && pathname === '/worldbuilding') {
    const id = generateUuid();
    await db.runAndFlush('INSERT INTO worldbuilding (id, project_id, category, title, summary, details) VALUES (?, ?, ?, ?, ?, ?)', [
      id,
      body.projectId,
      body.category || 'Locais',
      body.title || 'Nova Entrada',
      body.summary || '',
      body.details || '',
    ]);
    return makeJsonResponse({ id, ...body }, 201);
  }
  const wbMatch = pathname.match(/^\/worldbuilding\/([^/]+)$/);
  if (wbMatch) {
    const id = decodeURIComponent(wbMatch[1]);
    if (method === 'PATCH') {
      await db.runAndFlush('UPDATE worldbuilding SET category=?, title=?, summary=?, details=? WHERE id=?', [
        body.category || 'Locais',
        body.title || '',
        body.summary || '',
        body.details || '',
        id,
      ]);
      return makeJsonResponse({ updated: true });
    }
    if (method === 'DELETE') {
      await db.runAndFlush('DELETE FROM worldbuilding WHERE id = ?', [id]);
      return makeJsonResponse({ deleted: true });
    }
  }

  if (method === 'POST' && pathname === '/timeline') {
    const id = generateUuid();
    const maxRow = db.queryAll<{ m: number | null }>('SELECT MAX(sort_order) as m FROM timeline_events WHERE project_id = ?', [body.projectId])[0];
    const sortOrder = (maxRow?.m ?? -1) + 1;
    await db.runAndFlush(
      'INSERT INTO timeline_events (id, project_id, era_or_date, title, description, linked_chapter_id, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, body.projectId, body.eraOrDate || '', body.title || 'Evento', body.description || '', body.linkedChapterId || '', sortOrder]
    );
    return makeJsonResponse({ id, ...body, sortOrder }, 201);
  }
  const tlMatch = pathname.match(/^\/timeline\/([^/]+)$/);
  if (method === 'DELETE' && tlMatch) {
    await db.runAndFlush('DELETE FROM timeline_events WHERE id = ?', [decodeURIComponent(tlMatch[1])]);
    return makeJsonResponse({ deleted: true });
  }

  if (method === 'POST' && pathname === '/notes') {
    const id = generateUuid();
    const now = new Date().toISOString();
    await db.runAndFlush(
      'INSERT INTO notes (id, project_id, target_type, target_id, title, content, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [id, body.projectId, body.targetType || 'chapter', body.targetId || '', body.title || 'Nota', body.content || '', body.color || 'sky', now]
    );
    return makeJsonResponse({ id, ...body, createdAt: now }, 201);
  }
  const noteMatch = pathname.match(/^\/notes\/([^/]+)$/);
  if (method === 'DELETE' && noteMatch) {
    await db.runAndFlush('DELETE FROM notes WHERE id = ?', [decodeURIComponent(noteMatch[1])]);
    return makeJsonResponse({ deleted: true });
  }

  if (method === 'POST' && pathname === '/bookmarks') {
    const id = generateUuid();
    const now = new Date().toISOString();
    await db.runAndFlush(
      'INSERT INTO bookmarks (id, project_id, chapter_id, label, excerpt, position_offset, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, body.projectId, body.chapterId, body.label || 'Marcador', body.excerpt || '', body.positionOffset || 0, now]
    );
    return makeJsonResponse({ id, ...body, createdAt: now }, 201);
  }
  const bmMatch = pathname.match(/^\/bookmarks\/([^/]+)$/);
  if (method === 'DELETE' && bmMatch) {
    await db.runAndFlush('DELETE FROM bookmarks WHERE id = ?', [decodeURIComponent(bmMatch[1])]);
    return makeJsonResponse({ deleted: true });
  }

  if (method === 'POST' && pathname === '/revision-comments') {
    const id = generateUuid();
    const now = new Date().toISOString();
    await db.runAndFlush(
      'INSERT INTO revision_comments (id, chapter_id, excerpt, comment, resolved, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [id, body.chapterId, body.excerpt || '', body.comment || '', 0, now]
    );
    return makeJsonResponse({ id, ...body, resolved: false, createdAt: now }, 201);
  }
  const rcMatch = pathname.match(/^\/revision-comments\/([^/]+)$/);
  if (method === 'PATCH' && rcMatch) {
    await db.runAndFlush('UPDATE revision_comments SET resolved = ? WHERE id = ?', [body.resolved ? 1 : 0, decodeURIComponent(rcMatch[1])]);
    return makeJsonResponse({ updated: true });
  }

  // 7. Writing Habits
  if (method === 'POST' && pathname === '/habits') {
    const id = generateUuid();
    await db.runAndFlush(
      'INSERT INTO writing_habits (id, project_id, term, category, severity, suggestion, is_regex, enabled) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [id, body.projectId, body.term, body.category || 'Personalizado', body.severity || 'medium', body.suggestion || '', body.isRegex ? 1 : 0, 1]
    );
    return makeJsonResponse({ id, ...body, enabled: true }, 201);
  }
  if (method === 'POST' && pathname === '/habits/import') {
    const { projectId, items } = body;
    if (!projectId || !Array.isArray(items)) return makeJsonResponse({ error: 'Formato inválido.' }, 400);
    let imported = 0;
    await db.runBatch((raw) => {
      for (const h of items) {
        if (typeof h.term === 'string' && h.term.trim()) {
          raw.run(
            'INSERT INTO writing_habits (id, project_id, term, category, severity, suggestion, is_regex, enabled) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [generateUuid(), projectId, h.term.trim(), h.category || 'Personalizado', h.severity || 'medium', h.suggestion || '', h.isRegex ? 1 : 0, h.enabled === false ? 0 : 1]
          );
          imported++;
        }
      }
    });
    return makeJsonResponse({ imported }, 201);
  }
  const habMatch = pathname.match(/^\/habits\/([^/]+)$/);
  if (habMatch) {
    const id = decodeURIComponent(habMatch[1]);
    if (method === 'PATCH') {
      const existing = db.queryAll<any>('SELECT * FROM writing_habits WHERE id = ?', [id])[0];
      if (!existing) return makeJsonResponse({ error: 'Regra não encontrada.' }, 404);
      await db.runAndFlush(
        'UPDATE writing_habits SET term=?, category=?, severity=?, suggestion=?, is_regex=?, enabled=? WHERE id=?',
        [
          body.term ?? existing.term,
          body.category ?? existing.category,
          body.severity ?? existing.severity,
          body.suggestion ?? existing.suggestion,
          body.isRegex !== undefined ? (body.isRegex ? 1 : 0) : existing.is_regex,
          body.enabled !== undefined ? (body.enabled ? 1 : 0) : existing.enabled,
          id,
        ]
      );
      return makeJsonResponse({ updated: true });
    }
    if (method === 'DELETE') {
      await db.runAndFlush('DELETE FROM writing_habits WHERE id = ?', [id]);
      return makeJsonResponse({ deleted: true });
    }
  }

  // 8. Personal Dictionary & Named Entities & Ignored Rules
  if (method === 'POST' && pathname === '/dictionary/personal') {
    const word = String(body.word ?? '').trim();
    const language = String(body.language ?? 'pt-BR');
    if (!word) return makeJsonResponse({ error: 'Palavra inválida.' }, 400);
    await db.runAndFlush('INSERT OR REPLACE INTO personal_dictionary (word, language, created_at) VALUES (?, ?, ?)', [
      word,
      language,
      new Date().toISOString(),
    ]);
    return makeJsonResponse({ word, language }, 201);
  }
  const pdMatch = pathname.match(/^\/dictionary\/personal\/(.+)$/);
  if (method === 'DELETE' && pdMatch) {
    await db.runAndFlush('DELETE FROM personal_dictionary WHERE word = ?', [decodeURIComponent(pdMatch[1])]);
    return makeJsonResponse({ deleted: true });
  }

  if (method === 'POST' && pathname === '/named-entities') {
    const term = String(body.term ?? '').trim();
    if (!body.projectId || !term) return makeJsonResponse({ error: 'Projeto e termo são obrigatórios.' }, 400);
    const id = generateUuid();
    const now = new Date().toISOString();
    const officialSpelling = String(body.officialSpelling ?? term).trim() || term;
    const variations = Array.isArray(body.variations) ? body.variations.map((v: unknown) => String(v).trim()).filter(Boolean) : [];
    const category = body.category === 'Local' ? 'Localidade' : String(body.category || 'Personagem');
    const notes = String(body.notes || '');
    const approved = body.approved === false ? 0 : 1;
    const caseSensitive = body.caseSensitive ? 1 : 0;
    await db.runAndFlush(
      `INSERT INTO named_entities (id, project_id, term, official_spelling, category, variations_json, notes, approved, case_sensitive, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, body.projectId, term, officialSpelling, category, JSON.stringify(variations), notes, approved, caseSensitive, now]
    );
    return makeJsonResponse(
      { id, projectId: body.projectId, term, officialSpelling, category, variations, notes, approved: Boolean(approved), caseSensitive: Boolean(caseSensitive), createdAt: now },
      201
    );
  }
  if (method === 'POST' && pathname === '/named-entities/import') {
    const { projectId, items } = body;
    if (!projectId || !Array.isArray(items)) return makeJsonResponse({ error: 'Lista inválida.' }, 400);
    const existing = db.queryAll<{ term: string }>('SELECT term FROM named_entities WHERE project_id = ?', [projectId]);
    const existingLower = new Set(existing.map((e) => e.term.toLowerCase()));
    const now = new Date().toISOString();
    const created: Array<Record<string, unknown>> = [];
    await db.runBatch((raw) => {
      for (const item of items) {
        const term = String(typeof item === 'string' ? item : item?.term ?? '').trim();
        if (!term || existingLower.has(term.toLowerCase())) continue;
        existingLower.add(term.toLowerCase());
        const id = generateUuid();
        const category = typeof item === 'object' && item?.category ? String(item.category) : 'Termo fictício';
        const officialSpelling = typeof item === 'object' && item?.officialSpelling ? String(item.officialSpelling).trim() : term;
        const variations = typeof item === 'object' && Array.isArray(item?.variations) ? item.variations.map(String) : [];
        const notes = typeof item === 'object' && item?.notes ? String(item.notes) : '';
        const caseSensitive = typeof item === 'object' && item?.caseSensitive ? 1 : 0;
        raw.run(
          `INSERT INTO named_entities (id, project_id, term, official_spelling, category, variations_json, notes, approved, case_sensitive, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [id, projectId, term, officialSpelling, category, JSON.stringify(variations), notes, 1, caseSensitive, now]
        );
        created.push({ id, projectId, term, officialSpelling, category, variations, notes, approved: true, caseSensitive: Boolean(caseSensitive), createdAt: now });
      }
    });
    return makeJsonResponse({ imported: created.length, entities: created }, 201);
  }
  const neMatch = pathname.match(/^\/named-entities\/([^/]+)$/);
  if (neMatch) {
    const id = decodeURIComponent(neMatch[1]);
    if (method === 'PATCH') {
      const cur = db.queryAll<any>('SELECT * FROM named_entities WHERE id = ?', [id])[0];
      if (!cur) return makeJsonResponse({ error: 'Nome próprio não encontrado.' }, 404);
      const term = body.term !== undefined ? String(body.term).trim() || cur.term : cur.term;
      const officialSpelling = body.officialSpelling !== undefined ? String(body.officialSpelling).trim() || term : cur.official_spelling || term;
      const variations = Array.isArray(body.variations) ? body.variations.map(String) : JSON.parse(cur.variations_json || '[]');
      const category = body.category !== undefined ? String(body.category) : cur.category;
      const notes = body.notes !== undefined ? String(body.notes) : cur.notes;
      const approved = body.approved !== undefined ? (body.approved === false ? 0 : 1) : cur.approved;
      const caseSensitive = body.caseSensitive !== undefined ? (body.caseSensitive ? 1 : 0) : cur.case_sensitive;
      await db.runAndFlush(
        'UPDATE named_entities SET term=?, official_spelling=?, category=?, variations_json=?, notes=?, approved=?, case_sensitive=? WHERE id=?',
        [term, officialSpelling, category, JSON.stringify(variations), notes, approved, caseSensitive, id]
      );
      return makeJsonResponse({ updated: true, id, projectId: cur.project_id, term, officialSpelling, category, variations, notes, approved: Boolean(approved), caseSensitive: Boolean(caseSensitive), createdAt: cur.created_at });
    }
    if (method === 'DELETE') {
      await db.runAndFlush('DELETE FROM named_entities WHERE id = ?', [id]);
      return makeJsonResponse({ deleted: true });
    }
  }

  if (method === 'POST' && pathname === '/ignored-rules') {
    const id = generateUuid();
    await db.runAndFlush('INSERT INTO ignored_rules (id, project_id, rule_key, context_excerpt, created_at) VALUES (?, ?, ?, ?, ?)', [
      id,
      body.projectId,
      body.ruleKey,
      body.contextExcerpt || '',
      new Date().toISOString(),
    ]);
    return makeJsonResponse({ id, projectId: body.projectId, ruleKey: body.ruleKey, contextExcerpt: body.contextExcerpt || '' }, 201);
  }
  const irMatch = pathname.match(/^\/ignored-rules\/([^/]+)$/);
  if (method === 'DELETE' && irMatch) {
    await db.runAndFlush('DELETE FROM ignored_rules WHERE id = ?', [decodeURIComponent(irMatch[1])]);
    return makeJsonResponse({ deleted: true });
  }

  // 9. Productivity
  if (method === 'POST' && pathname === '/productivity') {
    const id = generateUuid();
    const now = new Date().toISOString();
    const dateIso = body.dateIso || now.slice(0, 10);
    await db.runAndFlush(
      `INSERT INTO productivity_sessions (id, project_id, date_iso, words_added, words_deleted, net_words, duration_seconds, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, body.projectId, dateIso, body.wordsAdded || 0, body.wordsDeleted || 0, body.netWords || 0, body.durationSeconds || 0, now]
    );
    return makeJsonResponse({ id, ...body, dateIso, createdAt: now }, 201);
  }

  // 10. Local Backups (offline SQLite + native Android share/download)
  if (method === 'GET' && pathname === '/backups') {
    return makeJsonResponse({ backups: db.listBackups() });
  }
  const bkDownloadMatch = pathname.match(/^\/backups\/download\/(.+)$/);
  if (method === 'GET' && bkDownloadMatch) {
    const fileName = decodeURIComponent(bkDownloadMatch[1]);
    const content = db.getBackupContent(fileName);
    if (!content) return makeJsonResponse({ error: 'Backup não encontrado.' }, 404);
    return new Response(content, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    });
  }
  const bkCreateMatch = pathname.match(/^\/backups\/([^/]+)$/);
  if (method === 'POST' && bkCreateMatch) {
    try {
      const backup = await db.createBackupSnapshot(decodeURIComponent(bkCreateMatch[1]));
      return makeJsonResponse(
        {
          backup: {
            fileName: backup.fileName,
            projectName: backup.projectName,
            sizeBytes: backup.sizeBytes,
            createdAt: backup.createdAt,
          },
        },
        201
      );
    } catch (err) {
      return makeJsonResponse({ error: (err as Error).message }, 400);
    }
  }

  // 11. Local Media & Font Uploads (persisted inside SQLite data URLs for offline Android WebView)
  if (method === 'POST' && pathname === '/media/upload') {
    const { projectId, fileName, mimeType, dataBase64 } = body;
    if (!dataBase64 || typeof dataBase64 !== 'string') {
      return makeJsonResponse({ error: 'Dados da imagem não informados.' }, 400);
    }
    const safeProjectId = String(projectId || 'shared').replace(/[^a-zA-Z0-9_-]/g, '');
    const normalizedMime = String(mimeType || 'image/png').toLowerCase().split(';')[0].trim();
    const ext = ALLOWED_IMAGE_MIMES[normalizedMime];
    if (!ext) {
      return makeJsonResponse({ error: 'Formato não suportado. Use PNG, JPG, JPEG, WEBP, GIF ou SVG.' }, 400);
    }
    let finalDataUrl = dataBase64.startsWith('data:') ? dataBase64 : `data:${normalizedMime};base64,${dataBase64}`;
    if (ext === 'svg') {
      try {
        const rawB64 = finalDataUrl.split(',')[1] || '';
        const sanitized = sanitizeSvgContent(atob(rawB64));
        finalDataUrl = `data:image/svg+xml;base64,${btoa(sanitized)}`;
      } catch {
        // keep sanitized fallback
      }
    }
    const storedName = `${generateUuid()}.${ext}`;
    const key = `${safeProjectId}/${storedName}`;
    await db.runAndFlush(
      `INSERT INTO mobile_media_assets (key, project_id, file_name, mime_type, data_url, size_bytes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [key, safeProjectId, storedName, normalizedMime, finalDataUrl, finalDataUrl.length, new Date().toISOString()]
    );
    // Return data URL directly so <img src="..."> renders offline inside Android WebView immediately
    return makeJsonResponse(
      {
        id: generateUuid(),
        url: finalDataUrl,
        storedFileName: storedName,
        originalFileName: String(fileName || storedName),
        mimeType: normalizedMime,
        fileSizeBytes: finalDataUrl.length,
      },
      201
    );
  }

  if (method === 'POST' && pathname === '/fonts/upload') {
    const { family, fileName, dataBase64, dataUrl } = body;
    const payload = typeof dataBase64 === 'string' && dataBase64 ? dataBase64 : dataUrl;
    if (!payload || typeof payload !== 'string') {
      return makeJsonResponse({ error: 'Arquivo de fonte ausente.' }, 400);
    }
    const orig = String(fileName || 'font.ttf');
    const dotIdx = orig.lastIndexOf('.');
    const ext = dotIdx >= 0 ? orig.slice(dotIdx).toLowerCase() : '.ttf';
    const meta = ALLOWED_FONT_EXTS[ext];
    if (!meta) {
      return makeJsonResponse({ error: 'Formato de fonte não suportado. Use .ttf, .otf, .woff ou .woff2.' }, 400);
    }
    const finalDataUrl = payload.startsWith('data:') ? payload : `data:${meta.mime};base64,${payload}`;
    const storedName = `${generateUuid()}${ext}`;
    const cleanFamily = String(family || orig.replace(ext, '')).replace(/[_-]+/g, ' ').trim() || 'Fonte Personalizada';
    await db.runAndFlush(
      `INSERT INTO mobile_font_assets (file_name, family, format, mime_type, data_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [storedName, cleanFamily, meta.format, meta.mime, finalDataUrl, new Date().toISOString()]
    );
    return makeJsonResponse(
      {
        id: generateUuid(),
        family: cleanFamily,
        fileName: storedName,
        url: finalDataUrl,
        format: meta.format,
        uploadedAt: new Date().toISOString(),
      },
      201
    );
  }

  // 12. Offline Portuguese Synonyms Lookup
  if (method === 'POST' && pathname === '/synonyms/lookup') {
    const term = String(body.term ?? '').trim();
    const sentenceContext = String(body.sentenceContext ?? '').trim();
    if (!term) return makeJsonResponse({ found: false, error: 'Informe uma palavra para consultar.' }, 400);
    const local = lookupSynonyms(term, sentenceContext);
    if (local) {
      return makeJsonResponse({ found: true, source: 'local', result: local });
    }
    return makeJsonResponse({
      found: false,
      source: 'none',
      result: null,
      message: `Nenhum sinônimo local encontrado para "${term}".`,
    });
  }

  // 13. AI Assist (optional server-only feature — offline notice on Android)
  if (method === 'POST' && pathname === '/ai/assist') {
    return makeJsonResponse(
      {
        error:
          'O modo offline do Android executa ortografia, gramática, repetições e sinônimos localmente sem depender de servidor externo.',
      },
      503
    );
  }

  return makeJsonResponse({ error: `Rota local não encontrada: ${method} ${pathname}` }, 404);
}

let bridgeInstalled = false;

/**
 * Installs transparent offline /api/* routing on Android Capacitor runtime
 * so the entire NovelForge app runs 100% offline with zero Express server.
 */
export function installOfflineApiBridgeIfNeeded(): boolean {
  if (bridgeInstalled) return true;
  if (!isAndroidNative()) return false;
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return false;

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    const isLocalApi =
      urlStr.startsWith('/api/') ||
      urlStr === '/api' ||
      /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/api(?:\/|$)/i.test(urlStr);

    if (isLocalApi) {
      const normalizedPath = urlStr.startsWith('http')
        ? new URL(urlStr).pathname + new URL(urlStr).search
        : urlStr;
      return handleLocalApiRequest(normalizedPath, init, undefined, originalFetch);
    }

    return originalFetch(input, init);
  };

  bridgeInstalled = true;
  return true;
}

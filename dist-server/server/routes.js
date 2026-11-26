import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { countWords, createProjectWithTemplate, getDataDir, getDb, getDefaultStoriesDir, getProjectBundle, getSettings, getStyles, importProjectBundle, persistDbToDisk, queryAll, resolveSafeProjectStorageDir, runSql, saveSettings, stripHtml, syncProjectToStorageFolder, } from './db.js';
import { createProjectBackup, listBackups, resolveSafeBackupDir } from './backup.js';
import { lookupLexicalSynonymsPt, runLiteraryAiAssist } from './aiService.js';
import { lookupSynonyms } from '../src/modules/synonyms/synonymsPt.js';
import { FastPtSpellChecker } from '../src/modules/nlp/ptSpellChecker.js';
let cachedServerSpellChecker;
function getServerSpellChecker() {
    if (cachedServerSpellChecker !== undefined)
        return cachedServerSpellChecker;
    try {
        const dictDir = resolveDictionaryDir();
        const affPath = path.join(dictDir, 'index.aff');
        const dicPath = path.join(dictDir, 'index.dic');
        if (fs.existsSync(affPath) && fs.existsSync(dicPath)) {
            cachedServerSpellChecker = new FastPtSpellChecker(fs.readFileSync(affPath, 'utf-8'), fs.readFileSync(dicPath, 'utf-8'));
            return cachedServerSpellChecker;
        }
    }
    catch {
        // ignore
    }
    cachedServerSpellChecker = null;
    return null;
}
function resolveDictionaryDir() {
    const candidates = [];
    try {
        const req = createRequire(import.meta.url);
        candidates.push(path.dirname(req.resolve('dictionary-pt')));
    }
    catch {
        // ignore
    }
    const moduleDir = path.dirname(fileURLToPath(import.meta.url));
    candidates.push(path.resolve(moduleDir, '..', 'node_modules', 'dictionary-pt'), path.resolve(moduleDir, '..', '..', 'node_modules', 'dictionary-pt'));
    const resPath = process.resourcesPath;
    if (resPath) {
        candidates.push(path.join(resPath, 'app.asar.unpacked', 'node_modules', 'dictionary-pt'), path.join(resPath, 'app.asar', 'node_modules', 'dictionary-pt'));
    }
    candidates.push(path.resolve(process.cwd(), 'node_modules', 'dictionary-pt'));
    for (const raw of candidates) {
        if (raw.includes('app.asar') && !raw.includes('app.asar.unpacked')) {
            const unpacked = raw.replace('app.asar', 'app.asar.unpacked');
            if (fs.existsSync(path.join(unpacked, 'index.aff')))
                return unpacked;
        }
        if (fs.existsSync(path.join(raw, 'index.aff')))
            return raw;
    }
    return candidates[0] || path.resolve(process.cwd(), 'node_modules', 'dictionary-pt');
}
export function createApiRouter() {
    const router = express.Router();
    // Offline Hunspell Portuguese dictionary files (loaded locally by Web Worker)
    router.get('/dictionary/:lang', (_req, res) => {
        const dictDir = resolveDictionaryDir();
        const affPath = path.join(dictDir, 'index.aff');
        const dicPath = path.join(dictDir, 'index.dic');
        if (!fs.existsSync(affPath) || !fs.existsSync(dicPath)) {
            res.status(404).json({ error: 'Dicionário pt-BR não encontrado.' });
            return;
        }
        const aff = fs.readFileSync(affPath, 'utf-8');
        const dic = fs.readFileSync(dicPath, 'utf-8');
        res.json({ aff, dic });
    });
    // Settings & Literary Styles
    router.get('/settings', async (_req, res) => {
        const db = await getDb();
        res.json({ settings: getSettings(db), styles: getStyles(db) });
    });
    router.put('/settings', async (req, res) => {
        const db = await getDb();
        const current = getSettings(db);
        const body = req.body ?? {};
        const mergedShortcuts = { ...current.modeShortcuts, ...(body.modeShortcuts || {}) };
        delete mergedShortcuts.page;
        const uiThemeChanged = typeof body.uiTheme === 'string' && body.uiTheme.length > 0;
        const repetitionScopeChanged = typeof body.repetitionScope === 'string' && body.repetitionScope.length > 0;
        const functionalRepChanged = typeof body.ignoreFunctionalWordsInRepetition === 'boolean';
        const nextUiTheme = uiThemeChanged ? body.uiTheme : current.uiTheme;
        const isLightUiTheme = nextUiTheme === 'arctic_blue' || nextUiTheme === 'warm_parchment';
        const next = {
            ...current,
            ...body,
            uiTheme: nextUiTheme,
            uiThemeCustomized: uiThemeChanged ? true : Boolean(current.uiThemeCustomized),
            repetitionScopeCustomized: repetitionScopeChanged ? true : Boolean(current.repetitionScopeCustomized),
            functionalRepetitionCustomized: functionalRepChanged ? true : Boolean(current.functionalRepetitionCustomized),
            theme: isLightUiTheme ? 'light' : body.theme ?? (uiThemeChanged ? 'dark' : current.theme),
            marginMm: { ...current.marginMm, ...(body.marginMm || {}) },
            repetitionThresholds: { ...current.repetitionThresholds, ...(body.repetitionThresholds || {}) },
            analysisToggles: { ...current.analysisToggles, ...(body.analysisToggles || {}) },
            highlightColors: { ...current.highlightColors, ...(body.highlightColors || {}) },
            modeShortcuts: mergedShortcuts,
        };
        saveSettings(db, next);
        res.json({ settings: next });
    });
    router.put('/styles', async (req, res) => {
        const db = await getDb();
        const styles = Array.isArray(req.body?.styles) ? req.body.styles : getStyles(db);
        runSql(db, 'INSERT OR REPLACE INTO app_kv (key, value_json) VALUES (?, ?)', ['styles', JSON.stringify(styles)]);
        res.json({ styles });
    });
    // Projects
    router.get('/projects', async (_req, res) => {
        const db = await getDb();
        const rows = queryAll(db, 'SELECT * FROM projects ORDER BY updated_at DESC');
        const projects = rows.map((p) => {
            const counts = queryAll(db, 'SELECT SUM(word_count) as total_words, COUNT(*) as ch_count FROM chapters WHERE project_id = ?', [p.id])[0];
            let driveSync = null;
            if (p.drive_sync_json) {
                try {
                    driveSync = JSON.parse(p.drive_sync_json);
                }
                catch {
                    driveSync = null;
                }
            }
            return {
                id: p.id,
                name: p.name,
                synopsis: p.synopsis,
                genre: p.genre,
                tags: JSON.parse(p.tags_json || '[]'),
                wordGoal: p.word_goal,
                status: p.status,
                structureType: p.structure_type || 'chapters',
                storagePath: p.storage_path || '',
                driveSync,
                createdAt: p.created_at,
                updatedAt: p.updated_at,
                totalWords: counts?.total_words ?? 0,
                chapterCount: counts?.ch_count ?? 0,
            };
        });
        res.json({ projects });
    });
    router.post('/projects', async (req, res) => {
        const db = await getDb();
        const { name, genre, synopsis, wordGoal, template, structureType, storagePath } = req.body ?? {};
        if (!name || typeof name !== 'string' || !name.trim()) {
            res.status(400).json({ error: 'Nome do projeto é obrigatório.' });
            return;
        }
        const created = createProjectWithTemplate(db, {
            name,
            genre,
            synopsis,
            wordGoal,
            template,
            structureType,
            storagePath,
        });
        res.status(201).json(created);
    });
    router.post('/projects/import-bundle', async (req, res) => {
        const db = await getDb();
        const { bundle, overrideName, driveSync } = req.body ?? {};
        if (!bundle || typeof bundle !== 'object' || !bundle.project) {
            res.status(400).json({ error: 'Pacote de projeto (.nfbackup.json) inválido.' });
            return;
        }
        const result = importProjectBundle(db, bundle, {
            overrideName: typeof overrideName === 'string' ? overrideName : undefined,
            driveSync: driveSync !== undefined ? driveSync : undefined,
        });
        res.status(201).json(result);
    });
    router.get('/projects/:id', async (req, res) => {
        const db = await getDb();
        const bundle = getProjectBundle(db, req.params.id);
        if (!bundle) {
            res.status(404).json({ error: 'Projeto não encontrado.' });
            return;
        }
        res.json(bundle);
    });
    router.patch('/projects/:id', async (req, res) => {
        const db = await getDb();
        const now = new Date().toISOString();
        const { name, synopsis, genre, tags, wordGoal, status, structureType, storagePath, driveSync } = req.body ?? {};
        const existing = queryAll(db, 'SELECT id FROM projects WHERE id = ?', [req.params.id]);
        if (existing.length === 0) {
            res.status(404).json({ error: 'Projeto não encontrado.' });
            return;
        }
        if (typeof name === 'string')
            runSql(db, 'UPDATE projects SET name = ?, updated_at = ? WHERE id = ?', [name, now, req.params.id]);
        if (typeof synopsis === 'string')
            runSql(db, 'UPDATE projects SET synopsis = ?, updated_at = ? WHERE id = ?', [synopsis, now, req.params.id]);
        if (typeof genre === 'string')
            runSql(db, 'UPDATE projects SET genre = ?, updated_at = ? WHERE id = ?', [genre, now, req.params.id]);
        if (Array.isArray(tags))
            runSql(db, 'UPDATE projects SET tags_json = ?, updated_at = ? WHERE id = ?', [JSON.stringify(tags), now, req.params.id]);
        if (typeof wordGoal === 'number')
            runSql(db, 'UPDATE projects SET word_goal = ?, updated_at = ? WHERE id = ?', [wordGoal, now, req.params.id]);
        if (typeof status === 'string')
            runSql(db, 'UPDATE projects SET status = ?, updated_at = ? WHERE id = ?', [status, now, req.params.id]);
        if (typeof structureType === 'string' && ['chapters', 'single_volume', 'full_book'].includes(structureType)) {
            runSql(db, 'UPDATE projects SET structure_type = ?, updated_at = ? WHERE id = ?', [structureType, now, req.params.id]);
        }
        if (typeof storagePath === 'string') {
            runSql(db, 'UPDATE projects SET storage_path = ?, updated_at = ? WHERE id = ?', [storagePath.trim(), now, req.params.id]);
        }
        if (driveSync !== undefined) {
            runSql(db, 'UPDATE projects SET drive_sync_json = ?, updated_at = ? WHERE id = ?', [
                driveSync ? JSON.stringify(driveSync) : null,
                now,
                req.params.id,
            ]);
        }
        try {
            syncProjectToStorageFolder(db, req.params.id);
        }
        catch {
            // non-fatal sync error
        }
        const bundle = getProjectBundle(db, req.params.id);
        res.json({ project: bundle?.project });
    });
    // Per-Story Storage Management
    router.get('/storage/info', async (_req, res) => {
        const db = await getDb();
        const appDataDir = getDataDir();
        const defaultStoriesDir = getDefaultStoriesDir();
        const rows = queryAll(db, 'SELECT id, name, structure_type, storage_path FROM projects ORDER BY updated_at DESC');
        const projects = rows.map((p) => {
            const customPath = (p.storage_path || '').trim();
            const resolvedPath = resolveSafeProjectStorageDir(customPath, p.name, p.id);
            return {
                id: p.id,
                name: p.name,
                structureType: p.structure_type || 'chapters',
                storagePath: customPath,
                resolvedPath,
                isDefault: !customPath,
                exists: fs.existsSync(resolvedPath),
            };
        });
        res.json({ appDataDir, defaultStoriesDir, projects });
    });
    router.put('/projects/:id/storage', async (req, res) => {
        const db = await getDb();
        const bundle = getProjectBundle(db, req.params.id);
        if (!bundle) {
            res.status(404).json({ error: 'Projeto não encontrado.' });
            return;
        }
        const useDefault = Boolean(req.body?.useDefault);
        const rawPath = useDefault ? '' : String(req.body?.storagePath ?? '').trim();
        if (rawPath.includes('\0')) {
            res.status(400).json({ error: 'Caminho de pasta inválido.' });
            return;
        }
        if (rawPath) {
            const resolved = path.isAbsolute(rawPath) ? path.resolve(rawPath) : path.resolve(getDataDir(), rawPath);
            const rootParsed = path.parse(resolved);
            if (resolved === rootParsed.root) {
                res.status(400).json({ error: 'Escolha uma subpasta específica em vez da raiz do disco.' });
                return;
            }
        }
        const now = new Date().toISOString();
        runSql(db, 'UPDATE projects SET storage_path = ?, updated_at = ? WHERE id = ?', [rawPath, now, req.params.id]);
        try {
            const synced = syncProjectToStorageFolder(db, req.params.id);
            const updated = getProjectBundle(db, req.params.id);
            res.json({ project: updated?.project, synced });
        }
        catch (err) {
            res.status(400).json({ error: `Não foi possível gravar na pasta informada: ${err.message}` });
        }
    });
    router.post('/projects/:id/storage/sync', async (req, res) => {
        const db = await getDb();
        const existing = queryAll(db, 'SELECT id FROM projects WHERE id = ?', [req.params.id]);
        if (existing.length === 0) {
            res.status(404).json({ error: 'Projeto não encontrado.' });
            return;
        }
        try {
            const synced = syncProjectToStorageFolder(db, req.params.id);
            res.json({ synced });
        }
        catch (err) {
            res.status(400).json({ error: err.message });
        }
    });
    router.delete('/projects/:id', async (req, res) => {
        const db = await getDb();
        const id = req.params.id;
        const chRows = queryAll(db, 'SELECT id FROM chapters WHERE project_id = ?', [id]);
        for (const c of chRows) {
            db.run('DELETE FROM scenes WHERE chapter_id = ?', [c.id]);
            db.run('DELETE FROM chapter_versions WHERE chapter_id = ?', [c.id]);
            db.run('DELETE FROM revision_comments WHERE chapter_id = ?', [c.id]);
            db.run('DELETE FROM recovery_snapshots WHERE chapter_id = ?', [c.id]);
        }
        db.run('DELETE FROM chapters WHERE project_id = ?', [id]);
        db.run('DELETE FROM volumes WHERE project_id = ?', [id]);
        db.run('DELETE FROM characters WHERE project_id = ?', [id]);
        db.run('DELETE FROM worldbuilding WHERE project_id = ?', [id]);
        db.run('DELETE FROM timeline_events WHERE project_id = ?', [id]);
        db.run('DELETE FROM notes WHERE project_id = ?', [id]);
        db.run('DELETE FROM bookmarks WHERE project_id = ?', [id]);
        db.run('DELETE FROM writing_habits WHERE project_id = ?', [id]);
        db.run('DELETE FROM ignored_rules WHERE project_id = ?', [id]);
        db.run('DELETE FROM productivity_sessions WHERE project_id = ?', [id]);
        db.run('DELETE FROM named_entities WHERE project_id = ?', [id]);
        db.run('DELETE FROM projects WHERE id = ?', [id]);
        persistDbToDisk(db);
        res.json({ deleted: true });
    });
    router.get('/projects/:id/search', async (req, res) => {
        const db = await getDb();
        const q = String(req.query.q ?? '').trim();
        if (!q) {
            res.json({ matches: [] });
            return;
        }
        const chapters = queryAll(db, 'SELECT id, title, volume_id, content_text FROM chapters WHERE project_id = ? ORDER BY sort_order ASC', [req.params.id]);
        const lowerQ = q.toLowerCase();
        const matches = [];
        for (const ch of chapters) {
            const lowerText = ch.content_text.toLowerCase();
            let idx = lowerText.indexOf(lowerQ);
            let count = 0;
            let firstIdx = -1;
            while (idx !== -1) {
                if (firstIdx === -1)
                    firstIdx = idx;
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
        res.json({ matches });
    });
    // Volumes
    router.post('/volumes', async (req, res) => {
        const db = await getDb();
        const { projectId, title } = req.body ?? {};
        const id = crypto.randomUUID();
        const maxRow = queryAll(db, 'SELECT MAX(sort_order) as m FROM volumes WHERE project_id = ?', [projectId])[0];
        const sortOrder = (maxRow?.m ?? -1) + 1;
        runSql(db, 'INSERT INTO volumes (id, project_id, title, sort_order) VALUES (?, ?, ?, ?)', [id, projectId, title || `Volume ${sortOrder + 1}`, sortOrder]);
        res.status(201).json({ id, projectId, title: title || `Volume ${sortOrder + 1}`, sortOrder });
    });
    router.patch('/volumes/:id', async (req, res) => {
        const db = await getDb();
        const { title } = req.body ?? {};
        if (typeof title === 'string') {
            runSql(db, 'UPDATE volumes SET title = ? WHERE id = ?', [title, req.params.id]);
        }
        res.json({ updated: true });
    });
    router.delete('/volumes/:id', async (req, res) => {
        const db = await getDb();
        const chapters = queryAll(db, 'SELECT id FROM chapters WHERE volume_id = ?', [req.params.id]);
        for (const ch of chapters) {
            db.run('DELETE FROM scenes WHERE chapter_id = ?', [ch.id]);
            db.run('DELETE FROM chapter_versions WHERE chapter_id = ?', [ch.id]);
            db.run('DELETE FROM recovery_snapshots WHERE chapter_id = ?', [ch.id]);
        }
        db.run('DELETE FROM chapters WHERE volume_id = ?', [req.params.id]);
        db.run('DELETE FROM volumes WHERE id = ?', [req.params.id]);
        persistDbToDisk(db);
        res.json({ deleted: true });
    });
    // Chapters
    router.post('/chapters', async (req, res) => {
        const db = await getDb();
        const { projectId, volumeId, title, contentHtml, documentModel } = req.body ?? {};
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const maxRow = queryAll(db, 'SELECT MAX(sort_order) as m FROM chapters WHERE volume_id = ?', [volumeId])[0];
        const sortOrder = (maxRow?.m ?? -1) + 1;
        const html = typeof contentHtml === 'string' ? contentHtml : `<h1>${title || `Capítulo ${sortOrder + 1}`}</h1><p></p>`;
        const text = stripHtml(html);
        const wordCount = countWords(text);
        const docModelJson = documentModel ? JSON.stringify(documentModel) : null;
        runSql(db, `INSERT INTO chapters (id, project_id, volume_id, title, content_html, content_text, word_count, sort_order, document_model_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, projectId, volumeId, title || `Capítulo ${sortOrder + 1}`, html, text, wordCount, sortOrder, docModelJson, now, now]);
        res.status(201).json({
            id,
            projectId,
            volumeId,
            title: title || `Capítulo ${sortOrder + 1}`,
            contentHtml: html,
            contentText: text,
            wordCount,
            sortOrder,
            documentModel: documentModel || null,
            createdAt: now,
            updatedAt: now,
        });
    });
    router.patch('/chapters/:id', async (req, res) => {
        const db = await getDb();
        const existing = queryAll(db, 'SELECT id, project_id FROM chapters WHERE id = ?', [req.params.id]);
        if (existing.length === 0) {
            res.status(404).json({ error: 'Capítulo não encontrado.' });
            return;
        }
        const now = new Date().toISOString();
        const { title, contentHtml, volumeId, documentModel } = req.body ?? {};
        if (typeof title === 'string') {
            db.run('UPDATE chapters SET title = ?, updated_at = ? WHERE id = ?', [title, now, req.params.id]);
        }
        if (typeof volumeId === 'string') {
            db.run('UPDATE chapters SET volume_id = ?, updated_at = ? WHERE id = ?', [volumeId, now, req.params.id]);
        }
        if (documentModel !== undefined) {
            db.run('UPDATE chapters SET document_model_json = ?, updated_at = ? WHERE id = ?', [
                documentModel ? JSON.stringify(documentModel) : null,
                now,
                req.params.id,
            ]);
        }
        let wordCount;
        if (typeof contentHtml === 'string') {
            const text = stripHtml(contentHtml);
            wordCount = countWords(text);
            db.run('UPDATE chapters SET content_html = ?, content_text = ?, word_count = ?, updated_at = ? WHERE id = ?', [
                contentHtml,
                text,
                wordCount,
                now,
                req.params.id,
            ]);
            db.run('INSERT OR REPLACE INTO recovery_snapshots (chapter_id, content_html, content_text, updated_at) VALUES (?, ?, ?, ?)', [
                req.params.id,
                contentHtml,
                text,
                now,
            ]);
        }
        db.run('UPDATE projects SET updated_at = ? WHERE id = ?', [now, existing[0].project_id]);
        persistDbToDisk(db);
        try {
            syncProjectToStorageFolder(db, existing[0].project_id);
        }
        catch {
            // keep chapter save resilient if custom directory is unavailable
        }
        res.json({ saved: true, updatedAt: now, wordCount });
    });
    router.delete('/chapters/:id', async (req, res) => {
        const db = await getDb();
        db.run('DELETE FROM scenes WHERE chapter_id = ?', [req.params.id]);
        db.run('DELETE FROM chapter_versions WHERE chapter_id = ?', [req.params.id]);
        db.run('DELETE FROM revision_comments WHERE chapter_id = ?', [req.params.id]);
        db.run('DELETE FROM recovery_snapshots WHERE chapter_id = ?', [req.params.id]);
        db.run('DELETE FROM chapters WHERE id = ?', [req.params.id]);
        persistDbToDisk(db);
        res.json({ deleted: true });
    });
    router.post('/chapters/:id/duplicate', async (req, res) => {
        const db = await getDb();
        const rows = queryAll(db, 'SELECT * FROM chapters WHERE id = ?', [req.params.id]);
        if (rows.length === 0) {
            res.status(404).json({ error: 'Capítulo não encontrado.' });
            return;
        }
        const src = rows[0];
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const title = `${src.title} (Cópia)`;
        runSql(db, `INSERT INTO chapters (id, project_id, volume_id, title, content_html, content_text, word_count, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, src.project_id, src.volume_id, title, src.content_html, src.content_text, src.word_count, src.sort_order + 1, now, now]);
        res.status(201).json({
            id,
            projectId: src.project_id,
            volumeId: src.volume_id,
            title,
            contentHtml: src.content_html,
            contentText: src.content_text,
            wordCount: src.word_count,
            sortOrder: src.sort_order + 1,
            createdAt: now,
            updatedAt: now,
        });
    });
    router.post('/chapters/:id/split', async (req, res) => {
        const db = await getDb();
        const { firstHtml, secondHtml, secondTitle } = req.body ?? {};
        const rows = queryAll(db, 'SELECT project_id, volume_id, sort_order, title FROM chapters WHERE id = ?', [req.params.id]);
        if (rows.length === 0) {
            res.status(404).json({ error: 'Capítulo não encontrado.' });
            return;
        }
        const src = rows[0];
        const now = new Date().toISOString();
        const firstText = stripHtml(firstHtml || '<p></p>');
        db.run('UPDATE chapters SET content_html = ?, content_text = ?, word_count = ?, updated_at = ? WHERE id = ?', [
            firstHtml || '<p></p>',
            firstText,
            countWords(firstText),
            now,
            req.params.id,
        ]);
        const newId = crypto.randomUUID();
        const secHtml = secondHtml || '<p></p>';
        const secText = stripHtml(secHtml);
        const newTitle = secondTitle || `${src.title} — Parte 2`;
        db.run(`INSERT INTO chapters (id, project_id, volume_id, title, content_html, content_text, word_count, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [newId, src.project_id, src.volume_id, newTitle, secHtml, secText, countWords(secText), src.sort_order + 1, now, now]);
        persistDbToDisk(db);
        res.status(201).json({ newChapterId: newId });
    });
    router.post('/chapters/:id/merge-next', async (req, res) => {
        const db = await getDb();
        const current = queryAll(db, 'SELECT * FROM chapters WHERE id = ?', [req.params.id])[0];
        if (!current) {
            res.status(404).json({ error: 'Capítulo não encontrado.' });
            return;
        }
        const nextList = queryAll(db, 'SELECT * FROM chapters WHERE project_id = ? AND volume_id = ? AND sort_order > ? ORDER BY sort_order ASC LIMIT 1', [current.project_id, current.volume_id, current.sort_order]);
        if (nextList.length === 0) {
            res.status(400).json({ error: 'Não há próximo capítulo neste volume para mesclar.' });
            return;
        }
        const next = nextList[0];
        const mergedHtml = `${current.content_html}<hr />${next.content_html}`;
        const mergedText = stripHtml(mergedHtml);
        const now = new Date().toISOString();
        db.run('UPDATE chapters SET content_html = ?, content_text = ?, word_count = ?, updated_at = ? WHERE id = ?', [
            mergedHtml,
            mergedText,
            countWords(mergedText),
            now,
            current.id,
        ]);
        db.run('DELETE FROM chapters WHERE id = ?', [next.id]);
        persistDbToDisk(db);
        res.json({ merged: true, removedChapterId: next.id });
    });
    router.post('/chapters/reorder', async (req, res) => {
        const db = await getDb();
        const items = Array.isArray(req.body?.items) ? req.body.items : [];
        for (const item of items) {
            db.run('UPDATE chapters SET volume_id = ?, sort_order = ? WHERE id = ?', [item.volumeId, item.sortOrder, item.id]);
        }
        persistDbToDisk(db);
        res.json({ reordered: true });
    });
    router.get('/recovery/:chapterId', async (req, res) => {
        const db = await getDb();
        const snap = queryAll(db, 'SELECT * FROM recovery_snapshots WHERE chapter_id = ?', [req.params.chapterId])[0];
        res.json({ snapshot: snap ?? null });
    });
    router.post('/chapters/:id/versions', async (req, res) => {
        const db = await getDb();
        const ch = queryAll(db, 'SELECT content_html, word_count FROM chapters WHERE id = ?', [req.params.id])[0];
        if (!ch) {
            res.status(404).json({ error: 'Capítulo não encontrado.' });
            return;
        }
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const label = req.body?.label || `Versão ${new Date().toLocaleTimeString('pt-BR')}`;
        runSql(db, 'INSERT INTO chapter_versions (id, chapter_id, label, content_html, word_count, created_at) VALUES (?, ?, ?, ?, ?, ?)', [id, req.params.id, label, ch.content_html, ch.word_count, now]);
        res.status(201).json({ id, chapterId: req.params.id, label, contentHtml: ch.content_html, wordCount: ch.word_count, createdAt: now });
    });
    router.post('/versions/:id/restore', async (req, res) => {
        const db = await getDb();
        const ver = queryAll(db, 'SELECT * FROM chapter_versions WHERE id = ?', [req.params.id])[0];
        if (!ver) {
            res.status(404).json({ error: 'Versão não encontrada.' });
            return;
        }
        const now = new Date().toISOString();
        const text = stripHtml(ver.content_html);
        runSql(db, 'UPDATE chapters SET content_html = ?, content_text = ?, word_count = ?, updated_at = ? WHERE id = ?', [
            ver.content_html,
            text,
            ver.word_count,
            now,
            ver.chapter_id,
        ]);
        res.json({ restored: true, contentHtml: ver.content_html });
    });
    // Scenes
    router.post('/scenes', async (req, res) => {
        const db = await getDb();
        const { chapterId, title, summary, status } = req.body ?? {};
        const id = crypto.randomUUID();
        const maxRow = queryAll(db, 'SELECT MAX(sort_order) as m FROM scenes WHERE chapter_id = ?', [chapterId])[0];
        const sortOrder = (maxRow?.m ?? -1) + 1;
        runSql(db, 'INSERT INTO scenes (id, chapter_id, title, summary, content_html, sort_order, status) VALUES (?, ?, ?, ?, ?, ?, ?)', [
            id,
            chapterId,
            title || 'Nova Cena',
            summary || '',
            '',
            sortOrder,
            status || 'draft',
        ]);
        res.status(201).json({ id, chapterId, title: title || 'Nova Cena', summary: summary || '', contentHtml: '', sortOrder, status: status || 'draft' });
    });
    router.patch('/scenes/:id', async (req, res) => {
        const db = await getDb();
        const { title, summary, status } = req.body ?? {};
        if (typeof title === 'string')
            runSql(db, 'UPDATE scenes SET title = ? WHERE id = ?', [title, req.params.id]);
        if (typeof summary === 'string')
            runSql(db, 'UPDATE scenes SET summary = ? WHERE id = ?', [summary, req.params.id]);
        if (typeof status === 'string')
            runSql(db, 'UPDATE scenes SET status = ? WHERE id = ?', [status, req.params.id]);
        res.json({ updated: true });
    });
    router.delete('/scenes/:id', async (req, res) => {
        const db = await getDb();
        runSql(db, 'DELETE FROM scenes WHERE id = ?', [req.params.id]);
        res.json({ deleted: true });
    });
    // Characters
    router.post('/characters', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        const id = crypto.randomUUID();
        runSql(db, `INSERT INTO characters (id, project_id, name, age, appearance, personality, history, abilities, relations, goals, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, b.projectId, b.name || 'Novo Personagem', b.age || '', b.appearance || '', b.personality || '', b.history || '', b.abilities || '', b.relations || '', b.goals || '', b.notes || '']);
        res.status(201).json({ id, ...b });
    });
    router.patch('/characters/:id', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        runSql(db, `UPDATE characters SET name=?, age=?, appearance=?, personality=?, history=?, abilities=?, relations=?, goals=?, notes=? WHERE id=?`, [b.name || '', b.age || '', b.appearance || '', b.personality || '', b.history || '', b.abilities || '', b.relations || '', b.goals || '', b.notes || '', req.params.id]);
        res.json({ updated: true });
    });
    router.delete('/characters/:id', async (req, res) => {
        const db = await getDb();
        runSql(db, 'DELETE FROM characters WHERE id = ?', [req.params.id]);
        res.json({ deleted: true });
    });
    // Worldbuilding
    router.post('/worldbuilding', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        const id = crypto.randomUUID();
        runSql(db, 'INSERT INTO worldbuilding (id, project_id, category, title, summary, details) VALUES (?, ?, ?, ?, ?, ?)', [
            id,
            b.projectId,
            b.category || 'Locais',
            b.title || 'Nova Entrada',
            b.summary || '',
            b.details || '',
        ]);
        res.status(201).json({ id, ...b });
    });
    router.patch('/worldbuilding/:id', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        runSql(db, 'UPDATE worldbuilding SET category=?, title=?, summary=?, details=? WHERE id=?', [
            b.category || 'Locais',
            b.title || '',
            b.summary || '',
            b.details || '',
            req.params.id,
        ]);
        res.json({ updated: true });
    });
    router.delete('/worldbuilding/:id', async (req, res) => {
        const db = await getDb();
        runSql(db, 'DELETE FROM worldbuilding WHERE id = ?', [req.params.id]);
        res.json({ deleted: true });
    });
    // Timeline
    router.post('/timeline', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        const id = crypto.randomUUID();
        const maxRow = queryAll(db, 'SELECT MAX(sort_order) as m FROM timeline_events WHERE project_id = ?', [b.projectId])[0];
        const sortOrder = (maxRow?.m ?? -1) + 1;
        runSql(db, 'INSERT INTO timeline_events (id, project_id, era_or_date, title, description, linked_chapter_id, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)', [id, b.projectId, b.eraOrDate || '', b.title || 'Evento', b.description || '', b.linkedChapterId || '', sortOrder]);
        res.status(201).json({ id, ...b, sortOrder });
    });
    router.delete('/timeline/:id', async (req, res) => {
        const db = await getDb();
        runSql(db, 'DELETE FROM timeline_events WHERE id = ?', [req.params.id]);
        res.json({ deleted: true });
    });
    // Notes & Bookmarks & Revision Comments
    router.post('/notes', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        runSql(db, 'INSERT INTO notes (id, project_id, target_type, target_id, title, content, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [id, b.projectId, b.targetType || 'chapter', b.targetId || '', b.title || 'Nota', b.content || '', b.color || 'sky', now]);
        res.status(201).json({ id, ...b, createdAt: now });
    });
    router.delete('/notes/:id', async (req, res) => {
        const db = await getDb();
        runSql(db, 'DELETE FROM notes WHERE id = ?', [req.params.id]);
        res.json({ deleted: true });
    });
    router.post('/bookmarks', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        runSql(db, 'INSERT INTO bookmarks (id, project_id, chapter_id, label, excerpt, position_offset, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [id, b.projectId, b.chapterId, b.label || 'Marcador', b.excerpt || '', b.positionOffset || 0, now]);
        res.status(201).json({ id, ...b, createdAt: now });
    });
    router.delete('/bookmarks/:id', async (req, res) => {
        const db = await getDb();
        runSql(db, 'DELETE FROM bookmarks WHERE id = ?', [req.params.id]);
        res.json({ deleted: true });
    });
    router.post('/revision-comments', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        runSql(db, 'INSERT INTO revision_comments (id, chapter_id, excerpt, comment, resolved, created_at) VALUES (?, ?, ?, ?, ?, ?)', [id, b.chapterId, b.excerpt || '', b.comment || '', 0, now]);
        res.status(201).json({ id, ...b, resolved: false, createdAt: now });
    });
    router.patch('/revision-comments/:id', async (req, res) => {
        const db = await getDb();
        runSql(db, 'UPDATE revision_comments SET resolved = ? WHERE id = ?', [req.body?.resolved ? 1 : 0, req.params.id]);
        res.json({ updated: true });
    });
    // Writing Habits (Vícios de Escrita)
    router.post('/habits', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        const id = crypto.randomUUID();
        runSql(db, 'INSERT INTO writing_habits (id, project_id, term, category, severity, suggestion, is_regex, enabled) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [id, b.projectId, b.term, b.category || 'Personalizado', b.severity || 'medium', b.suggestion || '', b.isRegex ? 1 : 0, 1]);
        res.status(201).json({ id, ...b, enabled: true });
    });
    router.patch('/habits/:id', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        runSql(db, 'UPDATE writing_habits SET term=?, category=?, severity=?, suggestion=?, is_regex=?, enabled=? WHERE id=?', [b.term, b.category, b.severity, b.suggestion || '', b.isRegex ? 1 : 0, b.enabled ? 1 : 0, req.params.id]);
        res.json({ updated: true });
    });
    router.delete('/habits/:id', async (req, res) => {
        const db = await getDb();
        runSql(db, 'DELETE FROM writing_habits WHERE id = ?', [req.params.id]);
        res.json({ deleted: true });
    });
    router.post('/habits/import', async (req, res) => {
        const db = await getDb();
        const { projectId, items } = req.body ?? {};
        if (!projectId || !Array.isArray(items)) {
            res.status(400).json({ error: 'Formato inválido.' });
            return;
        }
        let imported = 0;
        for (const h of items) {
            if (typeof h.term === 'string' && h.term.trim()) {
                db.run('INSERT INTO writing_habits (id, project_id, term, category, severity, suggestion, is_regex, enabled) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
                    crypto.randomUUID(),
                    projectId,
                    h.term.trim(),
                    h.category || 'Personalizado',
                    h.severity || 'medium',
                    h.suggestion || '',
                    h.isRegex ? 1 : 0,
                    h.enabled === false ? 0 : 1,
                ]);
                imported++;
            }
        }
        persistDbToDisk(db);
        res.status(201).json({ imported });
    });
    // Personal Dictionary
    router.post('/dictionary/personal', async (req, res) => {
        const db = await getDb();
        const word = String(req.body?.word ?? '').trim();
        const language = String(req.body?.language ?? 'pt-BR');
        if (!word) {
            res.status(400).json({ error: 'Palavra inválida.' });
            return;
        }
        runSql(db, 'INSERT OR REPLACE INTO personal_dictionary (word, language, created_at) VALUES (?, ?, ?)', [
            word,
            language,
            new Date().toISOString(),
        ]);
        res.status(201).json({ word, language });
    });
    router.delete('/dictionary/personal/:word', async (req, res) => {
        const db = await getDb();
        runSql(db, 'DELETE FROM personal_dictionary WHERE word = ?', [req.params.word]);
        res.json({ deleted: true });
    });
    // Named Entities (Nomes Próprios & Termos Fictícios)
    router.post('/named-entities', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        const term = String(b.term ?? '').trim();
        if (!b.projectId || !term) {
            res.status(400).json({ error: 'Projeto e termo são obrigatórios.' });
            return;
        }
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const officialSpelling = String(b.officialSpelling ?? term).trim() || term;
        const variations = Array.isArray(b.variations)
            ? b.variations.map((v) => String(v).trim()).filter(Boolean)
            : [];
        const category = b.category === 'Local' ? 'Localidade' : String(b.category || 'Personagem');
        const notes = String(b.notes || '');
        const approved = b.approved === false ? 0 : 1;
        const caseSensitive = b.caseSensitive ? 1 : 0;
        runSql(db, `INSERT INTO named_entities (id, project_id, term, official_spelling, category, variations_json, notes, approved, case_sensitive, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, b.projectId, term, officialSpelling, category, JSON.stringify(variations), notes, approved, caseSensitive, now]);
        res.status(201).json({
            id,
            projectId: b.projectId,
            term,
            officialSpelling,
            category,
            variations,
            notes,
            approved: Boolean(approved),
            caseSensitive: Boolean(caseSensitive),
            createdAt: now,
        });
    });
    router.patch('/named-entities/:id', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        const existing = queryAll(db, 'SELECT * FROM named_entities WHERE id = ?', [req.params.id]);
        if (existing.length === 0) {
            res.status(404).json({ error: 'Nome próprio não encontrado.' });
            return;
        }
        const cur = existing[0];
        const term = b.term !== undefined ? String(b.term).trim() || cur.term : cur.term;
        const officialSpelling = b.officialSpelling !== undefined
            ? String(b.officialSpelling).trim() || term
            : b.term !== undefined
                ? term
                : cur.official_spelling || term;
        let currentVars = [];
        try {
            const parsed = JSON.parse(cur.variations_json || '[]');
            if (Array.isArray(parsed))
                currentVars = parsed.map(String);
        }
        catch {
            currentVars = [];
        }
        const variations = Array.isArray(b.variations)
            ? b.variations.map((v) => String(v).trim()).filter(Boolean)
            : currentVars;
        const category = b.category !== undefined
            ? b.category === 'Local'
                ? 'Localidade'
                : String(b.category || cur.category || 'Outro')
            : cur.category;
        const notes = b.notes !== undefined ? String(b.notes) : cur.notes || '';
        const approved = b.approved !== undefined ? (b.approved === false ? 0 : 1) : cur.approved;
        const caseSensitive = b.caseSensitive !== undefined ? (b.caseSensitive ? 1 : 0) : cur.case_sensitive ? 1 : 0;
        runSql(db, 'UPDATE named_entities SET term=?, official_spelling=?, category=?, variations_json=?, notes=?, approved=?, case_sensitive=? WHERE id=?', [term, officialSpelling, category, JSON.stringify(variations), notes, approved, caseSensitive, req.params.id]);
        res.json({
            updated: true,
            id: cur.id,
            projectId: cur.project_id,
            term,
            officialSpelling,
            category,
            variations,
            notes,
            approved: Boolean(approved),
            caseSensitive: Boolean(caseSensitive),
            createdAt: cur.created_at,
        });
    });
    router.delete('/named-entities/:id', async (req, res) => {
        const db = await getDb();
        runSql(db, 'DELETE FROM named_entities WHERE id = ?', [req.params.id]);
        res.json({ deleted: true });
    });
    router.post('/named-entities/import', async (req, res) => {
        const db = await getDb();
        const { projectId, items } = req.body ?? {};
        if (!projectId || !Array.isArray(items)) {
            res.status(400).json({ error: 'Lista inválida.' });
            return;
        }
        const existing = queryAll(db, 'SELECT term FROM named_entities WHERE project_id = ?', [projectId]);
        const existingLower = new Set(existing.map((e) => e.term.toLowerCase()));
        const now = new Date().toISOString();
        const created = [];
        for (const item of items) {
            const term = String(typeof item === 'string' ? item : item?.term ?? '').trim();
            if (!term || existingLower.has(term.toLowerCase()))
                continue;
            existingLower.add(term.toLowerCase());
            const id = crypto.randomUUID();
            const rawCat = typeof item === 'object' && item?.category ? String(item.category) : 'Termo fictício';
            const category = rawCat === 'Local' ? 'Localidade' : rawCat;
            const officialSpelling = typeof item === 'object' && item?.officialSpelling ? String(item.officialSpelling).trim() : term;
            const variations = typeof item === 'object' && Array.isArray(item?.variations) ? item.variations.map(String) : [];
            const notes = typeof item === 'object' && item?.notes ? String(item.notes) : '';
            const caseSensitive = typeof item === 'object' && item?.caseSensitive ? 1 : 0;
            db.run(`INSERT INTO named_entities (id, project_id, term, official_spelling, category, variations_json, notes, approved, case_sensitive, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, projectId, term, officialSpelling, category, JSON.stringify(variations), notes, 1, caseSensitive, now]);
            created.push({
                id,
                projectId,
                term,
                officialSpelling,
                category,
                variations,
                notes,
                approved: true,
                caseSensitive: Boolean(caseSensitive),
                createdAt: now,
            });
        }
        persistDbToDisk(db);
        res.status(201).json({ imported: created.length, entities: created });
    });
    // Ignored Rules / Exceptions
    router.post('/ignored-rules', async (req, res) => {
        const db = await getDb();
        const { projectId, ruleKey, contextExcerpt } = req.body ?? {};
        const id = crypto.randomUUID();
        runSql(db, 'INSERT INTO ignored_rules (id, project_id, rule_key, context_excerpt, created_at) VALUES (?, ?, ?, ?, ?)', [
            id,
            projectId,
            ruleKey,
            contextExcerpt || '',
            new Date().toISOString(),
        ]);
        res.status(201).json({ id, projectId, ruleKey, contextExcerpt });
    });
    router.delete('/ignored-rules/:id', async (req, res) => {
        const db = await getDb();
        runSql(db, 'DELETE FROM ignored_rules WHERE id = ?', [req.params.id]);
        res.json({ deleted: true });
    });
    // Productivity sessions
    router.post('/productivity', async (req, res) => {
        const db = await getDb();
        const b = req.body ?? {};
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const dateIso = b.dateIso || now.slice(0, 10);
        runSql(db, `INSERT INTO productivity_sessions (id, project_id, date_iso, words_added, words_deleted, net_words, duration_seconds, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [id, b.projectId, dateIso, b.wordsAdded || 0, b.wordsDeleted || 0, b.netWords || 0, b.durationSeconds || 0, now]);
        res.status(201).json({ id, ...b, dateIso, createdAt: now });
    });
    // Local Backups
    router.get('/backups', async (_req, res) => {
        const db = await getDb();
        res.json({ backups: listBackups(db) });
    });
    router.post('/backups/:projectId', async (req, res) => {
        try {
            const db = await getDb();
            const backup = createProjectBackup(db, req.params.projectId);
            res.status(201).json({ backup });
        }
        catch (err) {
            res.status(400).json({ error: err.message });
        }
    });
    router.get('/backups/download/:fileName', async (req, res) => {
        const db = await getDb();
        const settings = getSettings(db);
        const baseDir = resolveSafeBackupDir(settings.storagePath);
        const safeFileName = path.basename(req.params.fileName);
        const resolved = path.resolve(baseDir, safeFileName);
        if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
            res.status(404).json({ error: 'Backup não encontrado.' });
            return;
        }
        res.download(resolved, safeFileName);
    });
    // Optional Gemini AI Assist (server-side only, excerpt-only)
    router.post('/ai/assist', async (req, res) => {
        try {
            const { action, excerpt, contextBefore, contextAfter, language, consentGranted } = req.body ?? {};
            if (!consentGranted) {
                res.status(403).json({
                    error: 'Autorização explícita do escritor necessária antes de enviar qualquer trecho para a IA.',
                });
                return;
            }
            if (!excerpt || typeof excerpt !== 'string' || excerpt.trim().length === 0) {
                res.status(400).json({ error: 'Selecione um trecho de texto para analisar com a IA.' });
                return;
            }
            if (excerpt.length > 12000) {
                res.status(400).json({ error: 'Por privacidade e precisão, envie trechos de até 12.000 caracteres por vez.' });
                return;
            }
            const result = await runLiteraryAiAssist({
                action: (action || 'improve_fluidity'),
                excerpt,
                contextBefore,
                contextAfter,
                language,
            });
            res.json(result);
        }
        catch (err) {
            res.status(500).json({ error: err.message });
        }
    });
    // Persistent Project Media Storage (Local Images with SVG Sanitization)
    const ALLOWED_IMAGE_MIMES = {
        'image/png': 'png',
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/webp': 'webp',
        'image/gif': 'gif',
        'image/svg+xml': 'svg',
    };
    function sanitizeSvgContent(rawSvg) {
        return rawSvg
            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
            .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '')
            .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
            .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
            .replace(/(?:href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');
    }
    router.post('/media/upload', (req, res) => {
        try {
            const { projectId, fileName, mimeType, dataBase64 } = req.body ?? {};
            if (!dataBase64 || typeof dataBase64 !== 'string') {
                res.status(400).json({ error: 'Dados da imagem não informados.' });
                return;
            }
            const safeProjectId = String(projectId || 'shared').replace(/[^a-zA-Z0-9_-]/g, '');
            const normalizedMime = String(mimeType || 'image/png').toLowerCase().split(';')[0].trim();
            const ext = ALLOWED_IMAGE_MIMES[normalizedMime];
            if (!ext) {
                res.status(400).json({
                    error: 'Formato não suportado. Use PNG, JPG, JPEG, WEBP, GIF ou SVG.',
                });
                return;
            }
            const rawBase64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
            let buffer = Buffer.from(rawBase64, 'base64');
            if (buffer.length === 0 || buffer.length > 25 * 1024 * 1024) {
                res.status(400).json({ error: 'Tamanho de imagem inválido (máximo 25 MB).' });
                return;
            }
            if (ext === 'svg') {
                const sanitized = sanitizeSvgContent(buffer.toString('utf8'));
                buffer = Buffer.from(sanitized, 'utf8');
            }
            const mediaDir = path.join(getDataDir(), 'media', safeProjectId);
            fs.mkdirSync(mediaDir, { recursive: true });
            const storedName = `${crypto.randomUUID()}.${ext}`;
            const fullPath = path.join(mediaDir, storedName);
            fs.writeFileSync(fullPath, buffer);
            res.status(201).json({
                id: crypto.randomUUID(),
                url: `/api/media/${safeProjectId}/${storedName}`,
                storedFileName: storedName,
                originalFileName: path.basename(String(fileName || storedName)),
                mimeType: normalizedMime,
                fileSizeBytes: buffer.length,
            });
        }
        catch (err) {
            res.status(500).json({ error: err.message });
        }
    });
    router.get('/media/:projectId/:fileName', (req, res) => {
        const safeProjectId = String(req.params.projectId || 'shared').replace(/[^a-zA-Z0-9_-]/g, '');
        const safeFileName = path.basename(String(req.params.fileName || ''));
        const baseDir = path.resolve(getDataDir(), 'media', safeProjectId);
        const resolved = path.resolve(baseDir, safeFileName);
        if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
            res.status(404).json({ error: 'Imagem não encontrada.' });
            return;
        }
        const ext = path.extname(safeFileName).toLowerCase();
        const mimeByExt = {
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.webp': 'image/webp',
            '.gif': 'image/gif',
            '.svg': 'image/svg+xml',
        };
        res.setHeader('Content-Type', mimeByExt[ext] || 'application/octet-stream');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        if (ext === '.svg') {
            res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
        }
        fs.createReadStream(resolved).pipe(res);
    });
    // Persistent Custom External Font Upload (.ttf, .otf, .woff, .woff2)
    const ALLOWED_FONT_EXTS = {
        '.ttf': { format: 'truetype', mime: 'font/ttf' },
        '.otf': { format: 'opentype', mime: 'font/otf' },
        '.woff': { format: 'woff', mime: 'font/woff' },
        '.woff2': { format: 'woff2', mime: 'font/woff2' },
    };
    router.post('/fonts/upload', (req, res) => {
        try {
            const { family, fileName, dataBase64, dataUrl } = req.body ?? {};
            const payload = typeof dataBase64 === 'string' && dataBase64 ? dataBase64 : dataUrl;
            if (!payload || typeof payload !== 'string') {
                res.status(400).json({ error: 'Arquivo de fonte ausente.' });
                return;
            }
            const safeOriginal = path.basename(String(fileName || 'font.ttf'));
            const ext = path.extname(safeOriginal).toLowerCase();
            const meta = ALLOWED_FONT_EXTS[ext];
            if (!meta) {
                res.status(400).json({ error: 'Formato de fonte não suportado. Use .ttf, .otf, .woff ou .woff2.' });
                return;
            }
            const rawBase64 = payload.includes(',') ? payload.split(',')[1] : payload;
            const buffer = Buffer.from(rawBase64, 'base64');
            if (buffer.length === 0 || buffer.length > 15 * 1024 * 1024) {
                res.status(400).json({ error: 'Arquivo de fonte inválido (máximo 15 MB).' });
                return;
            }
            const fontsDir = path.join(getDataDir(), 'fonts');
            fs.mkdirSync(fontsDir, { recursive: true });
            const storedName = `${crypto.randomUUID()}${ext}`;
            fs.writeFileSync(path.join(fontsDir, storedName), buffer);
            const cleanFamily = String(family || safeOriginal.replace(ext, ''))
                .replace(/[_-]+/g, ' ')
                .trim() || 'Fonte Personalizada';
            res.status(201).json({
                id: crypto.randomUUID(),
                family: cleanFamily,
                fileName: storedName,
                url: `/api/fonts/${storedName}`,
                format: meta.format,
                uploadedAt: new Date().toISOString(),
            });
        }
        catch (err) {
            res.status(500).json({ error: err.message });
        }
    });
    router.get('/fonts/:fileName', (req, res) => {
        const safeFileName = path.basename(String(req.params.fileName || ''));
        const baseDir = path.resolve(getDataDir(), 'fonts');
        const resolved = path.resolve(baseDir, safeFileName);
        if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
            res.status(404).json({ error: 'Fonte não encontrada.' });
            return;
        }
        const ext = path.extname(safeFileName).toLowerCase();
        const meta = ALLOWED_FONT_EXTS[ext];
        res.setHeader('Content-Type', meta?.mime || 'application/octet-stream');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        fs.createReadStream(resolved).pipe(res);
    });
    // Universal Portuguese (pt-BR) Synonyms Lookup (single words & multi-word expressions)
    router.post('/synonyms/lookup', async (req, res) => {
        try {
            const term = String(req.body?.term ?? '').trim();
            const sentenceContext = String(req.body?.sentenceContext ?? '').trim();
            if (!term) {
                res.status(400).json({ found: false, error: 'Informe uma palavra ou expressão para consultar.' });
                return;
            }
            // First check the instant local literary thesaurus (including morphological matching)
            const local = lookupSynonyms(term, sentenceContext);
            if (local) {
                res.json({ found: true, source: 'local', result: local });
                return;
            }
            // Verify single words against offline Hunspell pt-BR dictionary so gibberish never falls through
            const normalizedClean = term.trim().toLowerCase().replace(/\s+/g, ' ');
            if (!normalizedClean.includes(' ')) {
                const checker = getServerSpellChecker();
                if (checker && !checker.correct(term.trim()) && !checker.correct(normalizedClean)) {
                    res.json({
                        found: false,
                        source: 'none',
                        result: null,
                        message: `Nenhum sinônimo confiável encontrado para "${term}".`,
                    });
                    return;
                }
            }
            const remote = await lookupLexicalSynonymsPt(term, sentenceContext);
            res.json({
                found: remote.found,
                source: remote.found ? 'remote' : 'none',
                result: remote.result,
                message: remote.message,
            });
        }
        catch (err) {
            res.status(502).json({
                found: false,
                error: `Falha ao consultar sinônimos: ${err.message}`,
            });
        }
    });
    return router;
}

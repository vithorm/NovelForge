import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import { DEFAULT_LITERARY_STYLES, DEFAULT_SETTINGS, DEFAULT_WRITING_HABITS } from './defaults.js';
import type {
  BookmarkItem,
  Chapter,
  ChapterVersion,
  CharacterSheet,
  DocumentModel,
  LiteraryStyleConfig,
  NamedEntity,
  NamedEntityCategory,
  NovelForgeSettings,
  ProductivitySession,
  Project,
  ProjectDriveSync,
  RevisionComment,
  Scene,
  TimelineEvent,
  Volume,
  WorldEntry,
  WritingHabitRule,
  WritingNote,
} from '../src/types/novelforge.js';

export function getDataDir(): string {
  const configured = process.env.NOVELFORGE_DATA_DIR?.trim();
  return configured ? path.resolve(configured) : path.resolve(process.cwd(), 'data');
}

export function getDefaultStoriesDir(): string {
  const dir = path.join(getDataDir(), 'stories');
  ensureDir(dir);
  return dir;
}

export function slugifyStoryName(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'historia'
  );
}

export function resolveSafeProjectStorageDir(customPath: string | undefined, projectName: string, projectId: string): string {
  const trimmed = (customPath || '').trim();
  if (trimmed && !trimmed.includes('\0')) {
    const resolved = path.isAbsolute(trimmed) ? path.resolve(trimmed) : path.resolve(getDataDir(), trimmed);
    const rootParsed = path.parse(resolved);
    if (resolved !== rootParsed.root) {
      return resolved;
    }
  }
  const shortId = projectId.slice(0, 8);
  return path.join(getDefaultStoriesDir(), `${slugifyStoryName(projectName)}-${shortId}`);
}

export function syncProjectToStorageFolder(
  db: Database,
  projectId: string
): { syncedPath: string; filesWritten: number; syncedAt: string } | null {
  const bundle = getProjectBundle(db, projectId);
  if (!bundle) return null;
  const targetDir = resolveSafeProjectStorageDir(bundle.project.storagePath, bundle.project.name, bundle.project.id);
  const chaptersDir = path.join(targetDir, 'chapters');
  ensureDir(targetDir);
  ensureDir(chaptersDir);

  const syncedAt = new Date().toISOString();
  let filesWritten = 0;

  const storyManifest = {
    version: 2,
    syncedAt,
    project: bundle.project,
    volumes: bundle.volumes,
    chapters: bundle.chapters.map((c) => ({
      id: c.id,
      volumeId: c.volumeId,
      title: c.title,
      wordCount: c.wordCount,
      sortOrder: c.sortOrder,
      updatedAt: c.updatedAt,
    })),
    characters: bundle.characters,
    worldbuilding: bundle.worldbuilding,
    timeline: bundle.timeline,
    notes: bundle.notes,
    bookmarks: bundle.bookmarks,
    habits: bundle.habits,
    namedEntities: bundle.namedEntities,
    productivity: bundle.productivity,
  };

  fs.writeFileSync(path.join(targetDir, 'story.json'), JSON.stringify(storyManifest, null, 2), 'utf-8');
  filesWritten++;

  bundle.chapters.forEach((ch, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const slug = slugifyStoryName(ch.title);
    const base = `${num}-${slug}`;
    fs.writeFileSync(path.join(chaptersDir, `${base}.html`), ch.contentHtml || '', 'utf-8');
    fs.writeFileSync(path.join(chaptersDir, `${base}.txt`), ch.contentText || '', 'utf-8');
    filesWritten += 2;
  });

  return { syncedPath: targetDir, filesWritten, syncedAt };
}

const pendingFolderSyncTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function scheduleSyncProjectToStorageFolder(db: Database, projectId: string, delayMs = 4500): void {
  const prev = pendingFolderSyncTimers.get(projectId);
  if (prev) clearTimeout(prev);
  const timer = setTimeout(() => {
    pendingFolderSyncTimers.delete(projectId);
    void (async () => {
      try {
        const bundle = getProjectBundle(db, projectId);
        if (!bundle) return;
        const targetDir = resolveSafeProjectStorageDir(bundle.project.storagePath, bundle.project.name, bundle.project.id);
        const chaptersDir = path.join(targetDir, 'chapters');
        await fs.promises.mkdir(targetDir, { recursive: true });
        await fs.promises.mkdir(chaptersDir, { recursive: true });
        const syncedAt = new Date().toISOString();
        const storyManifest = {
          version: 2,
          syncedAt,
          project: bundle.project,
          volumes: bundle.volumes,
          chapters: bundle.chapters.map((c) => ({
            id: c.id,
            volumeId: c.volumeId,
            title: c.title,
            wordCount: c.wordCount,
            sortOrder: c.sortOrder,
            updatedAt: c.updatedAt,
          })),
          characters: bundle.characters,
          worldbuilding: bundle.worldbuilding,
          timeline: bundle.timeline,
          notes: bundle.notes,
          bookmarks: bundle.bookmarks,
          habits: bundle.habits,
          namedEntities: bundle.namedEntities,
          productivity: bundle.productivity,
        };
        await fs.promises.writeFile(
          path.join(targetDir, 'story.json'),
          JSON.stringify(storyManifest, null, 2),
          'utf-8'
        );
        for (let idx = 0; idx < bundle.chapters.length; idx++) {
          const ch = bundle.chapters[idx];
          const num = String(idx + 1).padStart(2, '0');
          const slug = slugifyStoryName(ch.title);
          const base = `${num}-${slug}`;
          await fs.promises.writeFile(path.join(chaptersDir, `${base}.html`), ch.contentHtml || '', 'utf-8');
          await fs.promises.writeFile(path.join(chaptersDir, `${base}.txt`), ch.contentText || '', 'utf-8');
        }
      } catch {
        // non-fatal background folder sync error
      }
    })();
  }, delayMs);
  if (typeof timer.unref === 'function') timer.unref();
  pendingFolderSyncTimers.set(projectId, timer);
}

function getDbPath(): string {
  return path.join(getDataDir(), 'novelforge.sqlite');
}

function resolveSqlWasmPath(): string {
  const candidates: string[] = [];
  try {
    const req = createRequire(import.meta.url);
    candidates.push(req.resolve('sql.js/dist/sql-wasm.wasm'));
  } catch {
    // ignore
  }
  try {
    const req = createRequire(import.meta.url);
    candidates.push(path.join(path.dirname(req.resolve('sql.js')), 'sql-wasm.wasm'));
  } catch {
    // ignore
  }
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  candidates.push(
    path.resolve(moduleDir, '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    path.resolve(moduleDir, '..', '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm')
  );
  const resPath = (process as unknown as { resourcesPath?: string }).resourcesPath;
  if (resPath) {
    candidates.push(
      path.join(resPath, 'app.asar.unpacked', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
      path.join(resPath, 'app.asar', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm')
    );
  }
  candidates.push(path.resolve(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'));

  for (const raw of candidates) {
    if (raw.includes('app.asar') && !raw.includes('app.asar.unpacked')) {
      const unpacked = raw.replace('app.asar', 'app.asar.unpacked');
      if (fs.existsSync(unpacked)) return unpacked;
    }
    if (fs.existsSync(raw)) return raw;
  }
  return candidates[0] || path.resolve(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
}

let dbInstance: Database | null = null;
let initPromise: Promise<Database> | null = null;

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

let asyncPersistInFlight = false;
let asyncPersistQueued = false;

export function persistDbToDisk(db: Database): void {
  const dataDir = getDataDir();
  const dbPath = getDbPath();
  ensureDir(dataDir);
  const binary = db.export();
  const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, Buffer.from(binary));
  try {
    fs.renameSync(tmpPath, dbPath);
  } catch {
    // Windows Defender / Indexer can briefly hold a handle during renameSync (EPERM/EBUSY)
    try {
      fs.copyFileSync(tmpPath, dbPath);
    } finally {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // ignore temp cleanup failure
      }
    }
  }
}

export async function persistDbToDiskAsync(db: Database): Promise<void> {
  if (asyncPersistInFlight) {
    asyncPersistQueued = true;
    return;
  }
  asyncPersistInFlight = true;
  try {
    do {
      asyncPersistQueued = false;
      const dataDir = getDataDir();
      const dbPath = getDbPath();
      await fs.promises.mkdir(dataDir, { recursive: true });
      const binary = db.export();
      const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.tmp`;
      await fs.promises.writeFile(tmpPath, Buffer.from(binary));
      try {
        await fs.promises.rename(tmpPath, dbPath);
      } catch {
        try {
          await fs.promises.copyFile(tmpPath, dbPath);
        } finally {
          await fs.promises.unlink(tmpPath).catch(() => {});
        }
      }
    } while (asyncPersistQueued);
  } finally {
    asyncPersistInFlight = false;
  }
}

export async function getDb(): Promise<Database> {
  if (dbInstance) return dbInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const dataDir = getDataDir();
    const dbPath = getDbPath();
    ensureDir(dataDir);
    const wasmPath = resolveSqlWasmPath();
    const wasmBinary = fs.existsSync(wasmPath) ? fs.readFileSync(wasmPath) : undefined;
    const SQL = await initSqlJs({
      ...(wasmBinary ? { wasmBinary } : {}),
      locateFile: () => wasmPath,
    } as unknown as Parameters<typeof initSqlJs>[0]);

    let db: Database;
    if (fs.existsSync(dbPath)) {
      const fileBuffer = fs.readFileSync(dbPath);
      db = new SQL.Database(fileBuffer);
    } else {
      db = new SQL.Database();
    }

    initSchema(db);
    persistDbToDisk(db);
    dbInstance = db;
    return db;
  })();

  return initPromise;
}

function initSchema(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      synopsis TEXT NOT NULL DEFAULT '',
      genre TEXT NOT NULL DEFAULT 'Light Novel',
      tags_json TEXT NOT NULL DEFAULT '[]',
      word_goal INTEGER NOT NULL DEFAULT 50000,
      status TEXT NOT NULL DEFAULT 'drafting',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS volumes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS chapters (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      volume_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content_html TEXT NOT NULL DEFAULT '<p></p>',
      content_text TEXT NOT NULL DEFAULT '',
      word_count INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scenes (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      content_html TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'draft'
    );

    CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      age TEXT NOT NULL DEFAULT '',
      appearance TEXT NOT NULL DEFAULT '',
      personality TEXT NOT NULL DEFAULT '',
      history TEXT NOT NULL DEFAULT '',
      abilities TEXT NOT NULL DEFAULT '',
      relations TEXT NOT NULL DEFAULT '',
      goals TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS worldbuilding (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS timeline_events (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      era_or_date TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      linked_chapter_id TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT 'chapter',
      target_id TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT 'sky',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      chapter_id TEXT NOT NULL,
      label TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      position_offset INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chapter_versions (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL,
      label TEXT NOT NULL,
      content_html TEXT NOT NULL,
      word_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revision_comments (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      comment TEXT NOT NULL,
      resolved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS writing_habits (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      term TEXT NOT NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'medium',
      suggestion TEXT NOT NULL DEFAULT '',
      is_regex INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS personal_dictionary (
      word TEXT PRIMARY KEY,
      language TEXT NOT NULL DEFAULT 'pt-BR',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ignored_rules (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      rule_key TEXT NOT NULL,
      context_excerpt TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS productivity_sessions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      date_iso TEXT NOT NULL,
      words_added INTEGER NOT NULL DEFAULT 0,
      words_deleted INTEGER NOT NULL DEFAULT 0,
      net_words INTEGER NOT NULL DEFAULT 0,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_kv (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recovery_snapshots (
      chapter_id TEXT PRIMARY KEY,
      content_html TEXT NOT NULL,
      content_text TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS named_entities (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      term TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Personagem',
      variations_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      approved INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
  `);

  const projCols = queryAll<{ name: string }>(db, 'PRAGMA table_info(projects)');
  if (!projCols.some((c) => c.name === 'structure_type')) {
    db.run("ALTER TABLE projects ADD COLUMN structure_type TEXT NOT NULL DEFAULT 'chapters'");
  }
  if (!projCols.some((c) => c.name === 'storage_path')) {
    db.run("ALTER TABLE projects ADD COLUMN storage_path TEXT NOT NULL DEFAULT ''");
  }
  if (!projCols.some((c) => c.name === 'drive_sync_json')) {
    db.run('ALTER TABLE projects ADD COLUMN drive_sync_json TEXT DEFAULT NULL');
  }

  const chCols = queryAll<{ name: string }>(db, 'PRAGMA table_info(chapters)');
  if (!chCols.some((c) => c.name === 'document_model_json')) {
    db.run('ALTER TABLE chapters ADD COLUMN document_model_json TEXT DEFAULT NULL');
  }

  const neCols = queryAll<{ name: string }>(db, 'PRAGMA table_info(named_entities)');
  if (!neCols.some((c) => c.name === 'official_spelling')) {
    db.run("ALTER TABLE named_entities ADD COLUMN official_spelling TEXT NOT NULL DEFAULT ''");
  }
  if (!neCols.some((c) => c.name === 'case_sensitive')) {
    db.run('ALTER TABLE named_entities ADD COLUMN case_sensitive INTEGER NOT NULL DEFAULT 0');
  }

  const existingSettings = queryAll<{ value_json: string }>(
    db,
    'SELECT value_json FROM app_kv WHERE key = ?',
    ['settings']
  );
  if (existingSettings.length === 0) {
    db.run('INSERT INTO app_kv (key, value_json) VALUES (?, ?)', ['settings', JSON.stringify(DEFAULT_SETTINGS)]);
  } else {
    try {
      const parsed = JSON.parse(existingSettings[0].value_json);
      let dirty = false;
      if (!parsed.uiThemeCustomized && (!parsed.uiTheme || parsed.uiTheme === 'midnight_blue' || parsed.uiTheme === 'liquid_glass')) {
        parsed.uiTheme = 'graphite';
        parsed.uiThemeCustomized = false;
        parsed.theme = 'dark';
        dirty = true;
      }
      if (parsed.modeShortcuts && 'page' in parsed.modeShortcuts) {
        delete parsed.modeShortcuts.page;
        if (parsed.modeShortcuts.focus === 'Alt+5') parsed.modeShortcuts.focus = 'Alt+4';
        dirty = true;
      }
      if (parsed.highlightColors) {
        if (isInvalidRepetitionHighlightColor(parsed.highlightColors.repHigh)) {
          parsed.highlightColors.repHigh = DEFAULT_SETTINGS.highlightColors.repHigh;
          dirty = true;
        }
        if (isInvalidRepetitionHighlightColor(parsed.highlightColors.repModerate)) {
          parsed.highlightColors.repModerate = DEFAULT_SETTINGS.highlightColors.repModerate;
          dirty = true;
        }
        if (isInvalidRepetitionHighlightColor(parsed.highlightColors.repExcessive)) {
          parsed.highlightColors.repExcessive = DEFAULT_SETTINGS.highlightColors.repExcessive;
          dirty = true;
        }
      }
      if (dirty) {
        db.run('INSERT OR REPLACE INTO app_kv (key, value_json) VALUES (?, ?)', ['settings', JSON.stringify(parsed)]);
      }
    } catch {
      // ignore malformed stored row
    }
  }

  const existingStyles = queryAll<{ value_json: string }>(
    db,
    'SELECT value_json FROM app_kv WHERE key = ?',
    ['styles']
  );
  if (existingStyles.length === 0) {
    db.run('INSERT INTO app_kv (key, value_json) VALUES (?, ?)', ['styles', JSON.stringify(DEFAULT_LITERARY_STYLES)]);
  }
}

export function queryAll<T = Record<string, unknown>>(db: Database, sql: string, params: SqlValue[] = []): T[] {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as unknown as T);
  }
  stmt.free();
  return rows;
}

export function runSql(db: Database, sql: string, params: SqlValue[] = []): void {
  db.run(sql, params);
  persistDbToDisk(db);
}

export function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|h1|h2|h3|h4|li|blockquote|div|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function isInvalidRepetitionHighlightColor(color: unknown): boolean {
  if (typeof color !== 'string' || !color.trim()) return false;
  const trimmed = color.trim().toLowerCase();
  if (
    trimmed === 'rgba(251, 146, 60, 0.36)' ||
    trimmed === 'rgba(71, 125, 170, 0.30)' ||
    trimmed === 'rgba(250, 204, 21, 0.28)' ||
    trimmed === 'rgba(120, 181, 200, 0.22)' ||
    trimmed === 'rgba(239, 68, 68, 0.34)' ||
    trimmed === 'rgba(239, 68, 68, 0.32)'
  ) {
    return true;
  }
  const rgbMatch = trimmed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const b = Number(rgbMatch[3]);
    return r > b + 25;
  }
  const hexMatch = trimmed.match(/^#([0-9a-f]{6})$/);
  if (hexMatch) {
    const hex = hexMatch[1];
    const r = parseInt(hex.slice(0, 2), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return r > b + 25;
  }
  return false;
}

export function getSettings(db: Database): NovelForgeSettings {
  const row = queryAll<{ value_json: string }>(db, 'SELECT value_json FROM app_kv WHERE key = ?', ['settings'])[0];
  if (!row) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(row.value_json);
    const hasUiTheme = typeof parsed.uiTheme === 'string' && parsed.uiTheme.length > 0;
    const isUncustomizedLegacy =
      !parsed.uiThemeCustomized &&
      (!hasUiTheme || parsed.uiTheme === 'midnight_blue' || parsed.uiTheme === 'liquid_glass');
    const uiTheme = isUncustomizedLegacy ? 'graphite' : hasUiTheme ? parsed.uiTheme : DEFAULT_SETTINGS.uiTheme;
    const isLightTheme = uiTheme === 'arctic_blue' || uiTheme === 'warm_parchment';
    const theme = isLightTheme ? 'light' : parsed.theme ?? DEFAULT_SETTINGS.theme;
    const rawModeShortcuts = { ...DEFAULT_SETTINGS.modeShortcuts, ...(parsed.modeShortcuts || {}) } as Record<string, string>;
    delete rawModeShortcuts.page;
    const mergedHighlights = { ...DEFAULT_SETTINGS.highlightColors, ...(parsed.highlightColors || {}) };
    if (isInvalidRepetitionHighlightColor(mergedHighlights.repHigh)) {
      mergedHighlights.repHigh = DEFAULT_SETTINGS.highlightColors.repHigh;
    }
    if (isInvalidRepetitionHighlightColor(mergedHighlights.repModerate)) {
      mergedHighlights.repModerate = DEFAULT_SETTINGS.highlightColors.repModerate;
    }
    if (isInvalidRepetitionHighlightColor(mergedHighlights.repExcessive)) {
      mergedHighlights.repExcessive = DEFAULT_SETTINGS.highlightColors.repExcessive;
    }
    const isLegacyRepetitionDefault =
      !parsed.repetitionScopeCustomized &&
      (!parsed.repetitionScope || parsed.repetitionScope === 'nearbyParagraphs') &&
      (!parsed.repetitionThresholds || parsed.repetitionThresholds.page === 3);
    const repetitionScope = isLegacyRepetitionDefault
      ? DEFAULT_SETTINGS.repetitionScope
      : parsed.repetitionScope;
    const isLegacyFunctionalDefault =
      !parsed.functionalRepetitionCustomized &&
      parsed.ignoreFunctionalWordsInRepetition === false;
    const ignoreFunctionalWordsInRepetition = isLegacyFunctionalDefault
      ? DEFAULT_SETTINGS.ignoreFunctionalWordsInRepetition
      : parsed.ignoreFunctionalWordsInRepetition ?? DEFAULT_SETTINGS.ignoreFunctionalWordsInRepetition;
    const mergedRepThresholds = {
      ...DEFAULT_SETTINGS.repetitionThresholds,
      ...(parsed.repetitionThresholds || {}),
      ...(isLegacyRepetitionDefault ? { page: DEFAULT_SETTINGS.repetitionThresholds.page } : {}),
    };
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      uiTheme,
      uiThemeCustomized: Boolean(parsed.uiThemeCustomized),
      theme,
      repetitionScope,
      repetitionScopeCustomized: Boolean(parsed.repetitionScopeCustomized),
      ignoreFunctionalWordsInRepetition,
      functionalRepetitionCustomized: Boolean(parsed.functionalRepetitionCustomized),
      pageAppearance: parsed.pageAppearance || DEFAULT_SETTINGS.pageAppearance,
      customPageBg: parsed.customPageBg || DEFAULT_SETTINGS.customPageBg,
      customPageText: parsed.customPageText || DEFAULT_SETTINGS.customPageText,
      marginMm: { ...DEFAULT_SETTINGS.marginMm, ...(parsed.marginMm || {}) },
      repetitionThresholds: mergedRepThresholds,
      analysisToggles: { ...DEFAULT_SETTINGS.analysisToggles, ...(parsed.analysisToggles || {}) },
      highlightColors: mergedHighlights,
      modeShortcuts: rawModeShortcuts as NovelForgeSettings['modeShortcuts'],
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(db: Database, next: NovelForgeSettings): void {
  runSql(db, 'INSERT OR REPLACE INTO app_kv (key, value_json) VALUES (?, ?)', ['settings', JSON.stringify(next)]);
}

export function getStyles(db: Database): LiteraryStyleConfig[] {
  const row = queryAll<{ value_json: string }>(db, 'SELECT value_json FROM app_kv WHERE key = ?', ['styles'])[0];
  if (!row) return DEFAULT_LITERARY_STYLES;
  try {
    const saved = JSON.parse(row.value_json) as LiteraryStyleConfig[];
    if (!Array.isArray(saved) || saved.length === 0) return DEFAULT_LITERARY_STYLES;
    const savedMap = new Map(saved.map((s) => [s.id, s]));
    const merged = DEFAULT_LITERARY_STYLES.map((def) => savedMap.get(def.id) ?? def);
    for (const s of saved) {
      if (!merged.some((m) => m.id === s.id)) merged.push(s);
    }
    return merged;
  } catch {
    return DEFAULT_LITERARY_STYLES;
  }
}

export function createProjectWithTemplate(
  db: Database,
  input: {
    name: string;
    genre?: string;
    synopsis?: string;
    wordGoal?: number;
    template?: 'light_novel' | 'novel' | 'short_story' | 'blank';
    structureType?: Project['structureType'];
    storagePath?: string;
  }
): { project: Project; volume: Volume; chapters: Chapter[] } {
  const now = new Date().toISOString();
  const projectId = crypto.randomUUID();
  const template = input.template || 'novel';
  const genre = input.genre || (template === 'light_novel' ? 'Light Novel' : template === 'short_story' ? 'Conto' : 'Romance');
  const wordGoal = input.wordGoal || (template === 'short_story' ? 7500 : template === 'light_novel' ? 55000 : 80000);
  const structureType: NonNullable<Project['structureType']> =
    input.structureType === 'single_volume' || input.structureType === 'full_book' ? input.structureType : 'chapters';
  const storagePath = (input.storagePath || '').trim();

  db.run(
    `INSERT INTO projects (id, name, synopsis, genre, tags_json, word_goal, status, structure_type, storage_path, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [projectId, input.name.trim(), input.synopsis ?? '', genre, '[]', wordGoal, 'drafting', structureType, storagePath, now, now]
  );

  for (const h of DEFAULT_WRITING_HABITS) {
    db.run(
      `INSERT INTO writing_habits (id, project_id, term, category, severity, suggestion, is_regex, enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), projectId, h.term, h.category, h.severity, h.suggestion, 0, 1]
    );
  }

  const volumeId = crypto.randomUUID();
  const volumeTitle = template === 'light_novel' ? 'Volume 1 — Arco Inicial' : 'Volume 1';
  db.run('INSERT INTO volumes (id, project_id, title, sort_order) VALUES (?, ?, ?, ?)', [
    volumeId,
    projectId,
    volumeTitle,
    0,
  ]);

  const chapterDefs =
    template === 'light_novel'
      ? [
          {
            title: 'Prólogo — Sob a Lua Carmesim',
            html: '<h1>Prólogo — Sob a Lua Carmesim</h1><p>A brisa noturna cortava os telhados de ardósia enquanto Ren ajustava a alça de sua bolsa. Não havia espaço para hesitação naquela noite.</p><p>— Você tem certeza de que quer atravessar o portão sul? — perguntou Lyra, mantendo a voz baixa.</p><p>— Se esperarmos até o amanhecer, os sentinelas já terão fechado a ponte — respondeu Ren.</p>',
          },
          {
            title: 'Capítulo 1 — A Academia de Cinzas',
            html: '<h1>Capítulo 1 — A Academia de Cinzas</h1><p>O pátio principal parecia maior sob a neblina da manhã. Estudantes de capas cinzentas cruzavam as arcadas apressados antes do primeiro sino.</p>',
          },
        ]
      : template === 'novel'
      ? [
          {
            title: 'Capítulo 1',
            html: '<h1>Capítulo 1</h1><p>Comece aqui o primeiro capítulo do seu romance.</p>',
          },
        ]
      : template === 'short_story'
      ? [
          {
            title: input.name.trim(),
            html: `<h1>${input.name.trim()}</h1><p>Era uma tarde silenciosa quando a carta chegou sem remetente.</p>`,
          },
        ]
      : [
          {
            title: 'Capítulo 1',
            html: '<p></p>',
          },
        ];

  const createdChapters: Chapter[] = chapterDefs.map((def, idx) => {
    const chId = crypto.randomUUID();
    const text = stripHtml(def.html);
    const wc = countWords(text);
    db.run(
      `INSERT INTO chapters (id, project_id, volume_id, title, content_html, content_text, word_count, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [chId, projectId, volumeId, def.title, def.html, text, wc, idx, now, now]
    );
    return {
      id: chId,
      projectId,
      volumeId,
      title: def.title,
      contentHtml: def.html,
      contentText: text,
      wordCount: wc,
      sortOrder: idx,
      createdAt: now,
      updatedAt: now,
    };
  });

  persistDbToDisk(db);
  try {
    syncProjectToStorageFolder(db, projectId);
  } catch {
    // Non-fatal if custom path is temporarily unavailable
  }

  return {
    project: {
      id: projectId,
      name: input.name.trim(),
      synopsis: input.synopsis ?? '',
      genre,
      tags: [],
      wordGoal,
      status: 'drafting',
      structureType,
      storagePath,
      createdAt: now,
      updatedAt: now,
    },
    volume: { id: volumeId, projectId, title: volumeTitle, sortOrder: 0 },
    chapters: createdChapters,
  };
}

export function getProjectBundle(db: Database, projectId: string): {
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
} | null {
  const pRow = queryAll<{
    id: string;
    name: string;
    synopsis: string;
    genre: string;
    tags_json: string;
    word_goal: number;
    status: string;
    structure_type?: string;
    storage_path?: string;
    drive_sync_json?: string | null;
    created_at: string;
    updated_at: string;
  }>(db, 'SELECT * FROM projects WHERE id = ?', [projectId])[0];
  if (!pRow) return null;

  let driveSync: ProjectDriveSync | null = null;
  if (pRow.drive_sync_json) {
    try {
      driveSync = JSON.parse(pRow.drive_sync_json) as ProjectDriveSync;
    } catch {
      driveSync = null;
    }
  }

  const project: Project = {
    id: pRow.id,
    name: pRow.name,
    synopsis: pRow.synopsis,
    genre: pRow.genre,
    tags: JSON.parse(pRow.tags_json || '[]'),
    wordGoal: pRow.word_goal,
    status: pRow.status as Project['status'],
    structureType: (pRow.structure_type as Project['structureType']) || 'chapters',
    storagePath: pRow.storage_path || '',
    driveSync,
    createdAt: pRow.created_at,
    updatedAt: pRow.updated_at,
  };

  const volumes = queryAll<{ id: string; project_id: string; title: string; sort_order: number }>(
    db,
    'SELECT * FROM volumes WHERE project_id = ? ORDER BY sort_order ASC',
    [projectId]
  ).map((v) => ({
    id: v.id,
    projectId: v.project_id,
    title: v.title,
    sortOrder: v.sort_order,
  }));

  const chapters = queryAll<{
    id: string;
    project_id: string;
    volume_id: string;
    title: string;
    content_html: string;
    content_text: string;
    word_count: number;
    sort_order: number;
    document_model_json?: string | null;
    created_at: string;
    updated_at: string;
  }>(db, 'SELECT * FROM chapters WHERE project_id = ? ORDER BY sort_order ASC', [projectId]).map((c) => {
    let documentModel: DocumentModel | null = null;
    if (c.document_model_json) {
      try {
        documentModel = JSON.parse(c.document_model_json) as DocumentModel;
      } catch {
        documentModel = null;
      }
    }
    return {
      id: c.id,
      projectId: c.project_id,
      volumeId: c.volume_id,
      title: c.title,
      contentHtml: c.content_html,
      contentText: c.content_text,
      wordCount: c.word_count,
      sortOrder: c.sort_order,
      documentModel,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    };
  });

  const chapterIds = chapters.map((c) => c.id);
  const scenes: Scene[] =
    chapterIds.length === 0
      ? []
      : queryAll<{
          id: string;
          chapter_id: string;
          title: string;
          summary: string;
          content_html: string;
          sort_order: number;
          status: string;
        }>(
          db,
          `SELECT * FROM scenes WHERE chapter_id IN (${chapterIds.map(() => '?').join(',')}) ORDER BY sort_order ASC`,
          chapterIds
        ).map((s) => ({
          id: s.id,
          chapterId: s.chapter_id,
          title: s.title,
          summary: s.summary,
          contentHtml: s.content_html,
          sortOrder: s.sort_order,
          status: s.status as Scene['status'],
        }));

  const characters = queryAll<CharacterSheet>(db, 'SELECT * FROM characters WHERE project_id = ?', [projectId]);
  const worldbuilding = queryAll<WorldEntry>(db, 'SELECT * FROM worldbuilding WHERE project_id = ?', [projectId]);

  const timeline = queryAll<{
    id: string;
    project_id: string;
    era_or_date: string;
    title: string;
    description: string;
    linked_chapter_id: string;
    sort_order: number;
  }>(db, 'SELECT * FROM timeline_events WHERE project_id = ? ORDER BY sort_order ASC', [projectId]).map((t) => ({
    id: t.id,
    projectId: t.project_id,
    eraOrDate: t.era_or_date,
    title: t.title,
    description: t.description,
    linkedChapterId: t.linked_chapter_id,
    sortOrder: t.sort_order,
  }));

  const notes = queryAll<{
    id: string;
    project_id: string;
    target_type: string;
    target_id: string;
    title: string;
    content: string;
    color: string;
    created_at: string;
  }>(db, 'SELECT * FROM notes WHERE project_id = ? ORDER BY created_at DESC', [projectId]).map((n) => ({
    id: n.id,
    projectId: n.project_id,
    targetType: n.target_type as WritingNote['targetType'],
    targetId: n.target_id,
    title: n.title,
    content: n.content,
    color: n.color,
    createdAt: n.created_at,
  }));

  const bookmarks = queryAll<{
    id: string;
    project_id: string;
    chapter_id: string;
    label: string;
    excerpt: string;
    position_offset: number;
    created_at: string;
  }>(db, 'SELECT * FROM bookmarks WHERE project_id = ? ORDER BY created_at DESC', [projectId]).map((b) => ({
    id: b.id,
    projectId: b.project_id,
    chapterId: b.chapter_id,
    label: b.label,
    excerpt: b.excerpt,
    positionOffset: b.position_offset,
    createdAt: b.created_at,
  }));

  const habits = queryAll<{
    id: string;
    project_id: string;
    term: string;
    category: string;
    severity: string;
    suggestion: string;
    is_regex: number;
    enabled: number;
  }>(db, 'SELECT * FROM writing_habits WHERE project_id = ?', [projectId]).map((h) => ({
    id: h.id,
    projectId: h.project_id,
    term: h.term,
    category: h.category as WritingHabitRule['category'],
    severity: h.severity as WritingHabitRule['severity'],
    suggestion: h.suggestion,
    isRegex: Boolean(h.is_regex),
    enabled: Boolean(h.enabled),
  }));

  const productivity = queryAll<{
    id: string;
    project_id: string;
    date_iso: string;
    words_added: number;
    words_deleted: number;
    net_words: number;
    duration_seconds: number;
    created_at: string;
  }>(db, 'SELECT * FROM productivity_sessions WHERE project_id = ? ORDER BY created_at DESC', [projectId]).map((p) => ({
    id: p.id,
    projectId: p.project_id,
    dateIso: p.date_iso,
    wordsAdded: p.words_added,
    wordsDeleted: p.words_deleted,
    netWords: p.net_words,
    durationSeconds: p.duration_seconds,
    createdAt: p.created_at,
  }));

  const ignoredRules = queryAll<{ id: string; rule_key: string; context_excerpt: string }>(
    db,
    'SELECT id, rule_key, context_excerpt FROM ignored_rules WHERE project_id = ?',
    [projectId]
  );

  const personalDictionary = queryAll<{ word: string; language: string }>(
    db,
    'SELECT word, language FROM personal_dictionary ORDER BY word ASC'
  );

  const versions: ChapterVersion[] =
    chapterIds.length === 0
      ? []
      : queryAll<{
          id: string;
          chapter_id: string;
          label: string;
          content_html: string;
          word_count: number;
          created_at: string;
        }>(
          db,
          `SELECT * FROM chapter_versions WHERE chapter_id IN (${chapterIds.map(() => '?').join(',')}) ORDER BY created_at DESC`,
          chapterIds
        ).map((v) => ({
          id: v.id,
          chapterId: v.chapter_id,
          label: v.label,
          contentHtml: v.content_html,
          wordCount: v.word_count,
          createdAt: v.created_at,
        }));

  const revisionComments: RevisionComment[] =
    chapterIds.length === 0
      ? []
      : queryAll<{
          id: string;
          chapter_id: string;
          excerpt: string;
          comment: string;
          resolved: number;
          created_at: string;
        }>(
          db,
          `SELECT * FROM revision_comments WHERE chapter_id IN (${chapterIds.map(() => '?').join(',')}) ORDER BY created_at DESC`,
          chapterIds
        ).map((rc) => ({
          id: rc.id,
          chapterId: rc.chapter_id,
          excerpt: rc.excerpt,
          comment: rc.comment,
          resolved: Boolean(rc.resolved),
          createdAt: rc.created_at,
        }));

  const namedEntities: NamedEntity[] = queryAll<{
    id: string;
    project_id: string;
    term: string;
    official_spelling?: string;
    category: string;
    variations_json: string;
    notes: string;
    approved: number;
    case_sensitive?: number;
    created_at: string;
  }>(db, 'SELECT * FROM named_entities WHERE project_id = ? ORDER BY term ASC', [projectId]).map((ne) => {
    let variations: string[] = [];
    try {
      variations = JSON.parse(ne.variations_json || '[]');
    } catch {
      variations = [];
    }
    const normalizedCategory = ne.category === 'Local' ? 'Localidade' : ne.category;
    return {
      id: ne.id,
      projectId: ne.project_id,
      term: ne.term,
      officialSpelling: ne.official_spelling || ne.term,
      category: normalizedCategory as NamedEntityCategory,
      variations: Array.isArray(variations) ? variations : [],
      notes: ne.notes,
      approved: Boolean(ne.approved),
      caseSensitive: Boolean(ne.case_sensitive),
      createdAt: ne.created_at,
    };
  });

  return {
    project,
    volumes,
    chapters,
    scenes,
    characters,
    worldbuilding,
    timeline,
    notes,
    bookmarks,
    habits,
    productivity,
    ignoredRules,
    personalDictionary,
    namedEntities,
    versions,
    revisionComments,
  };
}

export function importProjectBundle(
  db: Database,
  rawBundle: Record<string, any>,
  options?: { overrideName?: string; driveSync?: ProjectDriveSync | null }
): { project: Project; firstChapterId?: string } {
  const now = new Date().toISOString();
  const srcProject = (rawBundle.project || {}) as Partial<Project>;
  const projectId = crypto.randomUUID();
  const projectName = String(options?.overrideName || srcProject.name || 'Projeto Restaurado').trim() || 'Projeto Restaurado';
  const synopsis = String(srcProject.synopsis || '');
  const genre = String(srcProject.genre || 'Romance');
  const tagsJson = JSON.stringify(Array.isArray(srcProject.tags) ? srcProject.tags : []);
  const wordGoal = Number(srcProject.wordGoal) > 0 ? Number(srcProject.wordGoal) : 80000;
  const status = srcProject.status === 'revising' || srcProject.status === 'completed' ? srcProject.status : 'drafting';
  const structureType: NonNullable<Project['structureType']> =
    srcProject.structureType === 'single_volume' || srcProject.structureType === 'full_book'
      ? srcProject.structureType
      : 'chapters';
  const driveSync = options?.driveSync !== undefined ? options.driveSync : (srcProject.driveSync ?? null);
  const driveSyncJson = driveSync ? JSON.stringify(driveSync) : null;

  db.run(
    `INSERT INTO projects (id, name, synopsis, genre, tags_json, word_goal, status, structure_type, storage_path, drive_sync_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [projectId, projectName, synopsis, genre, tagsJson, wordGoal, status, structureType, '', driveSyncJson, now, now]
  );

  const volumeIdMap = new Map<string, string>();
  const srcVolumes = Array.isArray(rawBundle.volumes) ? rawBundle.volumes : [];
  if (srcVolumes.length === 0) {
    const defaultVolId = crypto.randomUUID();
    db.run('INSERT INTO volumes (id, project_id, title, sort_order) VALUES (?, ?, ?, ?)', [
      defaultVolId,
      projectId,
      'Volume 1',
      0,
    ]);
    volumeIdMap.set('__default__', defaultVolId);
  } else {
    srcVolumes.forEach((v: any, idx: number) => {
      const newVolId = crypto.randomUUID();
      if (v?.id) volumeIdMap.set(String(v.id), newVolId);
      if (idx === 0) volumeIdMap.set('__default__', newVolId);
      db.run('INSERT INTO volumes (id, project_id, title, sort_order) VALUES (?, ?, ?, ?)', [
        newVolId,
        projectId,
        String(v?.title || `Volume ${idx + 1}`),
        Number.isFinite(Number(v?.sortOrder)) ? Number(v.sortOrder) : idx,
      ]);
    });
  }

  const chapterIdMap = new Map<string, string>();
  const srcChapters = Array.isArray(rawBundle.chapters) ? rawBundle.chapters : [];
  let firstChapterId: string | undefined;

  if (srcChapters.length === 0) {
    const chId = crypto.randomUUID();
    firstChapterId = chId;
    db.run(
      `INSERT INTO chapters (id, project_id, volume_id, title, content_html, content_text, word_count, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [chId, projectId, volumeIdMap.get('__default__')!, 'Capítulo 1', '<p></p>', '', 0, 0, now, now]
    );
  } else {
    srcChapters.forEach((ch: any, idx: number) => {
      const newChId = crypto.randomUUID();
      if (!firstChapterId) firstChapterId = newChId;
      if (ch?.id) chapterIdMap.set(String(ch.id), newChId);
      const targetVolId =
        (ch?.volumeId && volumeIdMap.get(String(ch.volumeId))) || volumeIdMap.get('__default__')!;
      const contentHtml = String(ch?.contentHtml || '<p></p>');
      const contentText = typeof ch?.contentText === 'string' ? ch.contentText : stripHtml(contentHtml);
      const wordCount = Number.isFinite(Number(ch?.wordCount)) ? Number(ch.wordCount) : countWords(contentText);
      const docModelJson = ch?.documentModel ? JSON.stringify(ch.documentModel) : null;
      db.run(
        `INSERT INTO chapters (id, project_id, volume_id, title, content_html, content_text, word_count, sort_order, document_model_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newChId,
          projectId,
          targetVolId,
          String(ch?.title || `Capítulo ${idx + 1}`),
          contentHtml,
          contentText,
          wordCount,
          Number.isFinite(Number(ch?.sortOrder)) ? Number(ch.sortOrder) : idx,
          docModelJson,
          now,
          now,
        ]
      );
    });
  }

  const srcHabits = Array.isArray(rawBundle.habits) && rawBundle.habits.length > 0 ? rawBundle.habits : DEFAULT_WRITING_HABITS;
  for (const h of srcHabits) {
    db.run(
      `INSERT INTO writing_habits (id, project_id, term, category, severity, suggestion, is_regex, enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        projectId,
        String(h.term || ''),
        String(h.category || 'Termo Proibido'),
        String(h.severity || 'medium'),
        String(h.suggestion || ''),
        h.isRegex ? 1 : 0,
        h.enabled === false ? 0 : 1,
      ]
    );
  }

  for (const s of Array.isArray(rawBundle.scenes) ? rawBundle.scenes : []) {
    const newChId = s?.chapterId ? chapterIdMap.get(String(s.chapterId)) : firstChapterId;
    if (!newChId) continue;
    db.run(
      `INSERT INTO scenes (id, chapter_id, title, summary, content_html, sort_order, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        newChId,
        String(s.title || 'Cena'),
        String(s.summary || ''),
        String(s.contentHtml || ''),
        Number(s.sortOrder) || 0,
        String(s.status || 'draft'),
      ]
    );
  }

  for (const ch of Array.isArray(rawBundle.characters) ? rawBundle.characters : []) {
    db.run(
      `INSERT INTO characters (id, project_id, name, age, appearance, personality, history, abilities, relations, goals, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        projectId,
        String(ch.name || 'Personagem'),
        String(ch.age || ''),
        String(ch.appearance || ''),
        String(ch.personality || ''),
        String(ch.history || ''),
        String(ch.abilities || ''),
        String(ch.relations || ''),
        String(ch.goals || ''),
        String(ch.notes || ''),
      ]
    );
  }

  for (const wb of Array.isArray(rawBundle.worldbuilding) ? rawBundle.worldbuilding : []) {
    db.run(
      `INSERT INTO worldbuilding (id, project_id, category, title, summary, details)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        projectId,
        String(wb.category || 'Geral'),
        String(wb.title || 'Entrada'),
        String(wb.summary || ''),
        String(wb.details || ''),
      ]
    );
  }

  for (const ev of Array.isArray(rawBundle.timeline) ? rawBundle.timeline : []) {
    const linked = ev?.linkedChapterId ? chapterIdMap.get(String(ev.linkedChapterId)) || '' : '';
    db.run(
      `INSERT INTO timeline_events (id, project_id, era_or_date, title, description, linked_chapter_id, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        projectId,
        String(ev.eraOrDate || ''),
        String(ev.title || 'Evento'),
        String(ev.description || ''),
        linked,
        Number(ev.sortOrder) || 0,
      ]
    );
  }

  for (const note of Array.isArray(rawBundle.notes) ? rawBundle.notes : []) {
    const mappedTarget = note?.targetId ? chapterIdMap.get(String(note.targetId)) || String(note.targetId) : '';
    db.run(
      `INSERT INTO notes (id, project_id, target_type, target_id, title, content, color, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        projectId,
        String(note.targetType || 'chapter'),
        mappedTarget,
        String(note.title || 'Nota'),
        String(note.content || ''),
        String(note.color || 'sky'),
        now,
      ]
    );
  }

  for (const bm of Array.isArray(rawBundle.bookmarks) ? rawBundle.bookmarks : []) {
    const mappedCh = (bm?.chapterId && chapterIdMap.get(String(bm.chapterId))) || firstChapterId || '';
    db.run(
      `INSERT INTO bookmarks (id, project_id, chapter_id, label, excerpt, position_offset, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        projectId,
        mappedCh,
        String(bm.label || 'Marcador'),
        String(bm.excerpt || ''),
        Number(bm.positionOffset) || 0,
        now,
      ]
    );
  }

  for (const ne of Array.isArray(rawBundle.namedEntities) ? rawBundle.namedEntities : []) {
    db.run(
      `INSERT INTO named_entities (id, project_id, term, official_spelling, category, variations_json, notes, approved, case_sensitive, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        projectId,
        String(ne.term || ''),
        String(ne.officialSpelling || ne.term || ''),
        String(ne.category || 'Personagem'),
        JSON.stringify(Array.isArray(ne.variations) ? ne.variations : []),
        String(ne.notes || ''),
        ne.approved === false ? 0 : 1,
        ne.caseSensitive ? 1 : 0,
        now,
      ]
    );
  }

  for (const ver of Array.isArray(rawBundle.versions) ? rawBundle.versions : []) {
    const mappedCh = ver?.chapterId ? chapterIdMap.get(String(ver.chapterId)) : undefined;
    if (!mappedCh) continue;
    db.run(
      `INSERT INTO chapter_versions (id, chapter_id, label, content_html, word_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        mappedCh,
        String(ver.label || 'Versão'),
        String(ver.contentHtml || '<p></p>'),
        Number(ver.wordCount) || 0,
        String(ver.createdAt || now),
      ]
    );
  }

  for (const rc of Array.isArray(rawBundle.revisionComments) ? rawBundle.revisionComments : []) {
    const mappedCh = rc?.chapterId ? chapterIdMap.get(String(rc.chapterId)) : undefined;
    if (!mappedCh) continue;
    db.run(
      `INSERT INTO revision_comments (id, chapter_id, excerpt, comment, resolved, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        mappedCh,
        String(rc.excerpt || ''),
        String(rc.comment || ''),
        rc.resolved ? 1 : 0,
        String(rc.createdAt || now),
      ]
    );
  }

  persistDbToDisk(db);
  try {
    syncProjectToStorageFolder(db, projectId);
  } catch {
    // Non-fatal
  }

  const imported = getProjectBundle(db, projectId)!;
  return { project: imported.project, firstChapterId };
}

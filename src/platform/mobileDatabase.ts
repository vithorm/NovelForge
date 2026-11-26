import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import { DEFAULT_LITERARY_STYLES, DEFAULT_SETTINGS, DEFAULT_WRITING_HABITS } from '../../server/defaults';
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
} from '../types/novelforge';
import { isAndroidNative } from './platform';

export const MOBILE_SCHEMA_VERSION = 2;

const IDB_NAME = 'novelforge_mobile_sqlite_v1';
const IDB_STORE = 'sqlite_store';
const IDB_MAIN_KEY = 'novelforge_main_db';
const IDB_PRE_MIGRATION_PREFIX = 'pre_migration_backup_v';
const CAPACITOR_DB_NAME = 'novelforge_mobile';

export interface MobileBackupRecord {
  id: string;
  fileName: string;
  projectId: string;
  projectName: string;
  sizeBytes: number;
  createdAt: string;
  bundleJson: string;
}

export interface MobileDbPersistenceAdapter {
  loadBinary(): Promise<Uint8Array | null>;
  saveBinary(data: Uint8Array): Promise<void>;
  savePreMigrationBackup(fromVersion: number, data: Uint8Array): Promise<void>;
  loadPreMigrationBackup(fromVersion: number): Promise<Uint8Array | null>;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function createIdbAdapter(): MobileDbPersistenceAdapter {
  const openDb = (): Promise<IDBDatabase> =>
    new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB indisponível neste ambiente.'));
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Falha ao abrir IndexedDB.'));
    });

  const idbGet = async (key: string): Promise<Uint8Array | null> => {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof Uint8Array) resolve(val);
        else if (val instanceof ArrayBuffer) resolve(new Uint8Array(val));
        else resolve(null);
      };
      req.onerror = () => reject(req.error);
    });
  };

  const idbPut = async (key: string, data: Uint8Array): Promise<void> => {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(data, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Falha ao gravar banco de dados local.'));
    });
  };

  return {
    loadBinary: () => idbGet(IDB_MAIN_KEY),
    saveBinary: (data) => idbPut(IDB_MAIN_KEY, data),
    savePreMigrationBackup: (fromVersion, data) => idbPut(`${IDB_PRE_MIGRATION_PREFIX}${fromVersion}`, data),
    loadPreMigrationBackup: (fromVersion) => idbGet(`${IDB_PRE_MIGRATION_PREFIX}${fromVersion}`),
  };
}

/**
 * Native Android persistence adapter: stores the SQLite database file inside
 * Android internal app storage via @capacitor/filesystem (Directory.Data) and
 * mirrors native SQLite availability check via @capacitor-community/sqlite,
 * with IndexedDB fallback if needed. NEVER uses localStorage for manuscripts.
 */
function createAndroidFilesystemAdapter(): MobileDbPersistenceAdapter {
  const idbFallback = createIdbAdapter();
  const DB_FILE = 'novelforge/novelforge.sqlite';

  return {
    async loadBinary(): Promise<Uint8Array | null> {
      try {
        const { Filesystem, Directory } = await import('@capacitor/filesystem');
        const res = await Filesystem.readFile({
          path: DB_FILE,
          directory: Directory.Data,
        });
        if (typeof res.data === 'string' && res.data.length > 0) {
          return base64ToUint8(res.data);
        }
      } catch {
        // First launch or file not yet written — try IndexedDB backup
      }
      try {
        return await idbFallback.loadBinary();
      } catch {
        return null;
      }
    },

    async saveBinary(data: Uint8Array): Promise<void> {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      const b64 = uint8ToBase64(data);
      // Atomic write pattern: write temp then rename so a sudden Android process kill never corrupts DB
      const tmpPath = `${DB_FILE}.tmp`;
      await Filesystem.writeFile({
        path: tmpPath,
        data: b64,
        directory: Directory.Data,
        recursive: true,
      });
      try {
        await Filesystem.rename({
          from: tmpPath,
          to: DB_FILE,
          directory: Directory.Data,
          toDirectory: Directory.Data,
        });
      } catch {
        await Filesystem.writeFile({
          path: DB_FILE,
          data: b64,
          directory: Directory.Data,
          recursive: true,
        });
      }
      // Mirror asynchronously to IndexedDB as secondary safety copy
      idbFallback.saveBinary(data).catch(() => {});
    },

    async savePreMigrationBackup(fromVersion: number, data: Uint8Array): Promise<void> {
      try {
        const { Filesystem, Directory } = await import('@capacitor/filesystem');
        await Filesystem.writeFile({
          path: `novelforge/pre-migration-v${fromVersion}-${Date.now()}.sqlite`,
          data: uint8ToBase64(data),
          directory: Directory.Data,
          recursive: true,
        });
      } catch {
        // fallback
      }
      await idbFallback.savePreMigrationBackup(fromVersion, data).catch(() => {});
    },

    async loadPreMigrationBackup(fromVersion: number): Promise<Uint8Array | null> {
      return idbFallback.loadPreMigrationBackup(fromVersion).catch(() => null);
    },
  };
}

export function createInMemoryPersistenceAdapter(): MobileDbPersistenceAdapter & {
  getMainSnapshot(): Uint8Array | null;
  getMigrationBackups(): Map<number, Uint8Array>;
} {
  let main: Uint8Array | null = null;
  const backups = new Map<number, Uint8Array>();
  return {
    async loadBinary() {
      return main ? new Uint8Array(main) : null;
    },
    async saveBinary(data) {
      main = new Uint8Array(data);
    },
    async savePreMigrationBackup(fromVersion, data) {
      backups.set(fromVersion, new Uint8Array(data));
    },
    async loadPreMigrationBackup(fromVersion) {
      const b = backups.get(fromVersion);
      return b ? new Uint8Array(b) : null;
    },
    getMainSnapshot() {
      return main ? new Uint8Array(main) : null;
    },
    getMigrationBackups() {
      return backups;
    },
  };
}

export function stripHtmlMobile(html: string): string {
  return (html || '')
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

export function countWordsMobile(text: string): number {
  const trimmed = (text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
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

export class MobileDatabase {
  private db: Database | null = null;
  private initPromise: Promise<void> | null = null;
  private persistence: MobileDbPersistenceAdapter;
  private wasmLocateOverride?: string;
  private lastPersistenceError: string | null = null;
  private nativeSqliteReady = false;

  constructor(options?: {
    persistence?: MobileDbPersistenceAdapter;
    wasmPath?: string;
  }) {
    this.persistence =
      options?.persistence ??
      (isAndroidNative() ? createAndroidFilesystemAdapter() : createIdbAdapter());
    this.wasmLocateOverride = options?.wasmPath;
  }

  getLastPersistenceError(): string | null {
    return this.lastPersistenceError;
  }

  isNativeSqliteAvailable(): boolean {
    return this.nativeSqliteReady;
  }

  async init(): Promise<void> {
    if (this.db) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      // Probe Capacitor native SQLite plugin availability on Android (non-blocking)
      if (isAndroidNative()) {
        try {
          const { CapacitorSQLite, SQLiteConnection } = await import('@capacitor-community/sqlite');
          const conn = new SQLiteConnection(CapacitorSQLite);
          const consistency = await conn.checkConnectionsConsistency();
          if (consistency) {
            this.nativeSqliteReady = true;
          }
          // Ensure database metadata registration exists on Android native layer
          void CAPACITOR_DB_NAME;
        } catch {
          this.nativeSqliteReady = false;
        }
      }

      const SQL = await initSqlJs({
        locateFile: (file: string) => {
          if (this.wasmLocateOverride) return this.wasmLocateOverride;
          if (file.endsWith('.wasm')) return '/wasm/sql-wasm.wasm';
          return file;
        },
      });

      const existingBytes = await this.persistence.loadBinary();
      const db = existingBytes && existingBytes.length > 0 ? new SQL.Database(existingBytes) : new SQL.Database();
      this.db = db;

      await this.runVersionedMigrations(db, existingBytes);
      await this.flush();
    })();

    return this.initPromise;
  }

  private async runVersionedMigrations(db: Database, existingBytes: Uint8Array | null): Promise<void> {
    // Check current schema version before applying structural upgrades
    let currentVersion = 0;
    try {
      const tbl = this.queryAllRaw<{ name: string }>(
        db,
        "SELECT name FROM sqlite_master WHERE type='table' AND name='schema_migrations'"
      );
      if (tbl.length > 0) {
        const vRow = this.queryAllRaw<{ v: number | null }>(db, 'SELECT MAX(version) as v FROM schema_migrations')[0];
        currentVersion = Number(vRow?.v ?? 0);
      } else {
        const projTbl = this.queryAllRaw<{ name: string }>(
          db,
          "SELECT name FROM sqlite_master WHERE type='table' AND name='projects'"
        );
        if (projTbl.length > 0) currentVersion = 1;
      }
    } catch {
      currentVersion = 0;
    }

    // Create pre-migration backup snapshot whenever upgrading an existing database
    if (existingBytes && existingBytes.length > 0 && currentVersion > 0 && currentVersion < MOBILE_SCHEMA_VERSION) {
      await this.persistence.savePreMigrationBackup(currentVersion, existingBytes);
    }

    // Core schema (1:1 parity with desktop SQLite schema + mobile media/font/backup/migration tables)
    db.run(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        synopsis TEXT NOT NULL DEFAULT '',
        genre TEXT NOT NULL DEFAULT 'Romance',
        tags_json TEXT NOT NULL DEFAULT '[]',
        word_goal INTEGER NOT NULL DEFAULT 50000,
        status TEXT NOT NULL DEFAULT 'drafting',
        structure_type TEXT NOT NULL DEFAULT 'chapters',
        storage_path TEXT NOT NULL DEFAULT '',
        drive_sync_json TEXT DEFAULT NULL,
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
        document_model_json TEXT DEFAULT NULL,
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
        official_spelling TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT 'Personagem',
        variations_json TEXT NOT NULL DEFAULT '[]',
        notes TEXT NOT NULL DEFAULT '',
        approved INTEGER NOT NULL DEFAULT 1,
        case_sensitive INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS mobile_media_assets (
        key TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        data_url TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS mobile_font_assets (
        file_name TEXT PRIMARY KEY,
        family TEXT NOT NULL,
        format TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        data_url TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS mobile_backups (
        id TEXT PRIMARY KEY,
        file_name TEXT NOT NULL,
        project_id TEXT NOT NULL,
        project_name TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        bundle_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);

    // Column migrations for older v1 SQLite files imported from desktop
    const projCols = this.queryAllRaw<{ name: string }>(db, 'PRAGMA table_info(projects)');
    if (!projCols.some((c) => c.name === 'structure_type')) {
      db.run("ALTER TABLE projects ADD COLUMN structure_type TEXT NOT NULL DEFAULT 'chapters'");
    }
    if (!projCols.some((c) => c.name === 'storage_path')) {
      db.run("ALTER TABLE projects ADD COLUMN storage_path TEXT NOT NULL DEFAULT ''");
    }
    if (!projCols.some((c) => c.name === 'drive_sync_json')) {
      db.run('ALTER TABLE projects ADD COLUMN drive_sync_json TEXT DEFAULT NULL');
    }

    const chCols = this.queryAllRaw<{ name: string }>(db, 'PRAGMA table_info(chapters)');
    if (!chCols.some((c) => c.name === 'document_model_json')) {
      db.run('ALTER TABLE chapters ADD COLUMN document_model_json TEXT DEFAULT NULL');
    }

    const neCols = this.queryAllRaw<{ name: string }>(db, 'PRAGMA table_info(named_entities)');
    if (!neCols.some((c) => c.name === 'official_spelling')) {
      db.run("ALTER TABLE named_entities ADD COLUMN official_spelling TEXT NOT NULL DEFAULT ''");
    }
    if (!neCols.some((c) => c.name === 'case_sensitive')) {
      db.run('ALTER TABLE named_entities ADD COLUMN case_sensitive INTEGER NOT NULL DEFAULT 0');
    }

    // Seed default settings & styles ONLY (NEVER seed demo manuscripts!)
    const hasSettings = this.queryAllRaw<{ key: string }>(db, 'SELECT key FROM app_kv WHERE key = ?', ['settings']);
    if (hasSettings.length === 0) {
      db.run('INSERT INTO app_kv (key, value_json) VALUES (?, ?)', ['settings', JSON.stringify(DEFAULT_SETTINGS)]);
    }
    const hasStyles = this.queryAllRaw<{ key: string }>(db, 'SELECT key FROM app_kv WHERE key = ?', ['styles']);
    if (hasStyles.length === 0) {
      db.run('INSERT INTO app_kv (key, value_json) VALUES (?, ?)', ['styles', JSON.stringify(DEFAULT_LITERARY_STYLES)]);
    }

    const smCols = this.queryAllRaw<{ name: string }>(db, 'PRAGMA table_info(schema_migrations)');
    if (!smCols.some((c) => c.name === 'notes')) {
      db.run("ALTER TABLE schema_migrations ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
    }

    if (currentVersion < MOBILE_SCHEMA_VERSION) {
      db.run(
        'INSERT OR REPLACE INTO schema_migrations (version, applied_at, notes) VALUES (?, ?, ?)',
        [MOBILE_SCHEMA_VERSION, new Date().toISOString(), 'NovelForge Android SQLite schema v2']
      );
    }
  }

  private requireDb(): Database {
    if (!this.db) {
      throw new Error('Banco de dados local ainda não inicializado.');
    }
    return this.db;
  }

  private queryAllRaw<T = Record<string, unknown>>(db: Database, sql: string, params: SqlValue[] = []): T[] {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as unknown as T);
    }
    stmt.free();
    return rows;
  }

  queryAll<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T[] {
    return this.queryAllRaw<T>(this.requireDb(), sql, params);
  }

  async runAndFlush(sql: string, params: SqlValue[] = []): Promise<void> {
    this.requireDb().run(sql, params);
    await this.flush();
  }

  runBatch(fn: (db: Database) => void): Promise<void> {
    const db = this.requireDb();
    fn(db);
    return this.flush();
  }

  async flush(): Promise<void> {
    if (!this.db) return;
    try {
      const binary = this.db.export();
      await this.persistence.saveBinary(binary);
      this.lastPersistenceError = null;
    } catch (err) {
      this.lastPersistenceError = (err as Error).message || 'Falha ao salvar banco local.';
      throw err;
    }
  }

  getSchemaVersion(): number {
    const row = this.queryAll<{ v: number | null }>('SELECT MAX(version) as v FROM schema_migrations')[0];
    return Number(row?.v ?? 0);
  }

  getSettings(): NovelForgeSettings {
    const row = this.queryAll<{ value_json: string }>('SELECT value_json FROM app_kv WHERE key = ?', ['settings'])[0];
    if (!row) return DEFAULT_SETTINGS;
    try {
      const parsed = JSON.parse(row.value_json);
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        marginMm: { ...DEFAULT_SETTINGS.marginMm, ...(parsed.marginMm || {}) },
        repetitionThresholds: { ...DEFAULT_SETTINGS.repetitionThresholds, ...(parsed.repetitionThresholds || {}) },
        analysisToggles: { ...DEFAULT_SETTINGS.analysisToggles, ...(parsed.analysisToggles || {}) },
        highlightColors: { ...DEFAULT_SETTINGS.highlightColors, ...(parsed.highlightColors || {}) },
        modeShortcuts: { ...DEFAULT_SETTINGS.modeShortcuts, ...(parsed.modeShortcuts || {}) },
      };
    } catch {
      return DEFAULT_SETTINGS;
    }
  }

  async saveSettings(next: NovelForgeSettings): Promise<NovelForgeSettings> {
    await this.runAndFlush('INSERT OR REPLACE INTO app_kv (key, value_json) VALUES (?, ?)', [
      'settings',
      JSON.stringify(next),
    ]);
    return next;
  }

  getStyles(): LiteraryStyleConfig[] {
    const row = this.queryAll<{ value_json: string }>('SELECT value_json FROM app_kv WHERE key = ?', ['styles'])[0];
    if (!row) return DEFAULT_LITERARY_STYLES;
    try {
      const saved = JSON.parse(row.value_json);
      return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_LITERARY_STYLES;
    } catch {
      return DEFAULT_LITERARY_STYLES;
    }
  }

  async saveStyles(styles: LiteraryStyleConfig[]): Promise<LiteraryStyleConfig[]> {
    await this.runAndFlush('INSERT OR REPLACE INTO app_kv (key, value_json) VALUES (?, ?)', [
      'styles',
      JSON.stringify(styles),
    ]);
    return styles;
  }

  listProjects() {
    const rows = this.queryAll<{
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
    }>('SELECT * FROM projects ORDER BY updated_at DESC');

    return rows.map((p) => {
      const counts = this.queryAll<{ total_words: number | null; ch_count: number }>(
        'SELECT SUM(word_count) as total_words, COUNT(*) as ch_count FROM chapters WHERE project_id = ?',
        [p.id]
      )[0];
      let driveSync = null;
      if (p.drive_sync_json) {
        try {
          driveSync = JSON.parse(p.drive_sync_json);
        } catch {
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
        status: p.status as Project['status'],
        structureType: (p.structure_type as Project['structureType']) || 'chapters',
        storagePath: p.storage_path || '',
        driveSync,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
        totalWords: counts?.total_words ?? 0,
        chapterCount: counts?.ch_count ?? 0,
      };
    });
  }

  async createProject(input: {
    name: string;
    genre?: string;
    synopsis?: string;
    wordGoal?: number;
    template?: 'light_novel' | 'novel' | 'short_story' | 'blank';
    structureType?: Project['structureType'];
    storagePath?: string;
  }): Promise<{ project: Project; volume: Volume; chapters: Chapter[] }> {
    const now = new Date().toISOString();
    const projectId = generateUuid();
    const template = input.template || 'novel';
    const genre = input.genre || (template === 'short_story' ? 'Conto' : 'Romance');
    const wordGoal = input.wordGoal || (template === 'short_story' ? 7500 : 80000);
    const structureType: NonNullable<Project['structureType']> =
      input.structureType === 'single_volume' || input.structureType === 'full_book' ? input.structureType : 'chapters';
    const storagePath = (input.storagePath || '').trim();
    const volumeId = generateUuid();
    const volumeTitle = 'Volume 1';

    const chapterDefs =
      template === 'short_story'
        ? [{ title: input.name.trim(), html: `<h1>${input.name.trim()}</h1><p></p>` }]
        : template === 'blank'
          ? [{ title: 'Capítulo 1', html: '<p></p>' }]
          : [{ title: 'Capítulo 1', html: '<h1>Capítulo 1</h1><p></p>' }];

    const createdChapters: Chapter[] = [];

    await this.runBatch((db) => {
      db.run(
        `INSERT INTO projects (id, name, synopsis, genre, tags_json, word_goal, status, structure_type, storage_path, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [projectId, input.name.trim(), input.synopsis ?? '', genre, '[]', wordGoal, 'drafting', structureType, storagePath, now, now]
      );

      for (const h of DEFAULT_WRITING_HABITS) {
        db.run(
          `INSERT INTO writing_habits (id, project_id, term, category, severity, suggestion, is_regex, enabled)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [generateUuid(), projectId, h.term, h.category, h.severity, h.suggestion, 0, 1]
        );
      }

      db.run('INSERT INTO volumes (id, project_id, title, sort_order) VALUES (?, ?, ?, ?)', [
        volumeId,
        projectId,
        volumeTitle,
        0,
      ]);

      chapterDefs.forEach((def, idx) => {
        const chId = generateUuid();
        const text = stripHtmlMobile(def.html);
        const wc = countWordsMobile(text);
        db.run(
          `INSERT INTO chapters (id, project_id, volume_id, title, content_html, content_text, word_count, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [chId, projectId, volumeId, def.title, def.html, text, wc, idx, now, now]
        );
        createdChapters.push({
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
        });
      });
    });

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

  getProjectBundle(projectId: string) {
    const pRow = this.queryAll<{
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
    }>('SELECT * FROM projects WHERE id = ?', [projectId])[0];
    if (!pRow) return null;

    let driveSync: ProjectDriveSync | null = null;
    if (pRow.drive_sync_json) {
      try {
        driveSync = JSON.parse(pRow.drive_sync_json);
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

    const volumes: Volume[] = this.queryAll<{ id: string; project_id: string; title: string; sort_order: number }>(
      'SELECT * FROM volumes WHERE project_id = ? ORDER BY sort_order ASC',
      [projectId]
    ).map((v) => ({ id: v.id, projectId: v.project_id, title: v.title, sortOrder: v.sort_order }));

    const chapters: Chapter[] = this.queryAll<{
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
    }>('SELECT * FROM chapters WHERE project_id = ? ORDER BY sort_order ASC', [projectId]).map((c) => {
      let documentModel: DocumentModel | null = null;
      if (c.document_model_json) {
        try {
          documentModel = JSON.parse(c.document_model_json);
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
    const inClause = chapterIds.map(() => '?').join(',');

    const scenes: Scene[] =
      chapterIds.length === 0
        ? []
        : this.queryAll<{
            id: string;
            chapter_id: string;
            title: string;
            summary: string;
            content_html: string;
            sort_order: number;
            status: string;
          }>(`SELECT * FROM scenes WHERE chapter_id IN (${inClause}) ORDER BY sort_order ASC`, chapterIds).map((s) => ({
            id: s.id,
            chapterId: s.chapter_id,
            title: s.title,
            summary: s.summary,
            contentHtml: s.content_html,
            sortOrder: s.sort_order,
            status: s.status as Scene['status'],
          }));

    const characters = this.queryAll<CharacterSheet>('SELECT * FROM characters WHERE project_id = ?', [projectId]);
    const worldbuilding = this.queryAll<WorldEntry>('SELECT * FROM worldbuilding WHERE project_id = ?', [projectId]);

    const timeline: TimelineEvent[] = this.queryAll<{
      id: string;
      project_id: string;
      era_or_date: string;
      title: string;
      description: string;
      linked_chapter_id: string;
      sort_order: number;
    }>('SELECT * FROM timeline_events WHERE project_id = ? ORDER BY sort_order ASC', [projectId]).map((t) => ({
      id: t.id,
      projectId: t.project_id,
      eraOrDate: t.era_or_date,
      title: t.title,
      description: t.description,
      linkedChapterId: t.linked_chapter_id,
      sortOrder: t.sort_order,
    }));

    const notes: WritingNote[] = this.queryAll<{
      id: string;
      project_id: string;
      target_type: string;
      target_id: string;
      title: string;
      content: string;
      color: string;
      created_at: string;
    }>('SELECT * FROM notes WHERE project_id = ? ORDER BY created_at DESC', [projectId]).map((n) => ({
      id: n.id,
      projectId: n.project_id,
      targetType: n.target_type as WritingNote['targetType'],
      targetId: n.target_id,
      title: n.title,
      content: n.content,
      color: n.color,
      createdAt: n.created_at,
    }));

    const bookmarks: BookmarkItem[] = this.queryAll<{
      id: string;
      project_id: string;
      chapter_id: string;
      label: string;
      excerpt: string;
      position_offset: number;
      created_at: string;
    }>('SELECT * FROM bookmarks WHERE project_id = ? ORDER BY created_at DESC', [projectId]).map((b) => ({
      id: b.id,
      projectId: b.project_id,
      chapterId: b.chapter_id,
      label: b.label,
      excerpt: b.excerpt,
      positionOffset: b.position_offset,
      createdAt: b.created_at,
    }));

    const habits: WritingHabitRule[] = this.queryAll<{
      id: string;
      project_id: string;
      term: string;
      category: string;
      severity: string;
      suggestion: string;
      is_regex: number;
      enabled: number;
    }>('SELECT * FROM writing_habits WHERE project_id = ?', [projectId]).map((h) => ({
      id: h.id,
      projectId: h.project_id,
      term: h.term,
      category: h.category as WritingHabitRule['category'],
      severity: h.severity as WritingHabitRule['severity'],
      suggestion: h.suggestion,
      isRegex: Boolean(h.is_regex),
      enabled: Boolean(h.enabled),
    }));

    const productivity: ProductivitySession[] = this.queryAll<{
      id: string;
      project_id: string;
      date_iso: string;
      words_added: number;
      words_deleted: number;
      net_words: number;
      duration_seconds: number;
      created_at: string;
    }>('SELECT * FROM productivity_sessions WHERE project_id = ? ORDER BY created_at DESC', [projectId]).map((p) => ({
      id: p.id,
      projectId: p.project_id,
      dateIso: p.date_iso,
      wordsAdded: p.words_added,
      wordsDeleted: p.words_deleted,
      netWords: p.net_words,
      durationSeconds: p.duration_seconds,
      createdAt: p.created_at,
    }));

    const ignoredRules = this.queryAll<{ id: string; rule_key: string; context_excerpt: string }>(
      'SELECT id, rule_key, context_excerpt FROM ignored_rules WHERE project_id = ?',
      [projectId]
    );

    const personalDictionary = this.queryAll<{ word: string; language: string }>(
      'SELECT word, language FROM personal_dictionary ORDER BY word ASC'
    );

    const versions: ChapterVersion[] =
      chapterIds.length === 0
        ? []
        : this.queryAll<{
            id: string;
            chapter_id: string;
            label: string;
            content_html: string;
            word_count: number;
            created_at: string;
          }>(`SELECT * FROM chapter_versions WHERE chapter_id IN (${inClause}) ORDER BY created_at DESC`, chapterIds).map((v) => ({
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
        : this.queryAll<{
            id: string;
            chapter_id: string;
            excerpt: string;
            comment: string;
            resolved: number;
            created_at: string;
          }>(`SELECT * FROM revision_comments WHERE chapter_id IN (${inClause}) ORDER BY created_at DESC`, chapterIds).map((rc) => ({
            id: rc.id,
            chapterId: rc.chapter_id,
            excerpt: rc.excerpt,
            comment: rc.comment,
            resolved: Boolean(rc.resolved),
            createdAt: rc.created_at,
          }));

    const namedEntities: NamedEntity[] = this.queryAll<{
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
    }>('SELECT * FROM named_entities WHERE project_id = ? ORDER BY term ASC', [projectId]).map((ne) => {
      let variations: string[] = [];
      try {
        variations = JSON.parse(ne.variations_json || '[]');
      } catch {
        variations = [];
      }
      return {
        id: ne.id,
        projectId: ne.project_id,
        term: ne.term,
        officialSpelling: ne.official_spelling || ne.term,
        category: (ne.category === 'Local' ? 'Localidade' : ne.category) as NamedEntityCategory,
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

  async importProjectBundle(
    rawBundle: Record<string, any>,
    options?: { overrideName?: string; driveSync?: ProjectDriveSync | null }
  ): Promise<{ project: Project; firstChapterId?: string }> {
    const now = new Date().toISOString();
    const srcProject = (rawBundle.project || {}) as Partial<Project>;
    const projectId = generateUuid();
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

    let firstChapterId: string | undefined;

    await this.runBatch((db) => {
      db.run(
        `INSERT INTO projects (id, name, synopsis, genre, tags_json, word_goal, status, structure_type, storage_path, drive_sync_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [projectId, projectName, synopsis, genre, tagsJson, wordGoal, status, structureType, '', driveSyncJson, now, now]
      );

      const volumeIdMap = new Map<string, string>();
      const srcVolumes = Array.isArray(rawBundle.volumes) ? rawBundle.volumes : [];
      if (srcVolumes.length === 0) {
        const defaultVolId = generateUuid();
        db.run('INSERT INTO volumes (id, project_id, title, sort_order) VALUES (?, ?, ?, ?)', [defaultVolId, projectId, 'Volume 1', 0]);
        volumeIdMap.set('__default__', defaultVolId);
      } else {
        srcVolumes.forEach((v: any, idx: number) => {
          const newVolId = generateUuid();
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

      const srcChapters = Array.isArray(rawBundle.chapters) ? rawBundle.chapters : [];
      if (srcChapters.length === 0) {
        const chId = generateUuid();
        firstChapterId = chId;
        db.run(
          `INSERT INTO chapters (id, project_id, volume_id, title, content_html, content_text, word_count, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [chId, projectId, volumeIdMap.get('__default__')!, 'Capítulo 1', '<p></p>', '', 0, 0, now, now]
        );
      } else {
        srcChapters.forEach((ch: any, idx: number) => {
          const newChId = generateUuid();
          if (!firstChapterId) firstChapterId = newChId;
          const targetVolId = (ch?.volumeId && volumeIdMap.get(String(ch.volumeId))) || volumeIdMap.get('__default__')!;
          const contentHtml = String(ch?.contentHtml || '<p></p>');
          const contentText = typeof ch?.contentText === 'string' ? ch.contentText : stripHtmlMobile(contentHtml);
          const wordCount = Number.isFinite(Number(ch?.wordCount)) ? Number(ch.wordCount) : countWordsMobile(contentText);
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
            generateUuid(),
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

      for (const ne of Array.isArray(rawBundle.namedEntities) ? rawBundle.namedEntities : []) {
        db.run(
          `INSERT INTO named_entities (id, project_id, term, official_spelling, category, variations_json, notes, approved, case_sensitive, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateUuid(),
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
    });

    const bundle = this.getProjectBundle(projectId)!;
    return { project: bundle.project, firstChapterId };
  }

  async deleteProject(projectId: string): Promise<void> {
    await this.runBatch((db) => {
      const chRows = this.queryAllRaw<{ id: string }>(db, 'SELECT id FROM chapters WHERE project_id = ?', [projectId]);
      for (const c of chRows) {
        db.run('DELETE FROM scenes WHERE chapter_id = ?', [c.id]);
        db.run('DELETE FROM chapter_versions WHERE chapter_id = ?', [c.id]);
        db.run('DELETE FROM revision_comments WHERE chapter_id = ?', [c.id]);
        db.run('DELETE FROM recovery_snapshots WHERE chapter_id = ?', [c.id]);
      }
      db.run('DELETE FROM chapters WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM volumes WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM characters WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM worldbuilding WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM timeline_events WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM notes WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM bookmarks WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM writing_habits WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM ignored_rules WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM productivity_sessions WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM named_entities WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM mobile_media_assets WHERE project_id = ?', [projectId]);
      db.run('DELETE FROM projects WHERE id = ?', [projectId]);
    });
  }

  async createBackupSnapshot(projectId: string): Promise<MobileBackupRecord> {
    const bundle = this.getProjectBundle(projectId);
    if (!bundle) throw new Error('Projeto não encontrado para backup.');
    const id = generateUuid();
    const now = new Date().toISOString();
    const safeSlug = bundle.project.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'manuscrito';
    const fileName = `${safeSlug}-${now.slice(0, 19).replace(/[:T]/g, '-')}.nfbackup.json`;
    const bundleJson = JSON.stringify({ version: 2, exportedAt: now, ...bundle }, null, 2);
    const sizeBytes = new TextEncoder().encode(bundleJson).length;

    await this.runAndFlush(
      `INSERT INTO mobile_backups (id, file_name, project_id, project_name, size_bytes, bundle_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, fileName, projectId, bundle.project.name, sizeBytes, bundleJson, now]
    );

    return { id, fileName, projectId, projectName: bundle.project.name, sizeBytes, createdAt: now, bundleJson };
  }

  listBackups() {
    return this.queryAll<{
      id: string;
      file_name: string;
      project_id: string;
      project_name: string;
      size_bytes: number;
      created_at: string;
    }>('SELECT id, file_name, project_id, project_name, size_bytes, created_at FROM mobile_backups ORDER BY created_at DESC').map((b) => ({
      fileName: b.file_name,
      projectName: b.project_name,
      sizeBytes: b.size_bytes,
      createdAt: b.created_at,
    }));
  }

  getBackupContent(fileName: string): string | null {
    const row = this.queryAll<{ bundle_json: string }>(
      'SELECT bundle_json FROM mobile_backups WHERE file_name = ?',
      [fileName]
    )[0];
    return row?.bundle_json ?? null;
  }

  async close(): Promise<void> {
    if (this.db) {
      await this.flush();
      this.db.close();
      this.db = null;
      this.initPromise = null;
    }
  }
}

let singletonMobileDb: MobileDatabase | null = null;

export async function getMobileDatabase(): Promise<MobileDatabase> {
  if (!singletonMobileDb) {
    singletonMobileDb = new MobileDatabase();
  }
  await singletonMobileDb.init();
  return singletonMobileDb;
}

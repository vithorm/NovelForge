"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB guard for desktop IPC buffers
const ALLOWED_OPEN_EXTENSIONS = new Set(['docx', 'odt', 'rtf', 'txt', 'md', 'html', 'htm', 'json', 'nfbackup']);
let mainWindow = null;
let serverHandle = null;
let serverOrigin = 'http://localhost:3000';
const isDev = process.env.NODE_ENV === 'development' && !app.isPackaged;
function getAppRoot() {
    return app.isPackaged ? app.getAppPath() : node_path_1.default.resolve(__dirname, '..');
}
function getDefaultStorageDir() {
    const dir = node_path_1.default.join(app.getPath('documents'), 'NovelForge');
    if (!node_fs_1.default.existsSync(dir)) {
        node_fs_1.default.mkdirSync(dir, { recursive: true });
    }
    return dir;
}
function getUserDataDir() {
    const dir = node_path_1.default.join(app.getPath('userData'), 'data');
    if (!node_fs_1.default.existsSync(dir)) {
        node_fs_1.default.mkdirSync(dir, { recursive: true });
    }
    return dir;
}
function sanitizeFilename(rawName) {
    const base = node_path_1.default.basename(String(rawName || 'manuscrito.docx'));
    const clean = base.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
    return clean || 'manuscrito.docx';
}
function resolveWindowIconPath() {
    const appRoot = getAppRoot();
    const candidates = process.platform === 'win32'
        ? [node_path_1.default.join(appRoot, 'build', 'icon.ico'), node_path_1.default.join(appRoot, 'build', 'icon.png')]
        : [node_path_1.default.join(appRoot, 'build', 'icon.png')];
    for (const candidate of candidates) {
        if (node_fs_1.default.existsSync(candidate))
            return candidate;
    }
    return undefined;
}
async function ensureEmbeddedServer() {
    if (isDev) {
        return process.env.NOVELFORGE_DEV_URL || 'http://localhost:3000';
    }
    if (serverHandle) {
        return serverOrigin;
    }
    const appRoot = getAppRoot();
    const dataDir = getUserDataDir();
    const distDir = node_path_1.default.join(appRoot, 'dist');
    const compiledServerPath = node_path_1.default.join(appRoot, 'dist-server', 'server.js');
    process.env.NODE_ENV = 'production';
    process.env.NOVELFORGE_EMBEDDED = '1';
    process.env.NOVELFORGE_DESKTOP = '1';
    process.env.NOVELFORGE_DATA_DIR = dataDir;
    process.env.NOVELFORGE_DIST_DIR = distDir;
    const dynamicImport = new Function('specifier', 'return import(specifier);');
    const serverModule = await dynamicImport((0, node_url_1.pathToFileURL)(compiledServerPath).href);
    serverHandle = await serverModule.startNovelForgeServer({
        port: 0,
        host: 'localhost',
        distDir,
        dataDir,
    });
    serverOrigin = `http://localhost:${serverHandle.port}`;
    return serverOrigin;
}
function isSameAppOrigin(urlStr) {
    try {
        const parsed = new URL(urlStr);
        const expected = new URL(serverOrigin);
        const isLocalHost = (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
            (expected.hostname === '127.0.0.1' || expected.hostname === 'localhost');
        return isLocalHost && parsed.port === expected.port;
    }
    catch {
        return false;
    }
}
function isAllowedOAuthPopupUrl(urlStr) {
    try {
        const parsed = new URL(urlStr);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')
            return false;
        const host = parsed.hostname.toLowerCase();
        return (host === 'accounts.google.com' ||
            host === 'accounts.youtube.com' ||
            host === 'myaccount.google.com' ||
            host === 'consent.google.com' ||
            host === 'apis.google.com' ||
            ((host === 'docs.google.com' || host === 'drive.google.com') &&
                parsed.pathname.startsWith('/picker')) ||
            host.endsWith('.firebaseapp.com') ||
            host.endsWith('.web.app') ||
            parsed.pathname.startsWith('/__/auth/') ||
            parsed.pathname.startsWith('/o/oauth2/'));
    }
    catch {
        return false;
    }
}
function buildStandardBrowserUserAgent(rawUa) {
    const base = rawUa && rawUa.trim()
        ? rawUa
        : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    return base
        .replace(/\sElectron\/[\d.]+/gi, '')
        .replace(/\sNovelForge\/[\d.]+/gi, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
}
function createWindow(targetUrl) {
    const iconPath = resolveWindowIconPath();
    const cleanUserAgent = buildStandardBrowserUserAgent(app.userAgentFallback);
    if (typeof app.userAgentFallback === 'string') {
        app.userAgentFallback = cleanUserAgent;
    }
    Menu.setApplicationMenu(null);
    mainWindow = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 1024,
        minHeight: 680,
        title: 'NovelForge',
        autoHideMenuBar: true,
        backgroundColor: '#111317',
        ...(iconPath ? { icon: iconPath } : {}),
        webPreferences: {
            preload: node_path_1.default.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
        },
    });
    mainWindow.setMenuBarVisibility?.(false);
    mainWindow.webContents.setUserAgent?.(cleanUserAgent);
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (isAllowedOAuthPopupUrl(url) || url === 'about:blank') {
            return {
                action: 'allow',
                overrideBrowserWindowOptions: {
                    width: 520,
                    height: 680,
                    autoHideMenuBar: true,
                    backgroundColor: '#ffffff',
                    webPreferences: {
                        contextIsolation: true,
                        nodeIntegration: false,
                        sandbox: true,
                    },
                },
            };
        }
        if (url.startsWith('https://') || url.startsWith('http://')) {
            if (!isSameAppOrigin(url)) {
                void shell.openExternal(url);
            }
        }
        return { action: 'deny' };
    });
    mainWindow.webContents.on('did-create-window', (childWin) => {
        childWin.setMenuBarVisibility?.(false);
        childWin.webContents.setUserAgent?.(cleanUserAgent);
    });
    mainWindow.webContents.on('will-navigate', (event, url) => {
        if (!isSameAppOrigin(url)) {
            event.preventDefault();
            if (url.startsWith('https://')) {
                void shell.openExternal(url);
            }
        }
    });
    void mainWindow.loadURL(targetUrl);
    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
    app.quit();
}
else {
    app.on('second-instance', () => {
        if (mainWindow) {
            if (mainWindow.isMinimized())
                mainWindow.restore();
            mainWindow.focus();
        }
    });
    void app.whenReady().then(async () => {
        ipcMain.handle('nf:select-directory', async () => {
            if (!mainWindow)
                return null;
            const result = await dialog.showOpenDialog(mainWindow, {
                title: 'Selecionar pasta de armazenamento e backup do NovelForge',
                defaultPath: getDefaultStorageDir(),
                properties: ['openDirectory', 'createDirectory'],
            });
            if (result.canceled || result.filePaths.length === 0)
                return null;
            return result.filePaths[0];
        });
        ipcMain.handle('nf:open-file-dialog', async (_event, filters) => {
            if (!mainWindow)
                return null;
            const sanitizedFilters = Array.isArray(filters)
                ? filters
                    .filter((f) => f && typeof f.name === 'string' && Array.isArray(f.extensions))
                    .map((f) => ({
                    name: f.name.slice(0, 64),
                    extensions: f.extensions
                        .map((ext) => String(ext).toLowerCase().replace(/[^a-z0-9]/g, ''))
                        .filter((ext) => ALLOWED_OPEN_EXTENSIONS.has(ext)),
                }))
                    .filter((f) => f.extensions.length > 0)
                : [];
            const result = await dialog.showOpenDialog(mainWindow, {
                title: 'Abrir documento ou projeto no NovelForge',
                properties: ['openFile'],
                filters: sanitizedFilters.length > 0
                    ? sanitizedFilters
                    : [{ name: 'Documentos Literários', extensions: ['docx', 'odt', 'rtf', 'txt', 'md', 'html'] }],
            });
            if (result.canceled || result.filePaths.length === 0)
                return null;
            const filePath = result.filePaths[0];
            const ext = node_path_1.default.extname(filePath).toLowerCase().replace('.', '');
            if (!ALLOWED_OPEN_EXTENSIONS.has(ext)) {
                throw new Error(`Extensão de arquivo não permitida: .${ext}`);
            }
            const stat = node_fs_1.default.statSync(filePath);
            if (stat.size > MAX_FILE_BYTES) {
                throw new Error('O arquivo selecionado excede o limite de 50 MB.');
            }
            const data = node_fs_1.default.readFileSync(filePath);
            return {
                name: node_path_1.default.basename(filePath),
                path: filePath,
                base64: data.toString('base64'),
            };
        });
        ipcMain.handle('nf:save-file-dialog', async (_event, defaultName, base64Data) => {
            if (!mainWindow)
                return { saved: false };
            if (typeof base64Data !== 'string' || base64Data.length > MAX_FILE_BYTES * 1.4) {
                throw new Error('Conteúdo excede o tamanho máximo permitido para gravação.');
            }
            const safeName = sanitizeFilename(defaultName);
            const result = await dialog.showSaveDialog(mainWindow, {
                title: 'Exportar manuscrito',
                defaultPath: node_path_1.default.join(getDefaultStorageDir(), safeName),
            });
            if (result.canceled || !result.filePath)
                return { saved: false };
            const buf = Buffer.from(base64Data, 'base64');
            if (buf.byteLength > MAX_FILE_BYTES) {
                throw new Error('Arquivo exportado excede o limite de 50 MB.');
            }
            const tmpPath = `${result.filePath}.tmp`;
            node_fs_1.default.writeFileSync(tmpPath, buf);
            node_fs_1.default.renameSync(tmpPath, result.filePath);
            return { saved: true, filePath: result.filePath };
        });
        ipcMain.handle('nf:get-app-paths', () => ({
            userData: getUserDataDir(),
            documents: getDefaultStorageDir(),
            platform: process.platform,
        }));
        try {
            const targetUrl = await ensureEmbeddedServer();
            createWindow(targetUrl);
            app.on('activate', () => {
                if (BrowserWindow.getAllWindows().length === 0) {
                    createWindow(targetUrl);
                }
            });
        }
        catch (err) {
            const message = err instanceof Error ? err.stack || err.message : String(err);
            dialog.showErrorBox('NovelForge — Erro ao iniciar', `Não foi possível iniciar o servidor interno:\n\n${message}`);
            app.quit();
        }
    });
    app.on('before-quit', () => {
        if (serverHandle) {
            void serverHandle.close().catch(() => { });
            serverHandle = null;
        }
    });
    app.on('window-all-closed', () => {
        if (process.platform !== 'darwin')
            app.quit();
    });
}

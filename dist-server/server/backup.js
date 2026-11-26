import fs from 'node:fs';
import path from 'node:path';
import { getDataDir, getProjectBundle, getSettings } from './db.js';
function getDefaultBackupRoot() {
    return path.resolve(getDataDir(), 'backups');
}
export function resolveSafeBackupDir(configuredPath) {
    const defaultRoot = getDefaultBackupRoot();
    const dataRoot = getDataDir();
    if (!configuredPath || configuredPath.includes('\0')) {
        if (!fs.existsSync(defaultRoot))
            fs.mkdirSync(defaultRoot, { recursive: true });
        return defaultRoot;
    }
    const trimmed = configuredPath.trim();
    const isDesktop = process.env.NOVELFORGE_DESKTOP === '1';
    if (isDesktop && path.isAbsolute(trimmed)) {
        const normalized = path.normalize(trimmed);
        if (!fs.existsSync(normalized)) {
            fs.mkdirSync(normalized, { recursive: true });
        }
        return normalized;
    }
    const candidate = trimmed === 'data/backups'
        ? defaultRoot
        : path.isAbsolute(trimmed)
            ? path.normalize(trimmed)
            : path.resolve(process.cwd(), trimmed);
    if (candidate !== dataRoot && !candidate.startsWith(dataRoot + path.sep)) {
        if (!fs.existsSync(defaultRoot))
            fs.mkdirSync(defaultRoot, { recursive: true });
        return defaultRoot;
    }
    if (!fs.existsSync(candidate)) {
        fs.mkdirSync(candidate, { recursive: true });
    }
    return candidate;
}
export function createProjectBackup(db, projectId) {
    const settings = getSettings(db);
    const backupDir = resolveSafeBackupDir(settings.storagePath);
    const bundle = getProjectBundle(db, projectId);
    if (!bundle) {
        throw new Error('Projeto não encontrado para backup.');
    }
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safeName = bundle.project.name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40) || 'projeto';
    const fileName = `${safeName}_${timestamp}.nfbackup.json`;
    const targetPath = path.resolve(backupDir, fileName);
    if (!targetPath.startsWith(backupDir + path.sep)) {
        throw new Error('Caminho de backup inválido.');
    }
    const payload = JSON.stringify({
        format: 'novelforge-backup-v1',
        createdAt: new Date().toISOString(),
        bundle,
    }, null, 2);
    const tmpPath = `${targetPath}.tmp`;
    fs.writeFileSync(tmpPath, payload, 'utf-8');
    fs.renameSync(tmpPath, targetPath);
    // Retain at most 30 backups to keep disk tidy
    const all = listBackups(db);
    if (all.length > 30) {
        for (const old of all.slice(30)) {
            const oldPath = path.resolve(backupDir, path.basename(old.fileName));
            if (oldPath.startsWith(backupDir + path.sep) && fs.existsSync(oldPath)) {
                fs.unlinkSync(oldPath);
            }
        }
    }
    const stat = fs.statSync(targetPath);
    return {
        fileName,
        projectId,
        projectName: bundle.project.name,
        createdAt: new Date().toISOString(),
        sizeBytes: stat.size,
    };
}
export function listBackups(db) {
    const settings = getSettings(db);
    const backupDir = resolveSafeBackupDir(settings.storagePath);
    if (!fs.existsSync(backupDir))
        return [];
    const files = fs.readdirSync(backupDir).filter((f) => f.endsWith('.nfbackup.json'));
    const entries = [];
    for (const fileName of files) {
        const full = path.resolve(backupDir, fileName);
        if (!full.startsWith(backupDir + path.sep))
            continue;
        try {
            const stat = fs.statSync(full);
            const raw = JSON.parse(fs.readFileSync(full, 'utf-8'));
            entries.push({
                fileName,
                projectId: raw?.bundle?.project?.id ?? '',
                projectName: raw?.bundle?.project?.name ?? fileName,
                createdAt: raw?.createdAt ?? stat.mtime.toISOString(),
                sizeBytes: stat.size,
            });
        }
        catch {
            // Skip corrupted files safely
        }
    }
    return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

#!/usr/bin/env node
/**
 * Compiles Electron main & preload TypeScript sources and outputs .cjs files
 * so Electron always loads them as CommonJS even when root package.json sets "type": "module".
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST_ELECTRON = path.join(ROOT, 'dist-electron');

execSync('npx tsc -p electron/tsconfig.json', { cwd: ROOT, stdio: 'inherit' });

if (!fs.existsSync(DIST_ELECTRON)) {
  throw new Error('Pasta dist-electron/ não foi gerada após compilação TypeScript.');
}

const pairs = [
  ['main.js', 'main.cjs'],
  ['preload.js', 'preload.cjs'],
];

for (const [srcName, destName] of pairs) {
  const srcPath = path.join(DIST_ELECTRON, srcName);
  const destPath = path.join(DIST_ELECTRON, destName);
  if (fs.existsSync(srcPath)) {
    fs.renameSync(srcPath, destPath);
  }
  if (!fs.existsSync(destPath)) {
    throw new Error(`Arquivo esperado não encontrado após build do Electron: ${destPath}`);
  }
}

// Remove any leftover .js files in dist-electron so Electron never attempts to load them as ESM
for (const entry of fs.readdirSync(DIST_ELECTRON)) {
  if (entry.endsWith('.js')) {
    fs.unlinkSync(path.join(DIST_ELECTRON, entry));
  }
}

console.log('[NovelForge Electron] Compilado para CommonJS (.cjs): dist-electron/main.cjs, dist-electron/preload.cjs');

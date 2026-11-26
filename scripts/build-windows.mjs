#!/usr/bin/env node
/**
 * NovelForge Windows Executable (.exe) Builder
 *
 * Compiles the frontend (Vite), embedded Express/SQLite server (tsc),
 * Electron main/preload process (tsc), ensures valid Windows icons exist,
 * and invokes electron-builder to generate:
 *   - release/NovelForge-Setup-<version>-x64.exe (NSIS installer)
 *   - release/NovelForge-Portable-<version>-x64.exe (Portable standalone .exe)
 *
 * Usage:
 *   node scripts/build-windows.mjs              # Build installer + portable .exe
 *   node scripts/build-windows.mjs --portable   # Build portable .exe only
 *   node scripts/build-windows.mjs --icons-only # Generate build/icon.png & build/icon.ico only
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Generates a crisp 256x256 PNG icon in Grafite Editorial palette (#111317 + #477DAA + #E8EDF3)
 * and wraps it into a valid Windows ICO container (PNG-in-ICO, supported on Windows Vista through 11).
 */
export function ensureDesktopIcons() {
  const buildDir = path.join(ROOT, 'build');
  fs.mkdirSync(buildDir, { recursive: true });
  const pngPath = path.join(buildDir, 'icon.png');
  const icoPath = path.join(buildDir, 'icon.ico');

  if (fs.existsSync(pngPath) && fs.existsSync(icoPath)) {
    return { pngPath, icoPath };
  }

  const size = 256;
  const raw = Buffer.alloc(size * (size * 4 + 1));

  const setPx = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const rowStart = y * (size * 4 + 1);
    const offset = rowStart + 1 + x * 4;
    raw[offset] = r;
    raw[offset + 1] = g;
    raw[offset + 2] = b;
    raw[offset + 3] = a;
  };

  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // PNG filter type 0
    for (let x = 0; x < size; x++) {
      // Rounded square mask (radius 44px)
      const r = 44;
      let inside = true;
      const dx = x < r ? r - x : x >= size - r ? x - (size - r - 1) : 0;
      const dy = y < r ? r - y : y >= size - r ? y - (size - r - 1) : 0;
      if (dx > 0 && dy > 0 && dx * dx + dy * dy > r * r) {
        inside = false;
      }
      if (!inside) {
        setPx(x, y, 0, 0, 0, 0);
        continue;
      }

      // Outer border ring (#303844)
      const border = x < 10 || y < 10 || x >= size - 10 || y >= size - 10;
      if (border) {
        setPx(x, y, 0x30, 0x38, 0x44, 255);
        continue;
      }

      // Subtle Grafite Editorial background (#161A20 -> #111317)
      const shade = Math.round((y / size) * 8);
      setPx(x, y, 0x1a - shade, 0x1f - shade, 0x26 - shade, 255);
    }
  }

  // Draw stylized geometric "N" nib monogram in steel blue (#477DAA) and soft white (#E8EDF3)
  const fillRect = (x0, y0, x1, y1, r, g, b) => {
    for (let y = Math.max(0, y0); y < Math.min(size, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(size, x1); x++) {
        setPx(x, y, r, g, b, 255);
      }
    }
  };

  // Left vertical pillar
  fillRect(62, 58, 92, 198, 0xe8, 0xed, 0xf3);
  // Right vertical pillar
  fillRect(164, 58, 194, 198, 0x47, 0x7d, 0xaa);
  // Diagonal stroke connecting left top to right bottom
  for (let y = 58; y < 198; y++) {
    const t = (y - 58) / (198 - 58);
    const cx = Math.round(77 + t * (179 - 77));
    for (let dx = -15; dx <= 15; dx++) {
      setPx(cx + dx, y, 0x78, 0xb5, 0xc8, 255);
    }
  }
  // Subtle editorial underline bar
  fillRect(62, 208, 194, 216, 0x47, 0x7d, 0xaa);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const pngBuf = Buffer.concat([
    pngSig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(pngPath, pngBuf);

  // ICO header (6 bytes) + 1 ICONDIRENTRY (16 bytes) + PNG payload
  const icoHeader = Buffer.alloc(22);
  icoHeader.writeUInt16LE(0, 0); // reserved
  icoHeader.writeUInt16LE(1, 2); // type: ICO
  icoHeader.writeUInt16LE(1, 4); // count: 1 image
  icoHeader[6] = 0; // width 256 -> encoded as 0
  icoHeader[7] = 0; // height 256 -> encoded as 0
  icoHeader[8] = 0; // color count
  icoHeader[9] = 0; // reserved
  icoHeader.writeUInt16LE(1, 10); // planes
  icoHeader.writeUInt16LE(32, 12); // bpp
  icoHeader.writeUInt32LE(pngBuf.length, 14); // bytes in resource
  icoHeader.writeUInt32LE(22, 18); // offset of image data
  fs.writeFileSync(icoPath, Buffer.concat([icoHeader, pngBuf]));

  return { pngPath, icoPath };
}

function run(cmd) {
  console.log(`\n[NovelForge Build] > ${cmd}`);
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
}

function assertPreflightEnvironment(installDeps) {
  const majorNode = Number(process.versions.node.split('.')[0] || 0);
  if (!Number.isFinite(majorNode) || majorNode < 20) {
    console.error(`[NovelForge Build] ERRO: Node.js >= 20 é obrigatório (atual: ${process.versions.node}).`);
    process.exit(1);
  }

  const pkgPath = path.join(ROOT, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    console.error('[NovelForge Build] ERRO: package.json não encontrado na raiz do projeto.');
    process.exit(1);
  }

  try {
    execSync('npm --version', { cwd: ROOT, stdio: 'ignore' });
  } catch {
    console.error('[NovelForge Build] ERRO: npm não encontrado no PATH.');
    process.exit(1);
  }

  if (installDeps) {
    try {
      run('npm install --no-audit --no-fund');
    } catch {
      const lockPath = path.join(ROOT, 'package-lock.json');
      if (fs.existsSync(lockPath)) {
        fs.unlinkSync(lockPath);
      }
      run('npm install --no-audit --no-fund');
    }
  }

  const electronPkg = path.join(ROOT, 'node_modules', 'electron', 'package.json');
  const builderPkg = path.join(ROOT, 'node_modules', 'electron-builder', 'package.json');
  if (!fs.existsSync(electronPkg) || !fs.existsSync(builderPkg)) {
    console.error(
      '[NovelForge Build] ERRO: electron ou electron-builder ausentes em node_modules. Execute "npm install" antes de empacotar.'
    );
    process.exit(1);
  }
}

function verifyReleaseExeArtifacts(portableOnly) {
  const releaseDir = path.join(ROOT, 'release');
  if (!fs.existsSync(releaseDir)) {
    console.error('[NovelForge Build] ERRO: Pasta release/ não foi criada pelo electron-builder.');
    process.exit(1);
  }
  const exeFiles = fs
    .readdirSync(releaseDir)
    .filter((name) => name.toLowerCase().endsWith('.exe'));

  if (exeFiles.length === 0) {
    console.error('[NovelForge Build] ERRO: Nenhum arquivo .exe encontrado em release/.');
    process.exit(1);
  }
  if (!portableOnly && !exeFiles.some((f) => f.includes('Setup'))) {
    console.warn('[NovelForge Build] AVISO: Instalador NSIS (Setup) não encontrado em release/.');
  }
  console.log(`\n[NovelForge Build] Artefatos .exe verificados em release/: ${exeFiles.join(', ')}`);
}

const args = new Set(process.argv.slice(2));
const iconsOnly = args.has('--icons-only');
const portableOnly = args.has('--portable');
const installDeps = args.has('--install');

const { pngPath, icoPath } = ensureDesktopIcons();
console.log(`[NovelForge Build] Ícones desktop prontos: ${path.relative(ROOT, icoPath)}, ${path.relative(ROOT, pngPath)}`);

if (iconsOnly) {
  process.exit(0);
}

assertPreflightEnvironment(installDeps);

run('npm run build');
run('npm run build:server');
run('npm run build:electron');

for (const fileName of ['main.cjs', 'preload.cjs']) {
  const target = path.join(ROOT, 'dist-electron', fileName);
  if (!fs.existsSync(target)) {
    console.error(`[NovelForge Build] ERRO: Arquivo obrigatório não encontrado: ${target}`);
    process.exit(1);
  }
}

const builderCmd = portableOnly
  ? 'npx electron-builder --win portable --x64 --config electron-builder.yml'
  : 'npx electron-builder --win --x64 --config electron-builder.yml';

run(builderCmd);
verifyReleaseExeArtifacts(portableOnly);
console.log('\n[NovelForge Build] Concluído! Os arquivos .exe estão na pasta release/.');

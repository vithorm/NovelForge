import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets, offline pt-BR dictionary, and sql.js WASM into dist/
      // so root-relative URLs and Android Capacitor offline runtime resolve cleanly.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }

          // Bundle offline pt-BR Hunspell dictionary for Android WebView (no Express server)
          const dictSrcDir = path.resolve(__dirname, 'node_modules/dictionary-pt');
          const dictDestDir = path.resolve(distDir, 'dictionaries');
          if (
            fs.existsSync(distDir) &&
            fs.existsSync(path.join(dictSrcDir, 'index.aff')) &&
            fs.existsSync(path.join(dictSrcDir, 'index.dic'))
          ) {
            fs.mkdirSync(dictDestDir, {recursive: true});
            fs.copyFileSync(
              path.join(dictSrcDir, 'index.aff'),
              path.join(dictDestDir, 'pt_BR.aff')
            );
            fs.copyFileSync(
              path.join(dictSrcDir, 'index.dic'),
              path.join(dictDestDir, 'pt_BR.dic')
            );
          }

          // Bundle sql.js WASM binary for offline client SQLite fallback
          const wasmSrc = path.resolve(__dirname, 'node_modules/sql.js/dist/sql-wasm.wasm');
          const wasmDestDir = path.resolve(distDir, 'wasm');
          if (fs.existsSync(distDir) && fs.existsSync(wasmSrc)) {
            fs.mkdirSync(wasmDestDir, {recursive: true});
            fs.copyFileSync(wasmSrc, path.join(wasmDestDir, 'sql-wasm.wasm'));
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

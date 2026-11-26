import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { getDb } from './server/db.js';
import { createApiRouter } from './server/routes.js';

export interface NovelForgeServerOptions {
  port?: number;
  host?: string;
  distDir?: string;
  dataDir?: string;
}

export interface StartedNovelForgeServer {
  server: http.Server;
  port: number;
  close: () => Promise<void>;
}

function resolveDistDir(explicit?: string): string {
  const serverDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    explicit,
    process.env.NOVELFORGE_DIST_DIR,
    path.resolve(serverDir, 'dist'),
    path.resolve(serverDir, '..', 'dist'),
    path.resolve(process.cwd(), 'dist'),
  ].filter((c): c is string => Boolean(c));

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
  }
  return path.resolve(process.cwd(), 'dist');
}

export async function startNovelForgeServer(
  options: NovelForgeServerOptions = {}
): Promise<StartedNovelForgeServer> {
  if (options.dataDir) {
    process.env.NOVELFORGE_DATA_DIR = options.dataDir;
  }

  const app = express();
  const desiredPort = options.port ?? Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';
  const host = options.host ?? (process.env.NOVELFORGE_DESKTOP === '1' ? '127.0.0.1' : '0.0.0.0');

  app.use(express.json({ limit: '120mb' }));

  // Initialize local SQLite database at startup
  await getDb();

  app.use('/api', createApiRouter());

  if (isProd) {
    const distDir = resolveDistDir(options.distDir);
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const viteModuleName = 'vite';
    const { createServer: createViteServer } = await import(viteModuleName);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = await new Promise<http.Server>((resolve, reject) => {
    const httpServer = app.listen(desiredPort, host, () => resolve(httpServer));
    httpServer.on('error', reject);
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : desiredPort;

  if (process.env.NOVELFORGE_EMBEDDED !== '1') {
    console.log(`NovelForge Studio listening on http://localhost:${actualPort}`);
  }

  return {
    server,
    port: actualPort,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      }),
  };
}

if (process.env.NOVELFORGE_EMBEDDED !== '1') {
  startNovelForgeServer().catch((err) => {
    console.error('Failed to start NovelForge server:', err);
    process.exit(1);
  });
}

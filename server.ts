import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { handleApiRequest, type TranslationKV } from './src/server/apiHandler.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Local persistent KV adapter for Node.js / AI Studio preview (simulates Cloudflare KV)
const KV_DIR = path.resolve(__dirname, '.data');
const KV_FILE = path.resolve(KV_DIR, 'translation-cache.json');
const MAX_LOCAL_KV_ENTRIES = 5000;

if (!KV_FILE.startsWith(KV_DIR + path.sep)) {
  throw new Error('Invalid KV cache file path');
}

interface LocalKvEntry {
  value: string;
  expiresAt?: number;
}

let localKvStore: Map<string, LocalKvEntry> | null = null;
let localKvWriteQueue: Promise<void> = Promise.resolve();

async function loadLocalKvStore(): Promise<Map<string, LocalKvEntry>> {
  if (localKvStore) return localKvStore;
  const map = new Map<string, LocalKvEntry>();
  try {
    const raw = await fs.readFile(KV_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, LocalKvEntry>;
    const now = Date.now();
    for (const [k, entry] of Object.entries(parsed)) {
      if (entry && typeof entry.value === 'string') {
        if (!entry.expiresAt || entry.expiresAt > now) {
          map.set(k, entry);
        }
      }
    }
  } catch {
    // Cache file does not exist yet or is unreadable; start clean
  }
  localKvStore = map;
  return map;
}

function flushLocalKvStore(store: Map<string, LocalKvEntry>): Promise<void> {
  localKvWriteQueue = localKvWriteQueue
    .then(async () => {
      await fs.mkdir(KV_DIR, { recursive: true });
      const tmpFile = path.resolve(KV_DIR, `translation-cache.${process.pid}.tmp`);
      if (!tmpFile.startsWith(KV_DIR + path.sep)) return;
      const obj: Record<string, LocalKvEntry> = Object.fromEntries(store.entries());
      await fs.writeFile(tmpFile, JSON.stringify(obj), 'utf8');
      await fs.rename(tmpFile, KV_FILE);
    })
    .catch((err) => {
      console.warn('[Local KV Write Warning]', err instanceof Error ? err.message : 'unknown');
    });
  return localKvWriteQueue;
}

const localTranslationKv: TranslationKV = {
  async get(key: string): Promise<string | null> {
    const store = await loadLocalKvStore();
    const entry = store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt <= Date.now()) {
      store.delete(key);
      void flushLocalKvStore(store);
      return null;
    }
    return entry.value;
  },
  async put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void> {
    const store = await loadLocalKvStore();
    if (!store.has(key) && store.size >= MAX_LOCAL_KV_ENTRIES) {
      const oldestKey = store.keys().next().value;
      if (oldestKey !== undefined) {
        store.delete(oldestKey);
      }
    }
    const expiresAt =
      options?.expirationTtl && options.expirationTtl > 0
        ? Date.now() + options.expirationTtl * 1000
        : undefined;
    store.set(key, { value, expiresAt });
    await flushLocalKvStore(store);
  },
};

const app = express();
const portArgIdx = process.argv.indexOf('--port');
const cliPort = portArgIdx !== -1 ? parseInt(process.argv[portArgIdx + 1], 10) : NaN;
const PORT = !isNaN(cliPort)
  ? cliPort
  : process.env.NODE_ENV === 'production' && process.env.PORT
  ? parseInt(process.env.PORT, 10)
  : 3000;

app.use(express.json());

// Delegate all /api/* requests to the shared runtime-agnostic Fetch API handler
app.all('/api/*', async (req: Request, res: Response) => {
  try {
    const protocol = req.protocol || 'http';
    const host = req.get('host') || `localhost:${PORT}`;
    const fullUrl = `${protocol}://${host}${req.originalUrl}`;

    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const forwardHeaders = new Headers();
    Object.entries(req.headers).forEach(([k, v]) => {
      if (hasBody && k.toLowerCase() === 'content-length') return;
      if (Array.isArray(v)) {
        v.forEach((val) => forwardHeaders.append(k, val));
      } else if (typeof v === 'string') {
        forwardHeaders.set(k, v);
      }
    });
    const webRequest = new globalThis.Request(fullUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
    });

    const webResponse = await handleApiRequest(webRequest, {
      trafikverketApiKey: process.env.TRAFIKVERKET_API_KEY,
      googleTranslateApiKey: process.env.GOOGLE_TRANSLATE_API_KEY,
      translationCache: localTranslationKv,
    });

    res.status(webResponse.status);
    webResponse.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });
    const body = await webResponse.text();
    res.send(body);
  } catch (err) {
    console.error('[API Proxy Error]', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Start Express server and mount Vite
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    // In dev mode, mount Vite middleware with HMR/WebSocket disabled for Cloud Run / iframe compatibility
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // In production, serve dist folder
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Trafikverket Tågtavla] Dev server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

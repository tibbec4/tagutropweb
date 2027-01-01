import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { handleApiRequest } from './src/server/apiHandler.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

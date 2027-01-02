import { handleApiRequest, type TranslationKV } from './src/server/apiHandler.ts';

interface StaticAssetFetcher {
  fetch(request: Request): Promise<Response>;
}

interface CloudflareKVNamespace {
  get(key: string, type: 'text'): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface Env {
  ASSETS: StaticAssetFetcher;
  TRAFIKVERKET_API_KEY?: string;
  GOOGLE_TRANSLATE_API_KEY?: string;
  TRANSLATION_CACHE?: CloudflareKVNamespace;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      const kvAdapter: TranslationKV | undefined = env.TRANSLATION_CACHE
        ? {
            get: (key) => env.TRANSLATION_CACHE!.get(key, 'text'),
            put: (key, value, options) => env.TRANSLATION_CACHE!.put(key, value, options),
          }
        : undefined;

      return handleApiRequest(request, {
        trafikverketApiKey: env.TRAFIKVERKET_API_KEY,
        googleTranslateApiKey: env.GOOGLE_TRANSLATE_API_KEY,
        translationCache: kvAdapter,
      });
    }

    return env.ASSETS.fetch(request);
  },
};

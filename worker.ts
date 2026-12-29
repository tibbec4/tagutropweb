import { handleApiRequest } from './src/server/apiHandler.ts';

interface StaticAssetFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  ASSETS: StaticAssetFetcher;
  TRAFIKVERKET_API_KEY?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env.TRAFIKVERKET_API_KEY);
    }

    return env.ASSETS.fetch(request);
  },
};

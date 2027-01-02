# Publicera Talande tågtavla på Cloudflare

Projektet är förberett för **Cloudflare Workers med Static Assets**. Både frontend (Vite/React i `dist/`) och alla `/api/*`-slutpunkter (`worker.ts` + `src/server/apiHandler.ts`) körs direkt på Cloudflare utan Node.js-beroenden.

## 1. Publicera via GitHub och Cloudflare Dashboard (rekommenderat)

1. Exportera eller pusha projektet till ett GitHub-repository.
2. Gå till **Cloudflare Dashboard → Workers & Pages → Create → Workers → Connect to Git** och välj ditt repository.
3. Ange följande inställningar:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
4. Öppna Worker-projektet i Cloudflare, gå till **Settings → Variables and Secrets** och lägg till:
   - Namn: `TRAFIKVERKET_API_KEY` (Secret) – din API-nyckel från Trafikverket
   - Namn: `GOOGLE_TRANSLATE_API_KEY` (valfri Secret) – Google Cloud Translation API-nyckel för översättning av fria avvikelsetexter till engelska
5. Publicera om (eller pusha en commit) så att realtidsdata aktiveras.

## 2. Publicera direkt via terminal (Wrangler CLI)

```bash
npm install
npx wrangler login
npx wrangler secret put TRAFIKVERKET_API_KEY
npm run cf:deploy
```

## 3. Testa Cloudflare-körning lokalt

1. Kopiera `.dev.vars.example` till `.dev.vars` och fyll i `TRAFIKVERKET_API_KEY`.
2. Kör:

```bash
npm run cf:dev
```

## 4. Aktivera permanent översättningscache (Cloudflare KV, valfritt)

För att slippa översätta samma unika Trafikverket-texter flera gånger mellan omstarter och Worker-instanser:

1. Skapa ett KV namespace via terminalen:
   ```bash
   npx wrangler kv namespace create TRANSLATION_CACHE
   ```
   (eller i Cloudflare Dashboard under **Storage & Databases → KV**).
2. Lägg till den returnerade `kv_namespaces`-blocket i `wrangler.jsonc` med namnet `TRANSLATION_CACHE` och ditt namespace-ID (eller koppla bindningen under **Settings → Bindings** i Cloudflare Dashboard).
3. Översättningar lagras sedan automatiskt i KV i 30 dagar. Lokalt här i AI Studio simuleras samma gränssnitt automatiskt via en filbaserad cache i `.data/translation-cache.json`.

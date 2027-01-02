import {
  SWEDISH_STATIONS,
  findClosestStation,
  calculateDistanceKm,
  getStationBySignature,
} from '../data/swedishStations.ts';
import type {
  TrainAnnouncement,
  BoardResponse,
  Station,
  TrainStop,
  TrainRouteResponse,
  StationTrafficStatus,
} from '../types/railway.ts';
import { translateRailwayPhraseToEnglish } from '../data/railwayGlossary.ts';

export interface TranslationKV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface ApiEnv {
  trafikverketApiKey?: string;
  googleTranslateApiKey?: string;
  translationCache?: TranslationKV;
}

const MAX_TRANSLATION_CACHE_ENTRIES = 1000;
const MAX_TRANSLATE_BATCH_SIZE = 50;
const MAX_TRANSLATE_ITEM_LENGTH = 500;
const MAX_TRANSLATE_TOTAL_CHARS = 4000;
const PERSISTENT_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const MAX_KV_LOOKUPS_PER_REQUEST = 20;

const translationCache = new Map<string, string>();

async function makeTranslationCacheKey(text: string): Promise<string> {
  const normalized = text.trim();
  const encoder = new TextEncoder();
  const data = encoder.encode(`sv:en:${normalized}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest).slice(0, 16);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `tr:en:${hex}`;
}

function getCachedTranslation(key: string): string | undefined {
  const value = translationCache.get(key);
  if (value !== undefined) {
    // Refresh insertion order for basic LRU eviction
    translationCache.delete(key);
    translationCache.set(key, value);
  }
  return value;
}

function setCachedTranslation(key: string, value: string): void {
  if (translationCache.has(key)) {
    translationCache.delete(key);
  } else if (translationCache.size >= MAX_TRANSLATION_CACHE_ENTRIES) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey !== undefined) {
      translationCache.delete(oldestKey);
    }
  }
  translationCache.set(key, value);
}

/**
 * Translate Swedish railway texts to English using:
 * 1. Deterministic railway glossary & regex templates (free, instant)
 * 2. Bounded in-memory LRU cache (free, instant)
 * 3. Optional persistent KV cache (Cloudflare KV in prod, local JSON file in dev)
 * 4. Google Cloud Translation API v2 via x-goog-api-key header (optional)
 * Always falls back gracefully to original text if key is missing or API fails.
 */
async function translateTextsToEnglish(
  texts: string[],
  googleTranslateApiKey?: string,
  persistentKv?: TranslationKV
): Promise<{ results: string[]; usedGoogleApi: boolean }> {
  if (texts.length === 0) {
    return { results: [], usedGoogleApi: false };
  }

  const results = new Array<string>(texts.length);
  const pendingUnique = new Map<string, number[]>();

  for (let i = 0; i < texts.length; i++) {
    const raw = texts[i];
    if (typeof raw !== 'string') {
      results[i] = '';
      continue;
    }
    const trimmed = raw.trim();
    if (!trimmed || /^[\d\s:.,/-]+$/.test(trimmed)) {
      results[i] = raw;
      continue;
    }

    const glossaryHit = translateRailwayPhraseToEnglish(trimmed);
    if (glossaryHit.translated) {
      results[i] = glossaryHit.text;
      continue;
    }

    const cached = getCachedTranslation(trimmed);
    if (cached !== undefined) {
      results[i] = cached;
      continue;
    }

    results[i] = raw;
    if (trimmed.length <= MAX_TRANSLATE_ITEM_LENGTH) {
      const indices = pendingUnique.get(trimmed) || [];
      indices.push(i);
      pendingUnique.set(trimmed, indices);
    }
  }

  // Check persistent KV cache for any phrases not yet in memory
  const kvKeyByText = new Map<string, string>();
  if (persistentKv && pendingUnique.size > 0) {
    const lookupCandidates = Array.from(pendingUnique.keys()).slice(0, MAX_KV_LOOKUPS_PER_REQUEST);
    await Promise.all(
      lookupCandidates.map(async (original) => {
        try {
          const kvKey = await makeTranslationCacheKey(original);
          kvKeyByText.set(original, kvKey);
          const stored = await persistentKv.get(kvKey);
          if (typeof stored === 'string' && stored.trim()) {
            const cleanStored = stored.trim();
            setCachedTranslation(original, cleanStored);
            const targetIndices = pendingUnique.get(original);
            if (targetIndices) {
              for (const idx of targetIndices) {
                results[idx] = cleanStored;
              }
            }
            pendingUnique.delete(original);
          }
        } catch (err) {
          console.warn('[Translation KV Read Error]', err instanceof Error ? err.message : 'unknown');
        }
      })
    );
  }

  let usedGoogleApi = false;
  const cleanKey = googleTranslateApiKey?.trim();
  if (cleanKey && pendingUnique.size > 0) {
    const uniqueTexts = Array.from(pendingUnique.keys());
    const batches: string[][] = [];
    let currentBatch: string[] = [];
    let currentChars = 0;

    for (const item of uniqueTexts) {
      if (
        currentBatch.length >= MAX_TRANSLATE_BATCH_SIZE ||
        (currentBatch.length > 0 && currentChars + item.length > MAX_TRANSLATE_TOTAL_CHARS)
      ) {
        batches.push(currentBatch);
        currentBatch = [];
        currentChars = 0;
      }
      if (currentChars + item.length <= MAX_TRANSLATE_TOTAL_CHARS) {
        currentBatch.push(item);
        currentChars += item.length;
      }
    }
    if (currentBatch.length > 0) {
      batches.push(currentBatch);
    }

    const kvWrites: Promise<void>[] = [];
    // Cap upstream calls per request so Cloudflare Workers stay well inside subrequest limits
    const cappedBatches = batches.slice(0, 3);
    for (const batch of cappedBatches) {
      try {
        const resp = await fetch('https://translation.googleapis.com/language/translate/v2', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'x-goog-api-key': cleanKey,
          },
          body: JSON.stringify({
            q: batch,
            source: 'sv',
            target: 'en',
            format: 'text',
          }),
        });

        if (!resp.ok) {
          console.warn(`[Google Translate API] HTTP ${resp.status}`);
          continue;
        }

        const data = (await resp.json()) as {
          data?: { translations?: Array<{ translatedText?: string }> };
        };
        const translations = data?.data?.translations;
        if (!Array.isArray(translations)) continue;

        usedGoogleApi = true;
        for (let j = 0; j < batch.length; j++) {
          const original = batch[j];
          const translated = translations[j]?.translatedText;
          if (typeof translated === 'string' && translated.trim()) {
            const cleanTranslated = translated.trim();
            setCachedTranslation(original, cleanTranslated);
            const targetIndices = pendingUnique.get(original);
            if (targetIndices) {
              for (const idx of targetIndices) {
                results[idx] = cleanTranslated;
              }
            }

            if (persistentKv && kvWrites.length < MAX_KV_LOOKUPS_PER_REQUEST) {
              const knownKey = kvKeyByText.get(original);
              kvWrites.push(
                (async () => {
                  try {
                    const kvKey = knownKey || (await makeTranslationCacheKey(original));
                    await persistentKv.put(kvKey, cleanTranslated, {
                      expirationTtl: PERSISTENT_TTL_SECONDS,
                    });
                  } catch (err) {
                    console.warn(
                      '[Translation KV Write Error]',
                      err instanceof Error ? err.message : 'unknown'
                    );
                  }
                })()
              );
            }
          }
        }
      } catch (err) {
        console.warn('[Google Translate API Error]', err instanceof Error ? err.message : 'unknown');
      }
    }

    if (kvWrites.length > 0) {
      await Promise.all(kvWrites);
    }
  }

  return { results, usedGoogleApi };
}

// Station signature to human-readable name lookup & set of advertised passenger stations
const stationLookup = new Map<string, string>();
const stationCoordLookup = new Map<string, { latitude: number; longitude: number }>();
const advertisedStationSignatures = new Set<string>();
let hasLiveAdvertisedStations = false;

SWEDISH_STATIONS.forEach((s) => {
  const sigLower = s.signature.toLowerCase();
  stationLookup.set(sigLower, s.shortName || s.name);
  stationCoordLookup.set(sigLower, { latitude: s.latitude, longitude: s.longitude });
  advertisedStationSignatures.add(sigLower);
});

function getStationName(sig: string): string {
  return stationLookup.get(sig.toLowerCase()) || sig;
}

function escapeXml(unsafe: string): string {
  return unsafe.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case "'":
        return '&apos;';
      case '"':
        return '&quot;';
      default:
        return c;
    }
  });
}

function jsonResponse(data: unknown, status = 200, cacheControl = 'no-store'): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
    },
  });
}

// Format Swedish operators and lines by station region
function getOperatorForStation(
  stationSig: string,
  index: number
): { operator: string; product: string; prefix: string } {
  const sig = stationSig.toLowerCase();

  // Stockholm
  if (['cst', 'sci', 'sod', 'sst', 'äs', 'flb', 'sol', 'mr', 'uv', 'sub', 'arnc'].includes(sig)) {
    const list = [
      { operator: 'SJ AB', product: 'SJ Snabbtåg X2000', prefix: 'SJ' },
      { operator: 'SL Pendeltåg', product: 'Pendeltåg Linje 43', prefix: 'SL' },
      { operator: 'Mälartåg', product: 'Mälartåg Dubbeldäckare', prefix: 'MÄL' },
      { operator: 'MTRX', product: 'MTRX Snabbgående', prefix: 'MTR' },
      { operator: 'SJ AB', product: 'SJ Regional', prefix: 'SJ' },
      { operator: 'SL Pendeltåg', product: 'Pendeltåg Linje 40', prefix: 'SL' },
      { operator: 'Arlanda Express', product: 'Flygtåg Arlanda Express', prefix: 'AEX' },
      { operator: 'Snälltåget', product: 'Snälltåget Fjärrtåg', prefix: 'ST' },
    ];
    return list[index % list.length];
  }

  // Gothenburg & West
  if (['g', 'mnd', 'kb', 'vb', 'fk', 'hr', 'a', 'thn', 'vg'].includes(sig)) {
    const list = [
      { operator: 'Västtrafik', product: 'Västtågen Regional', prefix: 'VÄST' },
      { operator: 'SJ AB', product: 'SJ Snabbtåg', prefix: 'SJ' },
      { operator: 'Öresundståg', product: 'Öresundståg Kust till Kust', prefix: 'ÖT' },
      { operator: 'MTRX', product: 'MTRX', prefix: 'MTR' },
      { operator: 'Västtrafik', product: 'Västtågen Pendeltåg', prefix: 'VÄST' },
      { operator: 'SJ AB', product: 'SJ Regional', prefix: 'SJ' },
    ];
    return list[index % list.length];
  }

  // Malmö & Skåne
  if (['m', 'trg', 'hll', 'lu', 'hb', 'cr', 'y', 'trb', 'lk', 'kg', 'e', 'hö'].includes(sig)) {
    const list = [
      { operator: 'Öresundståg', product: 'Öresundståg Öresundspendeln', prefix: 'ÖT' },
      { operator: 'Pågatågen', product: 'Pågatågen Skånetrafiken', prefix: 'PÅG' },
      { operator: 'SJ AB', product: 'SJ Snabbtåg', prefix: 'SJ' },
      { operator: 'Snälltåget', product: 'Snälltåget', prefix: 'ST' },
      { operator: 'Pågatågen', product: 'Pågatågen Express', prefix: 'PÅG' },
    ];
    return list[index % list.length];
  }

  // Default Swedish mixed network
  const defaultList = [
    { operator: 'SJ AB', product: 'SJ Regional', prefix: 'SJ' },
    { operator: 'SJ AB', product: 'SJ Snabbtåg', prefix: 'SJ' },
    { operator: 'Mälartåg', product: 'Mälartåg', prefix: 'MÄL' },
    { operator: 'Tåg i Bergslagen', product: 'TiB Regionaltåg', prefix: 'TiB' },
    { operator: 'Västtågen', product: 'Västtågen', prefix: 'VÄST' },
    { operator: 'Vy Tåg', product: 'Vy Nattåg', prefix: 'VY' },
  ];
  return defaultList[index % defaultList.length];
}

// Generate realistic simulated real-time Swedish train announcements
function generateRealisticAnnouncements(
  station: Station,
  activityType: 'Avgang' | 'Ankomst'
): TrainAnnouncement[] {
  const now = new Date();
  const announcements: TrainAnnouncement[] = [];

  const standardHubs = SWEDISH_STATIONS.filter((s) => s.signature !== station.signature);
  const preferredDestinations = standardHubs.slice(0, 16);

  const baseTracks = station.isMajorHub
    ? ['1', '2', '3', '4', '5', '6', '7', '8', '10', '11', '12', '14', '16', '18']
    : ['1', '2', '3', '4'];

  const minuteOffsets = [3, 7, 12, 18, 25, 32, 40, 48, 56, 65, 75, 88, 102, 120];

  for (let i = 0; i < minuteOffsets.length; i++) {
    const offset = minuteOffsets[i];
    const advertisedDate = new Date(now.getTime() + offset * 60 * 1000);
    const op = getOperatorForStation(station.signature, i);
    const trainNum = Math.floor(100 + ((i * 47 + station.signature.charCodeAt(0) * 13) % 890));
    const trainIdent = `${op.prefix} ${trainNum}`;

    const destStation = preferredDestinations[i % preferredDestinations.length];
    const originStation = preferredDestinations[(i + 3) % preferredDestinations.length];

    const standardTrack = baseTracks[i % baseTracks.length];
    let currentTrack = standardTrack;
    let originalTrack: string | undefined = undefined;
    let trackChanged = false;

    let delayMinutes = 0;
    let estimatedTime: string | undefined = undefined;
    let actualTime: string | undefined = undefined;
    let canceled = false;
    let status: TrainAnnouncement['status'] = 'ON_TIME';
    const deviations: { code?: string; description: string }[] = [];

    if (i === 2) {
      trackChanged = true;
      originalTrack = standardTrack;
      const altTrack = baseTracks[(i + 3) % baseTracks.length] + 'b';
      currentTrack = altTrack;
      deviations.push({
        code: 'Spårändrat',
        description: `Spårändrat! Tåget avgår nu från spår ${currentTrack} (Tidigare spår ${originalTrack})`,
      });
      status = 'TRACK_CHANGED';
    }

    if (i === 4) {
      delayMinutes = 14;
      const estDate = new Date(advertisedDate.getTime() + delayMinutes * 60 * 1000);
      estimatedTime = estDate.toISOString();
      deviations.push({
        code: 'Försenad',
        description: `Försenad ca ${delayMinutes} minuter på grund av signalfel vid banarbete`,
      });
      status = 'DELAYED';
    }

    if (i === 6) {
      delayMinutes = 8;
      const estDate = new Date(advertisedDate.getTime() + delayMinutes * 60 * 1000);
      estimatedTime = estDate.toISOString();
      trackChanged = true;
      originalTrack = standardTrack;
      currentTrack = baseTracks[(i + 2) % baseTracks.length];
      deviations.push({
        code: 'Spårändrat',
        description: `Spårändring från spår ${originalTrack} till spår ${currentTrack}`,
      });
      deviations.push({
        code: 'Försenad',
        description: `Ny beräknad tid +${delayMinutes} min pga mötande tåg`,
      });
      status = 'TRACK_CHANGED';
    }

    if (i === 8) {
      canceled = true;
      status = 'CANCELLED';
      deviations.push({
        code: 'Inställt',
        description: 'Inställd avgång pga vagnbrist. Resande hänvisas till nästa ordinarie avgång.',
      });
    }

    if (i === 10) {
      delayMinutes = 5;
      const estDate = new Date(advertisedDate.getTime() + delayMinutes * 60 * 1000);
      estimatedTime = estDate.toISOString();
      deviations.push({
        code: 'Kort tåg',
        description: 'Kort tåg: Vagnar 1–4. Resande med platsbiljett i vagn 5–8 ombeds kontakta tågvärd.',
      });
      status = 'DELAYED';
    }

    if (!canceled && !trackChanged && delayMinutes === 0) {
      if (offset < 0) {
        status = activityType === 'Avgang' ? 'DEPARTED' : 'ARRIVED';
        actualTime = advertisedDate.toISOString();
      } else if (offset <= 3) {
        status = 'BOARDING';
      }
    }

    const viaCandidates = preferredDestinations.slice(i + 1, i + 3);
    const viaLocations = viaCandidates.map((v) => ({
      signature: v.signature,
      name: v.shortName || v.name,
    }));

    announcements.push({
      id: `train-${station.signature}-${i}-${trainNum}`,
      locationSignature: station.signature,
      trainIdent,
      trainNumber: String(trainNum),
      operator: op.operator,
      productName: op.product,
      activityType,
      advertisedTime: advertisedDate.toISOString(),
      estimatedTime,
      actualTime,
      track: currentTrack,
      originalTrack,
      trackChanged,
      fromLocation: [
        {
          signature: activityType === 'Avgang' ? station.signature : originStation.signature,
          name: activityType === 'Avgang' ? station.shortName : originStation.shortName,
        },
      ],
      toLocation: [
        {
          signature: activityType === 'Avgang' ? destStation.signature : station.signature,
          name: activityType === 'Avgang' ? destStation.shortName : station.shortName,
        },
      ],
      viaLocations,
      canceled,
      deviations,
      status,
      delayMinutes,
      otherInformation: [
        'Bokningsbart via sj.se / app',
        'Bistro och rullstolslyft finns ombord',
      ],
    });
  }

  return announcements;
}

// Filter departure announcements to only those passing any of filterStations strictly AFTER departing current station
async function filterDeparturesPassingStations(
  rawDepartures: any[],
  filterStations: string[],
  apiKey: string
): Promise<any[]> {
  if (rawDepartures.length === 0 || filterStations.length === 0) {
    return rawDepartures;
  }

  const filterSet = new Set(filterStations.map((s) => s.toLowerCase()));
  const candidates = rawDepartures;
  const uniqueTrainNums = Array.from(
    new Set(
      candidates
        .map((r) => r.AdvertisedTrainIdent)
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    )
  );

  if (uniqueTrainNums.length === 0) {
    return [];
  }

  const useLocationXmlFilter = filterStations.length <= 25;
  const locationXml = useLocationXmlFilter
    ? filterStations.length === 1
      ? `<EQ name="LocationSignature" value="${escapeXml(filterStations[0])}" />`
      : `<OR>${filterStations.map((s) => `<EQ name="LocationSignature" value="${escapeXml(s)}" />`).join('')}</OR>`
    : '';

  const chunkSize = useLocationXmlFilter ? 40 : 15;
  const chunks: string[][] = [];
  for (let i = 0; i < uniqueTrainNums.length; i += chunkSize) {
    chunks.push(uniqueTrainNums.slice(i, i + chunkSize));
  }

  const allStopRecords: any[] = [];
  await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const trainXml =
          chunk.length === 1
            ? `<EQ name="AdvertisedTrainIdent" value="${escapeXml(chunk[0])}" />`
            : `<OR>${chunk.map((n) => `<EQ name="AdvertisedTrainIdent" value="${escapeXml(n)}" />`).join('')}</OR>`;

        const filterUpperIso = new Date(Date.now() + 66 * 3600 * 1000).toISOString();
        const xmlQuery = `
          <REQUEST>
            <LOGIN authenticationkey="${apiKey}" />
            <QUERY objecttype="TrainAnnouncement" schemaversion="1.8">
              <FILTER>
                <AND>
                  ${locationXml}
                  ${trainXml}
                  <GT name="AdvertisedTimeAtLocation" value="$dateadd(-00:45:00)" />
                  <LT name="AdvertisedTimeAtLocation" value="${filterUpperIso}" />
                </AND>
              </FILTER>
            </QUERY>
          </REQUEST>
        `.trim();

        const resp = await fetch('https://api.trafikinfo.trafikverket.se/v2/data.json', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/xml',
            Accept: 'application/json',
          },
          body: xmlQuery,
        });

        if (!resp.ok) {
          console.warn(`[Trafikverket Filter] HTTP ${resp.status}: ${resp.statusText}`);
          return;
        }
        const json = (await resp.json()) as any;
        const result = json?.RESPONSE?.RESULT?.[0];
        if (result?.ERROR) {
          console.warn('[Trafikverket Filter Error]', result.ERROR);
          return;
        }
        const items = result?.TrainAnnouncement;
        if (Array.isArray(items)) {
          allStopRecords.push(...items);
        }
      } catch (err) {
        console.warn('[Trafikverket Filter Batch Error]', err);
      }
    })
  );

  const stopsByTrain = new Map<string, any[]>();
  for (const rec of allStopRecords) {
    if (!rec.LocationSignature || !filterSet.has(rec.LocationSignature.toLowerCase())) {
      continue;
    }
    const ident = rec.AdvertisedTrainIdent;
    if (!ident) continue;
    const list = stopsByTrain.get(ident) || [];
    list.push(rec);
    stopsByTrain.set(ident, list);
  }

  return candidates.filter((depRaw) => {
    const ident = depRaw.AdvertisedTrainIdent;
    if (!ident) return false;
    const matchingStops = stopsByTrain.get(ident);
    if (!matchingStops || matchingStops.length === 0) return false;

    const depTimeMs = depRaw.AdvertisedTimeAtLocation
      ? new Date(depRaw.AdvertisedTimeAtLocation).getTime()
      : 0;
    const depSchedMs = depRaw.ScheduledDepartureDateTime
      ? new Date(depRaw.ScheduledDepartureDateTime).getTime()
      : null;

    return matchingStops.some((stopRaw) => {
      if (!stopRaw.AdvertisedTimeAtLocation) return false;
      const stopTimeMs = new Date(stopRaw.AdvertisedTimeAtLocation).getTime();

      if (stopTimeMs <= depTimeMs) return false;

      if (depSchedMs !== null && stopRaw.ScheduledDepartureDateTime) {
        const stopSchedMs = new Date(stopRaw.ScheduledDepartureDateTime).getTime();
        if (Math.abs(stopSchedMs - depSchedMs) > 60000) return false;
      } else if (stopTimeMs - depTimeMs > 18 * 3600 * 1000) {
        return false;
      }

      if (!depRaw.Canceled && stopRaw.Canceled) {
        return false;
      }

      return true;
    });
  });
}

interface CachedTrainMessage {
  id: string;
  headline: string;
  description: string;
  affectedSignatures: Set<string>;
}

let cachedTrainMessages: CachedTrainMessage[] = [];
let lastTrainMessagesFetchTime = 0;

async function getOrFetchTrainMessages(apiKey?: string): Promise<CachedTrainMessage[]> {
  if (!apiKey) return [];
  const now = Date.now();
  if (now - lastTrainMessagesFetchTime < 60000) {
    return cachedTrainMessages;
  }

  try {
    const xmlQuery = `
      <REQUEST>
        <LOGIN authenticationkey="${apiKey}" />
        <QUERY objecttype="TrainMessage" schemaversion="1.7">
          <FILTER>
            <EQ name="Deleted" value="false" />
          </FILTER>
        </QUERY>
      </REQUEST>
    `.trim();

    const response = await fetch('https://api.trafikinfo.trafikverket.se/v2/data.json', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/xml',
        Accept: 'application/json',
      },
      body: xmlQuery,
    });

    if (response.ok) {
      const json = (await response.json()) as any;
      const rawMessages = json?.RESPONSE?.RESULT?.[0]?.TrainMessage;
      if (Array.isArray(rawMessages)) {
        const parsed: CachedTrainMessage[] = [];
        for (const msg of rawMessages) {
          if (msg.Deleted) continue;
          if (msg.EndDateTime && new Date(msg.EndDateTime).getTime() < now) continue;

          const affectedSignatures = new Set<string>();
          if (Array.isArray(msg.AffectedLocation)) {
            for (const loc of msg.AffectedLocation) {
              const sig = typeof loc === 'string' ? loc : loc?.LocationSignature;
              if (sig) affectedSignatures.add(sig.toLowerCase());
            }
          }
          if (affectedSignatures.size === 0) continue;

          const rawHeader = (msg.Header || '').trim();
          const rawDesc = (msg.ExternalDescription || '').trim();
          const firstSentence = rawDesc.split(/(?<=[.!?])\s+/)[0]?.trim() || rawDesc;
          const headline = rawHeader || firstSentence;
          if (!headline) continue;

          parsed.push({
            id: msg.EventId || msg.Id || String(parsed.length),
            headline,
            description: rawDesc || rawHeader,
            affectedSignatures,
          });
        }
        cachedTrainMessages = parsed;
        lastTrainMessagesFetchTime = now;
        return parsed;
      }
    }
  } catch (err) {
    console.warn('[Trafikverket TrainMessage Error]', err);
  }

  return cachedTrainMessages;
}

function getAnnouncementMetrics(raw: any): {
  canceled: boolean;
  delayMinutes: number;
  trackChanged: boolean;
} {
  const canceled = Boolean(raw.Canceled);
  const rawDeviations: any[] = Array.isArray(raw.Deviation) ? raw.Deviation : [];
  const hasTrackChangeInDev = rawDeviations.some((d: any) => {
    const desc = (d?.Description || (typeof d === 'string' ? d : '')).toLowerCase();
    const code = (d?.Code || '').toLowerCase();
    return desc.includes('spår') || code.includes('spår');
  });

  let originalTrack = false;
  for (const d of rawDeviations) {
    const desc = d?.Description || (typeof d === 'string' ? d : '');
    if (/(?:tidigare|ursprungligt)\s+spår\s*([0-9a-zA-Z]+)/i.test(desc)) {
      originalTrack = true;
      break;
    }
  }
  const trackChanged = Boolean(originalTrack || hasTrackChangeInDev);

  let delayMinutes = 0;
  if (raw.EstimatedTimeAtLocation && raw.AdvertisedTimeAtLocation) {
    const diffMs =
      new Date(raw.EstimatedTimeAtLocation).getTime() -
      new Date(raw.AdvertisedTimeAtLocation).getTime();
    delayMinutes = Math.max(0, Math.round(diffMs / (60 * 1000)));
  }

  return { canceled, delayMinutes, trackChanged };
}

function buildTrafficStatus(
  items: { canceled: boolean; delayMinutes: number; trackChanged: boolean }[],
  stationMessages: CachedTrainMessage[],
  lang: 'sv' | 'en' = 'sv'
): StationTrafficStatus {
  const isEn = lang === 'en';
  let canceledCount = 0;
  let delayedCount = 0;
  let trackChangedCount = 0;
  let maxDelayMinutes = 0;

  for (const item of items) {
    if (item.canceled) {
      canceledCount++;
    } else {
      if (item.delayMinutes >= 3) {
        delayedCount++;
        if (item.delayMinutes > maxDelayMinutes) {
          maxDelayMinutes = item.delayMinutes;
        }
      }
      if (item.trackChanged) {
        trackChangedCount++;
      }
    }
  }

  const messageCount = stationMessages.length;

  const summaryParts: string[] = [];
  if (canceledCount > 0) {
    summaryParts.push(
      isEn
        ? canceledCount === 1
          ? '1 cancelled train'
          : `${canceledCount} cancelled trains`
        : canceledCount === 1
        ? '1 inställt tåg'
        : `${canceledCount} inställda tåg`
    );
  }
  if (delayedCount > 0) {
    summaryParts.push(
      isEn
        ? delayedCount === 1
          ? '1 delayed train'
          : `${delayedCount} delayed trains`
        : delayedCount === 1
        ? '1 försenat tåg'
        : `${delayedCount} försenade tåg`
    );
  }
  if (trackChangedCount > 0 && summaryParts.length < 2) {
    summaryParts.push(
      isEn
        ? trackChangedCount === 1
          ? '1 platform change'
          : `${trackChangedCount} platform changes`
        : trackChangedCount === 1
        ? '1 spårändring'
        : `${trackChangedCount} spårändringar`
    );
  }

  if (messageCount > 0 || canceledCount > 0 || delayedCount >= 3 || maxDelayMinutes >= 15) {
    const detail =
      stationMessages[0]?.headline ||
      (summaryParts.length > 0 ? summaryParts.join(', ') : undefined);
    return {
      level: 'DISRUPTION',
      label: isEn ? 'Service disruptions' : 'Trafikstörningar',
      detail,
      delayedCount,
      canceledCount,
      trackChangedCount,
      messageCount,
    };
  }

  if (delayedCount > 0 || trackChangedCount > 0) {
    return {
      level: 'MINOR',
      label: isEn
        ? delayedCount > 0
          ? 'Minor delays'
          : 'Platform changes'
        : delayedCount > 0
        ? 'Vissa förseningar'
        : 'Spårändringar',
      detail: summaryParts.length > 0 ? summaryParts.join(', ') : undefined,
      delayedCount,
      canceledCount,
      trackChangedCount,
      messageCount,
    };
  }

  return {
    level: 'NORMAL',
    label: isEn ? 'Normal service' : 'Normal trafik',
    delayedCount: 0,
    canceledCount: 0,
    trackChangedCount: 0,
    messageCount: 0,
  };
}

async function fetchTrafikverketData(
  stationSig: string,
  activityType: 'Avgang' | 'Ankomst',
  apiKey: string,
  filterStations: string[] = []
): Promise<{
  announcements: TrainAnnouncement[];
  nearTermMetrics: { canceled: boolean; delayMinutes: number; trackChanged: boolean }[];
} | null> {
  try {
    const upperBoundIso = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    const xmlQuery = `
      <REQUEST>
        <LOGIN authenticationkey="${apiKey}" />
        <QUERY objecttype="TrainAnnouncement" schemaversion="1.8" orderby="AdvertisedTimeAtLocation">
          <FILTER>
            <AND>
              <EQ name="LocationSignature" value="${escapeXml(stationSig)}" />
              <EQ name="ActivityType" value="${activityType}" />
              <GT name="AdvertisedTimeAtLocation" value="$dateadd(-00:45:00)" />
              <LT name="AdvertisedTimeAtLocation" value="${upperBoundIso}" />
            </AND>
          </FILTER>
        </QUERY>
      </REQUEST>
    `.trim();

    const response = await fetch('https://api.trafikinfo.trafikverket.se/v2/data.json', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/xml',
        Accept: 'application/json',
      },
      body: xmlQuery,
    });

    if (!response.ok) {
      console.warn(`[Trafikverket API] HTTP ${response.status}: ${response.statusText}`);
      return null;
    }

    const json = (await response.json()) as any;
    const result = json?.RESPONSE?.RESULT?.[0];

    if (result?.ERROR) {
      console.warn(`[Trafikverket API Error] ${result.ERROR.MESSAGE}`);
      return null;
    }

    const rawList = result?.TrainAnnouncement;
    if (!Array.isArray(rawList)) {
      return { announcements: [], nearTermMetrics: [] };
    }

    const nowMs = Date.now();

    let announcementsRaw = rawList.filter((raw: any) => {
      if (raw.Deleted) {
        return false;
      }

      if (raw.LocationSignature && raw.LocationSignature.toLowerCase() !== stationSig.toLowerCase()) {
        return false;
      }

      if (raw.TimeAtLocation) {
        return false;
      }

      const advertisedMs = raw.AdvertisedTimeAtLocation
        ? new Date(raw.AdvertisedTimeAtLocation).getTime()
        : 0;
      const estimatedMs = raw.EstimatedTimeAtLocation
        ? new Date(raw.EstimatedTimeAtLocation).getTime()
        : 0;
      const effectiveMs = estimatedMs || advertisedMs;

      if (raw.Canceled) {
        return advertisedMs >= nowMs;
      }

      return effectiveMs >= nowMs;
    });

    const threeHoursMs = nowMs + 3 * 60 * 60 * 1000;
    const nearTermMetrics = announcementsRaw
      .filter((raw: any, idx: number) => {
        if (idx < 10) return true;
        const advMs = raw.AdvertisedTimeAtLocation
          ? new Date(raw.AdvertisedTimeAtLocation).getTime()
          : 0;
        return advMs <= threeHoursMs;
      })
      .map(getAnnouncementMetrics);

    if (activityType === 'Avgang' && filterStations.length > 0) {
      announcementsRaw = await filterDeparturesPassingStations(
        announcementsRaw,
        filterStations,
        apiKey
      );
    }

    const announcements: TrainAnnouncement[] = announcementsRaw.map((raw: any, index: number) => {
      const trainNumber = raw.AdvertisedTrainIdent || `${index + 1}`;
      const advertisedTime = raw.AdvertisedTimeAtLocation;
      const estimatedTime = raw.EstimatedTimeAtLocation;
      const actualTime = raw.TimeAtLocation;
      const track = raw.TrackAtLocation || '-';
      const canceled = Boolean(raw.Canceled);

      let productName = 'Tåg';
      if (Array.isArray(raw.ProductInformation) && raw.ProductInformation.length > 0) {
        const p = raw.ProductInformation[0];
        productName = typeof p === 'string' ? p : p?.Description || p?.Code || 'Tåg';
      }

      const operator = raw.InformationOwner || raw.Operator || productName || 'Trafikverket';

      let trainIdent = trainNumber;
      if (
        productName &&
        productName !== 'Tåg' &&
        !trainNumber.toLowerCase().includes(productName.toLowerCase())
      ) {
        trainIdent = `${productName} ${trainNumber}`;
      } else if (
        operator &&
        !operator.toLowerCase().includes('trafikverket') &&
        !trainNumber.toLowerCase().includes(operator.toLowerCase())
      ) {
        const shortOp = operator.includes('SJ') ? 'SJ' : operator.split(' ')[0];
        trainIdent = `${shortOp} ${trainNumber}`;
      }

      const rawDeviations: any[] = Array.isArray(raw.Deviation) ? raw.Deviation : [];
      const deviations: { code?: string; description: string }[] = rawDeviations.map((d: any) => ({
        code: d?.Code || (typeof d === 'string' ? d : undefined),
        description: d?.Description || (typeof d === 'string' ? d : String(d)),
      }));

      const hasTrackChangeInDev = deviations.some(
        (d) =>
          d.description.toLowerCase().includes('spår') ||
          (d.code && d.code.toLowerCase().includes('spår'))
      );

      let originalTrack: string | undefined = undefined;
      for (const d of deviations) {
        const match = d.description.match(
          /(?:tidigare|ursprungligt|ordinarie|från)\s+spår\s*([0-9a-zA-Z]+)/i
        );
        if (match) {
          originalTrack = match[1];
          break;
        }
      }
      const trackChanged = Boolean(originalTrack || hasTrackChangeInDev);

      let delayMinutes = 0;
      if (estimatedTime && advertisedTime) {
        const diffMs = new Date(estimatedTime).getTime() - new Date(advertisedTime).getTime();
        delayMinutes = Math.max(0, Math.round(diffMs / (60 * 1000)));
      }

      let status: TrainAnnouncement['status'] = 'ON_TIME';
      if (canceled) {
        status = 'CANCELLED';
      } else if (trackChanged) {
        status = 'TRACK_CHANGED';
      } else if (delayMinutes >= 3) {
        status = 'DELAYED';
      } else if (actualTime) {
        status = activityType === 'Avgang' ? 'DEPARTED' : 'ARRIVED';
      }

      const toLocations: { signature: string; name: string }[] = (raw.ToLocation || [])
        .map((t: any) => {
          const sig = typeof t === 'string' ? t : t?.LocationName || '';
          return { signature: sig, name: getStationName(sig) };
        })
        .filter((t: any) => Boolean(t.signature));

      const fromLocations: { signature: string; name: string }[] = (raw.FromLocation || [])
        .map((f: any) => {
          const sig = typeof f === 'string' ? f : f?.LocationName || '';
          return { signature: sig, name: getStationName(sig) };
        })
        .filter((f: any) => Boolean(f.signature));

      const viaLocations: { signature: string; name: string }[] = (
        activityType === 'Avgang' ? raw.ViaToLocation || [] : raw.ViaFromLocation || []
      )
        .map((v: any) => {
          const sig = typeof v === 'string' ? v : v?.LocationName || '';
          return { signature: sig, name: getStationName(sig) };
        })
        .filter((v: any) => Boolean(v.signature));

      const rawOther: any[] = Array.isArray(raw.OtherInformation) ? raw.OtherInformation : [];
      const otherInformation: string[] = rawOther
        .map((o: any) => (typeof o === 'string' ? o : o?.Description || o?.Code || ''))
        .filter(Boolean);

      if (Array.isArray(raw.Booking)) {
        raw.Booking.forEach((b: any) => {
          const desc = typeof b === 'string' ? b : b?.Description;
          if (desc && !otherInformation.includes(desc)) {
            otherInformation.push(desc);
          }
        });
      }

      if (Array.isArray(raw.Service)) {
        raw.Service.forEach((s: any) => {
          const desc = typeof s === 'string' ? s : s?.Description;
          if (desc && !otherInformation.includes(desc)) {
            otherInformation.push(desc);
          }
        });
      }

      return {
        id: raw.ActivityId || `tv-${stationSig}-${index}-${trainNumber}`,
        locationSignature: raw.LocationSignature || stationSig,
        trainIdent,
        trainNumber,
        operator,
        productName,
        activityType,
        advertisedTime,
        estimatedTime,
        actualTime,
        scheduledDepartureDateTime: raw.ScheduledDepartureDateTime,
        track,
        originalTrack,
        trackChanged,
        fromLocation:
          fromLocations.length > 0
            ? fromLocations
            : [{ signature: stationSig, name: getStationName(stationSig) }],
        toLocation:
          toLocations.length > 0
            ? toLocations
            : [{ signature: 'Okänd', name: 'Okänd destination' }],
        viaLocations,
        canceled,
        deviations,
        status,
        delayMinutes,
        otherInformation,
      };
    });

    return { announcements, nearTermMetrics };
  } catch (err) {
    console.error('[Trafikverket API Exception]', err);
    return null;
  }
}

let cachedTrafikverketStations: Station[] | null = null;
let lastStationsFetchTime = 0;

async function getOrFetchStations(
  apiKey?: string
): Promise<{ stations: Station[]; source: 'live_trafikverket' | 'static' }> {
  const now = Date.now();
  if (cachedTrafikverketStations && now - lastStationsFetchTime < 3600000) {
    return { stations: cachedTrafikverketStations, source: 'live_trafikverket' };
  }

  if (apiKey) {
    try {
      const xmlQuery = `
        <REQUEST>
          <LOGIN authenticationkey="${apiKey}" />
          <QUERY objecttype="TrainStation" schemaversion="1.4">
            <INCLUDE>LocationSignature</INCLUDE>
            <INCLUDE>AdvertisedLocationName</INCLUDE>
            <INCLUDE>AdvertisedShortLocationName</INCLUDE>
            <INCLUDE>Advertised</INCLUDE>
            <INCLUDE>Geometry.WGS84</INCLUDE>
            <INCLUDE>CountyNo</INCLUDE>
          </QUERY>
        </REQUEST>
      `.trim();

      const response = await fetch('https://api.trafikinfo.trafikverket.se/v2/data.json', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/xml',
          Accept: 'application/json',
        },
        body: xmlQuery,
      });

      if (response.ok) {
        const json = (await response.json()) as any;
        const rawStations = json?.RESPONSE?.RESULT?.[0]?.TrainStation;
        if (Array.isArray(rawStations) && rawStations.length > 0) {
          const fetchedStations: Station[] = [];

          for (const raw of rawStations) {
            const signature = raw.LocationSignature;
            if (!signature) continue;

            const name = raw.AdvertisedLocationName || raw.AdvertisedShortLocationName || signature;
            const shortName = raw.AdvertisedShortLocationName || name;
            const sigLower = signature.toLowerCase();

            stationLookup.set(sigLower, shortName);

            let parsedLat: number | null = null;
            let parsedLon: number | null = null;
            if (raw.Geometry?.WGS84) {
              const match = raw.Geometry.WGS84.match(/POINT\s*\(\s*([\d.-]+)\s+([\d.-]+)\s*\)/i);
              if (match) {
                parsedLon = parseFloat(match[1]);
                parsedLat = parseFloat(match[2]);
                if (!isNaN(parsedLat) && !isNaN(parsedLon)) {
                  stationCoordLookup.set(sigLower, { latitude: parsedLat, longitude: parsedLon });
                }
              }
            }

            if (raw.Advertised !== true) {
              continue;
            }

            advertisedStationSignatures.add(sigLower);

            const lat = parsedLat ?? 59.3301;
            const lon = parsedLon ?? 18.0583;

            const isMajorHub = [
              'Cst', 'G', 'M', 'U', 'Lu', 'Lp', 'Nr', 'Ör', 'Vå', 'Hb', 'Gä', 'Suc',
              'Uå', 'Kd', 'Bs', 'Et', 'Jö', 'Hd', 'Vx', 'Thn', 'Sk', 'Hm', 'Kh', 'N', 'Le', 'Ös',
            ].includes(signature);

            fetchedStations.push({
              signature,
              name,
              shortName,
              region: raw.CountyNo ? `Län ${raw.CountyNo}` : 'Sverige',
              latitude: lat,
              longitude: lon,
              isMajorHub,
            });
          }

          if (fetchedStations.length > 0) {
            hasLiveAdvertisedStations = true;
            fetchedStations.sort((a, b) => a.name.localeCompare(b.name, 'sv'));
            cachedTrafikverketStations = fetchedStations;
            lastStationsFetchTime = now;
            return { stations: fetchedStations, source: 'live_trafikverket' };
          }
        }
      }
    } catch (err) {
      console.warn('[Trafikverket Stations Fetch Error]', err);
    }
  }

  return { stations: SWEDISH_STATIONS, source: 'static' };
}

async function fetchTrafikverketTrainRoute(
  trainNumber: string,
  scheduledDepartureDateTime: string | undefined,
  advertisedTime: string | undefined,
  apiKey: string
): Promise<{ stops: TrainStop[]; trainIdent: string; operator?: string } | null> {
  try {
    const safeTrainNum = trainNumber.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeTrainNum) return null;

    const xmlQuery = `
      <REQUEST>
        <LOGIN authenticationkey="${apiKey}" />
        <QUERY objecttype="TrainAnnouncement" schemaversion="1.8" orderby="AdvertisedTimeAtLocation">
          <FILTER>
            <AND>
              <EQ name="AdvertisedTrainIdent" value="${safeTrainNum}" />
              <GT name="AdvertisedTimeAtLocation" value="$dateadd(-12:00:00)" />
              <LT name="AdvertisedTimeAtLocation" value="$dateadd(18:00:00)" />
            </AND>
          </FILTER>
        </QUERY>
      </REQUEST>
    `.trim();

    const response = await fetch('https://api.trafikinfo.trafikverket.se/v2/data.json', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/xml',
        Accept: 'application/json',
      },
      body: xmlQuery,
    });

    if (!response.ok) {
      console.warn(`[Trafikverket Route API] HTTP ${response.status}: ${response.statusText}`);
      return null;
    }

    const json = (await response.json()) as any;
    const result = json?.RESPONSE?.RESULT?.[0];
    if (result?.ERROR) {
      console.warn(`[Trafikverket Route API Error] ${result.ERROR.MESSAGE}`);
      return null;
    }

    const rawList: any[] = Array.isArray(result?.TrainAnnouncement) ? result.TrainAnnouncement : [];
    if (rawList.length === 0) {
      return null;
    }

    let tripItems = rawList;
    if (scheduledDepartureDateTime) {
      const targetSchedMs = new Date(scheduledDepartureDateTime).getTime();
      const matchedBySched = rawList.filter(
        (r) =>
          r.ScheduledDepartureDateTime &&
          Math.abs(new Date(r.ScheduledDepartureDateTime).getTime() - targetSchedMs) < 60000
      );
      if (matchedBySched.length > 0) {
        tripItems = matchedBySched;
      }
    } else if (advertisedTime) {
      const targetAdvMs = new Date(advertisedTime).getTime();
      let closestRecord: any = null;
      let minDiff = Infinity;
      for (const r of rawList) {
        if (!r.AdvertisedTimeAtLocation) continue;
        const diff = Math.abs(new Date(r.AdvertisedTimeAtLocation).getTime() - targetAdvMs);
        if (diff < minDiff) {
          minDiff = diff;
          closestRecord = r;
        }
      }
      if (closestRecord?.ScheduledDepartureDateTime) {
        const targetSchedMs = new Date(closestRecord.ScheduledDepartureDateTime).getTime();
        const matched = rawList.filter(
          (r) =>
            r.ScheduledDepartureDateTime &&
            Math.abs(new Date(r.ScheduledDepartureDateTime).getTime() - targetSchedMs) < 60000
        );
        if (matched.length > 0) {
          tripItems = matched;
        }
      }
    }

    tripItems.sort((a, b) => {
      const timeA = a.AdvertisedTimeAtLocation ? new Date(a.AdvertisedTimeAtLocation).getTime() : 0;
      const timeB = b.AdvertisedTimeAtLocation ? new Date(b.AdvertisedTimeAtLocation).getTime() : 0;
      if (timeA !== timeB) return timeA - timeB;
      if (a.ActivityType === b.ActivityType) return 0;
      return a.ActivityType === 'Ankomst' ? -1 : 1;
    });

    const stops: TrainStop[] = [];
    for (const raw of tripItems) {
      if (raw.Deleted) continue;
      const sig = raw.LocationSignature;
      if (!sig) continue;

      if (
        raw.Advertised === false &&
        !advertisedStationSignatures.has(sig.toLowerCase()) &&
        (hasLiveAdvertisedStations || !raw.TrackAtLocation)
      ) {
        continue;
      }

      const isArrival = raw.ActivityType === 'Ankomst';
      const isDeparture = raw.ActivityType === 'Avgang';
      const track = raw.TrackAtLocation || '-';
      const canceled = Boolean(raw.Canceled);

      const lastStop = stops[stops.length - 1];
      const canMergeWithLast =
        lastStop &&
        lastStop.signature.toLowerCase() === sig.toLowerCase() &&
        ((isDeparture && !lastStop.departureTime) || (isArrival && !lastStop.arrivalTime));

      if (canMergeWithLast) {
        if (isArrival) {
          lastStop.arrivalTime = raw.AdvertisedTimeAtLocation;
          lastStop.estimatedArrival = raw.EstimatedTimeAtLocation;
          lastStop.actualArrival = raw.TimeAtLocation;
        } else if (isDeparture) {
          lastStop.departureTime = raw.AdvertisedTimeAtLocation;
          lastStop.estimatedDeparture = raw.EstimatedTimeAtLocation;
          lastStop.actualDeparture = raw.TimeAtLocation;
        }
        if (lastStop.track === '-' && track !== '-') {
          lastStop.track = track;
        }
        if (canceled) {
          lastStop.canceled = true;
        }
      } else {
        const coords = stationCoordLookup.get(sig.toLowerCase());
        stops.push({
          signature: sig,
          name: getStationName(sig),
          arrivalTime: isArrival ? raw.AdvertisedTimeAtLocation : undefined,
          estimatedArrival: isArrival ? raw.EstimatedTimeAtLocation : undefined,
          actualArrival: isArrival ? raw.TimeAtLocation : undefined,
          departureTime: isDeparture ? raw.AdvertisedTimeAtLocation : undefined,
          estimatedDeparture: isDeparture ? raw.EstimatedTimeAtLocation : undefined,
          actualDeparture: isDeparture ? raw.TimeAtLocation : undefined,
          track,
          canceled,
          isOrigin: false,
          isDestination: false,
          latitude: coords?.latitude,
          longitude: coords?.longitude,
        });
      }
    }

    if (stops.length > 0) {
      stops[0].isOrigin = true;
      stops[stops.length - 1].isDestination = true;
    }

    const first = tripItems[0];
    let productName = 'Tåg';
    if (Array.isArray(first?.ProductInformation) && first.ProductInformation.length > 0) {
      const p = first.ProductInformation[0];
      productName = typeof p === 'string' ? p : p?.Description || p?.Code || 'Tåg';
    }
    const operator = first?.InformationOwner || first?.Operator || undefined;
    const trainIdent =
      productName &&
      productName !== 'Tåg' &&
      !safeTrainNum.toLowerCase().includes(productName.toLowerCase())
        ? `${productName} ${safeTrainNum}`
        : safeTrainNum;

    return { stops, trainIdent, operator };
  } catch (err) {
    console.error('[Trafikverket Route API Exception]', err);
    return null;
  }
}

function generateSimulatedTrainRoute(
  trainNumber: string,
  fromSig: string,
  toSig: string,
  currentSig: string,
  advertisedTime?: string,
  track?: string
): TrainStop[] {
  const baseMs = advertisedTime
    ? new Date(advertisedTime).getTime()
    : Date.now() + 15 * 60 * 1000;
  const origin = getStationBySignature(fromSig) || SWEDISH_STATIONS[0];
  const dest = getStationBySignature(toSig) || SWEDISH_STATIONS[1];
  const current = getStationBySignature(currentSig) || origin;

  const intermediates = SWEDISH_STATIONS.filter(
    (s) =>
      s.signature !== origin.signature &&
      s.signature !== dest.signature &&
      s.signature !== current.signature
  ).slice(0, 2);

  const orderedStations: Station[] = [];
  orderedStations.push(origin);
  if (current.signature !== origin.signature && current.signature !== dest.signature) {
    orderedStations.push(intermediates[0], current, intermediates[1]);
  } else {
    orderedStations.push(...intermediates);
  }
  if (dest.signature !== origin.signature) {
    orderedStations.push(dest);
  }

  const currentIdx = Math.max(
    0,
    orderedStations.findIndex((s) => s.signature === current.signature)
  );

  const nowMs = Date.now();
  return orderedStations.map((st, idx) => {
    const diffMin = (idx - currentIdx) * 22;
    const arrMs = baseMs + diffMin * 60 * 1000 - 2 * 60 * 1000;
    const depMs = baseMs + diffMin * 60 * 1000;
    const isOrigin = idx === 0;
    const isDestination = idx === orderedStations.length - 1;
    const stopTrack =
      st.signature === current.signature && track
        ? track
        : String(((idx + trainNumber.charCodeAt(0)) % 6) + 1);

    const arrivalTime = isOrigin ? undefined : new Date(arrMs).toISOString();
    const departureTime = isDestination ? undefined : new Date(depMs).toISOString();

    return {
      signature: st.signature,
      name: st.shortName || st.name,
      arrivalTime,
      actualArrival: arrivalTime && arrMs <= nowMs ? arrivalTime : undefined,
      departureTime,
      actualDeparture: departureTime && depMs <= nowMs ? departureTime : undefined,
      track: stopTrack,
      canceled: false,
      isOrigin,
      isDestination,
      latitude: st.latitude,
      longitude: st.longitude,
    };
  });
}

/**
 * Runtime-agnostic Web Fetch API router for all /api/* endpoints.
 * Runs identically on Cloudflare Workers, Cloudflare Pages Functions, and Node.js.
 */
export async function handleApiRequest(
  request: Request,
  rawEnv?: string | ApiEnv
): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const env: ApiEnv = typeof rawEnv === 'string' ? { trafikverketApiKey: rawEnv } : rawEnv || {};
  const apiKey = env.trafikverketApiKey?.trim();
  const googleTranslateApiKey = env.googleTranslateApiKey?.trim();
  const translationKv = env.translationCache;

  // POST /api/translate — optional server-side Swedish -> English translation proxy
  if (pathname === '/api/translate') {
    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    let body: { texts?: unknown; target?: unknown };
    try {
      body = (await request.json()) as { texts?: unknown; target?: unknown };
    } catch {
      return jsonResponse({ error: 'Invalid JSON body' }, 400);
    }

    if (body.target !== undefined && body.target !== 'en') {
      return jsonResponse({ error: 'Only target="en" is supported' }, 400);
    }

    if (!Array.isArray(body.texts)) {
      return jsonResponse({ error: 'Field "texts" must be an array of strings' }, 400);
    }

    if (body.texts.length > MAX_TRANSLATE_BATCH_SIZE) {
      return jsonResponse(
        { error: `Maximum ${MAX_TRANSLATE_BATCH_SIZE} texts per request` },
        400
      );
    }

    const sanitizedTexts: string[] = [];
    let totalChars = 0;
    for (const item of body.texts) {
      if (typeof item !== 'string') {
        return jsonResponse({ error: 'All entries in "texts" must be strings' }, 400);
      }
      if (item.length > MAX_TRANSLATE_ITEM_LENGTH) {
        return jsonResponse(
          { error: `Each text must be at most ${MAX_TRANSLATE_ITEM_LENGTH} characters` },
          400
        );
      }
      totalChars += item.length;
      if (totalChars > MAX_TRANSLATE_TOTAL_CHARS) {
        return jsonResponse(
          { error: `Combined payload exceeds ${MAX_TRANSLATE_TOTAL_CHARS} characters` },
          400
        );
      }
      sanitizedTexts.push(item);
    }

    const { results, usedGoogleApi } = await translateTextsToEnglish(
      sanitizedTexts,
      googleTranslateApiKey,
      translationKv
    );

    return jsonResponse({
      translations: results,
      usedGoogleApi,
      translateKeyConfigured: Boolean(googleTranslateApiKey),
      persistentCacheConfigured: Boolean(translationKv),
    });
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  // GET /api/stations
  if (pathname === '/api/stations') {
    const latParam = url.searchParams.get('lat');
    const lngParam = url.searchParams.get('lng');
    const lat = latParam ? parseFloat(latParam) : null;
    const lng = lngParam ? parseFloat(lngParam) : null;

    const { stations: baseStations, source } = await getOrFetchStations(apiKey);
    let stations = [...baseStations];

    if (lat !== null && lng !== null && !isNaN(lat) && !isNaN(lng)) {
      stations = stations.map((s) => ({
        ...s,
        distanceKm: calculateDistanceKm(lat, lng, s.latitude, s.longitude),
      }));
      stations.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }

    return jsonResponse(
      {
        stations,
        count: stations.length,
        source,
        timestamp: new Date().toISOString(),
      },
      200,
      'public, max-age=300'
    );
  }

  // GET /api/stations/closest
  if (pathname === '/api/stations/closest') {
    const latParam = url.searchParams.get('lat');
    const lngParam = url.searchParams.get('lng');
    const lat = latParam ? parseFloat(latParam) : null;
    const lng = lngParam ? parseFloat(lngParam) : null;

    if (lat === null || lng === null || isNaN(lat) || isNaN(lng)) {
      return jsonResponse({ error: 'Missing or invalid lat/lng query parameters' }, 400);
    }

    const match = findClosestStation(lat, lng);
    return jsonResponse(match);
  }

  // GET /api/trains
  if (pathname === '/api/trains') {
    const stationSig = url.searchParams.get('station') || 'Cst';
    const rawType = url.searchParams.get('type');
    const activityType: 'Avgang' | 'Ankomst' = rawType === 'Ankomst' ? 'Ankomst' : 'Avgang';
    const filterParam = url.searchParams.get('filter') || '';
    const filterStations = filterParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const [{ stations: allStations }, allTrainMessages] = await Promise.all([
      getOrFetchStations(apiKey),
      getOrFetchTrainMessages(apiKey),
    ]);
    const foundStation = allStations.find(
      (s) => s.signature.toLowerCase() === stationSig.toLowerCase()
    );

    const station =
      foundStation ||
      getStationBySignature(stationSig) || {
        signature: stationSig,
        name: getStationName(stationSig),
        shortName: getStationName(stationSig),
        region: 'Sverige',
        latitude: 59.3301,
        longitude: 18.0583,
      };

    const stationMessages = allTrainMessages.filter((m) =>
      m.affectedSignatures.has(station.signature.toLowerCase())
    );

    let announcements: TrainAnnouncement[] | null = null;
    let nearTermMetrics: { canceled: boolean; delayMinutes: number; trackChanged: boolean }[] = [];
    let source: 'live_trafikverket' | 'simulated' = 'simulated';

    if (apiKey) {
      const liveResult = await fetchTrafikverketData(
        station.signature,
        activityType,
        apiKey,
        filterStations
      );
      if (liveResult !== null) {
        announcements = liveResult.announcements;
        nearTermMetrics = liveResult.nearTermMetrics;
        source = 'live_trafikverket';
      }
    }

    if (announcements === null) {
      console.warn(`[Trafikverket] Using simulation fallback for ${station.signature}`);
      const simulatedAll = generateRealisticAnnouncements(station, activityType);
      nearTermMetrics = simulatedAll.map((a) => ({
        canceled: a.canceled,
        delayMinutes: a.delayMinutes,
        trackChanged: a.trackChanged,
      }));
      announcements = simulatedAll;
      if (activityType === 'Avgang' && filterStations.length > 0) {
        const filterSet = new Set(filterStations.map((s) => s.toLowerCase()));
        announcements = announcements.filter(
          (t) =>
            t.toLocation.some((loc) => filterSet.has(loc.signature.toLowerCase())) ||
            t.viaLocations.some((loc) => filterSet.has(loc.signature.toLowerCase()))
        );
      }
      source = 'simulated';
    }

    const rawLang = url.searchParams.get('lang');
    const lang: 'sv' | 'en' = rawLang === 'en' ? 'en' : 'sv';
    const trafficStatus = buildTrafficStatus(nearTermMetrics, stationMessages, lang);

    if (lang === 'en') {
      const textsToTranslate: string[] = [];
      const queueText = (value: string): number => {
        const idx = textsToTranslate.length;
        textsToTranslate.push(value);
        return idx;
      };

      const statusDetailIdx =
        trafficStatus.detail && stationMessages.length > 0
          ? queueText(trafficStatus.detail)
          : -1;

      const deviationMap: Array<{ annIdx: number; devIdx: number; textIdx: number }> = [];
      const otherInfoMap: Array<{ annIdx: number; infoIdx: number; textIdx: number }> = [];
      const destUnknownMap: Array<{ annIdx: number; locIdx: number; textIdx: number }> = [];

      announcements.forEach((ann, annIdx) => {
        ann.deviations.forEach((dev, devIdx) => {
          if (dev.description) {
            deviationMap.push({ annIdx, devIdx, textIdx: queueText(dev.description) });
          }
        });
        (ann.otherInformation || []).forEach((info, infoIdx) => {
          if (info) {
            otherInfoMap.push({ annIdx, infoIdx, textIdx: queueText(info) });
          }
        });
        ann.toLocation.forEach((loc, locIdx) => {
          if (loc.name === 'Okänd destination') {
            destUnknownMap.push({ annIdx, locIdx, textIdx: queueText(loc.name) });
          }
        });
      });

      const { results } = await translateTextsToEnglish(
        textsToTranslate,
        googleTranslateApiKey,
        translationKv
      );

      if (statusDetailIdx >= 0) {
        trafficStatus.detail = results[statusDetailIdx];
      }
      for (const item of deviationMap) {
        announcements[item.annIdx].deviations[item.devIdx].description = results[item.textIdx];
      }
      for (const item of otherInfoMap) {
        if (announcements[item.annIdx].otherInformation) {
          announcements[item.annIdx].otherInformation![item.infoIdx] = results[item.textIdx];
        }
      }
      for (const item of destUnknownMap) {
        announcements[item.annIdx].toLocation[item.locIdx].name = results[item.textIdx];
      }
    }

    const responsePayload: BoardResponse = {
      station,
      activityType,
      announcements,
      trafficStatus,
      source,
      serverTime: new Date().toISOString(),
      cachedAt: new Date().toISOString(),
      liveKeyConfigured: Boolean(apiKey),
      totalDeparturesToday: announcements.length,
    };

    return jsonResponse(responsePayload);
  }

  // GET /api/train/route
  if (pathname === '/api/train/route') {
    const trainNumber = url.searchParams.get('trainNumber') || '';
    const trainIdentParam = url.searchParams.get('trainIdent') || trainNumber;
    const scheduledDepartureDateTime =
      url.searchParams.get('scheduledDepartureDateTime') || undefined;
    const advertisedTime = url.searchParams.get('advertisedTime') || undefined;
    const fromSig = url.searchParams.get('fromSig') || 'Cst';
    const toSig = url.searchParams.get('toSig') || 'G';
    const currentSig = url.searchParams.get('currentSig') || 'Cst';
    const track = url.searchParams.get('track') || undefined;

    if (!trainNumber) {
      return jsonResponse({ error: 'Missing trainNumber query parameter' }, 400);
    }

    await getOrFetchStations(apiKey);

    if (apiKey) {
      const liveRoute = await fetchTrafikverketTrainRoute(
        trainNumber,
        scheduledDepartureDateTime,
        advertisedTime,
        apiKey
      );

      if (liveRoute && liveRoute.stops.length > 0) {
        const payload: TrainRouteResponse = {
          trainNumber,
          trainIdent: liveRoute.trainIdent || trainIdentParam,
          operator: liveRoute.operator,
          stops: liveRoute.stops,
          source: 'live_trafikverket',
          serverTime: new Date().toISOString(),
        };
        return jsonResponse(payload);
      }
    }

    const simulatedStops = generateSimulatedTrainRoute(
      trainNumber,
      fromSig,
      toSig,
      currentSig,
      advertisedTime,
      track
    );

    const fallbackPayload: TrainRouteResponse = {
      trainNumber,
      trainIdent: trainIdentParam,
      stops: simulatedStops,
      source: 'simulated',
      serverTime: new Date().toISOString(),
    };
    return jsonResponse(fallbackPayload);
  }

  // GET /api/status
  if (pathname === '/api/status') {
    return jsonResponse({
      service: 'Trafikverket Train Board Proxy',
      liveKeyConfigured: Boolean(apiKey),
      translateKeyConfigured: Boolean(googleTranslateApiKey),
      persistentCacheConfigured: Boolean(translationKv),
      swedishTime: new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm' }),
      totalStations: SWEDISH_STATIONS.length,
      status: 'ONLINE',
    });
  }

  return jsonResponse({ error: 'Not found' }, 404);
}

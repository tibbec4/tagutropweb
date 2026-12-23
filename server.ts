import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { SWEDISH_STATIONS, findClosestStation, calculateDistanceKm, getStationBySignature } from './src/data/swedishStations.ts';
import type {
  TrainAnnouncement,
  BoardResponse,
  Station,
  TrainStop,
  TrainRouteResponse,
  StationTrafficStatus,
} from './src/types/railway.ts';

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

// Format Swedish operators and lines by station region
function getOperatorForStation(stationSig: string, index: number): { operator: string; product: string; prefix: string } {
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
function generateRealisticAnnouncements(station: Station, activityType: 'Avgang' | 'Ankomst'): TrainAnnouncement[] {
  const now = new Date();
  const announcements: TrainAnnouncement[] = [];

  // Regional destinations
  const standardHubs = SWEDISH_STATIONS.filter((s) => s.signature !== station.signature);
  const preferredDestinations = standardHubs.slice(0, 16);

  // Tracks for this station
  const baseTracks = station.isMajorHub ? ['1', '2', '3', '4', '5', '6', '7', '8', '10', '11', '12', '14', '16', '18'] : ['1', '2', '3', '4'];

  // Create future trains spread across +3 min to +120 min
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

    // Distinct scenarios for realistic live display
    // Scenario A: Train 2 has a high-profile Track Change (Spårändrat)
    if (i === 2) {
      trackChanged = true;
      originalTrack = standardTrack;
      // Shift to another track
      const altTrack = baseTracks[(i + 3) % baseTracks.length] + 'b';
      currentTrack = altTrack;
      deviations.push({
        code: 'Spårändrat',
        description: `Spårändrat! Tåget avgår nu från spår ${currentTrack} (Tidigare spår ${originalTrack})`,
      });
      status = 'TRACK_CHANGED';
    }

    // Scenario B: Train 4 is Delayed (Försenad)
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

    // Scenario C: Train 6 has both a delay AND track change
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

    // Scenario D: Train 8 is Cancelled (Inställt)
    if (i === 8) {
      canceled = true;
      status = 'CANCELLED';
      deviations.push({
        code: 'Inställt',
        description: 'Inställd avgång pga vagnbrist. Resande hänvisas till nästa ordinarie avgång.',
      });
    }

    // Scenario E: Train 10 has a minor delay with short train remark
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

    // Active status based on time
    if (!canceled && !trackChanged && delayMinutes === 0) {
      if (offset < 0) {
        status = activityType === 'Avgang' ? 'DEPARTED' : 'ARRIVED';
        actualTime = advertisedDate.toISOString();
      } else if (offset <= 3) {
        status = 'BOARDING';
      }
    }

    // Via stops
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
  // Inspect up to next 200 upcoming departures so later matching trains aren't missed
  const candidates = rawDepartures.slice(0, 200);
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

  // Build LocationSignature filter if reasonable size; otherwise filter in JS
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

        const xmlQuery = `
          <REQUEST>
            <LOGIN authenticationkey="${apiKey}" />
            <QUERY objecttype="TrainAnnouncement" schemaversion="1.8">
              <FILTER>
                <AND>
                  ${locationXml}
                  ${trainXml}
                  <GT name="AdvertisedTimeAtLocation" value="$dateadd(-00:45:00)" />
                  <LT name="AdvertisedTimeAtLocation" value="$dateadd(18:00:00)" />
                </AND>
              </FILTER>
            </QUERY>
          </REQUEST>
        `.trim();

        const resp = await fetch('https://api.trafikinfo.trafikverket.se/v2/data.json', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/xml',
            'Accept': 'application/json',
          },
          body: xmlQuery,
        });

        if (!resp.ok) {
          console.warn(`[Trafikverket Filter] HTTP ${resp.status}: ${resp.statusText}`);
          return;
        }
        const json = await resp.json();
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
  console.log(`[Trafikverket Filter] candidates=${candidates.length}, chunks=${chunks.length}, stopRecords=${allStopRecords.length}`);

  // Index fetched stop announcements by AdvertisedTrainIdent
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

      // Must pass the filtered station strictly AFTER the board's current station
      if (stopTimeMs <= depTimeMs) return false;

      // Match same trip via ScheduledDepartureDateTime when available
      if (depSchedMs !== null && stopRaw.ScheduledDepartureDateTime) {
        const stopSchedMs = new Date(stopRaw.ScheduledDepartureDateTime).getTime();
        if (Math.abs(stopSchedMs - depSchedMs) > 60000) return false;
      } else if (stopTimeMs - depTimeMs > 18 * 3600 * 1000) {
        return false;
      }

      // If departure itself isn't canceled, ignore stops that were individually skipped/canceled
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
  // 60 second cache for active railway disruption messages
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
        'Accept': 'application/json',
      },
      body: xmlQuery,
    });

    if (response.ok) {
      const json = await response.json();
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
  stationMessages: CachedTrainMessage[]
): StationTrafficStatus {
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
    summaryParts.push(canceledCount === 1 ? '1 inställt tåg' : `${canceledCount} inställda tåg`);
  }
  if (delayedCount > 0) {
    summaryParts.push(delayedCount === 1 ? '1 försenat tåg' : `${delayedCount} försenade tåg`);
  }
  if (trackChangedCount > 0 && summaryParts.length < 2) {
    summaryParts.push(trackChangedCount === 1 ? '1 spårändring' : `${trackChangedCount} spårändringar`);
  }

  if (messageCount > 0 || canceledCount > 0 || delayedCount >= 3 || maxDelayMinutes >= 15) {
    const detail =
      stationMessages[0]?.headline ||
      (summaryParts.length > 0 ? summaryParts.join(', ') : undefined);
    return {
      level: 'DISRUPTION',
      label: 'Trafikstörningar',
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
      label: delayedCount > 0 ? 'Vissa förseningar' : 'Spårändringar',
      detail: summaryParts.length > 0 ? summaryParts.join(', ') : undefined,
      delayedCount,
      canceledCount,
      trackChangedCount,
      messageCount,
    };
  }

  return {
    level: 'NORMAL',
    label: 'Normal trafik',
    delayedCount: 0,
    canceledCount: 0,
    trackChangedCount: 0,
    messageCount: 0,
  };
}

// Fetch real-time data from Trafikverket Open API
async function fetchTrafikverketData(
  stationSig: string,
  activityType: 'Avgang' | 'Ankomst',
  apiKey: string,
  filterStations: string[] = []
): Promise<{ announcements: TrainAnnouncement[]; nearTermMetrics: { canceled: boolean; delayMinutes: number; trackChanged: boolean }[] } | null> {
  try {
    // Note: Do not include unsupported fields in INCLUDE tags.
    // Querying without INCLUDE returns all fields in TrainAnnouncement schema 1.8 safely.
    const xmlQuery = `
      <REQUEST>
        <LOGIN authenticationkey="${apiKey}" />
        <QUERY objecttype="TrainAnnouncement" schemaversion="1.8" orderby="AdvertisedTimeAtLocation">
          <FILTER>
            <AND>
              <EQ name="LocationSignature" value="${escapeXml(stationSig)}" />
              <EQ name="ActivityType" value="${activityType}" />
              <GT name="AdvertisedTimeAtLocation" value="$dateadd(-00:45:00)" />
              <LT name="AdvertisedTimeAtLocation" value="$dateadd(12:00:00)" />
            </AND>
          </FILTER>
        </QUERY>
      </REQUEST>
    `.trim();

    const response = await fetch('https://api.trafikinfo.trafikverket.se/v2/data.json', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/xml',
        'Accept': 'application/json',
      },
      body: xmlQuery,
    });

    if (!response.ok) {
      console.warn(`[Trafikverket API] HTTP ${response.status}: ${response.statusText}`);
      return null;
    }

    const json = await response.json();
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

    // STRICT: Only include announcements that strictly match the requested station signature
    // AND: "only future departures and delayed departures with time in the future are listed"
    let announcementsRaw = rawList.filter((raw: any) => {
      if (raw.Deleted) {
        return false;
      }

      // 1. Station signature
      if (raw.LocationSignature && raw.LocationSignature.toLowerCase() !== stationSig.toLowerCase()) {
        return false;
      }

      // 2. Exclude trains that have already departed or arrived (TimeAtLocation is recorded)
      if (raw.TimeAtLocation) {
        return false;
      }

      const advertisedMs = raw.AdvertisedTimeAtLocation ? new Date(raw.AdvertisedTimeAtLocation).getTime() : 0;
      const estimatedMs = raw.EstimatedTimeAtLocation ? new Date(raw.EstimatedTimeAtLocation).getTime() : 0;
      const effectiveMs = estimatedMs || advertisedMs;

      // 3. Cancelled trains: only show if scheduled time is in the future
      if (raw.Canceled) {
        return advertisedMs >= nowMs;
      }

      // 4. Only future departures or delayed departures with time in the future
      return effectiveMs >= nowMs;
    });

    // Capture station-wide near-term metrics (next 3h or next 10 trains) BEFORE applying user filter
    const threeHoursMs = nowMs + 3 * 60 * 60 * 1000;
    const nearTermMetrics = announcementsRaw
      .filter((raw: any, idx: number) => {
        if (idx < 10) return true;
        const advMs = raw.AdvertisedTimeAtLocation ? new Date(raw.AdvertisedTimeAtLocation).getTime() : 0;
        return advMs <= threeHoursMs;
      })
      .map(getAnnouncementMetrics);

    // Apply station pass-through filter for departures when active
    if (activityType === 'Avgang' && filterStations.length > 0) {
      announcementsRaw = await filterDeparturesPassingStations(
        announcementsRaw,
        filterStations,
        apiKey
      );
    }

    // Limit to next 50 announcements for optimal performance and responsiveness
    const sliced = announcementsRaw.slice(0, 50);

    // Map Trafikverket Announcement items to our TrainAnnouncement interface
    const announcements: TrainAnnouncement[] = sliced.map((raw: any, index: number) => {
      const trainNumber = raw.AdvertisedTrainIdent || `${index + 1}`;
      const advertisedTime = raw.AdvertisedTimeAtLocation;
      const estimatedTime = raw.EstimatedTimeAtLocation;
      const actualTime = raw.TimeAtLocation;
      const track = raw.TrackAtLocation || '-';
      const canceled = Boolean(raw.Canceled);

      // Product information
      let productName = 'Tåg';
      if (Array.isArray(raw.ProductInformation) && raw.ProductInformation.length > 0) {
        const p = raw.ProductInformation[0];
        productName = typeof p === 'string' ? p : p?.Description || p?.Code || 'Tåg';
      }

      // Operator
      const operator = raw.InformationOwner || raw.Operator || productName || 'Trafikverket';

      // Train identifier display
      let trainIdent = trainNumber;
      if (productName && productName !== 'Tåg' && !trainNumber.toLowerCase().includes(productName.toLowerCase())) {
        trainIdent = `${productName} ${trainNumber}`;
      } else if (operator && !operator.toLowerCase().includes('trafikverket') && !trainNumber.toLowerCase().includes(operator.toLowerCase())) {
        const shortOp = operator.includes('SJ') ? 'SJ' : operator.split(' ')[0];
        trainIdent = `${shortOp} ${trainNumber}`;
      }

      // Deviations
      const rawDeviations: any[] = Array.isArray(raw.Deviation) ? raw.Deviation : [];
      const deviations: { code?: string; description: string }[] = rawDeviations.map((d: any) => ({
        code: d?.Code || (typeof d === 'string' ? d : undefined),
        description: d?.Description || (typeof d === 'string' ? d : String(d)),
      }));

      // Detect track changes from deviations
      const hasTrackChangeInDev = deviations.some(
        (d) =>
          d.description.toLowerCase().includes('spår') ||
          (d.code && d.code.toLowerCase().includes('spår'))
      );

      let originalTrack: string | undefined = undefined;
      for (const d of deviations) {
        const match = d.description.match(/(?:tidigare|ursprungligt|ordinarie|från)\s+spår\s*([0-9a-zA-Z]+)/i);
        if (match) {
          originalTrack = match[1];
          break;
        }
      }
      const trackChanged = Boolean(originalTrack || hasTrackChangeInDev);

      // Calculate delay in minutes
      let delayMinutes = 0;
      if (estimatedTime && advertisedTime) {
        const diffMs = new Date(estimatedTime).getTime() - new Date(advertisedTime).getTime();
        delayMinutes = Math.max(0, Math.round(diffMs / (60 * 1000)));
      }

      // Determine status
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

      // To / From Locations
      const toLocations: { signature: string; name: string }[] = (raw.ToLocation || []).map((t: any) => {
        const sig = typeof t === 'string' ? t : t?.LocationName || '';
        return {
          signature: sig,
          name: getStationName(sig),
        };
      }).filter((t: any) => Boolean(t.signature));

      const fromLocations: { signature: string; name: string }[] = (raw.FromLocation || []).map((f: any) => {
        const sig = typeof f === 'string' ? f : f?.LocationName || '';
        return {
          signature: sig,
          name: getStationName(sig),
        };
      }).filter((f: any) => Boolean(f.signature));

      const viaLocations: { signature: string; name: string }[] = (
        activityType === 'Avgang' ? raw.ViaToLocation || [] : raw.ViaFromLocation || []
      ).map((v: any) => {
        const sig = typeof v === 'string' ? v : v?.LocationName || '';
        return {
          signature: sig,
          name: getStationName(sig),
        };
      }).filter((v: any) => Boolean(v.signature));

      // Other information, booking notes, and services
      const rawOther: any[] = Array.isArray(raw.OtherInformation) ? raw.OtherInformation : [];
      const otherInformation: string[] = rawOther.map((o: any) =>
        typeof o === 'string' ? o : o?.Description || o?.Code || ''
      ).filter(Boolean);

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
        fromLocation: fromLocations.length > 0 ? fromLocations : [{ signature: stationSig, name: getStationName(stationSig) }],
        toLocation: toLocations.length > 0 ? toLocations : [{ signature: 'Okänd', name: 'Okänd destination' }],
        viaLocations,
        canceled,
        deviations,
        status,
        delayMinutes,
        otherInformation,
      };
    });

    console.log(`[Trafikverket API] Successfully fetched ${announcements.length} live announcements for ${stationSig} (${activityType})`);
    return { announcements, nearTermMetrics };
  } catch (err) {
    console.error('[Trafikverket API Exception]', err);
    return null;
  }
}

let cachedTrafikverketStations: Station[] | null = null;
let lastStationsFetchTime = 0;

async function getOrFetchStations(apiKey?: string): Promise<{ stations: Station[]; source: 'live_trafikverket' | 'static' }> {
  const now = Date.now();
  // 1 hour memory cache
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
          'Accept': 'application/json',
        },
        body: xmlQuery,
      });

      if (response.ok) {
        const json = await response.json();
        const rawStations = json?.RESPONSE?.RESULT?.[0]?.TrainStation;
        if (Array.isArray(rawStations) && rawStations.length > 0) {
          const fetchedStations: Station[] = [];

          for (const raw of rawStations) {
            const signature = raw.LocationSignature;
            if (!signature) continue;

            const name = raw.AdvertisedLocationName || raw.AdvertisedShortLocationName || signature;
            const shortName = raw.AdvertisedShortLocationName || name;
            const sigLower = signature.toLowerCase();

            // Populate name lookup for all stations (including non-advertised driftplatser)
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

            // Only expose advertised passenger stations in the UI station lists and advertised set
            if (raw.Advertised !== true) {
              continue;
            }

            advertisedStationSignatures.add(sigLower);

            const lat = parsedLat ?? 59.3301;
            const lon = parsedLon ?? 18.0583;

            const isMajorHub = ['Cst', 'G', 'M', 'U', 'Lu', 'Lp', 'Nr', 'Ör', 'Vå', 'Hb', 'Gä', 'Suc', 'Uå', 'Kd', 'Bs', 'Et', 'Jö', 'Hd', 'Vx', 'Thn', 'Sk', 'Hm', 'Kh', 'N', 'Le', 'Ös'].includes(signature);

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
            // Sort alphabetically by name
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

// GET /api/stations
app.get('/api/stations', async (req: Request, res: Response) => {
  const lat = req.query.lat ? parseFloat(req.query.lat as string) : null;
  const lng = req.query.lng ? parseFloat(req.query.lng as string) : null;
  const apiKey = process.env.TRAFIKVERKET_API_KEY?.trim();

  const { stations: baseStations, source } = await getOrFetchStations(apiKey);
  let stations = [...baseStations];

  if (lat !== null && lng !== null && !isNaN(lat) && !isNaN(lng)) {
    stations = stations.map((s) => ({
      ...s,
      distanceKm: calculateDistanceKm(lat, lng, s.latitude, s.longitude),
    }));
    // Sort primarily by distance when user provides GPS
    stations.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  }

  res.json({
    stations,
    count: stations.length,
    source,
    timestamp: new Date().toISOString(),
  });
});

// GET /api/stations/closest
app.get('/api/stations/closest', (req: Request, res: Response) => {
  const lat = req.query.lat ? parseFloat(req.query.lat as string) : null;
  const lng = req.query.lng ? parseFloat(req.query.lng as string) : null;

  if (lat === null || lng === null || isNaN(lat) || isNaN(lng)) {
    return res.status(400).json({ error: 'Missing or invalid lat/lng query parameters' });
  }

  const match = findClosestStation(lat, lng);
  res.json(match);
});

// GET /api/trains
app.get('/api/trains', async (req: Request, res: Response) => {
  const stationSig = (req.query.station as string) || 'Cst';
  const activityType = (req.query.type as 'Avgang' | 'Ankomst') || 'Avgang';
  const filterParam = (req.query.filter as string) || '';
  const filterStations = filterParam
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const apiKey = process.env.TRAFIKVERKET_API_KEY?.trim();
  const [{ stations: allStations }, allTrainMessages] = await Promise.all([
    getOrFetchStations(apiKey),
    getOrFetchTrainMessages(apiKey),
  ]);
  const foundStation = allStations.find(
    (s) => s.signature.toLowerCase() === stationSig.toLowerCase()
  );

  const station = foundStation || getStationBySignature(stationSig) || {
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

  // Fallback to realistic Swedish train board engine only if API request failed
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

  const trafficStatus = buildTrafficStatus(nearTermMetrics, stationMessages);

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

  res.json(responsePayload);
});

// Fetch all stops along a train's journey from Trafikverket Open API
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
        'Accept': 'application/json',
      },
      body: xmlQuery,
    });

    if (!response.ok) {
      console.warn(`[Trafikverket Route API] HTTP ${response.status}: ${response.statusText}`);
      return null;
    }

    const json = await response.json();
    const result = json?.RESPONSE?.RESULT?.[0];
    if (result?.ERROR) {
      console.warn(`[Trafikverket Route API Error] ${result.ERROR.MESSAGE}`);
      return null;
    }

    const rawList: any[] = Array.isArray(result?.TrainAnnouncement) ? result.TrainAnnouncement : [];
    if (rawList.length === 0) {
      return null;
    }

    // Isolate the specific train trip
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
      // Find the announcement closest to advertisedTime and match its ScheduledDepartureDateTime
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

    // Sort chronologically (Ankomst before Avgang if same timestamp)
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

      // Filter out non-advertised railway operational timing points (driftplatser)
      // while keeping advertised passenger stations (including Arlanda Express, where
      // TrainAnnouncement.Advertised is false even at advertised passenger stations).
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
      productName && productName !== 'Tåg' && !safeTrainNum.toLowerCase().includes(productName.toLowerCase())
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
  const baseMs = advertisedTime ? new Date(advertisedTime).getTime() : Date.now() + 15 * 60 * 1000;
  const origin = getStationBySignature(fromSig) || SWEDISH_STATIONS[0];
  const dest = getStationBySignature(toSig) || SWEDISH_STATIONS[1];
  const current = getStationBySignature(currentSig) || origin;

  // Pick 2 intermediate stations distinct from origin, current, dest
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

// GET /api/train/route
app.get('/api/train/route', async (req: Request, res: Response) => {
  const trainNumber = (req.query.trainNumber as string) || '';
  const trainIdentParam = (req.query.trainIdent as string) || trainNumber;
  const scheduledDepartureDateTime = req.query.scheduledDepartureDateTime as string | undefined;
  const advertisedTime = req.query.advertisedTime as string | undefined;
  const fromSig = (req.query.fromSig as string) || 'Cst';
  const toSig = (req.query.toSig as string) || 'G';
  const currentSig = (req.query.currentSig as string) || 'Cst';
  const track = (req.query.track as string) || undefined;

  if (!trainNumber) {
    return res.status(400).json({ error: 'Missing trainNumber query parameter' });
  }

  const apiKey = process.env.TRAFIKVERKET_API_KEY?.trim();
  // Ensure full Trafikverket station name lookup table is loaded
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
      return res.json(payload);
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
  return res.json(fallbackPayload);
});

// GET /api/status
app.get('/api/status', (_req: Request, res: Response) => {
  res.json({
    service: 'Trafikverket Train Board Proxy',
    liveKeyConfigured: Boolean(process.env.TRAFIKVERKET_API_KEY?.trim()),
    swedishTime: new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm' }),
    totalStations: SWEDISH_STATIONS.length,
    status: 'ONLINE',
  });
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

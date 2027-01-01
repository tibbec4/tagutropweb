import { TrainStop } from '../types/railway';
import { Language, getTimeLocale } from './i18n';

export type TrainPositionState =
  | 'not_departed'
  | 'at_station'
  | 'in_transit'
  | 'arrived'
  | 'canceled'
  | 'unknown';

export interface TrainPositionInfo {
  state: TrainPositionState;
  fromStop?: TrainStop;
  currentStop?: TrainStop;
  nextStop?: TrainStop;
  targetTime?: string;
  departedTime?: string;
  minutesToNext?: number | null;
  diffMs?: number | null;
  progressRatio?: number;
  interpolatedCoords?: { latitude: number; longitude: number };
  headline: string;
  detail: string;
  voiceOverSummary: string;
  isDelayed?: boolean;
}

export function formatShortSwedishTime(isoString?: string, language: Language = 'sv'): string {
  if (!isoString) return '–';
  try {
    return new Date(isoString).toLocaleTimeString(getTimeLocale(language), {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '–';
  }
}

export function formatDuration(diffMs: number, language: Language = 'sv'): string {
  const isEn = language === 'en';
  if (diffMs < -2 * 60_000) {
    return isEn ? 'estimated time passed' : 'beräknad tid passerad';
  }
  if (diffMs <= 0) {
    return isEn ? 'due now' : 'beräknas framme nu';
  }
  if (diffMs < 60_000) {
    return isEn ? 'less than 1 min' : 'mindre än 1 min';
  }

  const totalMinutes = Math.round(diffMs / 60_000);
  if (totalMinutes < 60) {
    return isEn ? `in ${totalMinutes} min` : `om ${totalMinutes} min`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (mins === 0) {
    return isEn ? `in ${hours} hr` : `om ${hours} tim`;
  }
  return isEn ? `in ${hours} hr ${mins} min` : `om ${hours} tim ${mins} min`;
}

function getEffectiveArrival(stop: TrainStop): string | undefined {
  return stop.estimatedArrival || stop.arrivalTime || stop.estimatedDeparture || stop.departureTime;
}

function getEffectiveDeparture(stop: TrainStop): string | undefined {
  return stop.estimatedDeparture || stop.departureTime || stop.estimatedArrival || stop.arrivalTime;
}

function interpolateSegment(
  from: TrainStop,
  to: TrainStop,
  ratio: number
): { latitude: number; longitude: number } | undefined {
  if (
    typeof from.latitude !== 'number' ||
    typeof from.longitude !== 'number' ||
    typeof to.latitude !== 'number' ||
    typeof to.longitude !== 'number' ||
    !Number.isFinite(from.latitude) ||
    !Number.isFinite(from.longitude) ||
    !Number.isFinite(to.latitude) ||
    !Number.isFinite(to.longitude)
  ) {
    return undefined;
  }

  const clamped = Math.max(0.1, Math.min(0.9, ratio));
  return {
    latitude: from.latitude + (to.latitude - from.latitude) * clamped,
    longitude: from.longitude + (to.longitude - from.longitude) * clamped,
  };
}

export function computeTrainPosition(
  stops: TrainStop[],
  nowMs: number,
  language: Language = 'sv'
): TrainPositionInfo {
  const isEn = language === 'en';

  if (!stops || stops.length === 0) {
    return {
      state: 'unknown',
      headline: isEn ? 'Position unknown' : 'Position okänd',
      detail: isEn
        ? 'No route data available for this train.'
        : 'Ingen körvägsdata tillgänglig för tåget.',
      voiceOverSummary: isEn ? 'Train position is unknown.' : 'Tågets position är okänd.',
    };
  }

  const activeStops = stops.filter((s) => !s.canceled);
  if (activeStops.length === 0) {
    return {
      state: 'canceled',
      headline: isEn ? 'Cancelled train' : 'Inställt tåg',
      detail: isEn
        ? 'All stops along the route are cancelled.'
        : 'Samtliga uppehåll på sträckan är inställda.',
      voiceOverSummary: isEn
        ? 'The train is cancelled for the entire journey.'
        : 'Tåget är inställt på hela sträckan.',
    };
  }

  let lastActualIdx = -1;
  for (let i = activeStops.length - 1; i >= 0; i--) {
    if (activeStops[i].actualDeparture || activeStops[i].actualArrival) {
      lastActualIdx = i;
      break;
    }
  }

  // 1. Train has NOT departed from origin yet
  if (lastActualIdx === -1) {
    const origin = activeStops[0];
    const targetTime = getEffectiveDeparture(origin);
    const scheduledTime = origin.departureTime || origin.arrivalTime;
    const isDelayed = Boolean(
      targetTime &&
        scheduledTime &&
        Date.parse(targetTime) - Date.parse(scheduledTime) >= 60_000
    );

    const formattedTarget = formatShortSwedishTime(targetTime, language);
    const diffMs = targetTime ? Date.parse(targetTime) - nowMs : null;

    let detail = isEn ? `Departs from ${origin.name}` : `Avgår från ${origin.name}`;
    if (formattedTarget !== '–') {
      detail += isEn ? ` at ${formattedTarget}` : ` kl ${formattedTarget}`;
      if (diffMs !== null) {
        if (diffMs > 0) {
          detail += ` · ${formatDuration(diffMs, language)}`;
        } else {
          detail += isEn ? ' · awaiting departure' : ' · inväntar avgång';
        }
      }
    }

    const headline = isEn ? 'Train has not departed yet' : 'Tåget har inte avgått ännu';
    const voiceOverSummary = `${headline}. ${detail.replace(' · ', ', ')}.`;

    return {
      state: 'not_departed',
      nextStop: origin,
      targetTime,
      diffMs,
      minutesToNext: diffMs !== null ? Math.round(diffMs / 60_000) : null,
      headline,
      detail,
      voiceOverSummary,
      isDelayed,
    };
  }

  const lastStop = activeStops[lastActualIdx];
  const isFinalDestination = lastActualIdx === activeStops.length - 1;

  // 2. Train has arrived at final destination
  if (isFinalDestination) {
    const arrivedAt = lastStop.actualArrival || lastStop.actualDeparture;
    const formattedArr = formatShortSwedishTime(arrivedAt, language);
    const headline = isEn ? `Arrived at ${lastStop.name}` : `Framme vid ${lastStop.name}`;
    const detail =
      formattedArr !== '–'
        ? isEn
          ? `Arrived at ${formattedArr}`
          : `Ankom kl ${formattedArr}`
        : isEn
        ? 'Final destination reached'
        : 'Slutstation nådd';

    return {
      state: 'arrived',
      currentStop: lastStop,
      departedTime: arrivedAt,
      headline,
      detail,
      voiceOverSummary: `${headline}. ${detail}.`,
    };
  }

  const nextStop = activeStops[lastActualIdx + 1];
  const nextTargetTime = getEffectiveArrival(nextStop);
  const nextScheduledTime = nextStop.arrivalTime || nextStop.departureTime;
  const isDelayed = Boolean(
    nextTargetTime &&
      nextScheduledTime &&
      Date.parse(nextTargetTime) - Date.parse(nextScheduledTime) >= 60_000
  );
  const diffMs = nextTargetTime ? Date.parse(nextTargetTime) - nowMs : null;
  const formattedNextTime = formatShortSwedishTime(nextTargetTime, language);

  // 3. Train has arrived at an intermediate station and hasn't departed yet
  if (lastStop.actualArrival && !lastStop.actualDeparture) {
    const depTime = getEffectiveDeparture(lastStop);
    const formattedDep = formatShortSwedishTime(depTime, language);
    const headline = isEn ? `Stopped at ${lastStop.name}` : `Står vid ${lastStop.name}`;

    const detailParts: string[] = [];
    if (formattedDep !== '–') {
      detailParts.push(isEn ? `Departure at ${formattedDep}` : `Avgång kl ${formattedDep}`);
    }
    if (formattedNextTime !== '–' && diffMs !== null) {
      const durationText = formatDuration(diffMs, language);
      detailParts.push(
        isEn
          ? `Next: ${nextStop.name} at ${formattedNextTime} (${durationText})`
          : `Nästa: ${nextStop.name} kl ${formattedNextTime} (${durationText})`
      );
    } else {
      detailParts.push(isEn ? `Next: ${nextStop.name}` : `Nästa: ${nextStop.name}`);
    }
    const detail = detailParts.join(' · ');

    return {
      state: 'at_station',
      currentStop: lastStop,
      nextStop,
      departedTime: lastStop.actualArrival,
      targetTime: nextTargetTime,
      diffMs,
      minutesToNext: diffMs !== null ? Math.round(diffMs / 60_000) : null,
      headline,
      detail,
      voiceOverSummary: `${headline}. ${detailParts.join('. ')}.`,
      isDelayed,
    };
  }

  // 4. Train is currently IN TRANSIT between lastStop and nextStop
  const departedTime = lastStop.actualDeparture || lastStop.actualArrival;
  const formattedDeparted = formatShortSwedishTime(departedTime, language);
  const depMs = departedTime ? Date.parse(departedTime) : null;
  const etaMs = nextTargetTime ? Date.parse(nextTargetTime) : null;

  let progressRatio = 0.5;
  if (depMs !== null && etaMs !== null && etaMs > depMs) {
    progressRatio = Math.max(0.05, Math.min(0.95, (nowMs - depMs) / (etaMs - depMs)));
  }

  const headline = isEn
    ? `Between ${lastStop.name} and ${nextStop.name}`
    : `Mellan ${lastStop.name} och ${nextStop.name}`;
  const detailParts: string[] = [];
  if (diffMs !== null && formattedNextTime !== '–') {
    const durationText = formatDuration(diffMs, language);
    detailParts.push(
      isEn
        ? `Time to ${nextStop.name}: ${durationText} (at ${formattedNextTime})`
        : `Tid till ${nextStop.name}: ${durationText} (kl ${formattedNextTime})`
    );
  } else if (formattedNextTime !== '–') {
    detailParts.push(
      isEn
        ? `Estimated at ${nextStop.name} at ${formattedNextTime}`
        : `Beräknas till ${nextStop.name} kl ${formattedNextTime}`
    );
  } else {
    detailParts.push(isEn ? `Heading towards ${nextStop.name}` : `På väg mot ${nextStop.name}`);
  }

  if (formattedDeparted !== '–') {
    detailParts.push(
      isEn
        ? `Departed ${lastStop.name} at ${formattedDeparted}`
        : `Avgick ${lastStop.name} kl ${formattedDeparted}`
    );
  }

  const detail = detailParts.join(' · ');
  const interpolatedCoords = interpolateSegment(lastStop, nextStop, progressRatio);

  return {
    state: 'in_transit',
    fromStop: lastStop,
    nextStop,
    departedTime,
    targetTime: nextTargetTime,
    diffMs,
    minutesToNext: diffMs !== null ? Math.round(diffMs / 60_000) : null,
    progressRatio,
    interpolatedCoords,
    headline,
    detail,
    voiceOverSummary: `${headline}. ${detailParts.join('. ')}.`,
    isDelayed,
  };
}

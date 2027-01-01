/**
 * Shared Swedish → English glossary for common Trafikverket railway terms.
 * Used both server-side (to minimize Google Cloud Translation API usage)
 * and client-side (for deterministic UI/status labels).
 */

const EXACT_GLOSSARY: Record<string, string> = {
  // Deviations & disruptions
  'spårändrat': 'Platform changed',
  'spårändring': 'Platform change',
  'nytt spår': 'New track',
  'preliminär tid': 'Preliminary time',
  'tiden är preliminär; den kan justeras både framåt och bakåt.':
    'This time is preliminary and may be adjusted earlier or later.',
  'tiden är preliminär, den kan justeras både framåt och bakåt.':
    'This time is preliminary and may be adjusted earlier or later.',
  'tiden är preliminär': 'Preliminary time',
  'försenad': 'Delayed',
  'försenat': 'Delayed',
  'försenat tåg': 'Delayed train',
  'försening': 'Delay',
  'inställd': 'Cancelled',
  'inställt': 'Cancelled',
  'inställd avgång': 'Cancelled departure',
  'inställd ankomst': 'Cancelled arrival',
  'delvis inställd': 'Partially cancelled',
  'buss ersätter': 'Replacement bus',
  'ersättningsbuss': 'Replacement bus',
  'ersättningstrafik': 'Replacement transport',
  'djur i spår': 'Animals on track',
  'djur på spåret': 'Animals on track',
  'obehöriga i spår': 'Trespassers on track',
  'obehöriga på spåret': 'Trespassers on track',
  'personer i spår': 'People on track',
  'person på spåret': 'Person on track',
  'fordonsfel': 'Rolling stock fault',
  'tågfel': 'Train fault',
  'lokfel': 'Locomotive fault',
  'signalfel': 'Signal failure',
  'växelfel': 'Switch failure',
  'kontaktledningsfel': 'Overhead line fault',
  'elfel': 'Power fault',
  'strömlöst': 'Power outage',
  'banarbete': 'Track work',
  'spårarbete': 'Track work',
  'spårfel': 'Track fault',
  'rälsbrott': 'Broken rail',
  'solkurva': 'Track buckling (heat)',
  'nedfallet träd': 'Fallen tree',
  'träd på spåret': 'Tree on track',
  'vagnbrist': 'Shortage of rolling stock',
  'personalbrist': 'Staff shortage',
  'sjukdomsfall': 'Medical emergency',
  'polisinsats': 'Police incident',
  'räddningstjänst': 'Emergency services',
  'brand i spårområde': 'Fire near the tracks',
  'olycka': 'Accident',
  'plankorsningsolycka': 'Level crossing accident',
  'bomfel': 'Level crossing fault',
  'mötande tåg': 'Oncoming train',
  'väntar på mötande tåg': 'Waiting for oncoming train',
  'väntar på anslutande tåg': 'Waiting for connecting train',
  'anslutande tåg': 'Connecting train',
  'tågkö': 'Train congestion',
  'köbildning': 'Train congestion',
  'sen tågvändning': 'Late train turnaround',
  'omledning': 'Diversion',
  'omlett tåg': 'Diverted train',
  'hårt väder': 'Severe weather',
  'oväder': 'Severe weather',
  'snöhinder': 'Snow disruption',
  'halka': 'Slippery tracks',
  'kort tåg': 'Short train',
  'stannar inte': 'Does not stop here',
  'endast avstigning': 'Set down only',
  'endast påstigning': 'Pick up only',
  'passerar utan uppehåll': 'Passes without stopping',
  'avgår i tid': 'On time',
  'i tid': 'On time',
  'invänta ny tid': 'Awaiting new time',
  'inväntar ny tid': 'Awaiting new time',
  'mer information kommer': 'More information to follow',
  'ny information kommer': 'More information to follow',
  'ny tid kommer': 'New time to follow',
  'se skyltning på stationen': 'Check station signage',
  'ingen ersättningstrafik': 'No replacement transport',
  'ändrad väg': 'Diverted route',
  'se info!': 'See info!',
  'se info': 'See info',

  // Traffic status labels
  'trafikstörningar': 'Service disruptions',
  'vissa förseningar': 'Minor delays',
  'spårändringar': 'Platform changes',
  'normal trafik': 'Normal service',

  // Booking, service & otherInformation notes
  'bokningsbart via sj.se / app': 'Bookable via sj.se / app',
  'bistro och rullstolslyft finns ombord': 'Bistro and wheelchair lift onboard',
  'bistro': 'Bistro',
  'servering': 'Refreshments',
  'restaurang': 'Restaurant car',
  'rullstolslyft': 'Wheelchair lift',
  'rullstolsplats': 'Wheelchair space',
  'bokning krävs': 'Reservation required',
  'platsbokning': 'Seat reservation',
  'obligatorisk platsbokning': 'Mandatory seat reservation',
  'ej bokningsbart': 'No reservations',
  'endast sittplats': 'Seating only',
  'tyst avdelning': 'Quiet zone',
  'cyklar tillåtna': 'Bicycles allowed',
  'cykel ej tillåten': 'No bicycles',
  'djur tillåtna': 'Pets allowed',
  'djur ej tillåtna': 'No pets',
  'djurfritt': 'Pet-free zone',
  'internet': 'Wi-Fi',
  'wifi': 'Wi-Fi',
  'trådlöst internet': 'Wi-Fi',
  'eluttag': 'Power outlets',
  'tågbyte': 'Change of train',
  'nattåg': 'Night train',
  'snabbtåg': 'High-speed train',
  'regionaltåg': 'Regional train',
  'pendeltåg': 'Commuter train',
  'lokaltåg': 'Local train',
  'fjärrtåg': 'Long-distance train',
  'flygtåg': 'Airport express',
  'tåg': 'Train',
  'okänd destination': 'Unknown destination',
  'okänd': 'Unknown',
  'sverige': 'Sweden',
};

function normalizeKey(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}

function stripTrailingDot(input: string): { core: string; dot: boolean } {
  const trimmed = input.trim();
  if (trimmed.endsWith('.') && !trimmed.endsWith('..')) {
    return { core: trimmed.slice(0, -1), dot: true };
  }
  return { core: trimmed, dot: false };
}

/**
 * Attempt deterministic Swedish → English translation using the built-in railway glossary
 * and regex templates. Returns `translated: true` only when confident the whole string is handled.
 */
export function translateRailwayPhraseToEnglish(raw: string): {
  text: string;
  translated: boolean;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { text: '', translated: true };
  }

  // Exact match (with or without trailing period)
  const norm = normalizeKey(trimmed);
  if (EXACT_GLOSSARY[norm]) {
    return { text: EXACT_GLOSSARY[norm], translated: true };
  }

  const { core, dot } = stripTrailingDot(trimmed);
  const coreNorm = normalizeKey(core);
  if (EXACT_GLOSSARY[coreNorm]) {
    return { text: `${EXACT_GLOSSARY[coreNorm]}${dot ? '.' : ''}`, translated: true };
  }

  // Dynamic patterns from Trafikverket & simulator
  let match: RegExpMatchArray | null;

  // "Spårändrat! Tåget avgår nu från spår 2b (Tidigare spår 1)"
  match = trimmed.match(
    /^Spårändrat!\s*Tåget\s+avgår\s+nu\s+från\s+spår\s+([0-9a-zA-Z]+)\s*\(Tidigare\s+spår\s+([0-9a-zA-Z]+)\)\.?$/i
  );
  if (match) {
    return {
      text: `Platform changed! The train now departs from track ${match[1]} (previously track ${match[2]}).`,
      translated: true,
    };
  }

  // "Spårändring från spår 1 till spår 2"
  match = trimmed.match(
    /^Spårändring\s+från\s+spår\s+([0-9a-zA-Z]+)\s+till\s+spår\s+([0-9a-zA-Z]+)\.?$/i
  );
  if (match) {
    return {
      text: `Platform changed from track ${match[1]} to track ${match[2]}.`,
      translated: true,
    };
  }

  // "Spårändrat till spår X"
  match = trimmed.match(/^Spårändra(?:t|d|s)\s+till\s+spår\s+([0-9a-zA-Z]+)\.?$/i);
  if (match) {
    return {
      text: `Platform changed to track ${match[1]}.`,
      translated: true,
    };
  }

  // "Försenad ca 14 minuter på grund av signalfel vid banarbete"
  match = trimmed.match(
    /^Försenad\s+(?:ca\s*)?(\d+)\s*(?:min|minuter)(?:\s+(?:pga|på grund av)\s+(.+))?\.?$/i
  );
  if (match) {
    const mins = match[1];
    const reasonRaw = match[2]?.trim();
    if (!reasonRaw) {
      return { text: `Delayed approx. ${mins} min`, translated: true };
    }
    const reasonCheck = translateRailwayPhraseToEnglish(reasonRaw);
    if (reasonCheck.translated) {
      return {
        text: `Delayed approx. ${mins} min due to ${reasonCheck.text.toLowerCase()}`,
        translated: true,
      };
    }
  }

  // "Ny beräknad tid +8 min pga mötande tåg"
  match = trimmed.match(/^Ny\s+beräknad\s+tid\s+\+(\d+)\s*min(?:\s+(?:pga|på grund av)\s+(.+))?\.?$/i);
  if (match) {
    const mins = match[1];
    const reasonRaw = match[2]?.trim();
    if (!reasonRaw) {
      return { text: `New estimated time +${mins} min`, translated: true };
    }
    const reasonCheck = translateRailwayPhraseToEnglish(reasonRaw);
    if (reasonCheck.translated) {
      return {
        text: `New estimated time +${mins} min due to ${reasonCheck.text.toLowerCase()}`,
        translated: true,
      };
    }
  }

  // "Inställd avgång pga vagnbrist. Resande hänvisas till nästa ordinarie avgång."
  match = trimmed.match(
    /^Inställd\s+(avgång|ankomst)\s+(?:pga|på grund av)\s+([^.]+)\.\s*Resande\s+hänvisas\s+till\s+nästa\s+ordinarie\s+(avgång|ankomst)\.?$/i
  );
  if (match) {
    const kind = match[1].toLowerCase() === 'avgång' ? 'departure' : 'arrival';
    const nextKind = match[3].toLowerCase() === 'avgång' ? 'departure' : 'arrival';
    const reasonCheck = translateRailwayPhraseToEnglish(match[2].trim());
    if (reasonCheck.translated) {
      return {
        text: `Cancelled ${kind} due to ${reasonCheck.text.toLowerCase()}. Passengers are advised to take the next scheduled ${nextKind}.`,
        translated: true,
      };
    }
  }

  // "Kort tåg: Vagnar 1–4. Resande med platsbiljett i vagn 5–8 ombeds kontakta tågvärd."
  match = trimmed.match(
    /^Kort\s+tåg:\s*Vagnar\s+([\d–-]+)\.\s*Resande\s+med\s+platsbiljett\s+i\s+vagn\s+([\d–-]+)\s+ombeds\s+kontakta\s+tågvärd\.?$/i
  );
  if (match) {
    return {
      text: `Short train: carriages ${match[1]}. Passengers with seat reservations in carriages ${match[2]} should contact the onboard staff.`,
      translated: true,
    };
  }

  // "Kort tåg: Vagnar 1-4"
  match = trimmed.match(/^Kort\s+tåg[:\s]+vagnar?\s+([\d–-]+)\.?$/i);
  if (match) {
    return {
      text: `Short train: carriages ${match[1]}`,
      translated: true,
    };
  }

  // "Stannar även i X" / "Stannar ej i X" / "Stannar ej vid X"
  match = trimmed.match(/^Stannar\s+(?:ej|inte)\s+(?:i|vid)\s+(.+?)\.?$/i);
  if (match) {
    return { text: `Does not stop at ${match[1]}${trimmed.endsWith('.') ? '.' : ''}`, translated: true };
  }

  // "Län 12"
  match = trimmed.match(/^Län\s+(\d+)$/i);
  if (match) {
    return { text: `County ${match[1]}`, translated: true };
  }

  // Comma-separated short phrases where every part is known
  if (trimmed.includes(',') && trimmed.length < 120) {
    const parts = trimmed.split(',').map((p) => p.trim());
    if (parts.length > 1 && parts.length <= 5) {
      const translatedParts = parts.map((p) => {
        const hit = EXACT_GLOSSARY[normalizeKey(stripTrailingDot(p).core)];
        return hit || null;
      });
      if (translatedParts.every(Boolean)) {
        return {
          text: translatedParts.join(', '),
          translated: true,
        };
      }
    }
  }

  return { text: raw, translated: false };
}

/**
 * Translate a region name (e.g. "Län 1" -> "County 1", "Sverige" -> "Sweden")
 */
export function localizeRegionName(region: string, language: 'sv' | 'en'): string {
  if (language === 'sv') return region;
  const hit = translateRailwayPhraseToEnglish(region);
  return hit.translated ? hit.text : region;
}

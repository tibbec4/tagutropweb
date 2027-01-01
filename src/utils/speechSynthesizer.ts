/**
 * Bilingual Speech Synthesis Utility (Swedish & English)
 * Utilizes the browser standard Web Speech API (SpeechSynthesis)
 */

import { TrainAnnouncement } from '../types/railway';
import { Language, getTimeLocale } from './i18n';

export interface SpeechSettings {
  enabled: boolean;
  autoSpeakDisruptions: boolean;
  rate: number; // 0.8 - 1.2
  pitch: number; // 0.8 - 1.2
}

export const DEFAULT_SPEECH_SETTINGS: SpeechSettings = {
  enabled: true,
  autoSpeakDisruptions: false,
  rate: 1.0,
  pitch: 1.0,
};

let currentUtterance: SpeechSynthesisUtterance | null = null;

/**
 * Find the best available voice in the browser for the selected language
 */
export function getVoiceForLanguage(language: Language): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  if (language === 'en') {
    const enGb = voices.find((v) => v.lang.toLowerCase().startsWith('en-gb'));
    const enAny = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    return enGb || enAny || null;
  }
  const svVoice = voices.find(
    (v) => v.lang.toLowerCase().startsWith('sv-se') || v.lang.toLowerCase().startsWith('sv')
  );
  return svVoice || null;
}

/**
 * Format a natural, professional spoken announcement in Swedish or English
 */
export function formatTrainSpokenText(
  train: TrainAnnouncement,
  activityType: 'Avgang' | 'Ankomst',
  _stationName: string,
  language: Language = 'sv'
): string {
  const isDeparture = activityType === 'Avgang';
  const locale = getTimeLocale(language);
  const time = train.advertisedTime
    ? new Date(train.advertisedTime).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    : '';

  const targetName = isDeparture
    ? train.toLocation.map((t) => t.name).join(', ')
    : train.fromLocation.map((f) => f.name).join(', ');

  const trainLabel = train.trainIdent || train.operator;

  if (language === 'en') {
    if (train.canceled) {
      const reason = train.deviations.length > 0 ? ` Reason: ${train.deviations[0].description}.` : '';
      return `The ${time} ${isDeparture ? 'departure' : 'arrival'}, ${trainLabel} ${isDeparture ? 'to' : 'from'} ${targetName}, is cancelled.${reason}`;
    }

    if (train.trackChanged && train.delayMinutes > 0) {
      const estimated = train.estimatedTime
        ? new Date(train.estimatedTime).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
        : '';
      const orig = train.originalTrack ? `, previously track ${train.originalTrack}` : '';
      const devText = train.deviations.length > 0 ? ` ${train.deviations[0].description}.` : '';
      return `Attention! Platform change and delay for ${trainLabel} ${isDeparture ? 'to' : 'from'} ${targetName}. New estimated time ${estimated}. The train ${isDeparture ? 'departs from' : 'arrives at'} track ${train.track}${orig}.${devText}`;
    }

    if (train.trackChanged) {
      const orig = train.originalTrack ? `, previously track ${train.originalTrack}` : '';
      return `Attention, platform change! ${trainLabel} ${isDeparture ? 'to' : 'from'} ${targetName}, scheduled at ${time}, now ${isDeparture ? 'departs from' : 'arrives at'} track ${train.track}${orig}.`;
    }

    if (train.delayMinutes > 0) {
      const estimated = train.estimatedTime
        ? new Date(train.estimatedTime).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
        : '';
      const devText = train.deviations.length > 0 ? ` Reason: ${train.deviations[0].description}.` : '';
      return `Delay for ${trainLabel} ${isDeparture ? 'to' : 'from'} ${targetName}. Scheduled at ${time}. New estimated time is ${estimated}, track ${train.track}.${devText}`;
    }

    return `${isDeparture ? 'Departure' : 'Arrival'} at ${time}. ${trainLabel} ${isDeparture ? 'to' : 'from'} ${targetName}. Track ${train.track}.`;
  }

  // Swedish (default)
  if (train.canceled) {
    const reason = train.deviations.length > 0 ? ` Orsak: ${train.deviations[0].description}.` : '';
    return `${isDeparture ? 'Avgången' : 'Ankomsten'} klockan ${time}, ${trainLabel} ${isDeparture ? 'till' : 'från'} ${targetName}, är tyvärr inställd.${reason}`;
  }

  if (train.trackChanged && train.delayMinutes > 0) {
    const estimated = train.estimatedTime
      ? new Date(train.estimatedTime).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
      : '';
    const orig = train.originalTrack ? ` tidigare spår ${train.originalTrack}` : '';
    const devText = train.deviations.length > 0 ? ` ${train.deviations[0].description}.` : '';
    return `Observera! Spårändring och försening för ${trainLabel} ${isDeparture ? 'till' : 'från'} ${targetName}. Ny beräknad tid klockan ${estimated}. Tåget ${isDeparture ? 'avgår från' : 'ankommer till'} spår ${train.track},${orig}.${devText}`;
  }

  if (train.trackChanged) {
    const orig = train.originalTrack ? ` tidigare spår ${train.originalTrack}` : '';
    return `Observera spårändring! ${trainLabel} ${isDeparture ? 'till' : 'från'} ${targetName}, ordinarie tid klockan ${time}, ${isDeparture ? 'avgår nu från' : 'ankommer nu till'} spår ${train.track},${orig}.`;
  }

  if (train.delayMinutes > 0) {
    const estimated = train.estimatedTime
      ? new Date(train.estimatedTime).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
      : '';
    const devText = train.deviations.length > 0 ? ` Orsak: ${train.deviations[0].description}.` : '';
    return `Försening för ${trainLabel} ${isDeparture ? 'till' : 'från'} ${targetName}. Ordinarie tid klockan ${time}. Ny beräknad tid är klockan ${estimated}, spår ${train.track}.${devText}`;
  }

  return `${isDeparture ? 'Avgång' : 'Ankomst'} klockan ${time}. ${trainLabel} ${isDeparture ? 'till' : 'från'} ${targetName}. Spår ${train.track}.`;
}

/**
 * Speak text out loud using browser speech synthesis
 */
export function speakAnnouncement(
  text: string,
  settings: SpeechSettings = DEFAULT_SPEECH_SETTINGS,
  onEnd?: () => void,
  language: Language = 'sv'
): boolean {
  if (typeof window === 'undefined' || !window.speechSynthesis) return false;
  if (!settings.enabled) return false;

  try {
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'en' ? 'en-GB' : 'sv-SE';
    utterance.rate = settings.rate;
    utterance.pitch = settings.pitch;

    const voice = getVoiceForLanguage(language);
    if (voice) {
      utterance.voice = voice;
    }

    utterance.onend = () => {
      currentUtterance = null;
      if (onEnd) onEnd();
    };

    utterance.onerror = () => {
      currentUtterance = null;
      if (onEnd) onEnd();
    };

    currentUtterance = utterance;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch (err) {
    console.warn('Speech synthesis error:', err);
    return false;
  }
}

/**
 * Stop any ongoing speech
 */
export function stopSpeech(): void {
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel();
    currentUtterance = null;
  }
}

/**
 * Check if browser speech synthesis is currently active
 */
export function isSpeaking(): boolean {
  return typeof window !== 'undefined' && Boolean(window.speechSynthesis?.speaking);
}

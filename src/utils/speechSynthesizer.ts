/**
 * Swedish Speech Synthesis Utility for "Talande tågtavla"
 * Utilizes the browser standard Web Speech API (SpeechSynthesis)
 */

import { TrainAnnouncement } from '../types/railway';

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
 * Find the best available Swedish voice in the browser
 */
export function getSwedishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  // Match sv-SE or sv
  const svVoice = voices.find(
    (v) => v.lang.toLowerCase().startsWith('sv-se') || v.lang.toLowerCase().startsWith('sv')
  );
  return svVoice || null;
}

/**
 * Format a natural, professional Swedish spoken announcement
 */
export function formatTrainSpokenText(
  train: TrainAnnouncement,
  activityType: 'Avgang' | 'Ankomst',
  stationName: string
): string {
  const isDeparture = activityType === 'Avgang';
  const time = train.advertisedTime
    ? new Date(train.advertisedTime).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })
    : '';

  const targetName = isDeparture
    ? train.toLocation.map((t) => t.name).join(', ')
    : train.fromLocation.map((f) => f.name).join(', ');

  const trainLabel = train.trainIdent || train.operator;

  // 1. Cancelled
  if (train.canceled) {
    const reason = train.deviations.length > 0 ? ` Orsak: ${train.deviations[0].description}.` : '';
    return `${isDeparture ? 'Avgången' : 'Ankomsten'} klockan ${time}, ${trainLabel} ${isDeparture ? 'till' : 'från'} ${targetName}, är tyvärr inställd.${reason}`;
  }

  // 2. Track Changed + Delayed
  if (train.trackChanged && train.delayMinutes > 0) {
    const estimated = train.estimatedTime
      ? new Date(train.estimatedTime).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })
      : '';
    const orig = train.originalTrack ? ` tidigare spår ${train.originalTrack}` : '';
    const devText = train.deviations.length > 0 ? ` ${train.deviations[0].description}.` : '';
    return `Observera! Spårändring och försening för ${trainLabel} ${isDeparture ? 'till' : 'från'} ${targetName}. Ny beräknad tid klockan ${estimated}. Tåget ${isDeparture ? 'avgår från' : 'ankommer till'} spår ${train.track},${orig}.${devText}`;
  }

  // 3. Track Changed only
  if (train.trackChanged) {
    const orig = train.originalTrack ? ` tidigare spår ${train.originalTrack}` : '';
    return `Observera spårändring! ${trainLabel} ${isDeparture ? 'till' : 'från'} ${targetName}, ordinarie tid klockan ${time}, ${isDeparture ? 'avgår nu från' : 'ankommer nu till'} spår ${train.track},${orig}.`;
  }

  // 4. Delayed only
  if (train.delayMinutes > 0) {
    const estimated = train.estimatedTime
      ? new Date(train.estimatedTime).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })
      : '';
    const devText = train.deviations.length > 0 ? ` Orsak: ${train.deviations[0].description}.` : '';
    return `Försening för ${trainLabel} ${isDeparture ? 'till' : 'från'} ${targetName}. Ordinarie tid klockan ${time}. Ny beräknad tid är klockan ${estimated}, spår ${train.track}.${devText}`;
  }

  // 5. On time
  return `${isDeparture ? 'Avgång' : 'Ankomst'} klockan ${time}. ${trainLabel} ${isDeparture ? 'till' : 'från'} ${targetName}. Spår ${train.track}.`;
}

/**
 * Speak text out loud in Swedish using browser speech synthesis
 */
export function speakAnnouncement(
  text: string,
  settings: SpeechSettings = DEFAULT_SPEECH_SETTINGS,
  onEnd?: () => void
): boolean {
  if (typeof window === 'undefined' || !window.speechSynthesis) return false;
  if (!settings.enabled) return false;

  try {
    // Cancel previous utterance if speaking
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'sv-SE';
    utterance.rate = settings.rate;
    utterance.pitch = settings.pitch;

    const voice = getSwedishVoice();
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

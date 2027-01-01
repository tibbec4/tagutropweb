import React from 'react';
import { Station, StationTrafficStatus } from '../types/railway';
import { MapPin, CheckCircle2, AlertTriangle, Clock, Loader2 } from 'lucide-react';
import { Language, getTranslations } from '../utils/i18n';

interface StationHeaderProps {
  station: Station;
  trafficStatus?: StationTrafficStatus | null;
  isLoading?: boolean;
  language: Language;
}

export const StationHeader: React.FC<StationHeaderProps> = ({
  station,
  trafficStatus,
  isLoading = false,
  language,
}) => {
  const t = getTranslations(language);

  const renderStatusContent = () => {
    if (!trafficStatus) {
      if (!isLoading) return null;
      return (
        <p className="flex items-center justify-end gap-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-snug">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
          <span className="sr-only">{t.trafficStatusSrPrefix}</span>
          <span className="whitespace-nowrap">{t.loadingTrafficStatus}</span>
        </p>
      );
    }

    const isDisruption = trafficStatus.level === 'DISRUPTION';
    const isMinor = trafficStatus.level === 'MINOR';
    const isSevere =
      isDisruption && (trafficStatus.canceledCount > 0 || trafficStatus.messageCount > 0);

    const IconComponent = isDisruption
      ? AlertTriangle
      : isMinor
      ? Clock
      : CheckCircle2;

    const iconColorClass = isDisruption
      ? isSevere
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-amber-600 dark:text-amber-400'
      : isMinor
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-emerald-600 dark:text-emerald-400';

    const labelColorClass = isDisruption
      ? isSevere
        ? 'text-rose-700 dark:text-rose-300'
        : 'text-amber-700 dark:text-amber-300'
      : isMinor
      ? 'text-amber-700 dark:text-amber-300'
      : 'text-emerald-700 dark:text-emerald-300';

    return (
      <p className="flex items-center justify-end gap-1.5 text-xs sm:text-sm leading-snug min-w-0 text-right">
        <IconComponent className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${iconColorClass}`} aria-hidden="true" />
        <span className="sr-only">{t.trafficStatusSrPrefix}</span>
        <span className={`font-medium shrink-0 whitespace-nowrap ${labelColorClass}`}>
          {trafficStatus.label}
        </span>
        {trafficStatus.detail && (
          <>
            <span className="hidden sm:inline text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true">·</span>
            <span
              className="hidden sm:inline text-slate-600 dark:text-slate-300 truncate"
              title={trafficStatus.detail}
            >
              {trafficStatus.detail}
            </span>
            <span className="sr-only sm:hidden"> ({trafficStatus.detail})</span>
          </>
        )}
      </p>
    );
  };

  return (
    <section
      aria-labelledby="current-station-heading"
      className="shrink-0 w-full bg-slate-100/80 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800/80 px-4 sm:px-8 py-4 sm:py-5 flex items-center justify-between gap-3 sm:gap-6 transition-colors"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <MapPin className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
        <h2
          id="current-station-heading"
          className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight truncate"
        >
          {station.name}
        </h2>
        {station.shortName && station.shortName !== station.name && (
          <span className="text-sm text-slate-500 dark:text-slate-400 font-normal shrink-0">
            <span className="sr-only">{t.signatureSr(station.shortName)}</span>
            <span aria-hidden="true">({station.shortName})</span>
          </span>
        )}
      </div>

      <div className="shrink-0 max-w-[50%] sm:max-w-[45%] flex items-center justify-end min-w-0">
        {renderStatusContent()}
      </div>
    </section>
  );
};

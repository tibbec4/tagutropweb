import React from 'react';
import { TrainAnnouncement } from '../types/railway';
import { AlertTriangle, AlertCircle } from 'lucide-react';
import { getTrainTypeMeta } from './TrainTypeIcon';
import { Language, getTimeLocale, getTranslations } from '../utils/i18n';

interface ThreeColumnBoardProps {
  announcements: TrainAnnouncement[];
  activityType: 'Avgang' | 'Ankomst';
  isLoading: boolean;
  isRefreshing?: boolean;
  stationName: string;
  onSelectTrain: (train: TrainAnnouncement) => void;
  isFilterActive?: boolean;
  language: Language;
}

export const ThreeColumnBoard: React.FC<ThreeColumnBoardProps> = ({
  announcements,
  activityType,
  isLoading,
  isRefreshing = false,
  stationName,
  onSelectTrain,
  isFilterActive = false,
  language,
}) => {
  const t = getTranslations(language);
  const locale = getTimeLocale(language);

  const formatTime = (isoString?: string) => {
    if (!isoString) return '--:--';
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '--:--';
    }
  };

  const isFetching = isLoading || isRefreshing;
  const showEmptyState = !isLoading && announcements.length === 0;

  if (showEmptyState) {
    return (
      <div
        id="train-board-panel"
        role="tabpanel"
        aria-labelledby={activityType === 'Avgang' ? 'tab-avgang' : 'tab-ankomst'}
        className="w-full px-4 sm:px-8 py-8"
      >
        <div
          role="status"
          aria-live="polite"
          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center flex flex-col items-center justify-center"
        >
          <AlertCircle className="w-10 h-10 text-slate-400 dark:text-slate-500 mb-3" aria-hidden="true" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
            {t.noTrainsFoundTitle(activityType === 'Avgang')}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-sm">
            {isFilterActive && activityType === 'Avgang'
              ? t.noTrainsFilteredBody(stationName)
              : t.noTrainsBody(stationName)}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      id="train-board-panel"
      role="tabpanel"
      aria-labelledby={activityType === 'Avgang' ? 'tab-avgang' : 'tab-ankomst'}
      aria-busy={isFetching || undefined}
      className="w-full flex-1 min-h-0 flex flex-col px-3 sm:px-8 pt-1.5"
    >
      {/* Subtle top shimmer indicator bar while fetching */}
      <div className="shrink-0 h-0.5 w-full bg-transparent mb-1.5 rounded-full overflow-hidden" aria-hidden="true">
        {isFetching && <div className="h-full w-full board-shimmer-bar" />}
      </div>

      {/* Screen reader status while loading/refreshing */}
      {isFetching && (
        <span className="sr-only" role="status" aria-live="polite">
          {announcements.length === 0
            ? t.loadingBoardSr(activityType === 'Avgang', stationName)
            : t.refreshingBoardSr(activityType === 'Avgang', stationName)}
        </span>
      )}

      {/* Card Skeleton Loading State */}
      {announcements.length === 0 && isLoading ? (
        <div
          aria-hidden="true"
          className="flex-1 min-h-0 overflow-hidden space-y-3 pb-2"
        >
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="board-shimmer-overlay rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3.5 sm:px-5 sm:py-4 space-y-2 shadow-sm"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="h-6 w-36 sm:w-44 bg-amber-200/60 dark:bg-slate-800 rounded-md" />
                <div className="h-6 w-16 bg-amber-200/60 dark:bg-slate-800 rounded-md" />
              </div>
              <div className="h-4 w-48 sm:w-64 bg-slate-200 dark:bg-slate-800/75 rounded-md" />
              <div className="flex items-center justify-between gap-4 pt-0.5">
                <div className="h-4 w-16 bg-slate-200 dark:bg-slate-800/75 rounded-md" />
                <div className="h-4 w-28 bg-slate-200 dark:bg-slate-800/75 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          className={`relative flex-1 min-h-0 flex flex-col ${
            isFetching ? 'board-shimmer-overlay' : ''
          }`}
        >
          <ul
            role="list"
            aria-label={t.boardListAria(activityType === 'Avgang', stationName)}
            className={`flex-1 min-h-0 overflow-y-auto space-y-3 m-0 p-0 pb-2 list-none transition-opacity duration-200 ${
              isLoading ? 'opacity-70' : 'opacity-100'
            }`}
          >
            {announcements.map((train) => {
              const isDeparture = activityType === 'Avgang';
              const advertisedTime = formatTime(train.advertisedTime);
              const estimatedTime = formatTime(train.estimatedTime);
              const hasDelay =
                train.delayMinutes > 0 &&
                !train.canceled &&
                Boolean(train.estimatedTime) &&
                estimatedTime !== advertisedTime;
              const isCancelled = train.canceled;
              const isTrackChanged = train.trackChanged;

              // Target destination or origin
              const locations = isDeparture ? train.toLocation : train.fromLocation;
              const locationNames = locations.map((l) => l.name).join(', ') || t.unknownLabel;
              const headingLabel = isDeparture ? locationNames : t.fromPrefix(locationNames);

              // Via stations shown in amber directly underneath destination
              const viaNames = (train.viaLocations || []).map((v) => v.name).filter(Boolean).join(', ');

              // Train operator/product formatted as "SJ Snabbtåg (525)"
              const rawProduct = train.productName?.trim();
              const rawNumber = train.trainNumber?.trim();
              const trainDisplayLabel =
                rawProduct && rawProduct !== 'Tåg' && rawNumber && !rawProduct.includes(rawNumber)
                  ? `${rawProduct} (${rawNumber})`
                  : train.trainIdent || rawNumber;

              // Unique deviation lines (excluding bare delay statements already reflected by time)
              const uniqueDeviations = Array.from(
                new Set(
                  train.deviations
                    .map((d) => d.description?.trim())
                    .filter((desc): desc is string => Boolean(desc))
                )
              );

              const preliminaryNotices = isCancelled
                ? []
                : uniqueDeviations.filter((desc) =>
                    /preliminär|justeras\s+både\s+framåt\s+och\s+bakåt|preliminary|adjusted\s+earlier\s+or\s+later/i.test(desc)
                  );

              const regularDeviations = isCancelled
                ? []
                : uniqueDeviations.filter((desc) => {
                    if (/preliminär|justeras\s+både\s+framåt\s+och\s+bakåt|preliminary|adjusted\s+earlier\s+or\s+later/i.test(desc)) {
                      return false;
                    }
                    const normalized = desc.toLowerCase();
                    if (/^försenad\.?$/i.test(normalized)) return false;
                    if (/^försenad\s*(?:ca)?\s*\d+\s*(?:min|minuter)\.?$/i.test(normalized)) {
                      return false;
                    }
                    if (
                      /^ny\s+(?:beräknad\s+)?(?:tid|avgångstid|ankomsttid)(?:\s+(?:kl\.?\s*)?\d{1,2}[:.]\d{2}|\s+\+\d+\s*min)?\.?$/i.test(
                        normalized
                      )
                    ) {
                      return false;
                    }
                    return true;
                  });

              // Unique cancellation reasons
              const cancelReasons = uniqueDeviations.filter((desc) => {
                const lower = desc.toLowerCase();
                return (
                  !lower.startsWith('inställt') &&
                  !lower.startsWith('inställd') &&
                  lower !== 'cancelled'
                );
              });

              const trainTypeMeta = getTrainTypeMeta(train, language);
              const identString = train.trainIdent || train.trainNumber;
              const includeTypeLabel =
                trainTypeMeta.category !== 'generic' &&
                !identString.toLowerCase().includes(trainTypeMeta.label.split(' ')[0].toLowerCase());

              const trackVoiceOverText =
                train.track && train.track !== '-' ? t.srTrack(train.track) : t.srTrackUnassigned;

              // Natural, cohesive VoiceOver sentence
              const accessibleVoiceOverText = [
                isDeparture ? t.srDepartureAt(advertisedTime) : t.srArrivalAt(advertisedTime),
                hasDelay ? t.srNewEstimatedTime(estimatedTime, train.delayMinutes) : '',
                isDeparture ? t.srToPrefix(locationNames) : t.srFromPrefix(locationNames),
                viaNames ? t.srViaPrefix(viaNames) : '',
                trackVoiceOverText,
                includeTypeLabel ? `${trainTypeMeta.label}, ${identString}` : trainDisplayLabel,
                isCancelled
                  ? `${t.srCancelled}${cancelReasons.length > 0 ? `. ${cancelReasons.join('. ')}` : ''}`
                  : '',
                isTrackChanged && !isCancelled
                  ? `${t.srTrackChanged}${train.originalTrack ? t.srPreviousTrack(train.originalTrack) : ''}`
                  : '',
                ...preliminaryNotices,
                ...regularDeviations,
                t.srActivateForRoute,
              ]
                .filter(Boolean)
                .join('. ');

              return (
                <li key={train.id} className="list-none p-0 m-0">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={accessibleVoiceOverText}
                    onClick={() => onSelectTrain(train)}
                    className={`group w-full text-left rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 shadow-sm transition-colors duration-150 cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-slate-950 focus:outline-none ${
                      isCancelled
                        ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-700/50 hover:bg-rose-100/80 dark:hover:bg-rose-950/45'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div aria-hidden="true" className="flex flex-col gap-1 select-none">
                      {/* Row 1: Destination + Departure Time */}
                      <div className="flex items-baseline justify-between gap-3">
                        <span
                          className={`text-xl sm:text-2xl font-medium tracking-tight leading-snug truncate ${
                            isCancelled
                              ? 'line-through text-rose-700 dark:text-rose-300'
                              : 'text-amber-700 dark:text-amber-400 group-hover:text-amber-800 dark:group-hover:text-amber-300'
                          }`}
                        >
                          {headingLabel}
                        </span>

                        <div className="flex items-baseline gap-2.5 shrink-0 font-mono tabular-nums">
                          {isCancelled ? (
                            <span className="text-xl sm:text-2xl font-medium line-through text-slate-400 dark:text-slate-500 leading-snug">
                              {advertisedTime}
                            </span>
                          ) : hasDelay ? (
                            <>
                              <span className="text-xl sm:text-2xl font-normal line-through text-amber-700/80 dark:text-amber-400/90 leading-snug">
                                {advertisedTime}
                              </span>
                              <span className="text-xl sm:text-2xl font-medium text-teal-700 dark:text-teal-400 leading-snug">
                                {estimatedTime}
                              </span>
                            </>
                          ) : (
                            <span className="text-xl sm:text-2xl font-medium text-amber-700 dark:text-amber-400 leading-snug">
                              {advertisedTime}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Row 2: Via stations */}
                      {viaNames && (
                        <p className="text-sm sm:text-[15px] text-amber-700/90 dark:text-amber-400/95 leading-snug">
                          {viaNames}
                        </p>
                      )}

                      {/* Row 3: Track (left) + Train operator & number (right) */}
                      <div className="flex items-baseline justify-between gap-3 pt-0.5 text-sm sm:text-[15px] leading-snug">
                        <span className="text-slate-800 dark:text-slate-100 whitespace-nowrap">
                          <span>{t.trackPrefix}</span>
                          {isTrackChanged &&
                          !isCancelled &&
                          train.originalTrack &&
                          train.originalTrack !== train.track ? (
                            <>
                              <span className="line-through text-slate-500 dark:text-slate-400 mr-1.5 font-mono tabular-nums">
                                {train.originalTrack}
                              </span>
                              <span className="font-semibold text-teal-700 dark:text-teal-400 font-mono tabular-nums">
                                {train.track}
                              </span>
                            </>
                          ) : (
                            <span className="font-mono tabular-nums">{train.track}</span>
                          )}
                        </span>

                        <span className="text-slate-800 dark:text-slate-100 text-right truncate">
                          {trainDisplayLabel}
                        </span>
                      </div>

                      {/* Cancellation block */}
                      {isCancelled && (
                        <div className="mt-2 p-2.5 rounded-xl border text-xs sm:text-sm leading-relaxed bg-rose-100/70 dark:bg-rose-950/50 border-rose-200 dark:border-rose-600/50 text-rose-900 dark:text-rose-200">
                          <div className="flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            <div>
                              <strong className="font-bold text-rose-700 dark:text-rose-300 block">
                                {isDeparture ? t.cancelledDeparture : t.cancelledArrival}
                              </strong>
                              <span className="text-xs text-rose-800 dark:text-rose-200/90 block mt-0.5">
                                {cancelReasons.length > 0
                                  ? cancelReasons.join('. ')
                                  : t.cancelledFallbackReason}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Bold teal/emerald notice for preliminary departure/arrival time */}
                      {preliminaryNotices.length > 0 && (
                        <div className="pt-1 space-y-0.5">
                          {preliminaryNotices.map((notice, idx) => (
                            <p
                              key={`prelim-${idx}`}
                              className="text-sm sm:text-[15px] font-bold text-teal-700 dark:text-teal-400 leading-snug"
                            >
                              {notice}
                            </p>
                          ))}
                        </div>
                      )}

                      {/* Regular deviation lines (e.g. Djur i spår, Fordonsfel, Spårändrat) */}
                      {regularDeviations.length > 0 && (
                        <div className={preliminaryNotices.length > 0 ? 'space-y-0.5' : 'pt-0.5 space-y-0.5'}>
                          {regularDeviations.map((desc, idx) => (
                            <p
                              key={`dev-${idx}`}
                              className="text-sm text-slate-700 dark:text-slate-200 leading-snug"
                            >
                              {desc}
                            </p>
                          ))}
                        </div>
                      )}

                      {/* Subtle additional notes if any */}
                      {(train.otherInformation?.length ?? 0) > 0 && !isCancelled && (
                        <div className="pt-0.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                          {train.otherInformation?.map((info, idx) => (
                            <span key={idx}>{info}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};

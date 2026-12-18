import React from 'react';
import { TrainAnnouncement } from '../types/railway';
import { AlertTriangle, AlertCircle } from 'lucide-react';
import { getTrainTypeMeta } from './TrainTypeIcon';

interface ThreeColumnBoardProps {
  announcements: TrainAnnouncement[];
  activityType: 'Avgang' | 'Ankomst';
  isLoading: boolean;
  isRefreshing?: boolean;
  stationName: string;
  onSelectTrain: (train: TrainAnnouncement) => void;
  isFilterActive?: boolean;
}

export const ThreeColumnBoard: React.FC<ThreeColumnBoardProps> = ({
  announcements,
  activityType,
  isLoading,
  isRefreshing = false,
  stationName,
  onSelectTrain,
  isFilterActive = false,
}) => {
  const formatTime = (isoString?: string) => {
    if (!isoString) return '--:--';
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString('sv-SE', {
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
          className="w-full bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center flex flex-col items-center justify-center"
        >
          <AlertCircle className="w-10 h-10 text-slate-400 dark:text-slate-500 mb-3" aria-hidden="true" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
            Inga {activityType === 'Avgang' ? 'avgångar' : 'ankomster'} hittades
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-sm">
            {isFilterActive && activityType === 'Avgang'
              ? `Inga avgångar från ${stationName} passerar någon av de valda filterstationerna just nu.`
              : `Det finns inga schemalagda tåg just nu vid ${stationName}.`}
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
      className="w-full flex-1 min-h-0 flex flex-col px-4 sm:px-8 py-2"
    >
      <div className="w-full flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-lg dark:shadow-2xl transition-colors">
        {/* 3-Column Header (Fixed) */}
        <div
          aria-hidden="true"
          className="shrink-0 grid grid-cols-12 px-4 sm:px-6 py-3 bg-slate-100 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 select-none"
        >
          <div className="col-span-3 sm:col-span-2">
            <span>Tid</span>
          </div>
          <div className="col-span-6 sm:col-span-8">
            <span>Tåg</span>
          </div>
          <div className="col-span-3 sm:col-span-2 text-center sm:text-right sm:pr-4">
            <span>Spår</span>
          </div>
        </div>

        {/* Subtle top shimmer indicator bar while fetching */}
        <div className="shrink-0 h-0.5 w-full bg-transparent" aria-hidden="true">
          {isFetching && <div className="h-full w-full board-shimmer-bar" />}
        </div>

        {/* Screen reader status while loading/refreshing */}
        {isFetching && (
          <span className="sr-only" role="status" aria-live="polite">
            {announcements.length === 0
              ? `Laddar ${activityType === 'Avgang' ? 'avgångar' : 'ankomster'} för ${stationName}...`
              : `Uppdaterar ${activityType === 'Avgang' ? 'avgångar' : 'ankomster'} för ${stationName}...`}
          </span>
        )}

        {/* Accessible Train List (Scrolls independently) */}
        {announcements.length === 0 && isLoading ? (
          <div
            aria-hidden="true"
            className="flex-1 min-h-0 overflow-hidden divide-y divide-slate-200 dark:divide-slate-800/80"
          >
            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div
                key={i}
                className={`board-shimmer-overlay px-4 sm:px-6 py-4 sm:py-4.5 grid grid-cols-12 gap-2 sm:gap-4 items-center ${
                  i % 2 === 0 ? 'bg-slate-50/90 dark:bg-slate-900/35' : ''
                }`}
              >
                <div className="col-span-3 sm:col-span-2">
                  <div className="h-6 w-14 bg-slate-200 dark:bg-slate-800/75 rounded-md" />
                </div>
                <div className="col-span-6 sm:col-span-8 space-y-2">
                  <div className="h-5 w-40 sm:w-56 bg-slate-200 dark:bg-slate-800/75 rounded-md" />
                  <div className="h-3.5 w-24 sm:w-32 bg-slate-200/70 dark:bg-slate-800/50 rounded-md" />
                </div>
                <div className="col-span-3 sm:col-span-2 flex justify-center sm:justify-end sm:pr-4">
                  <div className="w-10 sm:w-12 h-9 bg-slate-200 dark:bg-slate-800/75 rounded-xl" />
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
              aria-label={`${activityType === 'Avgang' ? 'Tågavgångar' : 'Tågankomster'} vid ${stationName}`}
              className={`flex-1 min-h-0 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/80 m-0 p-0 list-none transition-opacity duration-200 ${
                isLoading ? 'opacity-70' : 'opacity-100'
              }`}
            >
              {announcements.map((train, index) => {
            const isAlternateRow = index % 2 === 1;
            const isDeparture = activityType === 'Avgang';
            const advertisedTime = formatTime(train.advertisedTime);
            const estimatedTime = formatTime(train.estimatedTime);
            const hasDelay = train.delayMinutes > 0 && !train.canceled;
            const isCancelled = train.canceled;
            const isTrackChanged = train.trackChanged;

            // Target destination or origin
            const locations = isDeparture ? train.toLocation : train.fromLocation;
            const locationNames = locations.map((l) => l.name).join(', ') || 'Okänd';

            // Additional non-redundant information about delays, track changes, or train remarks
            const additionalDeviationInfo = Array.from(
              new Set(
                train.deviations
                  .map((d) => d.description?.trim())
                  .filter((desc): desc is string => {
                    if (!desc) return false;
                    const normalized = desc.toLowerCase();
                    // Exclude bare track-change statements without extra explanation
                    if (/^spårändr(at|ing)!?$/i.test(normalized)) return false;
                    if (
                      /^spårändring\s+(?:från\s+spår\s+\S+\s+)?till\s+spår\s+\S+\.?$/i.test(
                        normalized
                      )
                    ) {
                      return false;
                    }
                    if (
                      /^spårändrat!?\s+tåget\s+(?:avgår|ankommer)\s+nu\s+från\s+spår\s+\S+(?:\s*\(tidigare\s+spår\s+\S+\))?\.?$/i.test(
                        normalized
                      )
                    ) {
                      return false;
                    }
                    if (
                      /^(?:spårändr(?:at|ing)[.,!]?\s*)?(?:tidigare|ursprungligt|ordinarie)\s+spår\s+\S+\.?$/i.test(
                        normalized
                      )
                    ) {
                      return false;
                    }
                    // Exclude bare delay/new-time labels that have no additional context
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
                  })
              )
            );

            // Unique cancellation reasons
            const cancelReasons = Array.from(
              new Set(
                train.deviations
                  .map((d) => d.description?.trim())
                  .filter(
                    (desc): desc is string =>
                      Boolean(desc) &&
                      !desc.toLowerCase().startsWith('inställt') &&
                      !desc.toLowerCase().startsWith('inställd')
                  )
              )
            );

            const trainTypeMeta = getTrainTypeMeta(train);
            const identString = train.trainIdent || train.trainNumber;
            const includeTypeLabel =
              trainTypeMeta.category !== 'generic' &&
              !identString.toLowerCase().includes(trainTypeMeta.label.split(' ')[0].toLowerCase());

            const trackVoiceOverText =
              train.track && train.track !== '-' ? `spår ${train.track}` : 'spår ej angivet';

            // Natural, cohesive VoiceOver sentence
            const accessibleVoiceOverText = [
              `${isDeparture ? 'Avgång' : 'Ankomst'} klockan ${advertisedTime}`,
              includeTypeLabel ? `${trainTypeMeta.label}, ${identString}` : identString,
              `${isDeparture ? 'till ' : 'från '}${locationNames}`,
              trackVoiceOverText,
              isCancelled ? `Inställd${cancelReasons.length > 0 ? `. ${cancelReasons.join('. ')}` : ''}` : '',
              hasDelay ? `Försenad till klockan ${estimatedTime}, plus ${train.delayMinutes} minuter` : '',
              isTrackChanged && !isCancelled ? `Observera spårändring till spår ${train.track}${train.originalTrack ? `, tidigare spår ${train.originalTrack}` : ''}` : '',
              !isCancelled && additionalDeviationInfo.length > 0 ? additionalDeviationInfo.join('. ') : '',
              'Aktivera för att visa alla stationer tåget passerar.'
            ].filter(Boolean).join('. ');

            return (
              <li
                key={train.id}
                className="list-none p-0 m-0"
              >
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={accessibleVoiceOverText}
                  onClick={() => onSelectTrain(train)}
                  className={`group w-full text-left grid grid-cols-12 px-4 sm:px-6 py-4 sm:py-4.5 gap-2 sm:gap-4 items-start cursor-pointer transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-inset focus:outline-none ${
                    isCancelled
                      ? isAlternateRow
                        ? 'bg-rose-100/60 hover:bg-rose-100 dark:bg-rose-950/25 dark:hover:bg-rose-950/35'
                        : 'bg-rose-50/90 hover:bg-rose-100/70 dark:bg-rose-950/15 dark:hover:bg-rose-950/25'
                      : isAlternateRow
                      ? 'bg-slate-100/75 hover:bg-slate-200/70 dark:bg-slate-900/40 dark:hover:bg-slate-800/60'
                      : 'hover:bg-slate-100/90 dark:hover:bg-slate-900/60'
                  }`}
                >
                  {/* Column 1: TID (Original time struck through + new estimated time on next row when delayed) */}
                  <div
                    aria-hidden="true"
                    className="col-span-3 sm:col-span-2 flex flex-col items-start pt-0.5 font-mono select-none"
                  >
                    <span
                      className={`text-lg sm:text-xl font-bold tabular-nums tracking-tight leading-tight ${
                        isCancelled
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : hasDelay && train.estimatedTime && estimatedTime !== advertisedTime
                          ? 'line-through text-slate-500 dark:text-slate-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {advertisedTime}
                    </span>
                    {hasDelay && train.estimatedTime && estimatedTime !== advertisedTime && (
                      <span className="text-base sm:text-lg font-bold tabular-nums tracking-tight text-rose-600 dark:text-rose-400 leading-tight mt-0.5">
                        {estimatedTime}
                      </span>
                    )}
                  </div>

                  {/* Column 2: TÅG */}
                  <div
                    aria-hidden="true"
                    className="col-span-6 sm:col-span-8 flex flex-col min-w-0 pr-1 select-none"
                  >
                      {/* Destination / Ursprung & Train identity */}
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight group-hover:text-amber-700 dark:group-hover:text-amber-200 transition-colors">
                          {isDeparture ? locationNames : `Från ${locationNames}`}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 font-mono">
                          {train.trainIdent || train.trainNumber}
                        </span>
                        {train.operator && (
                          <span className="text-xs text-slate-500 hidden md:inline">
                            ({train.operator})
                          </span>
                        )}
                      </div>

                    {/* Cancellation notice only (delays & track changes shown via strikethrough + next row) */}
                    {isCancelled && (
                      <div className="mt-2.5 p-3 rounded-xl border text-xs sm:text-sm leading-relaxed bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-600/50 text-rose-900 dark:text-rose-200">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          <div>
                            <strong className="font-bold text-rose-700 dark:text-rose-300 block">
                              INSTÄLLD {isDeparture ? 'AVGÅNG' : 'ANKOMST'}
                            </strong>
                            {cancelReasons.length > 0 ? (
                              <span className="text-xs text-rose-800 dark:text-rose-200/90 block mt-0.5">
                                {cancelReasons.join('. ')}
                              </span>
                            ) : (
                              <span className="text-xs text-rose-800 dark:text-rose-200/90 block mt-0.5">
                                Resande hänvisas till nästa avgång eller operatörens kundtjänst.
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                      {/* Extra row for additional delay / track change information */}
                      {!isCancelled && additionalDeviationInfo.length > 0 && (
                        <p className="mt-1 text-xs sm:text-sm font-medium text-amber-700 dark:text-amber-300 leading-snug">
                          {additionalDeviationInfo.join(' · ')}
                        </p>
                      )}

                      {/* Informational notes if any (e.g. Bistro, Bokningsbart) */}
                      {(train.otherInformation?.length ?? 0) > 0 && !isCancelled && (
                        <div className="mt-1 text-xs text-slate-600 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                          {train.otherInformation?.map((info, idx) => (
                            <span key={idx}>• {info}</span>
                          ))}
                        </div>
                      )}
                  </div>

                  {/* Column 3: SPÅR (Original track struck through + new track on next row when changed) */}
                  <div
                    aria-hidden="true"
                    className="col-span-3 sm:col-span-2 flex flex-col items-center sm:items-end justify-center pt-0.5 sm:pr-4 select-none"
                  >
                    <div className="min-w-10 sm:min-w-12 min-h-9 px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700/80 flex flex-col items-center justify-center shadow-inner font-mono tabular-nums leading-tight">
                      {isTrackChanged && !isCancelled && train.originalTrack && train.originalTrack !== train.track ? (
                        <>
                          <span className="text-xs sm:text-sm font-semibold line-through text-slate-500 dark:text-slate-400">
                            {train.originalTrack}
                          </span>
                          <span className="text-base sm:text-lg font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                            {train.track}
                          </span>
                        </>
                      ) : (
                        <span
                          className={`text-base sm:text-lg font-bold ${
                            isCancelled
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : isTrackChanged
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {train.track}
                        </span>
                      )}
                    </div>
                  </div>
                  </button>
              </li>
            );
          })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

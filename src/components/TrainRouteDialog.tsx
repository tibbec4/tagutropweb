import React, { useState, useEffect, useRef, useMemo } from 'react';
import { TrainAnnouncement, TrainStop, TrainRouteResponse } from '../types/railway';
import {
  X,
  Train,
  TrainFront,
  AlertCircle,
  Loader2,
  MapPin,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { handleDialogTabTrap } from '../utils/focusTrap';
import { TrainRouteMap } from './TrainRouteMap';
import { computeTrainPosition } from '../utils/trainPosition';
import { Language, getTimeLocale, getTranslations } from '../utils/i18n';

interface TrainRouteDialogProps {
  train: TrainAnnouncement | null;
  currentStationSignature: string;
  onClose: () => void;
  isDarkMode?: boolean;
  language: Language;
}

export const TrainRouteDialog: React.FC<TrainRouteDialogProps> = ({
  train,
  currentStationSignature,
  onClose,
  isDarkMode = true,
  language,
}) => {
  const t = getTranslations(language);
  const locale = getTimeLocale(language);
  const [stops, setStops] = useState<TrainStop[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const serverOffsetMsRef = useRef<number>(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const formatTime = (isoString?: string) => {
    if (!isoString) return '–';
    try {
      return new Date(isoString).toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '–';
    }
  };

  // Focus management on open
  useEffect(() => {
    if (train) {
      const timer = setTimeout(() => {
        closeButtonRef.current?.focus();
      }, 40);
      return () => clearTimeout(timer);
    }
  }, [train]);

  // Close on Escape key
  useEffect(() => {
    if (!train) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [train, onClose]);

  // Fetch route stops when train changes and silently refresh every 30s while open
  useEffect(() => {
    if (!train) {
      setStops([]);
      setError(null);
      serverOffsetMsRef.current = 0;
      return;
    }

    let cancelled = false;

    const params = new URLSearchParams({
      trainNumber: train.trainNumber,
      trainIdent: train.trainIdent || train.trainNumber,
      currentSig: currentStationSignature,
      fromSig: train.fromLocation[0]?.signature || currentStationSignature,
      toSig: train.toLocation[0]?.signature || currentStationSignature,
      track: train.track || '-',
    });

    if (train.scheduledDepartureDateTime) {
      params.set('scheduledDepartureDateTime', train.scheduledDepartureDateTime);
    }
    if (train.advertisedTime) {
      params.set('advertisedTime', train.advertisedTime);
    }

    const loadRoute = (isInitial: boolean) => {
      if (isInitial) {
        setIsLoading(true);
        setError(null);
      }

      fetch(`/api/train/route?${params.toString()}`)
        .then(async (res) => {
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          const data: TrainRouteResponse = await res.json();
          if (!cancelled) {
            if (data.serverTime) {
              const parsedServerMs = Date.parse(data.serverTime);
              if (Number.isFinite(parsedServerMs)) {
                serverOffsetMsRef.current = parsedServerMs - Date.now();
              }
            }
            setStops(data.stops || []);
            setNowMs(Date.now() + serverOffsetMsRef.current);
            if (isInitial) {
              setIsLoading(false);
            }
          }
        })
        .catch((err) => {
          console.error('Failed to fetch train route:', err);
          if (!cancelled && isInitial) {
            setError(t.routeFetchError);
            setIsLoading(false);
          }
        });
    };

    loadRoute(true);
    const refreshTimer = window.setInterval(() => loadRoute(false), 30000);
    const clockTimer = window.setInterval(() => {
      setNowMs(Date.now() + serverOffsetMsRef.current);
    }, 15000);

    return () => {
      cancelled = true;
      window.clearInterval(refreshTimer);
      window.clearInterval(clockTimer);
    };
  }, [train, currentStationSignature]);

  const trainPosition = useMemo(
    () => computeTrainPosition(stops, nowMs, language),
    [stops, nowMs, language]
  );

  // Track which stop index is the furthest recorded actual stop (for subtle table hints)
  const lastActualStopIndex = useMemo(() => {
    let idx = -1;
    for (let i = stops.length - 1; i >= 0; i--) {
      if (!stops[i].canceled && (stops[i].actualDeparture || stops[i].actualArrival)) {
        idx = i;
        break;
      }
    }
    return idx;
  }, [stops]);

  if (!train) return null;

  const fromName = train.fromLocation.map((l) => l.name).join(', ');
  const toName = train.toLocation.map((l) => l.name).join(', ');

  const renderPositionCard = () => {
    if (stops.length === 0 || trainPosition.state === 'unknown') return null;

    const isInTransit = trainPosition.state === 'in_transit';
    const isAtStation = trainPosition.state === 'at_station';
    const isArrived = trainPosition.state === 'arrived';
    const isCanceled = trainPosition.state === 'canceled';

    const containerClass = isInTransit || isArrived
      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-500/35'
      : isAtStation
      ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-400/35'
      : isCanceled
      ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-500/35'
      : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800';

    const iconBgClass = isInTransit || isArrived
      ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
      : isAtStation
      ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
      : isCanceled
      ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
      : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300';

    const labelColorClass = isInTransit || isArrived
      ? 'text-emerald-700 dark:text-emerald-400'
      : isAtStation
      ? 'text-amber-700 dark:text-amber-400'
      : isCanceled
      ? 'text-rose-700 dark:text-rose-400'
      : 'text-slate-600 dark:text-slate-400';

    const IconComponent = isInTransit
      ? TrainFront
      : isAtStation
      ? MapPin
      : isArrived
      ? CheckCircle2
      : isCanceled
      ? AlertCircle
      : Clock;

    const eyebrowText = isInTransit
      ? t.posEyebrowInTransit
      : isAtStation
      ? t.posEyebrowAtStation
      : isArrived
      ? t.posEyebrowArrived
      : isCanceled
      ? t.posEyebrowCanceled
      : t.posEyebrowNotDeparted;

    return (
      <section
        aria-label={t.posRegionAria}
        className={`rounded-xl border px-4 py-3.5 transition-colors ${containerClass}`}
      >
        <div className="flex items-start gap-3">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconBgClass}`}>
            <IconComponent className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <p className={`text-[11px] font-bold uppercase tracking-wider ${labelColorClass}`}>
              {eyebrowText}
            </p>
            <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
              {trainPosition.headline}
            </p>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-snug">
              {trainPosition.detail}
            </p>

            {isInTransit &&
              trainPosition.fromStop &&
              trainPosition.nextStop &&
              typeof trainPosition.progressRatio === 'number' && (
                <div className="pt-2 space-y-1" aria-hidden="true">
                  <div className="h-1.5 w-full rounded-full bg-emerald-200/80 dark:bg-emerald-950 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-700"
                      style={{ width: `${Math.round(trainPosition.progressRatio * 100)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                    <span className="truncate max-w-[45%]">{trainPosition.fromStop.name}</span>
                    <span className="truncate max-w-[45%] text-right">{trainPosition.nextStop.name}</span>
                  </div>
                </div>
              )}
          </div>
        </div>
      </section>
    );
  };

  return (
    <div
      id="train-route-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="train-route-dialog-title"
      aria-describedby="train-route-dialog-subtitle"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/50 dark:bg-black/70 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Dialog panel */}
      <div
        ref={dialogRef}
        onKeyDown={(e) => handleDialogTabTrap(e, dialogRef.current)}
        className="relative z-10 w-full max-w-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <Train className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <h2
                id="train-route-dialog-title"
                className="text-lg font-bold text-slate-900 dark:text-white tracking-tight truncate"
              >
                {train.trainIdent || t.trainFallbackPrefix(train.trainNumber)}
              </h2>
            </div>
            <p
              id="train-route-dialog-subtitle"
              className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 truncate"
            >
              {fromName && toName && fromName !== toName
                ? `${fromName} → ${toName}`
                : toName || fromName}
              {train.operator ? ` · ${train.operator}` : ''}
            </p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={t.routeDialogCloseAria}
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 focus:outline-none"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="sr-only" role="status" aria-live="polite">
            {!isLoading && !error && stops.length > 0
              ? t.routeLoadedSr(
                  stops.length,
                  train.trainIdent || t.trainFallbackPrefix(train.trainNumber),
                  trainPosition.voiceOverSummary
                )
              : ''}
          </div>
          {isLoading ? (
            <div
              role="status"
              aria-live="polite"
              className="py-12 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-400"
            >
              <Loader2 className="w-6 h-6 text-amber-600 dark:text-amber-400 animate-spin" aria-hidden="true" />
              <span className="text-sm">{t.routeLoadingText}</span>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="py-10 flex flex-col items-center justify-center gap-2 text-center"
            >
              <AlertCircle className="w-7 h-7 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <p className="text-sm text-rose-700 dark:text-rose-300 font-medium">{error}</p>
            </div>
          ) : stops.length === 0 ? (
            <div
              role="status"
              className="py-10 text-center text-sm text-slate-600 dark:text-slate-400"
            >
              {t.routeNoStops}
            </div>
          ) : (
            <>
              {renderPositionCard()}

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto bg-white dark:bg-slate-900/30">
              <table className="w-full text-left border-collapse">
                <caption className="sr-only">
                  {t.routeTableCaption(train.trainIdent || train.trainNumber)}
                </caption>
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    <th scope="col" className="py-3 px-3 sm:px-4">
                      {t.colStation}
                    </th>
                    <th scope="col" className="py-3 px-2.5 sm:px-4 whitespace-nowrap">
                      {t.colArrival}
                    </th>
                    <th scope="col" className="py-3 px-2.5 sm:px-4 whitespace-nowrap">
                      {t.colDeparture}
                    </th>
                    <th scope="col" className="py-3 px-3 sm:px-4 text-right whitespace-nowrap">
                      {t.colTrack}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/70 text-sm">
                  {stops.map((stop, index) => {
                    const isCurrent =
                      stop.signature.toLowerCase() === currentStationSignature.toLowerCase();

                    const arrAdv = formatTime(stop.arrivalTime);
                    const arrEst =
                      stop.estimatedArrival &&
                      formatTime(stop.estimatedArrival) !== arrAdv
                        ? formatTime(stop.estimatedArrival)
                        : null;

                    const depAdv = formatTime(stop.departureTime);
                    const depEst =
                      stop.estimatedDeparture &&
                      formatTime(stop.estimatedDeparture) !== depAdv
                        ? formatTime(stop.estimatedDeparture)
                        : null;

                    const isPassed =
                      !stop.canceled &&
                      lastActualStopIndex >= 0 &&
                      (index < lastActualStopIndex ||
                        (index === lastActualStopIndex && Boolean(stop.actualDeparture)));
                    const isNextStop =
                      (trainPosition.state === 'in_transit' ||
                        trainPosition.state === 'at_station') &&
                      trainPosition.nextStop?.signature.toLowerCase() ===
                        stop.signature.toLowerCase() &&
                      index > lastActualStopIndex;
                    const isAtThisStop =
                      trainPosition.state === 'at_station' &&
                      index === lastActualStopIndex;

                    return (
                      <tr
                        key={`${stop.signature}-${index}`}
                        aria-current={isCurrent ? 'location' : undefined}
                        className={
                          stop.canceled
                            ? 'bg-rose-50 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200'
                            : isCurrent
                            ? 'bg-amber-50 dark:bg-amber-500/15 text-slate-950 dark:text-white'
                            : isPassed
                            ? 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900/60'
                            : 'text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900/60'
                        }
                      >
                        <td className="py-3 px-3 sm:px-4 font-semibold">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {isCurrent && (
                              <MapPin
                                className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span className={isCurrent ? 'text-amber-800 dark:text-amber-300 font-bold' : ''}>
                              {stop.name}
                            </span>
                            {isCurrent && (
                              <span className="sr-only">{t.srSelectedStation}</span>
                            )}
                            {isPassed && (
                              <span className="sr-only">{t.srPassed}</span>
                            )}
                            {isAtThisStop && (
                              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                                {t.badgeHereNow}
                              </span>
                            )}
                            {isNextStop && (
                              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                {t.badgeNext}
                              </span>
                            )}
                            {stop.canceled && (
                              <span className="text-xs font-bold text-rose-700 dark:text-rose-400">
                                {t.badgeCancelled}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-2.5 sm:px-4 font-mono tabular-nums whitespace-nowrap">
                          {arrAdv === '–' ? (
                            <>
                              <span aria-hidden="true">–</span>
                              <span className="sr-only">{t.srNoArrival}</span>
                            </>
                          ) : arrEst ? (
                            <div className="flex flex-col leading-tight">
                              <span className="sr-only">
                                {t.srScheduledArrival(arrAdv)}
                              </span>
                              <span aria-hidden="true" className="line-through text-slate-500 dark:text-slate-400 text-xs sm:text-sm">
                                {arrAdv}
                              </span>
                              <span className="text-rose-600 dark:text-rose-400 font-bold mt-0.5">
                                {arrEst}
                              </span>
                            </div>
                          ) : (
                            <span>{arrAdv}</span>
                          )}
                        </td>
                        <td className="py-3 px-2.5 sm:px-4 font-mono tabular-nums whitespace-nowrap">
                          {depAdv === '–' ? (
                            <>
                              <span aria-hidden="true">–</span>
                              <span className="sr-only">{t.srNoDeparture}</span>
                            </>
                          ) : depEst ? (
                            <div className="flex flex-col leading-tight">
                              <span className="sr-only">
                                {t.srScheduledDeparture(depAdv)}
                              </span>
                              <span aria-hidden="true" className="line-through text-slate-500 dark:text-slate-400 text-xs sm:text-sm">
                                {depAdv}
                              </span>
                              <span className="text-rose-600 dark:text-rose-400 font-bold mt-0.5">
                                {depEst}
                              </span>
                            </div>
                          ) : (
                            <span>{depAdv}</span>
                          )}
                        </td>
                        <td className="py-3 px-3 sm:px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                          {stop.track && stop.track !== '-' ? (
                            <span className="inline-flex items-center justify-center min-w-[2rem] px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700/80 text-slate-900 dark:text-slate-100">
                              <span className="sr-only">{t.colTrack} </span>
                              {stop.track}
                            </span>
                          ) : (
                            <span className="inline-flex items-center justify-center min-w-[2rem] px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700/80 text-slate-500 dark:text-slate-400">
                              <span aria-hidden="true">–</span>
                              <span className="sr-only">{t.srNoTrackAssigned}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  </tbody>
                </table>
              </div>

              <TrainRouteMap
                stops={stops}
                currentStationSignature={currentStationSignature}
                trainIdent={train.trainIdent || t.trainFallbackPrefix(train.trainNumber)}
                isDarkMode={isDarkMode}
                trainPosition={trainPosition}
                language={language}
              />
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white text-sm font-semibold border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 focus:outline-none"
          >
            {t.closeButton}
          </button>
        </div>
      </div>
    </div>
  );
};

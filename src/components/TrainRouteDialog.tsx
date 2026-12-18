import React, { useState, useEffect, useRef } from 'react';
import { TrainAnnouncement, TrainStop, TrainRouteResponse } from '../types/railway';
import { X, Train, AlertCircle, Loader2, MapPin } from 'lucide-react';
import { handleDialogTabTrap } from '../utils/focusTrap';
import { TrainRouteMap } from './TrainRouteMap';

interface TrainRouteDialogProps {
  train: TrainAnnouncement | null;
  currentStationSignature: string;
  onClose: () => void;
  isDarkMode?: boolean;
}

export const TrainRouteDialog: React.FC<TrainRouteDialogProps> = ({
  train,
  currentStationSignature,
  onClose,
  isDarkMode = true,
}) => {
  const [stops, setStops] = useState<TrainStop[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const formatTime = (isoString?: string) => {
    if (!isoString) return '–';
    try {
      return new Date(isoString).toLocaleTimeString('sv-SE', {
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

  // Fetch route stops when train changes
  useEffect(() => {
    if (!train) {
      setStops([]);
      setError(null);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(null);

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

    fetch(`/api/train/route?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data: TrainRouteResponse = await res.json();
        if (!cancelled) {
          setStops(data.stops || []);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        console.error('Failed to fetch train route:', err);
        if (!cancelled) {
          setError('Kunde inte hämta tågets stationer just nu.');
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [train, currentStationSignature]);

  if (!train) return null;

  const fromName = train.fromLocation.map((l) => l.name).join(', ');
  const toName = train.toLocation.map((l) => l.name).join(', ');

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
                {train.trainIdent || `Tåg ${train.trainNumber}`}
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
            aria-label="Stäng dialogruta"
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 focus:outline-none"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="sr-only" role="status" aria-live="polite">
            {!isLoading && !error && stops.length > 0
              ? `Visar ${stops.length} stationer för ${train.trainIdent || `Tåg ${train.trainNumber}`}.`
              : ''}
          </div>
          {isLoading ? (
            <div
              role="status"
              aria-live="polite"
              className="py-12 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-400"
            >
              <Loader2 className="w-6 h-6 text-amber-600 dark:text-amber-400 animate-spin" aria-hidden="true" />
              <span className="text-sm">Hämtar stationer längs sträckan...</span>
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
              Inga stationer hittades för detta tåg.
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto bg-white dark:bg-slate-900/30">
              <table className="w-full text-left border-collapse">
                <caption className="sr-only">
                  Stationer som {train.trainIdent || train.trainNumber} passerar med ankomst, avgång och spår
                </caption>
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    <th scope="col" className="py-3 px-3 sm:px-4">
                      Station
                    </th>
                    <th scope="col" className="py-3 px-2.5 sm:px-4 whitespace-nowrap">
                      Ankomst
                    </th>
                    <th scope="col" className="py-3 px-2.5 sm:px-4 whitespace-nowrap">
                      Avgång
                    </th>
                    <th scope="col" className="py-3 px-3 sm:px-4 text-right whitespace-nowrap">
                      Spår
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

                    return (
                      <tr
                        key={`${stop.signature}-${index}`}
                        aria-current={isCurrent ? 'location' : undefined}
                        className={
                          stop.canceled
                            ? 'bg-rose-50 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200'
                            : isCurrent
                            ? 'bg-amber-50 dark:bg-amber-500/15 text-slate-950 dark:text-white'
                            : 'text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900/60'
                        }
                      >
                        <td className="py-3 px-3 sm:px-4 font-semibold">
                          <div className="flex items-center gap-2">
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
                              <span className="sr-only"> (vald station)</span>
                            )}
                            {stop.canceled && (
                              <span className="text-xs font-bold text-rose-700 dark:text-rose-400">
                                Inställd
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-2.5 sm:px-4 font-mono tabular-nums whitespace-nowrap">
                          {arrAdv === '–' ? (
                            <>
                              <span aria-hidden="true">–</span>
                              <span className="sr-only">Ingen ankomst</span>
                            </>
                          ) : arrEst ? (
                            <div className="flex flex-col leading-tight">
                              <span className="sr-only">
                                Ordinarie ankomst {arrAdv}, ny beräknad tid{' '}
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
                              <span className="sr-only">Ingen avgång</span>
                            </>
                          ) : depEst ? (
                            <div className="flex flex-col leading-tight">
                              <span className="sr-only">
                                Ordinarie avgång {depAdv}, ny beräknad tid{' '}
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
                              <span className="sr-only">Spår </span>
                              {stop.track}
                            </span>
                          ) : (
                            <span className="inline-flex items-center justify-center min-w-[2rem] px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700/80 text-slate-500 dark:text-slate-400">
                              <span aria-hidden="true">–</span>
                              <span className="sr-only">Inget spår angivet</span>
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
                trainIdent={train.trainIdent || `Tåg ${train.trainNumber}`}
                isDarkMode={isDarkMode}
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
            Stäng
          </button>
        </div>
      </div>
    </div>
  );
};

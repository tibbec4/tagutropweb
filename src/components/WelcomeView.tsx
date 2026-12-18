import React from 'react';
import { Navigation, Search, TrainFront } from 'lucide-react';
import { Station } from '../types/railway';

interface WelcomeViewProps {
  onLocateUser: () => void;
  isLocating: boolean;
  locationError: string | null;
  onOpenStationDialog: () => void;
  quickStations: Station[];
  onSelectStation: (station: Station) => void;
}

export const WelcomeView: React.FC<WelcomeViewProps> = ({
  onLocateUser,
  isLocating,
  locationError,
  onOpenStationDialog,
  quickStations,
  onSelectStation,
}) => {
  return (
    <main
      id="main-content"
      role="main"
      tabIndex={-1}
      className="flex-1 min-h-0 w-full overflow-y-auto flex items-center justify-center px-5 py-8 sm:px-8 focus:outline-none"
    >
      <div className="w-full max-w-lg mx-auto text-center space-y-8">
        {/* Emblem & Headline */}
        <div className="space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs dark:shadow-none flex items-center justify-center">
            <TrainFront className="w-7 h-7 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight text-balance">
            Hitta din tågstation
          </h2>

          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-md mx-auto">
            Få realtidsinformation om avgångar, ankomster, spårändringar och förseningar direkt från närmaste station.
          </p>
        </div>

        {/* Primary Geolocation Action */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={onLocateUser}
            disabled={isLocating}
            aria-label={
              isLocating
                ? 'Söker närmaste station via geolokalisering...'
                : 'Hitta min station med hjälp av din nuvarande plats'
            }
            className="w-full sm:w-auto min-w-[260px] min-h-[56px] px-8 py-4 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-bold text-base sm:text-lg inline-flex items-center justify-center gap-3 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-wait focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-slate-950 focus:outline-none"
          >
            <Navigation
              className={`w-5 h-5 shrink-0 ${isLocating ? 'motion-safe:animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span className="whitespace-nowrap">
              {isLocating ? 'Söker närmaste station...' : 'Hitta min station'}
            </span>
          </button>

          <p className="text-xs text-slate-600 dark:text-slate-400">
            Använder enhetens plats för att välja stationen närmast dig.
          </p>

          {locationError && (
            <p
              role="alert"
              aria-live="assertive"
              className="text-sm text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 rounded-xl px-4 py-3 max-w-md mx-auto"
            >
              {locationError}
            </p>
          )}
        </div>

        {/* Secondary Manual Selection */}
        <div className="pt-6 border-t border-slate-200 dark:border-slate-800/80 space-y-4">
          <button
            type="button"
            onClick={onOpenStationDialog}
            aria-haspopup="dialog"
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-slate-950 focus:outline-none"
          >
            <Search className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <span>Välj station manuellt</span>
          </button>

          {quickStations.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-slate-600 dark:text-slate-400">Eller börja direkt med en större knutpunkt:</p>
              <ul
                className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 m-0 p-0 list-none"
                role="list"
                aria-label="Större knutpunkter"
              >
                {quickStations.map((station) => (
                  <li key={station.signature} className="m-0 p-0 list-none">
                    <button
                      type="button"
                      onClick={() => onSelectStation(station)}
                      className="text-sm font-medium text-amber-700 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200 underline-offset-4 hover:underline px-1.5 py-1 rounded transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus:outline-none"
                    >
                      {station.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </main>
  );
};

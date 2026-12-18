import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Station } from '../types/railway';
import { Search, Check, MapPin, X, Clock } from 'lucide-react';
import { handleDialogTabTrap } from '../utils/focusTrap';

interface StationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  stations: Station[];
  selectedStation: Station | null;
  onSelectStation: (station: Station) => void;
  recentStations?: Station[];
  onClearRecentStations?: () => void;
}

export const StationDialog: React.FC<StationDialogProps> = ({
  isOpen,
  onClose,
  stations,
  selectedStation,
  onSelectStation,
  recentStations = [],
  onClearRecentStations,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Reset state and focus autocomplete input when dialog opens
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(-1);
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 40);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Autocomplete matching with prefix prioritization
  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Prioritize major hubs first when query is empty
      const hubs = stations.filter((s) => s.isMajorHub);
      const others = stations.filter((s) => !s.isMajorHub);
      return [...hubs, ...others].slice(0, 40);
    }

    const startsWith: Station[] = [];
    const contains: Station[] = [];

    for (const s of stations) {
      const name = s.name.toLowerCase();
      const shortName = (s.shortName || '').toLowerCase();
      const sig = s.signature.toLowerCase();

      if (name.startsWith(q) || shortName.startsWith(q) || sig === q) {
        startsWith.push(s);
      } else if (name.includes(q) || shortName.includes(q) || sig.includes(q)) {
        contains.push(s);
      }
    }

    return [...startsWith, ...contains].slice(0, 50);
  }, [stations, query]);

  // Keep active index within bounds
  useEffect(() => {
    if (suggestions.length === 0) {
      setActiveIndex(-1);
    } else if (activeIndex >= suggestions.length) {
      setActiveIndex(0);
    }
  }, [suggestions, activeIndex]);

  // Scroll highlighted option into view
  useEffect(() => {
    if (activeIndex >= 0 && listRef.current) {
      const activeEl = listRef.current.children[activeIndex] as HTMLElement | undefined;
      activeEl?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  const handleSelect = (station: Station) => {
    onSelectStation(station);
    onClose();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter') {
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault();
        handleSelect(suggestions[activeIndex]);
      } else if (query.trim() && suggestions.length > 0) {
        e.preventDefault();
        handleSelect(suggestions[0]);
      }
    }
  };

  if (!isOpen) return null;

  const activeDescendantId =
    activeIndex >= 0 && suggestions[activeIndex]
      ? `station-autocomplete-option-${suggestions[activeIndex].signature}`
      : undefined;

  return (
    <div
      id="station-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="station-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/40 dark:bg-black/70 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Dialog surface */}
      <div
        ref={dialogRef}
        onKeyDown={(e) => handleDialogTabTrap(e, dialogRef.current)}
        className="relative z-10 w-full max-w-md bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <h2
              id="station-dialog-title"
              className="text-lg font-bold text-slate-900 dark:text-white tracking-tight"
            >
              {selectedStation ? 'Byt station' : 'Välj station'}
            </h2>
          </div>
          {selectedStation && (
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
              <span className="sr-only">Nuvarande station: </span>
              {selectedStation.name}
            </span>
          )}
        </div>

        {/* Autocomplete Body */}
        <div className="p-5 flex-1 flex flex-col min-h-0 space-y-3">
          <div>
            <label
              htmlFor="station-autocomplete-input"
              className="block text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-2"
            >
              Sök station
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                id="station-autocomplete-input"
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={suggestions.length > 0}
                aria-controls="station-autocomplete-listbox"
                aria-activedescendant={activeDescendantId}
                aria-describedby="station-autocomplete-status"
                autoComplete="off"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Skriv stationsnamn (t.ex. Göteborg, Uppsala)..."
                className="w-full pl-10 pr-9 py-3 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setActiveIndex(-1);
                    inputRef.current?.focus();
                  }}
                  aria-label="Rensa sökfält"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus:outline-none"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Screen-reader live status */}
          <div id="station-autocomplete-status" className="sr-only" aria-live="polite">
            {suggestions.length === 0
              ? 'Inga stationer matchar sökningen.'
              : `${suggestions.length} stationer visas. Använd piltangenterna eller tryck på en station för att välja.`}
          </div>

          {/* Recently Visited Stations (shown when not actively filtering by search text) */}
          {!query.trim() && recentStations.length > 0 && (
            <section aria-labelledby="recent-stations-heading" className="space-y-2">
              <div className="flex items-center justify-between">
                <h3
                  id="recent-stations-heading"
                  className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Nyligen besökta stationer</span>
                </h3>
                {onClearRecentStations && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearRecentStations();
                      inputRef.current?.focus();
                    }}
                    aria-label="Rensa nyligen besökta stationer"
                    className="text-xs text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer px-1.5 py-0.5 rounded focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus:outline-none"
                  >
                    Rensa
                  </button>
                )}
              </div>

              <ul className="flex flex-wrap gap-2 m-0 p-0 list-none" role="list" aria-label="Nyligen besökta stationer">
                {recentStations.map((station) => {
                  const isCurrent = selectedStation
                    ? station.signature.toLowerCase() === selectedStation.signature.toLowerCase()
                    : false;
                  return (
                    <li key={`recent-${station.signature}`} className="m-0 p-0 list-none">
                      <button
                        type="button"
                        onClick={() => handleSelect(station)}
                        aria-label={`${station.name}, signatur ${station.signature}${isCurrent ? ', nuvarande station' : ''}. Välj nyligen besökt station.`}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus:outline-none ${
                          isCurrent
                            ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-400 dark:border-amber-400/50 text-amber-800 dark:text-amber-300 font-bold'
                            : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        <span className="truncate max-w-[160px]">{station.name}</span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true">
                          {station.signature}
                        </span>
                        {isCurrent && (
                          <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Section label above station listbox */}
          <div className="flex items-center justify-between pt-0.5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {query.trim() ? `Sökresultat (${suggestions.length})` : 'Knutpunkter & stationer'}
            </span>
          </div>

          {/* Autocomplete suggestions listbox */}
          <ul
            ref={listRef}
            id="station-autocomplete-listbox"
            role="listbox"
            aria-label="Föreslagna stationer"
            className="flex-1 min-h-[160px] max-h-60 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800/70 bg-slate-50 dark:bg-slate-900/50 p-0 m-0 list-none"
          >
            {suggestions.length === 0 ? (
              <li role="none" className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Ingen station hittades för &ldquo;{query}&rdquo;
              </li>
            ) : (
              suggestions.map((station, idx) => {
                const isSelected = selectedStation
                  ? station.signature.toLowerCase() === selectedStation.signature.toLowerCase()
                  : false;
                const isActive = idx === activeIndex;

                return (
                  <li
                    key={station.signature}
                    role="none"
                    className="p-0 m-0 list-none"
                  >
                    <button
                      type="button"
                      id={`station-autocomplete-option-${station.signature}`}
                      role="option"
                      aria-selected={isActive}
                      onClick={() => handleSelect(station)}
                      aria-label={`${station.name}, signatur ${station.signature}${isSelected ? ', nuvarande station' : ''}`}
                      className={`w-full px-4 py-3 text-left flex items-center justify-between text-sm transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-inset focus:outline-none ${
                        isActive
                          ? 'bg-amber-100 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200 font-semibold'
                          : isSelected
                          ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300 font-bold'
                          : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <span className="truncate">{station.name}</span>
                        <span className="text-xs font-mono text-slate-500 shrink-0" aria-hidden="true">
                          {station.signature}
                        </span>
                      </div>
                      {isSelected && (
                        <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>

        {/* Footer with Cancel (Avbryt) button */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white text-sm font-semibold border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 focus:outline-none"
          >
            Avbryt
          </button>
        </div>
      </div>
    </div>
  );
};

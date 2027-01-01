import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Station } from '../types/railway';
import { Filter, Search, X } from 'lucide-react';
import { handleDialogTabTrap } from '../utils/focusTrap';
import { Language, getTranslations } from '../utils/i18n';

interface FilterDialogProps {
  isOpen: boolean;
  onClose: () => void;
  stations: Station[];
  selectedSignatures: string[];
  onConfirm: (selectedSignatures: string[]) => void;
  language: Language;
}

export const FilterDialog: React.FC<FilterDialogProps> = ({
  isOpen,
  onClose,
  stations,
  selectedSignatures,
  onConfirm,
  language,
}) => {
  const t = getTranslations(language);
  const [draftSelected, setDraftSelected] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [actionStatus, setActionStatus] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Sync draft selection when dialog opens
  useEffect(() => {
    if (isOpen) {
      setDraftSelected(new Set(selectedSignatures));
      setSearchQuery('');
      setActionStatus('');
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 40);
      return () => clearTimeout(timer);
    }
  }, [isOpen, selectedSignatures]);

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

  const filteredStations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return stations;
    return stations.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.signature.toLowerCase().includes(q) ||
        (s.shortName && s.shortName.toLowerCase().includes(q))
    );
  }, [stations, searchQuery]);

  const toggleStation = (signature: string) => {
    setActionStatus('');
    setDraftSelected((prev) => {
      const next = new Set(prev);
      if (next.has(signature)) {
        next.delete(signature);
      } else {
        next.add(signature);
      }
      return next;
    });
  };

  const handleClear = () => {
    setDraftSelected(new Set());
    setActionStatus(t.clearedAllStationsStatus);
    searchInputRef.current?.focus();
  };

  const handleConfirm = () => {
    onConfirm(Array.from(draftSelected));
  };

  if (!isOpen) return null;

  return (
    <div
      id="filter-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="filter-dialog-title"
      aria-describedby="filter-dialog-description"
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
        className="relative z-10 w-full max-w-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Filter className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="filter-dialog-title"
                className="text-lg font-bold text-slate-900 dark:text-white tracking-tight"
              >
                {t.filterLegend}
              </h2>
              <p id="filter-dialog-description" className="text-xs text-slate-500 dark:text-slate-400">
                {t.filterDialogDesc(draftSelected.size)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeFilterDialogAria}
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus:outline-none"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Search bar for easy navigation among all stations */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-950">
          <label htmlFor="filter-station-search" className="sr-only">
            {t.searchAllStationsSr}
          </label>
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              id="filter-station-search"
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setActionStatus('');
                setSearchQuery(e.target.value);
              }}
              placeholder={t.searchInListPlaceholder}
              aria-describedby="filter-station-count"
              className="w-full pl-10 pr-9 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setActionStatus('');
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label={t.clearSearchAria}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus:outline-none"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <div id="filter-station-count" className="sr-only" aria-live="polite">
            {t.filterCountLive(actionStatus, filteredStations.length, draftSelected.size)}
          </div>
        </div>

        {/* All stations checkbox list */}
        <div className="flex-1 overflow-y-auto px-3 py-2">
          {filteredStations.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.noStationMatches(searchQuery)}
            </p>
          ) : (
            <ul
              aria-label={t.allStationsAria}
              className="divide-y divide-slate-200 dark:divide-slate-800/60 m-0 p-0 list-none"
            >
              {filteredStations.map((station) => {
                const isChecked = draftSelected.has(station.signature);
                const checkboxId = `filter-station-cb-${station.signature}`;
                return (
                  <li key={station.signature} className="m-0 p-0 list-none">
                    <label
                      htmlFor={checkboxId}
                      className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition-colors ${
                        isChecked
                          ? 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200'
                          : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900/70'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          id={checkboxId}
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleStation(station.signature)}
                          className="w-4 h-4 rounded border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 accent-amber-500 dark:accent-amber-400 cursor-pointer shrink-0 focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400"
                        />
                        <span className="text-sm font-medium truncate">
                          {station.name}
                        </span>
                      </div>
                      <span className="text-xs font-mono text-slate-500 shrink-0" aria-hidden="true">
                        {station.signature}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer: Rensa, Avbryt, Ok */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleClear}
            disabled={draftSelected.size === 0}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white text-sm font-semibold border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus:outline-none"
          >
            {t.clearButton}
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white text-sm font-semibold border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus:outline-none"
            >
              {t.cancelButton}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 focus:outline-none"
            >
              {t.okButton}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { Station } from '../types/railway';
import { Language, getTranslations } from '../utils/i18n';

interface ActiveFilterBarProps {
  filteredStations: Station[];
  isFilterEnabled: boolean;
  onToggleFilterEnabled: (enabled: boolean) => void;
  activityType: 'Avgang' | 'Ankomst';
  language: Language;
}

export const ActiveFilterBar: React.FC<ActiveFilterBarProps> = ({
  filteredStations,
  isFilterEnabled,
  onToggleFilterEnabled,
  activityType,
  language,
}) => {
  if (filteredStations.length === 0) return null;

  const t = getTranslations(language);
  const stationNamesList = filteredStations.map((s) => s.name).join(', ');

  return (
    <section
      aria-label={t.stationFilterRegionAria}
      className="shrink-0 w-full px-4 sm:px-8 pt-3"
    >
      <fieldset
        className={`w-full rounded-xl border px-3.5 sm:px-4 pt-1 pb-2.5 bg-slate-50 dark:bg-slate-950 transition-colors ${
          isFilterEnabled
            ? 'border-amber-500/70 dark:border-amber-400/45 text-slate-900 dark:text-slate-100'
            : 'border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-400'
        }`}
      >
        <legend
          className={`px-1.5 text-xs font-semibold tracking-wide ${
            isFilterEnabled ? 'text-amber-700 dark:text-amber-300' : 'text-slate-700 dark:text-slate-300'
          }`}
        >
          {t.filterLegend}
        </legend>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p
            className={`text-xs sm:text-sm leading-snug min-w-0 flex-1 ${
              isFilterEnabled ? 'text-slate-800 dark:text-slate-200' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <span>{stationNamesList}</span>
            {activityType === 'Ankomst' && isFilterEnabled && (
              <span className="text-xs text-slate-500 dark:text-slate-400 ml-1.5">
                {t.filterAppliesToDepartures}
              </span>
            )}
          </p>

          <label
            htmlFor="board-activate-filter-checkbox"
            className="inline-flex items-center gap-2.5 py-1 px-2 -mr-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-900 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer shrink-0 select-none transition-colors"
          >
            <input
              id="board-activate-filter-checkbox"
              type="checkbox"
              checked={isFilterEnabled}
              aria-describedby="board-activate-filter-desc"
              onChange={(e) => onToggleFilterEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 accent-amber-500 dark:accent-amber-400 cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400"
            />
            <span>{t.filterActiveLabel}</span>
          </label>
          <span id="board-activate-filter-desc" className="sr-only">
            {t.filterDescriptionSr(filteredStations.length, stationNamesList)}
          </span>
        </div>
      </fieldset>
    </section>
  );
};

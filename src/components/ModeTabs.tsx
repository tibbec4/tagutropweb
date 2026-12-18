import React, { useRef } from 'react';

interface ModeTabsProps {
  activityType: 'Avgang' | 'Ankomst';
  onSelectType: (type: 'Avgang' | 'Ankomst') => void;
  count: number;
}

export const ModeTabs: React.FC<ModeTabsProps> = ({
  activityType,
  onSelectType,
}) => {
  const avgangRef = useRef<HTMLButtonElement>(null);
  const ankomstRef = useRef<HTMLButtonElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, targetType: 'Avgang' | 'Ankomst') => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = targetType === 'Avgang' ? 'Ankomst' : 'Avgang';
      onSelectType(next);
      (next === 'Avgang' ? avgangRef : ankomstRef).current?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      onSelectType('Avgang');
      avgangRef.current?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      onSelectType('Ankomst');
      ankomstRef.current?.focus();
    }
  };

  return (
    <section aria-label="Trafikslag" className="shrink-0 w-full px-4 sm:px-8 pt-4 pb-2">
      <div
        role="tablist"
        aria-label="Välj mellan avgångar och ankomster"
        className="inline-flex items-center p-1 bg-slate-200/80 dark:bg-slate-900 border border-slate-300/80 dark:border-slate-800 rounded-xl transition-colors"
      >
        <button
          ref={avgangRef}
          type="button"
          role="tab"
          id="tab-avgang"
          aria-selected={activityType === 'Avgang'}
          aria-controls="train-board-panel"
          tabIndex={activityType === 'Avgang' ? 0 : -1}
          onClick={() => onSelectType('Avgang')}
          onKeyDown={(e) => handleKeyDown(e, 'Avgang')}
          className={`px-4 sm:px-6 py-2 text-sm font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-slate-950 focus:outline-none ${
            activityType === 'Avgang'
              ? 'bg-amber-400 text-slate-950 font-bold shadow-sm'
              : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-800/60'
          }`}
        >
          Avgångar
        </button>
        <button
          ref={ankomstRef}
          type="button"
          role="tab"
          id="tab-ankomst"
          aria-selected={activityType === 'Ankomst'}
          aria-controls="train-board-panel"
          tabIndex={activityType === 'Ankomst' ? 0 : -1}
          onClick={() => onSelectType('Ankomst')}
          onKeyDown={(e) => handleKeyDown(e, 'Ankomst')}
          className={`px-4 sm:px-6 py-2 text-sm font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-slate-950 focus:outline-none ${
            activityType === 'Ankomst'
              ? 'bg-amber-400 text-slate-950 font-bold shadow-sm'
              : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-800/60'
          }`}
        >
          Ankomster
        </button>
      </div>
    </section>
  );
};

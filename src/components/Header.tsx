import React from 'react';
import { Menu } from 'lucide-react';
import { Language, getTranslations } from '../utils/i18n';

interface HeaderProps {
  onOpenMenu: () => void;
  isMenuOpen: boolean;
  menuButtonRef?: React.Ref<HTMLButtonElement>;
  language: Language;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenMenu,
  isMenuOpen,
  menuButtonRef,
  language,
}) => {
  const t = getTranslations(language);

  return (
    <header
      role="banner"
      className="shrink-0 w-full border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-slate-950/95 z-30 px-4 sm:px-8 py-4 flex items-center justify-between gap-4 transition-colors"
    >
      {/* Zone 1: Wordmark */}
      <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
        {t.appTitle}
      </h1>

      {/* Zone 3: Three dashes menu action */}
      <button
        ref={menuButtonRef}
        type="button"
        onClick={onOpenMenu}
        aria-label={isMenuOpen ? t.menuOpenAria : t.openMenuAria}
        aria-expanded={isMenuOpen}
        aria-controls="slideover-menu"
        aria-haspopup="dialog"
        className="p-2.5 rounded-xl text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white bg-slate-100 hover:bg-slate-200 dark:bg-slate-900/90 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 transition-all active:scale-95 focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 focus:outline-none flex items-center justify-center shrink-0 cursor-pointer"
      >
        <Menu className="w-5 h-5 text-slate-700 dark:text-slate-200" aria-hidden="true" />
      </button>
    </header>
  );
};

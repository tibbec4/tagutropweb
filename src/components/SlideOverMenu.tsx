import React, { useEffect, useRef } from 'react';
import { Station } from '../types/railway';
import { SpeechSettings } from '../utils/speechSynthesizer';
import { handleDialogTabTrap } from '../utils/focusTrap';
import { Language, getTranslations } from '../utils/i18n';
import {
  X,
  MapPin,
  Navigation,
  Filter,
  ChevronRight,
  Volume2,
  RefreshCw,
  Maximize2,
  Minimize2,
  Info,
  Sun,
  Moon,
  Globe,
} from 'lucide-react';

const APP_VERSION = '1.0.0';

interface SlideOverMenuProps {
  isOpen: boolean;
  onClose: () => void;
  selectedStation: Station | null;
  onOpenStationDialog: () => void;
  onLocateUser: () => void;
  isLocating: boolean;
  locationError: string | null;
  filterStationCount: number;
  onOpenFilterDialog: () => void;
  speechSettings: SpeechSettings;
  onUpdateSpeechSettings: (newSettings: Partial<SpeechSettings>) => void;
  onTestSpeech: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  language: Language;
  onChangeLanguage: (language: Language) => void;
  isFullscreen: boolean;
  isFullscreenSupported: boolean;
  fullscreenError: string | null;
  onToggleFullscreen: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  countdown: number;
}

export const SlideOverMenu: React.FC<SlideOverMenuProps> = ({
  isOpen,
  onClose,
  selectedStation,
  onOpenStationDialog,
  onLocateUser,
  isLocating,
  locationError,
  filterStationCount,
  onOpenFilterDialog,
  speechSettings,
  onUpdateSpeechSettings,
  onTestSpeech,
  theme,
  onToggleTheme,
  language,
  onChangeLanguage,
  isFullscreen,
  isFullscreenSupported,
  fullscreenError,
  onToggleFullscreen,
  onRefresh,
  isRefreshing,
  countdown,
}) => {
  const t = getTranslations(language);
  const drawerRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        closeButtonRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      id="slideover-menu"
      role="dialog"
      aria-modal="true"
      aria-labelledby="menu-dialog-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/45 dark:bg-black/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over panel */}
      <aside
        ref={drawerRef}
        onKeyDown={(e) => handleDialogTabTrap(e, drawerRef.current)}
        className="relative z-10 w-full max-w-md bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl overflow-hidden animate-in slide-in-from-right duration-200"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/80">
          <h2
            id="menu-dialog-title"
            className="text-lg font-bold text-slate-900 dark:text-white tracking-tight"
          >
            {t.menuTitle}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 focus:outline-none"
            aria-label={t.closeMenuAria}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/80">
          {/* Section 1: Station & GPS */}
          <section
            aria-labelledby="section-station-heading"
            className="p-5 space-y-3"
          >
            <h3
              id="section-station-heading"
              className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400"
            >
              {t.sectionStation}
            </h3>

            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {selectedStation ? selectedStation.name : t.noStationSelected}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStationDialog();
                }}
                aria-label={
                  selectedStation
                    ? t.changeStationFromAria(selectedStation.name)
                    : t.chooseStation
                }
                className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shrink-0 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-slate-950 focus:outline-none"
              >
                {selectedStation ? t.changeStation : t.chooseStation}
              </button>
            </div>

            {/* GPS Locator Button */}
            <button
              type="button"
              onClick={onLocateUser}
              disabled={isLocating}
              aria-label={isLocating ? t.locatingGpsAria : t.findNearestGpsAria}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/90 border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white transition-all cursor-pointer disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 focus:outline-none"
            >
              <Navigation className={`w-4 h-4 text-amber-600 dark:text-amber-400 ${isLocating ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isLocating ? t.locatingGps : t.findNearestGps}</span>
            </button>

            {locationError && (
              <p
                role="alert"
                aria-live="assertive"
                className="text-xs text-rose-700 dark:text-rose-400 font-medium"
              >
                {locationError}
              </p>
            )}

            {/* Filter Row */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFilterDialog();
              }}
              aria-haspopup="dialog"
              aria-label={t.filterButtonAria(filterStationCount)}
              className="w-full flex items-center justify-between gap-3 py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/90 border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 focus:outline-none"
            >
              <div className="flex items-center gap-2.5">
                <Filter className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                <span>{t.filterLabel}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                <span>
                  {filterStationCount > 0
                    ? t.filterSelectedCount(filterStationCount)
                    : t.filterNoneSelected}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500" aria-hidden="true" />
              </div>
            </button>
          </section>

          {/* Section 2: Display (Language, Theme & Fullscreen) */}
          <section
            aria-labelledby="section-display-heading"
            className="p-5 space-y-4"
          >
            <h3
              id="section-display-heading"
              className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{t.sectionDisplay}</span>
            </h3>

            {/* Language Selector (Svenska / English) */}
            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="flex items-start gap-2.5 min-w-0">
                <Globe className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <span id="label-language-select" className="text-sm font-semibold text-slate-900 dark:text-white block">
                    {t.languageLabel}
                  </span>
                  <p id="desc-language-select" className="text-xs text-slate-600 dark:text-slate-400">
                    {t.languageDesc}
                  </p>
                </div>
              </div>
              <div
                role="radiogroup"
                aria-labelledby="label-language-select"
                aria-describedby="desc-language-select"
                className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-900 border border-slate-300/80 dark:border-slate-800 shrink-0"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={language === 'sv'}
                  onClick={() => onChangeLanguage('sv')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus:outline-none ${
                    language === 'sv'
                      ? 'bg-amber-400 text-slate-950 font-bold shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {t.languageSv}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={language === 'en'}
                  onClick={() => onChangeLanguage('en')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus:outline-none ${
                    language === 'en'
                      ? 'bg-amber-400 text-slate-950 font-bold shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {t.languageEn}
                </button>
              </div>
            </div>

            {/* Theme toggle: Dark / Light mode */}
            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="flex items-start gap-2.5">
                {theme === 'dark' ? (
                  <Moon className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
                )}
                <div>
                  <span id="label-theme-toggle" className="text-sm font-semibold text-slate-900 dark:text-white block">
                    {t.darkModeLabel}
                  </span>
                  <p id="desc-theme-toggle" className="text-xs text-slate-600 dark:text-slate-400">
                    {theme === 'dark' ? t.darkModeActiveDesc : t.lightModeActiveDesc}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={theme === 'dark'}
                aria-labelledby="label-theme-toggle"
                aria-describedby="desc-theme-toggle"
                onClick={onToggleTheme}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 ${
                  theme === 'dark' ? 'bg-amber-400' : 'bg-slate-300 dark:bg-slate-800'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow ring-0 transition duration-200 ease-in-out mt-0.5 ml-0.5 ${
                    theme === 'dark'
                      ? 'bg-slate-950 translate-x-5'
                      : 'bg-white dark:bg-slate-300 translate-x-0'
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* Fullscreen toggle */}
            <div className="flex items-center justify-between gap-4 pt-1">
              <div>
                <span id="label-fullscreen-toggle" className="text-sm font-semibold text-slate-900 dark:text-white block">
                  {t.fullscreenLabel}
                </span>
                <p id="desc-fullscreen-toggle" className="text-xs text-slate-600 dark:text-slate-400">
                  {isFullscreen ? t.fullscreenActiveDesc : t.fullscreenInactiveDesc}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isFullscreen}
                aria-labelledby="label-fullscreen-toggle"
                aria-describedby="desc-fullscreen-toggle"
                disabled={!isFullscreenSupported}
                onClick={onToggleFullscreen}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 ${
                  isFullscreen ? 'bg-amber-400' : 'bg-slate-300 dark:bg-slate-800'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow ring-0 transition duration-200 ease-in-out mt-0.5 ml-0.5 ${
                    isFullscreen
                      ? 'bg-slate-950 translate-x-5'
                      : 'bg-white dark:bg-slate-300 translate-x-0'
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {!isFullscreenSupported && (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {t.fullscreenUnsupported}
              </p>
            )}

            {fullscreenError && (
              <p
                role="alert"
                aria-live="assertive"
                className="text-xs text-rose-700 dark:text-rose-400 font-medium"
              >
                {fullscreenError}
              </p>
            )}
          </section>

          {/* Section 3: Voice & Speech */}
          <section
            aria-labelledby="section-speech-heading"
            className="p-5 space-y-4"
          >
            <h3
              id="section-speech-heading"
              className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
              <span>{t.speechSectionTitle}</span>
            </h3>

            {/* Toggle: Auto-speak on disruptions */}
            <div className="flex items-center justify-between gap-4 pt-1">
              <div>
                <span id="label-speech-auto" className="text-sm font-semibold text-slate-900 dark:text-white block">
                  {t.autoSpeakLabel}
                </span>
                <p id="desc-speech-auto" className="text-xs text-slate-600 dark:text-slate-400">
                  {t.autoSpeakDesc}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={speechSettings.autoSpeakDisruptions}
                aria-labelledby="label-speech-auto"
                aria-describedby="desc-speech-auto"
                onClick={() =>
                  onUpdateSpeechSettings({ autoSpeakDisruptions: !speechSettings.autoSpeakDisruptions })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 ${
                  speechSettings.autoSpeakDisruptions ? 'bg-amber-400' : 'bg-slate-300 dark:bg-slate-800'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow ring-0 transition duration-200 ease-in-out mt-0.5 ml-0.5 ${
                    speechSettings.autoSpeakDisruptions
                      ? 'bg-slate-950 translate-x-5'
                      : 'bg-white dark:bg-slate-300 translate-x-0'
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* Speed Slider */}
            <div className="space-y-1.5 pt-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="speech-rate-slider" className="text-slate-700 dark:text-slate-300 font-medium">
                  {t.speechRateLabel}
                </label>
                <span className="font-mono text-amber-700 dark:text-amber-300 font-semibold" aria-hidden="true">
                  {speechSettings.rate.toFixed(1)}x
                </span>
              </div>
              <input
                id="speech-rate-slider"
                type="range"
                min="0.8"
                max="1.2"
                step="0.1"
                value={speechSettings.rate}
                aria-label={t.speechRateLabel}
                aria-valuemin={0.8}
                aria-valuemax={1.2}
                aria-valuenow={speechSettings.rate}
                aria-valuetext={t.speechRateValueText(speechSettings.rate.toFixed(1))}
                onChange={(e) => onUpdateSpeechSettings({ rate: parseFloat(e.target.value) })}
                className="w-full accent-amber-600 dark:accent-amber-400 cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400"
              />
            </div>

            {/* Test Voice Button */}
            <button
              type="button"
              onClick={onTestSpeech}
              aria-label={t.testVoiceAria}
              className="w-full py-2 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white border border-slate-200 dark:border-slate-800 transition-colors flex items-center justify-center gap-2 cursor-pointer focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 focus:outline-none"
            >
              <Volume2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>{t.testVoiceButton}</span>
            </button>
          </section>

          {/* Section 4: Realtime Status & Refresh */}
          {selectedStation && (
            <section
              aria-labelledby="section-status-heading"
              className="p-5 space-y-3"
            >
              <h3
                id="section-status-heading"
                className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400"
              >
                {t.sectionStatus}
              </h3>

              <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
                <span>{t.autoRefreshLabel}</span>
                <span className="font-mono text-amber-700 dark:text-amber-300 font-bold" aria-live="off">
                  {t.autoRefreshInSeconds(countdown)}
                </span>
              </div>

              {/* Countdown progress bar */}
              <div
                role="progressbar"
                aria-label={t.autoRefreshProgressAria}
                aria-valuemin={0}
                aria-valuemax={30}
                aria-valuenow={countdown}
                className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden"
              >
                <div
                  className="h-full bg-amber-500 dark:bg-amber-400 transition-all duration-1000 ease-linear rounded-full"
                  style={{ width: `${Math.max(0, Math.min(100, ((30 - countdown) / 30) * 100))}%` }}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  onRefresh();
                  onClose();
                }}
                disabled={isRefreshing}
                aria-label={isRefreshing ? t.refreshingDataAria : t.refreshNowAria}
                className="w-full mt-2 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition-all cursor-pointer disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950 focus:outline-none"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{isRefreshing ? t.refreshingDataButton : t.refreshNowButton}</span>
              </button>
            </section>
          )}

          {/* Section 5: About */}
          <section
            aria-labelledby="section-about-heading"
            className="p-5 space-y-2.5"
          >
            <h3
              id="section-about-heading"
              className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5"
            >
              <Info className="w-4 h-4" aria-hidden="true" />
              <span>{t.sectionAbout}</span>
            </h3>

            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-slate-900 dark:text-white">{t.appTitle}</span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                {t.aboutVersion(APP_VERSION)}
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.aboutDataSource}
            </p>
          </section>
        </div>
      </aside>
    </div>
  );
};

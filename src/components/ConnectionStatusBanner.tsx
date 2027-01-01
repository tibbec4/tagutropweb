import React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { Language, getTimeLocale, getTranslations } from '../utils/i18n';

export type ApiConnectionIssue = 'offline' | 'api_error' | 'simulated' | null;

interface ConnectionStatusBannerProps {
  issue: ApiConnectionIssue;
  lastLiveSyncAt: string | null;
  isRetrying: boolean;
  onRetry: () => void;
  language: Language;
}

export const ConnectionStatusBanner: React.FC<ConnectionStatusBannerProps> = ({
  issue,
  lastLiveSyncAt,
  isRetrying,
  onRetry,
  language,
}) => {
  if (!issue) return null;

  const t = getTranslations(language);

  const formattedLastSync = (() => {
    if (!lastLiveSyncAt) return null;
    try {
      return new Date(lastLiveSyncAt).toLocaleTimeString(getTimeLocale(language), {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return null;
    }
  })();

  const message =
    issue === 'simulated' ? t.connectionSimulatedMsg : t.connectionLostMsg;

  return (
    <div
      id="api-connection-banner"
      role="region"
      aria-label={t.connectionBannerAria}
      className="shrink-0 w-full bg-amber-50 dark:bg-amber-950/55 border-b border-amber-200 dark:border-amber-500/25 text-amber-950 dark:text-amber-100 px-4 sm:px-8 py-2 flex items-center justify-between gap-3 text-xs sm:text-sm"
    >
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
        <p className="min-w-0 leading-snug truncate" title={message}>
          <span>{message}</span>
          {issue !== 'simulated' && formattedLastSync && (
            <>
              <span className="hidden md:inline text-amber-700/50 dark:text-amber-300/50 mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className="sr-only md:not-sr-only md:inline text-amber-800 dark:text-amber-200/80 whitespace-nowrap">
                {' '}{t.lastUpdatedAt(formattedLastSync)}
              </span>
            </>
          )}
        </p>
      </div>

      <button
        type="button"
        onClick={onRetry}
        disabled={isRetrying}
        aria-label={t.retryConnectionAria}
        className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-amber-800 dark:text-amber-300 hover:text-amber-950 dark:hover:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait focus-visible:ring-2 focus-visible:ring-amber-500 dark:focus-visible:ring-amber-400 focus:outline-none"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 shrink-0 ${isRetrying ? 'motion-safe:animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span className="whitespace-nowrap">{isRetrying ? t.retryingLabel : t.retryLabel}</span>
      </button>
    </div>
  );
};

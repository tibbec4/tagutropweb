/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Header } from './components/Header';
import { StationHeader } from './components/StationHeader';
import { ConnectionStatusBanner, ApiConnectionIssue } from './components/ConnectionStatusBanner';
import { ModeTabs } from './components/ModeTabs';
import { ThreeColumnBoard } from './components/ThreeColumnBoard';
import { SlideOverMenu } from './components/SlideOverMenu';
import { StationDialog } from './components/StationDialog';
import { TrainRouteDialog } from './components/TrainRouteDialog';
import { FilterDialog } from './components/FilterDialog';
import { WelcomeView } from './components/WelcomeView';
import { ActiveFilterBar } from './components/ActiveFilterBar';
import { Station, TrainAnnouncement, BoardResponse, StationTrafficStatus } from './types/railway';
import { SWEDISH_STATIONS, calculateDistanceKm } from './data/swedishStations';
import { playSwedishStationChime } from './utils/audioChime';
import {
  SpeechSettings,
  DEFAULT_SPEECH_SETTINGS,
  formatTrainSpokenText,
  speakAnnouncement,
  stopSpeech,
} from './utils/speechSynthesizer';
import {
  Language,
  LANGUAGE_STORAGE_KEY,
  getInitialLanguage,
  getTranslations,
} from './utils/i18n';

const REFRESH_INTERVAL_SECONDS = 30;

const SAVED_STATION_KEY = 'tv_selected_station';
const SAVED_STATION_SIG_KEY = 'tv_selected_station_sig';
const THEME_STORAGE_KEY = 'tv_theme';

type ThemeMode = 'dark' | 'light';

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore localStorage access errors
  }
  return 'dark';
}

function getInitialSavedStation(): Station | null {
  try {
    const savedJson = localStorage.getItem(SAVED_STATION_KEY);
    if (savedJson) {
      const parsed = JSON.parse(savedJson) as Partial<Station>;
      if (parsed && typeof parsed.signature === 'string' && typeof parsed.name === 'string') {
        return {
          signature: parsed.signature,
          name: parsed.name,
          shortName: parsed.shortName || parsed.name,
          region: parsed.region || 'Sverige',
          latitude: typeof parsed.latitude === 'number' ? parsed.latitude : 59.3301,
          longitude: typeof parsed.longitude === 'number' ? parsed.longitude : 18.0583,
          isMajorHub: parsed.isMajorHub,
        };
      }
    }

    const savedSig = localStorage.getItem(SAVED_STATION_SIG_KEY);
    if (savedSig) {
      const match = SWEDISH_STATIONS.find((s) => s.signature.toLowerCase() === savedSig.toLowerCase());
      if (match) return match;
      return {
        signature: savedSig,
        name: savedSig,
        shortName: savedSig,
        region: 'Sverige',
        latitude: 59.3301,
        longitude: 18.0583,
      };
    }
  } catch {
    // Ignore localStorage read/parse issues
  }
  return null;
}

function persistSelectedStation(station: Station) {
  try {
    localStorage.setItem(SAVED_STATION_SIG_KEY, station.signature);
    localStorage.setItem(
      SAVED_STATION_KEY,
      JSON.stringify({
        signature: station.signature,
        name: station.name,
        shortName: station.shortName || station.name,
        region: station.region,
        latitude: station.latitude,
        longitude: station.longitude,
        isMajorHub: station.isMajorHub,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  // Theme State (defaults to dark, persisted in localStorage)
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  // Language State (reuses saved language from previous visit; first-time visitors get English only if browser is set to English, otherwise Swedish)
  const [language, setLanguage] = useState<Language>(() => getInitialLanguage());
  const t = useMemo(() => getTranslations(language), [language]);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t.appTitle;
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Ignore storage quota errors
    }
  }, [language, t.appTitle]);

  // Station State (restored directly from user storage; no geolocation needed on revisit)
  const [stations, setStations] = useState<Station[]>(SWEDISH_STATIONS);
  const [selectedStation, setSelectedStation] = useState<Station | null>(() => getInitialSavedStation());
  const [recentStationSignatures, setRecentStationSignatures] = useState<string[]>(() => {
    const saved = localStorage.getItem('tv_recent_stations');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((s): s is string => typeof s === 'string');
        }
      } catch {
        // Ignore parse error
      }
    }
    return [];
  });

  const recordRecentStation = useCallback((sig: string, alsoIncludeSig?: string) => {
    setRecentStationSignatures((prev) => {
      const next: string[] = [sig];
      for (const item of prev) {
        if (!next.some((s) => s.toLowerCase() === item.toLowerCase())) {
          next.push(item);
        }
      }
      if (alsoIncludeSig && !next.some((s) => s.toLowerCase() === alsoIncludeSig.toLowerCase())) {
        next.push(alsoIncludeSig);
      }
      const trimmed = next.slice(0, 5);
      localStorage.setItem('tv_recent_stations', JSON.stringify(trimmed));
      return trimmed;
    });
  }, []);

  const handleClearRecentStations = useCallback(() => {
    setRecentStationSignatures([]);
    localStorage.removeItem('tv_recent_stations');
  }, []);

  const recentStations = useMemo(() => {
    return recentStationSignatures
      .map((sig) =>
        stations.find((s) => s.signature.toLowerCase() === sig.toLowerCase()) ||
        SWEDISH_STATIONS.find((s) => s.signature.toLowerCase() === sig.toLowerCase())
      )
      .filter((s): s is Station => Boolean(s));
  }, [recentStationSignatures, stations]);

  // Board State
  const [activityType, setActivityType] = useState<'Avgang' | 'Ankomst'>('Avgang');
  const [announcements, setAnnouncements] = useState<TrainAnnouncement[]>([]);
  const [trafficStatus, setTrafficStatus] = useState<StationTrafficStatus | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getInitialSavedStation()));
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number>(REFRESH_INTERVAL_SECONDS);
  const [apiConnectionIssue, setApiConnectionIssue] = useState<ApiConnectionIssue>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : null
  );
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState<string | null>(null);
  const prevConnectionIssueRef = useRef<ApiConnectionIssue>(null);

  // Menu Drawer, Station Dialog & Filter Dialog State
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
  const [isStationDialogOpen, setIsStationDialogOpen] = useState<boolean>(false);
  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState<boolean>(false);

  // Station Pass-Through Filter State
  const [filterStationSignatures, setFilterStationSignatures] = useState<string[]>(() => {
    const saved = localStorage.getItem('tv_filter_stations');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  });
  const [isFilterEnabled, setIsFilterEnabled] = useState<boolean>(() => {
    return localStorage.getItem('tv_filter_enabled') === 'true';
  });

  // Geolocation State
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Speech Synthesis State
  const [speechSettings, setSpeechSettings] = useState<SpeechSettings>(() => {
    const saved = localStorage.getItem('tv_speech_settings');
    if (saved) {
      try {
        return { ...DEFAULT_SPEECH_SETTINGS, ...JSON.parse(saved) };
      } catch {
        // Fall back to default
      }
    }
    return DEFAULT_SPEECH_SETTINGS;
  });
  // Selected train for route dialog
  const [selectedTrainForRoute, setSelectedTrainForRoute] = useState<TrainAnnouncement | null>(null);
  const lastTrainRowRef = useRef<HTMLElement | null>(null);

  // Track changes ref to detect new disruptions
  const prevDisruptionsRef = useRef<Set<string>>(new Set());
  const currentStationSigRef = useRef(selectedStation?.signature ?? '');
  currentStationSigRef.current = selectedStation?.signature ?? '';

  // Load all 720+ stations from API (and refresh metadata for saved station if needed)
  const loadStationsFromApi = useCallback(
    async (lat?: number, lng?: number, restoreSaved = true): Promise<Station[]> => {
      try {
        const url = lat != null && lng != null ? `/api/stations?lat=${lat}&lng=${lng}` : '/api/stations';
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          const fetchedList: Station[] = data.stations || [];
          if (fetchedList.length > 0) {
            setStations(fetchedList);
            if (restoreSaved) {
              const savedSig = localStorage.getItem(SAVED_STATION_SIG_KEY);
              if (savedSig) {
                const matched = fetchedList.find(
                  (s) => s.signature.toLowerCase() === savedSig.toLowerCase()
                );
                if (matched) {
                  setSelectedStation((prev) => {
                    if (
                      prev &&
                      prev.signature.toLowerCase() === matched.signature.toLowerCase() &&
                      prev.name === matched.name &&
                      prev.shortName === matched.shortName
                    ) {
                      return prev;
                    }
                    persistSelectedStation(matched);
                    return matched;
                  });
                }
              }
            }
            return fetchedList;
          }
        }
      } catch (err) {
        console.warn('Could not load stations from API:', err);
      }

      if (lat != null && lng != null) {
        return SWEDISH_STATIONS.map((s) => ({
          ...s,
          distanceKm: calculateDistanceKm(lat, lng, s.latitude, s.longitude),
        })).sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
      }
      return SWEDISH_STATIONS;
    },
    []
  );

  // Unified station selection & persistence (used by both click selection and geolocation)
  const applySelectedStation = useCallback(
    (station: Station) => {
      const previousSig = currentStationSigRef.current || undefined;
      stopSpeech();
      setLocationError(null);
      setSelectedTrainForRoute(null);
      currentStationSigRef.current = station.signature;
      setAnnouncements([]);
      setTrafficStatus(null);
      setIsLoading(true);
      setIsMenuOpen(false);
      setIsStationDialogOpen(false);
      setSelectedStation(station);
      persistSelectedStation(station);
      recordRecentStation(station.signature, previousSig);
      setTimeout(() => {
        const activeEl = document.activeElement;
        if (!activeEl || activeEl === document.body || !document.body.contains(activeEl)) {
          const mainEl = document.getElementById('main-content');
          if (mainEl) {
            mainEl.focus();
          } else {
            menuButtonRef.current?.focus();
          }
        }
      }, 60);
    },
    [recordRecentStation]
  );

  // Geolocation Locator Function (only runs on explicit user action)
  const locateAndSelectClosest = useCallback(
    (isInitialAutoLaunch = false) => {
      if (!navigator.geolocation) {
        if (!isInitialAutoLaunch) {
          setLocationError(t.geolocationUnsupported);
        }
        return;
      }

      setIsLocating(true);
      setLocationError(null);

      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          const updatedStations = await loadStationsFromApi(latitude, longitude, false);
          const closest = updatedStations[0];
          if (closest) {
            applySelectedStation(closest);
          }
          setIsLocating(false);
        },
        (error) => {
          setIsLocating(false);
          if (!isInitialAutoLaunch) {
            if (error.code === error.PERMISSION_DENIED) {
              setLocationError(t.geolocationDenied);
            } else {
              setLocationError(t.geolocationFailed);
            }
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    },
    [loadStationsFromApi, applySelectedStation, t]
  );

  // Load stations from API on mount without triggering geolocation
  useEffect(() => {
    loadStationsFromApi();
  }, [loadStationsFromApi]);

  // Fetch train announcements from server API
  const fetchTrains = useCallback(
    async (isBackground = false) => {
      if (!selectedStation) {
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      const targetStationSig = selectedStation.signature;
      if (!isBackground) {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      try {
        const filterQuery =
          isFilterEnabled && filterStationSignatures.length > 0 && activityType === 'Avgang'
            ? `&filter=${encodeURIComponent(filterStationSignatures.join(','))}`
            : '';
        const langQuery = language === 'en' ? '&lang=en' : '';
        const res = await fetch(
          `/api/trains?station=${encodeURIComponent(targetStationSig)}&type=${encodeURIComponent(activityType)}${filterQuery}${langQuery}`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          throw new Error(`Server returned HTTP ${res.status}`);
        }

        const data: BoardResponse = await res.json();
        // Guard against race conditions when user quickly changes station
        if (data.station.signature.toLowerCase() !== currentStationSigRef.current.toLowerCase()) {
          return;
        }

        // STRICT: Only trains matching the selected station
        const validAnnouncements = (data.announcements || []).filter(
          (t) => !t.locationSignature || t.locationSignature.toLowerCase() === targetStationSig.toLowerCase()
        );

        setAnnouncements(validAnnouncements);
        setTrafficStatus(data.trafficStatus || null);

        if (data.source === 'simulated') {
          setApiConnectionIssue('simulated');
        } else {
          setApiConnectionIssue(null);
          setLastLiveSyncAt(data.serverTime || new Date().toISOString());
        }

        // Check for new disruptions to auto-announce if enabled
        const currentDisruptions = new Set(
          validAnnouncements
            .filter((t) => t.trackChanged || t.delayMinutes > 0 || t.canceled)
            .map((t) => `${t.id}-${t.track}-${t.delayMinutes}-${t.canceled}`)
        );

        if (speechSettings.autoSpeakDisruptions && prevDisruptionsRef.current.size > 0) {
          for (const train of validAnnouncements) {
            const key = `${train.id}-${train.track}-${train.delayMinutes}-${train.canceled}`;
            if (!prevDisruptionsRef.current.has(key) && (train.trackChanged || train.delayMinutes > 0 || train.canceled)) {
              playSwedishStationChime();
              const text = formatTrainSpokenText(train, activityType, selectedStation.name, language);
              speakAnnouncement(text, speechSettings, undefined, language);
              break; // Speak the first new disruption to avoid audio clash
            }
          }
        }
        prevDisruptionsRef.current = currentDisruptions;
      } catch (err) {
        console.error('Failed to load train board data:', err);
        if (targetStationSig.toLowerCase() === currentStationSigRef.current.toLowerCase()) {
          const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
          setApiConnectionIssue(isOffline ? 'offline' : 'api_error');
        }
      } finally {
        clearTimeout(timeoutId);
        setIsLoading(false);
        setIsRefreshing(false);
        setCountdown(REFRESH_INTERVAL_SECONDS);
      }
    },
    [selectedStation, activityType, speechSettings, isFilterEnabled, filterStationSignatures, language]
  );

  // Detect browser offline/online transitions immediately
  useEffect(() => {
    const handleOffline = () => {
      setApiConnectionIssue((prev) => prev || 'offline');
    };
    const handleOnline = () => {
      if (selectedStation) {
        fetchTrains(true);
      } else {
        setApiConnectionIssue(null);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [fetchTrains, selectedStation]);

  // Re-fetch on station or mode change
  useEffect(() => {
    fetchTrains();
  }, [fetchTrains]);

  // Auto-refresh countdown timer (30 seconds)
  useEffect(() => {
    if (!selectedStation) return;

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchTrains(true);
          return REFRESH_INTERVAL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [fetchTrains, selectedStation]);

  // STRICT REQUIREMENT: Only future departures and delayed departures with time in the future are listed
  const visibleAnnouncements = useMemo(() => {
    const now = Date.now();
    return announcements.filter((train) => {
      // 1. Exclude trains that have already departed or arrived
      if (train.actualTime) return false;

      const advertisedMs = train.advertisedTime ? new Date(train.advertisedTime).getTime() : 0;
      const estimatedMs = train.estimatedTime ? new Date(train.estimatedTime).getTime() : 0;
      const effectiveMs = estimatedMs || advertisedMs;

      // 2. Cancelled trains: only show if scheduled time is in the future
      if (train.canceled) {
        return advertisedMs >= now;
      }

      // 3. Only future departures or delayed departures with time in the future
      return effectiveMs >= now;
    });
  }, [announcements, countdown]);

  // Handle station change via click/selection
  const handleSelectStation = (station: Station) => {
    applySelectedStation(station);
  };

  // Open route dialog for a train
  const handleSelectTrain = (train: TrainAnnouncement) => {
    lastTrainRowRef.current = document.activeElement as HTMLElement | null;
    setSelectedTrainForRoute(train);
  };

  const handleCloseTrainRoute = () => {
    setSelectedTrainForRoute(null);
    setTimeout(() => {
      if (lastTrainRowRef.current && document.body.contains(lastTrainRowRef.current)) {
        lastTrainRowRef.current.focus();
      } else {
        document.getElementById('main-content')?.focus();
      }
      lastTrainRowRef.current = null;
    }, 50);
  };

  // Update speech settings
  const handleUpdateSpeechSettings = (newSettings: Partial<SpeechSettings>) => {
    setSpeechSettings((prev) => {
      const updated = { ...prev, ...newSettings };
      localStorage.setItem('tv_speech_settings', JSON.stringify(updated));
      return updated;
    });
  };

  // Test Voice function
  const handleTestSpeech = () => {
    playSwedishStationChime();
    speakAnnouncement(
      t.testVoiceMessage(selectedStation?.name),
      speechSettings,
      undefined,
      language
    );
  };

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const stationTriggerRef = useRef<HTMLElement | null>(null);
  const [srAnnouncement, setSrAnnouncement] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      setSrAnnouncement(next === 'dark' ? t.darkModeAnnounce : t.lightModeAnnounce);
      return next;
    });
  }, [t]);

  const handleChangeLanguage = useCallback((nextLang: Language) => {
    setLanguage((prev) => {
      if (prev === nextLang) return prev;
      stopSpeech();
      setSrAnnouncement(getTranslations(nextLang).languageChangedAnnounce(nextLang));
      return nextLang;
    });
  }, []);

  const isFullscreenSupported =
    typeof document !== 'undefined' &&
    Boolean(
      document.fullscreenEnabled ||
        (document as Document & { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled ||
        document.documentElement.requestFullscreen ||
        (document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen
    );

  // Keep fullscreen state synced when user presses Esc or uses browser controls
  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const active = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
      setIsFullscreen(active);
      if (active) {
        setFullscreenError(null);
      }
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    setFullscreenError(null);
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const rootEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };

    try {
      const currentlyFullscreen = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
      if (currentlyFullscreen) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
        setSrAnnouncement(t.fullscreenExitedAnnounce);
      } else {
        if (rootEl.requestFullscreen) {
          await rootEl.requestFullscreen();
        } else if (rootEl.webkitRequestFullscreen) {
          await rootEl.webkitRequestFullscreen();
        } else {
          setFullscreenError(t.fullscreenUnsupported);
          return;
        }
        setSrAnnouncement(t.fullscreenEnteredAnnounce);
      }
    } catch {
      setFullscreenError(t.fullscreenError);
    }
  }, [t]);

  // Keep document title consistent and announce to screen readers on view changes
  useEffect(() => {
    document.title = t.appTitle;
    if (!selectedStation) {
      setSrAnnouncement(t.welcomeAnnounce);
      return;
    }
    const typeLabel = activityType === 'Avgang' ? t.departuresLower : t.arrivalsLower;
    setSrAnnouncement(t.showingNowAnnounce(typeLabel, selectedStation.name));
  }, [selectedStation, activityType, t]);

  // Quick-access major hubs for the welcome screen
  const quickWelcomeStations = useMemo(() => {
    const targetSigs = ['Cst', 'G', 'M'];
    return targetSigs
      .map(
        (sig) =>
          stations.find((s) => s.signature.toLowerCase() === sig.toLowerCase()) ||
          SWEDISH_STATIONS.find((s) => s.signature.toLowerCase() === sig.toLowerCase())
      )
      .filter((s): s is Station => Boolean(s));
  }, [stations]);

  // Announce API connection state transitions cleanly for VoiceOver
  useEffect(() => {
    const prev = prevConnectionIssueRef.current;
    prevConnectionIssueRef.current = apiConnectionIssue;
    if (prev === null && apiConnectionIssue !== null) {
      setSrAnnouncement(
        apiConnectionIssue === 'simulated'
          ? t.connectionSimulatedAnnounce
          : t.connectionLostAnnounce
      );
    } else if (prev !== null && apiConnectionIssue === null) {
      setSrAnnouncement(t.connectionRestoredAnnounce);
    }
  }, [apiConnectionIssue, t]);

  const handleCloseMenu = () => {
    setIsMenuOpen(false);
    setTimeout(() => {
      menuButtonRef.current?.focus();
    }, 50);
  };

  const handleCloseStationDialog = () => {
    setIsStationDialogOpen(false);
    setTimeout(() => {
      if (stationTriggerRef.current && document.body.contains(stationTriggerRef.current)) {
        stationTriggerRef.current.focus();
      } else {
        menuButtonRef.current?.focus();
      }
      stationTriggerRef.current = null;
    }, 50);
  };

  const handleCloseFilterDialog = () => {
    setIsFilterDialogOpen(false);
    setTimeout(() => {
      menuButtonRef.current?.focus();
    }, 50);
  };

  const handleConfirmFilter = (selectedSigs: string[]) => {
    setFilterStationSignatures(selectedSigs);
    localStorage.setItem('tv_filter_stations', JSON.stringify(selectedSigs));
    const shouldEnable = selectedSigs.length > 0;
    setIsFilterEnabled(shouldEnable);
    localStorage.setItem('tv_filter_enabled', String(shouldEnable));
    setIsLoading(true);
    setIsFilterDialogOpen(false);
    setTimeout(() => {
      menuButtonRef.current?.focus();
    }, 50);
  };

  const filterStations = useMemo(() => {
    return filterStationSignatures.map((sig) => {
      const match =
        stations.find((s) => s.signature.toLowerCase() === sig.toLowerCase()) ||
        SWEDISH_STATIONS.find((s) => s.signature.toLowerCase() === sig.toLowerCase());
      return (
        match || {
          signature: sig,
          name: sig,
          shortName: sig,
          region: 'Sverige',
          latitude: 59.3301,
          longitude: 18.0583,
        }
      );
    });
  }, [filterStationSignatures, stations]);

  const handleToggleFilterEnabled = (enabled: boolean) => {
    setIsFilterEnabled(enabled);
    localStorage.setItem('tv_filter_enabled', String(enabled));
    if (filterStationSignatures.length > 0) {
      setIsLoading(true);
      setSrAnnouncement(
        enabled
          ? t.filterEnabledAnnounce(filterStationSignatures.length)
          : t.filterDisabledAllAnnounce
      );
    } else {
      setSrAnnouncement(
        enabled
          ? t.filterEnabledEmptyAnnounce
          : t.filterDisabledAnnounce
      );
    }
  };

  const isAnyModalOpen =
    isMenuOpen ||
    isStationDialogOpen ||
    isFilterDialogOpen ||
    Boolean(selectedTrainForRoute);

  return (
    <div className="h-screen h-dvh overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200 selection:bg-amber-400 selection:text-slate-950">
      {/* Polite live region for VoiceOver page state announcements */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {srAnnouncement}
      </div>

      {/* Main page shell (inert & hidden from VoiceOver when a modal or drawer is open) */}
      <div
        aria-hidden={isAnyModalOpen || undefined}
        inert={isAnyModalOpen || undefined}
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        {/* Screen reader skip navigation link */}
        <a
          href="#main-content"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById('main-content')?.focus();
          }}
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2.5 focus:bg-amber-400 focus:text-slate-950 focus:font-bold focus:rounded-xl focus:shadow-2xl focus:outline-none"
        >
          {t.skipToTimetable}
        </a>

        {/* Subtle top banner when Trafikverket API connection is lost */}
        <ConnectionStatusBanner
          issue={apiConnectionIssue}
          lastLiveSyncAt={lastLiveSyncAt}
          isRetrying={isRefreshing || isLoading}
          onRetry={() => fetchTrains(announcements.length > 0)}
          language={language}
        />

      {/* 1. Header at the top: wordmark + three dashes menu to the right */}
      <Header
        onOpenMenu={() => setIsMenuOpen(true)}
        isMenuOpen={isMenuOpen}
        menuButtonRef={menuButtonRef}
        language={language}
      />

      {selectedStation ? (
        <>
          {/* 2. Header for current station below */}
          <StationHeader
            station={selectedStation}
            trafficStatus={trafficStatus}
            isLoading={isLoading}
            language={language}
          />

          {/* Active filter summary framed right above the tabs when any station is selected */}
          <ActiveFilterBar
            filteredStations={filterStations}
            isFilterEnabled={isFilterEnabled}
            onToggleFilterEnabled={handleToggleFilterEnabled}
            activityType={activityType}
            language={language}
          />

          {/* 3. Tabs for departures and arrivals below */}
          <ModeTabs
            activityType={activityType}
            onSelectType={(type) => {
              setActivityType(type);
              setAnnouncements([]);
              setIsLoading(true);
            }}
            count={visibleAnnouncements.length}
            language={language}
          />

          {/* 4. Departure/arrival card list */}
          <main
            id="main-content"
            role="main"
            tabIndex={-1}
            className="flex-1 min-h-0 w-full flex flex-col pb-4 sm:pb-6 overflow-hidden focus:outline-none"
          >
            <ThreeColumnBoard
              announcements={visibleAnnouncements}
              activityType={activityType}
              isLoading={isLoading}
              isRefreshing={isRefreshing}
              stationName={selectedStation.name}
              onSelectTrain={handleSelectTrain}
              isFilterActive={isFilterEnabled && filterStationSignatures.length > 0}
              language={language}
            />
          </main>
        </>
      ) : (
        <WelcomeView
          onLocateUser={() => locateAndSelectClosest(false)}
          isLocating={isLocating}
          locationError={locationError}
          onOpenStationDialog={() => {
            stationTriggerRef.current = document.activeElement as HTMLElement | null;
            setIsStationDialogOpen(true);
          }}
          quickStations={quickWelcomeStations}
          onSelectStation={handleSelectStation}
          language={language}
        />
      )}
      </div>

      {/* Slide-over Menu */}
      <SlideOverMenu
        isOpen={isMenuOpen}
        onClose={handleCloseMenu}
        selectedStation={selectedStation}
        onOpenStationDialog={() => {
          stationTriggerRef.current = menuButtonRef.current;
          setIsMenuOpen(false);
          setIsStationDialogOpen(true);
        }}
        onLocateUser={() => locateAndSelectClosest(false)}
        isLocating={isLocating}
        locationError={locationError}
        filterStationCount={filterStationSignatures.length}
        onOpenFilterDialog={() => {
          setIsMenuOpen(false);
          setIsFilterDialogOpen(true);
        }}
        speechSettings={speechSettings}
        onUpdateSpeechSettings={handleUpdateSpeechSettings}
        onTestSpeech={handleTestSpeech}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        language={language}
        onChangeLanguage={handleChangeLanguage}
        isFullscreen={isFullscreen}
        isFullscreenSupported={isFullscreenSupported}
        fullscreenError={fullscreenError}
        onToggleFullscreen={handleToggleFullscreen}
        onRefresh={() => fetchTrains(false)}
        isRefreshing={isRefreshing || isLoading}
        countdown={countdown}
      />

      {/* Station Switcher Dialog */}
      <StationDialog
        isOpen={isStationDialogOpen}
        onClose={handleCloseStationDialog}
        stations={stations}
        selectedStation={selectedStation}
        onSelectStation={handleSelectStation}
        recentStations={recentStations}
        onClearRecentStations={handleClearRecentStations}
        language={language}
      />

      {/* Filter Dialog */}
      <FilterDialog
        isOpen={isFilterDialogOpen}
        onClose={handleCloseFilterDialog}
        stations={stations}
        selectedSignatures={filterStationSignatures}
        onConfirm={handleConfirmFilter}
        language={language}
      />

      {/* Train Route Dialog */}
      <TrainRouteDialog
        train={selectedTrainForRoute}
        currentStationSignature={selectedStation?.signature ?? 'Cst'}
        onClose={handleCloseTrainRoute}
        isDarkMode={theme === 'dark'}
        language={language}
      />
    </div>
  );
}

import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { TrainStop } from '../types/railway';
import { TrainPositionInfo } from '../utils/trainPosition';
import { Map as MapIcon } from 'lucide-react';
import { Language, getTimeLocale, getTranslations } from '../utils/i18n';

interface TrainRouteMapProps {
  stops: TrainStop[];
  currentStationSignature: string;
  trainIdent: string;
  isDarkMode?: boolean;
  trainPosition?: TrainPositionInfo;
  language: Language;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatShortTime(isoString: string | undefined, language: Language): string {
  if (!isoString) return '–';
  try {
    return new Date(isoString).toLocaleTimeString(getTimeLocale(language), {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '–';
  }
}

export const TrainRouteMap: React.FC<TrainRouteMapProps> = ({
  stops,
  currentStationSignature,
  trainIdent,
  isDarkMode = true,
  trainPosition,
  language,
}) => {
  const t = getTranslations(language);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const trainLayerRef = useRef<L.LayerGroup | null>(null);

  const mappableStops = useMemo(
    () =>
      stops.filter(
        (s): s is TrainStop & { latitude: number; longitude: number } =>
          typeof s.latitude === 'number' &&
          typeof s.longitude === 'number' &&
          Number.isFinite(s.latitude) &&
          Number.isFinite(s.longitude)
      ),
    [stops]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mappableStops.length === 0) return;

    // Clean up any previous map instance
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(el, {
      zoomControl: false,
      scrollWheelZoom: false,
      attributionControl: true,
    });
    L.control.zoom({
      zoomInTitle: t.mapZoomInTitle,
      zoomOutTitle: t.mapZoomOutTitle,
    }).addTo(map);
    map.getContainer().setAttribute('aria-label', t.mapAriaLabel(trainIdent));
    mapRef.current = map;

    const latLngs: L.LatLngTuple[] = mappableStops.map((s) => [s.latitude, s.longitude]);

    // Initialize map view/bounds BEFORE adding vector layers so SVG renderer attaches cleanly
    if (latLngs.length === 1) {
      map.setView(latLngs[0], 11);
    } else {
      const bounds = L.latLngBounds(latLngs);
      if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
        map.setView(latLngs[0], 11);
      } else {
        map.fitBounds(bounds, { padding: [28, 28], maxZoom: 11 });
      }
    }

    // Switch CartoDB basemap tiles based on active theme
    const tileUrl = isDarkMode
      ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
      : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

    L.tileLayer(tileUrl, {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 18,
    }).addTo(map);

    const routeColor = isDarkMode ? '#fbbf24' : '#d97706';

    // Soft glow under the route line + crisp amber route path
    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: routeColor,
        weight: 7,
        opacity: isDarkMode ? 0.18 : 0.22,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(map);

      L.polyline(latLngs, {
        color: routeColor,
        weight: 3,
        opacity: 0.92,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(map);
    }

    // Draw intermediate stops first, then endpoints, then current station so important pins naturally stack on top
    const orderedStops = [...mappableStops].sort((a, b) => {
      const priority = (s: TrainStop) => {
        if (s.signature.toLowerCase() === currentStationSignature.toLowerCase()) return 2;
        if (s.isOrigin || s.isDestination) return 1;
        return 0;
      };
      return priority(a) - priority(b);
    });

    orderedStops.forEach((stop) => {
      const isCurrent =
        stop.signature.toLowerCase() === currentStationSignature.toLowerCase();
      const isEndpoint = stop.isOrigin || stop.isDestination;

      const markerOptions: L.CircleMarkerOptions = stop.canceled
        ? {
            radius: 6,
            fillColor: isDarkMode ? '#f43f5e' : '#e11d48',
            color: isDarkMode ? '#fecdd3' : '#ffffff',
            weight: 2,
            fillOpacity: 0.95,
          }
        : isCurrent
        ? {
            radius: 8,
            fillColor: isDarkMode ? '#fbbf24' : '#d97706',
            color: '#ffffff',
            weight: 2.5,
            fillOpacity: 1,
          }
        : isEndpoint
        ? {
            radius: 6.5,
            fillColor: isDarkMode ? '#f8fafc' : '#ffffff',
            color: isDarkMode ? '#fbbf24' : '#d97706',
            weight: 2.5,
            fillOpacity: 1,
          }
        : {
            radius: 4.5,
            fillColor: isDarkMode ? '#94a3b8' : '#64748b',
            color: isDarkMode ? '#0f172a' : '#ffffff',
            weight: 1.5,
            fillOpacity: 0.95,
          };

      const marker = L.circleMarker([stop.latitude, stop.longitude], markerOptions).addTo(map);

      const arrText = formatShortTime(stop.estimatedArrival || stop.arrivalTime, language);
      const depText = formatShortTime(stop.estimatedDeparture || stop.departureTime, language);
      const timeLines: string[] = [];
      if (arrText !== '–') timeLines.push(`${t.mapPopupArr} ${escapeHtml(arrText)}`);
      if (depText !== '–') timeLines.push(`${t.mapPopupDep} ${escapeHtml(depText)}`);
      const trackPart =
        stop.track && stop.track !== '-' ? ` · ${t.mapPopupTrack} ${escapeHtml(stop.track)}` : '';
      const canceledPart = stop.canceled ? ` · ${t.mapPopupCancelled}` : '';
      const currentPart = isCurrent ? t.mapPopupSelectedStation : '';

      const titleColor = isCurrent
        ? isDarkMode
          ? '#fbbf24'
          : '#b45309'
        : isDarkMode
        ? '#ffffff'
        : '#0f172a';
      const subtitleColor = isDarkMode ? '#cbd5e1' : '#475569';

      const popupHtml = `
        <div style="font-size:12px;line-height:1.45;min-width:120px;">
          <div style="font-weight:700;color:${titleColor};">
            ${escapeHtml(stop.name)}${escapeHtml(currentPart)}
          </div>
          <div style="color:${subtitleColor};margin-top:2px;">
            ${timeLines.join(' · ') || t.mapPopupPass}${trackPart}${canceledPart}
          </div>
        </div>
      `;

      const markerLabel = `${stop.name}${currentPart}${timeLines.length ? `, ${timeLines.join(', ')}` : ''}${trackPart}${canceledPart}`;
      marker.on('add', () => {
        const pathEl = marker.getElement();
        if (pathEl) {
          pathEl.setAttribute('aria-label', markerLabel);
          pathEl.setAttribute('role', 'button');
          pathEl.setAttribute('tabindex', '0');
          pathEl.addEventListener('keydown', (e: Event) => {
            const keyEvent = e as KeyboardEvent;
            if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
              keyEvent.preventDefault();
              marker.openPopup();
            }
          });
        }
      });

      marker.bindPopup(popupHtml);
      marker.bindTooltip(stop.name, {
        direction: 'top',
        offset: [0, -6],
      });
    });

    const trainLayer = L.layerGroup().addTo(map);
    trainLayerRef.current = trainLayer;

    // Ensure proper tile sizing inside modal container
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 80);

    return () => {
      window.clearTimeout(resizeTimer);
      trainLayerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [mappableStops, currentStationSignature, isDarkMode, trainIdent, language, t]);

  // Lightweight update for the live train marker so countdown ticks never reset zoom/pan
  useEffect(() => {
    const layer = trainLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (
      !trainPosition ||
      trainPosition.state !== 'in_transit' ||
      !trainPosition.interpolatedCoords
    ) {
      return;
    }

    const { latitude, longitude } = trainPosition.interpolatedCoords;

    // Outer halo ring
    L.circleMarker([latitude, longitude], {
      radius: 13,
      fillColor: isDarkMode ? '#34d399' : '#059669',
      color: 'transparent',
      weight: 0,
      fillOpacity: 0.25,
      interactive: false,
    }).addTo(layer);

    // Crisp live train marker
    const liveMarker = L.circleMarker([latitude, longitude], {
      radius: 7.5,
      fillColor: isDarkMode ? '#34d399' : '#059669',
      color: '#ffffff',
      weight: 2.5,
      fillOpacity: 1,
    }).addTo(layer);

    const titleColor = isDarkMode ? '#34d399' : '#047857';
    const subtitleColor = isDarkMode ? '#cbd5e1' : '#475569';
    const popupHtml = `
      <div style="font-size:12px;line-height:1.45;min-width:140px;">
        <div style="font-weight:700;color:${titleColor};">
          ${escapeHtml(trainPosition.headline)}
        </div>
        <div style="color:${subtitleColor};margin-top:2px;">
          ${escapeHtml(trainPosition.detail)}
        </div>
      </div>
    `;

    liveMarker.on('add', () => {
      const pathEl = liveMarker.getElement();
      if (pathEl) {
        pathEl.setAttribute('aria-label', trainPosition.voiceOverSummary);
        pathEl.setAttribute('role', 'button');
        pathEl.setAttribute('tabindex', '0');
        pathEl.addEventListener('keydown', (e: Event) => {
          const keyEvent = e as KeyboardEvent;
          if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
            keyEvent.preventDefault();
            liveMarker.openPopup();
          }
        });
      }
    });

    liveMarker.bindPopup(popupHtml);
    liveMarker.bindTooltip(trainPosition.headline, {
      direction: 'top',
      offset: [0, -8],
    });
  }, [trainPosition, isDarkMode, mappableStops]);

  if (mappableStops.length === 0) {
    return null;
  }

  const routeSummary =
    mappableStops.length >= 2
      ? t.mapSummaryRange(
          trainIdent,
          mappableStops[0].name,
          mappableStops[mappableStops.length - 1].name,
          mappableStops.length
        )
      : t.mapSummarySingle(trainIdent, mappableStops[0].name);

  return (
    <section
      aria-label={t.mapAriaLabel(trainIdent)}
      className="train-route-map rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 overflow-hidden"
    >
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800/80 bg-slate-100/90 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapIcon className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            {t.mapHeading}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400" aria-hidden="true">
          {trainPosition?.state === 'in_transit' && trainPosition.interpolatedCoords && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400 border border-white inline-block" />
              {t.mapLegendTrainPos}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-600 dark:bg-amber-400 border border-white inline-block" />
            {t.mapLegendSelectedStation}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-white dark:bg-slate-100 border border-amber-600 dark:border-amber-400 inline-block" />
            {t.mapLegendStartEnd}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-slate-500 dark:bg-slate-400 inline-block" />
            {t.mapLegendStop}
          </span>
        </div>
      </div>

      <p className="sr-only">{routeSummary}</p>

      <div
        ref={containerRef}
        className="w-full h-56 sm:h-64 bg-slate-100 dark:bg-slate-900"
      />
    </section>
  );
};

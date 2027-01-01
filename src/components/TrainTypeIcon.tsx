import React from 'react';
import { TrainAnnouncement } from '../types/railway';
import { Bus, Plane, Moon } from 'lucide-react';

export type TrainCategory =
  | 'high-speed'
  | 'airport-express'
  | 'commuter'
  | 'regional'
  | 'intercity'
  | 'night'
  | 'bus'
  | 'generic';

export interface TrainTypeMeta {
  category: TrainCategory;
  label: string;
}

export function getTrainTypeMeta(
  train: TrainAnnouncement,
  language: 'sv' | 'en' = 'sv'
): TrainTypeMeta {
  const isEn = language === 'en';
  const combined = [
    train.productName,
    train.operator,
    train.trainIdent,
    ...(train.otherInformation || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (
    combined.includes('ersättningsbuss') ||
    combined.includes('buss') ||
    combined.includes('replacement bus')
  ) {
    return { category: 'bus', label: isEn ? 'Replacement bus' : 'Ersättningsbuss' };
  }

  if (
    combined.includes('nattåg') ||
    combined.includes('night')
  ) {
    return { category: 'night', label: isEn ? 'Night train' : 'Nattåg' };
  }

  if (
    combined.includes('arlanda express') ||
    combined.includes('a-train') ||
    combined.includes('flygtåg')
  ) {
    return { category: 'airport-express', label: isEn ? 'Airport express' : 'Flygtåg' };
  }

  if (
    combined.includes('snabbtåg') ||
    combined.includes('x2000') ||
    combined.includes('x 2000') ||
    combined.includes('mtrx') ||
    combined.includes('snabbgående')
  ) {
    return { category: 'high-speed', label: isEn ? 'High-speed train' : 'Snabbtåg' };
  }

  if (
    combined.includes('pendeltåg') ||
    combined.includes('pendel') ||
    combined.includes('pågatåg') ||
    combined.includes('lokaltåg') ||
    combined.includes('sl ')
  ) {
    return { category: 'commuter', label: isEn ? 'Commuter train' : 'Pendeltåg' };
  }

  if (
    combined.includes('intercity') ||
    combined.includes('snälltåget') ||
    combined.includes('fjärrtåg') ||
    combined.includes('vy ') ||
    combined.includes('tågab')
  ) {
    return { category: 'intercity', label: isEn ? 'Long-distance / InterCity' : 'Fjärrtåg / InterCity' };
  }

  if (
    combined.includes('regional') ||
    combined.includes('mälartåg') ||
    combined.includes('västtåg') ||
    combined.includes('öresundståg') ||
    combined.includes('bergslagen') ||
    combined.includes('norrtåg') ||
    combined.includes('krösatåg') ||
    combined.includes('x-tåg') ||
    combined.includes('x-trafik') ||
    combined.includes('upptåget') ||
    combined.includes('tiotåg')
  ) {
    return { category: 'regional', label: isEn ? 'Regional train' : 'Regionaltåg' };
  }

  return { category: 'generic', label: isEn ? 'Train' : 'Tåg' };
}

interface TrainTypeIconProps {
  train: TrainAnnouncement;
  className?: string;
}

export const TrainTypeIcon: React.FC<TrainTypeIconProps> = ({ train, className = '' }) => {
  const { category, label } = getTrainTypeMeta(train);

  switch (category) {
    case 'high-speed':
      return (
        <span
          title={label}
          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0 ${className}`}
        >
          {/* Aerodynamic High-Speed Bullet Train */}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-4 h-4"
            aria-hidden="true"
          >
            <path d="M3 16h13.5c2.5 0 4.5-1.6 4.5-3.5S18.8 8 15.5 8H6a3 3 0 0 0-3 3v5Z" />
            <path d="M13 8l2 4h5.5" />
            <path d="M6 12h4" />
            <path d="M2 20h20" />
            <circle cx="7" cy="18" r="1" />
            <circle cx="15" cy="18" r="1" />
          </svg>
        </span>
      );

    case 'airport-express':
      return (
        <span
          title={label}
          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-400 shrink-0 ${className}`}
        >
          <Plane className="w-4 h-4" aria-hidden="true" />
        </span>
      );

    case 'commuter':
      return (
        <span
          title={label}
          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shrink-0 ${className}`}
        >
          {/* Commuter Train Front (Pendeltåg) */}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-4 h-4"
            aria-hidden="true"
          >
            <rect x="5" y="4" width="14" height="14" rx="3" />
            <path d="M5 11h14" />
            <path d="M9 4v7" />
            <path d="M15 4v7" />
            <circle cx="8.5" cy="14.5" r="1" fill="currentColor" stroke="none" />
            <circle cx="15.5" cy="14.5" r="1" fill="currentColor" stroke="none" />
            <path d="M8 18l-2 3" />
            <path d="M16 18l2 3" />
          </svg>
        </span>
      );

    case 'regional':
      return (
        <span
          title={label}
          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg bg-blue-500/15 border border-blue-500/30 text-blue-400 shrink-0 ${className}`}
        >
          {/* Regional Train Carriage Silhouette */}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-4 h-4"
            aria-hidden="true"
          >
            <rect x="3" y="6" width="18" height="11" rx="2.5" />
            <path d="M7 10h3v3H7z" />
            <path d="M14 10h3v3h-3z" />
            <path d="M3 20h18" />
            <circle cx="7.5" cy="17.5" r="1" />
            <circle cx="16.5" cy="17.5" r="1" />
          </svg>
        </span>
      );

    case 'intercity':
      return (
        <span
          title={label}
          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 shrink-0 ${className}`}
        >
          {/* Long-distance InterCity Locomotive + Coach */}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-4 h-4"
            aria-hidden="true"
          >
            <path d="M4 16V8a2 2 0 0 1 2-2h10l4 4v6H4Z" />
            <path d="M8 6v4" />
            <path d="M13 6v4" />
            <path d="M4 11h16" />
            <path d="M2 20h20" />
            <circle cx="7.5" cy="17.5" r="1" />
            <circle cx="16.5" cy="17.5" r="1" />
          </svg>
        </span>
      );

    case 'night':
      return (
        <span
          title={label}
          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-400 shrink-0 ${className}`}
        >
          <Moon className="w-4 h-4" aria-hidden="true" />
        </span>
      );

    case 'bus':
      return (
        <span
          title={label}
          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg bg-orange-500/15 border border-orange-500/30 text-orange-400 shrink-0 ${className}`}
        >
          <Bus className="w-4 h-4" aria-hidden="true" />
        </span>
      );

    case 'generic':
    default:
      return (
        <span
          title={label}
          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-300 shrink-0 ${className}`}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-4 h-4"
            aria-hidden="true"
          >
            <rect x="6" y="3" width="12" height="14" rx="3" />
            <path d="M6 10h12" />
            <path d="M12 3v7" />
            <circle cx="9.5" cy="13.5" r="0.8" fill="currentColor" stroke="none" />
            <circle cx="14.5" cy="13.5" r="0.8" fill="currentColor" stroke="none" />
            <path d="M8 17l-2 4" />
            <path d="M16 17l2 4" />
          </svg>
        </span>
      );
  }
};

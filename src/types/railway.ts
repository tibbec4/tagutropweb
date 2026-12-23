/**
 * Types for Swedish Trafikverket Train Board
 */

export interface StationLocation {
  signature: string;
  name: string;
}

export interface Station {
  signature: string;
  name: string;
  shortName: string;
  region: string;
  latitude: number;
  longitude: number;
  distanceKm?: number;
  isMajorHub?: boolean;
}

export interface TrainDeviation {
  code?: string;
  description: string;
}

export type TrainStatus = 
  | 'ON_TIME'
  | 'DELAYED'
  | 'CANCELLED'
  | 'TRACK_CHANGED'
  | 'BOARDING'
  | 'DEPARTED'
  | 'ARRIVED';

export interface TrainAnnouncement {
  id: string;
  locationSignature?: string;
  trainIdent: string;
  trainNumber: string;
  operator: string;
  productName: string;
  activityType: 'Avgang' | 'Ankomst';
  advertisedTime: string; // ISO string
  estimatedTime?: string; // ISO string when delayed/rescheduled
  actualTime?: string; // ISO string
  scheduledDepartureDateTime?: string; // ISO string identifying the specific trip
  track: string;
  originalTrack?: string;
  trackChanged: boolean;
  fromLocation: StationLocation[];
  toLocation: StationLocation[];
  viaLocations: StationLocation[];
  canceled: boolean;
  deviations: TrainDeviation[];
  status: TrainStatus;
  delayMinutes: number;
  otherInformation?: string[];
}

export interface TrainStop {
  signature: string;
  name: string;
  arrivalTime?: string;
  estimatedArrival?: string;
  actualArrival?: string;
  departureTime?: string;
  estimatedDeparture?: string;
  actualDeparture?: string;
  track: string;
  canceled: boolean;
  isOrigin: boolean;
  isDestination: boolean;
  latitude?: number;
  longitude?: number;
}

export interface TrainRouteResponse {
  trainNumber: string;
  trainIdent: string;
  operator?: string;
  stops: TrainStop[];
  source: 'live_trafikverket' | 'simulated';
  serverTime?: string;
}

export type TrafficStatusLevel = 'NORMAL' | 'MINOR' | 'DISRUPTION';

export interface StationTrafficStatus {
  level: TrafficStatusLevel;
  label: string;
  detail?: string;
  delayedCount: number;
  canceledCount: number;
  trackChangedCount: number;
  messageCount: number;
}

export interface BoardResponse {
  station: Station;
  activityType: 'Avgang' | 'Ankomst';
  announcements: TrainAnnouncement[];
  trafficStatus?: StationTrafficStatus;
  source: 'live_trafikverket' | 'simulated';
  serverTime: string;
  cachedAt: string;
  liveKeyConfigured: boolean;
  totalDeparturesToday?: number;
}

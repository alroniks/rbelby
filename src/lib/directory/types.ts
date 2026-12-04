import type { StatusChipState } from '../../components/common/StatusChip.astro';
import type { EventRowVariant } from '../../components/common/event-helpers';
import type {
  BrevlyRuntimeConfig,
  PublicClubSummary,
  PublicEvent,
} from '../brevly';
import type { ExternalClub, ExternalEvent } from './schemas';

export interface DirectoryRuntimeConfig extends BrevlyRuntimeConfig {
  externalClubs?: ExternalClub[];
  externalEvents?: ExternalEvent[];
}

export interface DirectoryResult<T> {
  data: T;
  brevlyAvailable: boolean;
  reason?: string;
}

export interface BrevlyDirectoryClub {
  source: 'brevly';
  acpCode?: string;
  name: string;
  city?: string;
  eventsCount: number;
  ridersCount?: number;
  seasonKm?: number;
  nextStartDate?: string;
  club: PublicClubSummary;
}

export interface ExternalDirectoryClub {
  source: 'external';
  acpCode: string;
  name: string;
  city?: string;
  eventsCount: number;
  ridersCount?: number;
  seasonKm?: number;
  nextStartDate?: string;
  externalUrl?: string;
}

export type DirectoryClub = BrevlyDirectoryClub | ExternalDirectoryClub;

export interface BrevlyDirectoryEvent {
  source: 'brevly';
  key: string;
  id: string;
  name: string;
  type: 'brevet' | 'fleche' | 'fest' | 'cycling';
  dateStart: string;
  dateEnd: string;
  distancesKm: number[];
  clubName?: string;
  clubAcpCode?: string;
  event: PublicEvent;
}

export interface ExternalDirectoryEvent {
  source: 'external';
  key: string;
  slug: string;
  seasonYear: number;
  name: string;
  type: 'brevet' | 'fleche' | 'fest' | 'cycling';
  dateStart: string;
  dateEnd: string;
  distancesKm: number[];
  startPlace?: string;
  elevationM?: number;
  clubName: string;
  clubAcpCode: string;
  status: 'scheduled' | 'cancelled' | 'postponed';
  announcementUrl?: string;
  resultsUrl?: string;
}

export type DirectoryEvent = BrevlyDirectoryEvent | ExternalDirectoryEvent;

export interface DirectorySeasonStats {
  seasonYear: number;
  activeEventsCount: number;
  upcomingEventsCount: number;
  clubsCount: number;
}

export interface ResolvedDirectoryEventPresentation {
  status?: StatusChipState;
  subLabel?: string;
  actionKind: 'internal' | 'external' | 'none';
  href?: string;
}

export interface DirectoryEventFilterOptions {
  variant?: EventRowVariant;
}

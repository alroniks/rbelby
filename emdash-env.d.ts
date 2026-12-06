// Generated from .emdash/seed.json schema definitions
// Do not edit manually

/// <reference types="emdash/locals" />

import type {
  BylineSummary,
  ContentBylineCredit,
  PortableTextBlock,
  ReferencePage,
  TaxonomyTerm,
} from "emdash";

export interface Post {
  id: string;
  slug: string | null;
  status: string;
  title: string;
  featured_image?: { id: string; src: string; alt: string } | null;
  content?: PortableTextBlock[];
  excerpt?: string;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  byline?: BylineSummary | null;
  bylines?: ContentBylineCredit[];
  terms?: Record<string, TaxonomyTerm[]>;
}

export interface Page {
  id: string;
  slug: string | null;
  status: string;
  title: string;
  content?: PortableTextBlock[];
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  byline?: BylineSummary | null;
  bylines?: ContentBylineCredit[];
  terms?: Record<string, TaxonomyTerm[]>;
}

export interface ExternalClub {
  id: string;
  slug: string | null;
  status: string;
  acp_code: string;
  name: string;
  city?: string;
  external_url?: string;
  riders_count?: number;
  season_km?: number;
  sync_events?: boolean;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  byline?: BylineSummary | null;
  bylines?: ContentBylineCredit[];
  terms?: Record<string, TaxonomyTerm[]>;
}

export interface ExternalEvent {
  id: string;
  slug: string | null;
  status: string;
  club_acp_code?:
    | "520001"
    | "520002"
    | "520003"
    | "520004"
    | "520005"
    | "520006"
    | "520007"
    | "520008"
    | "520009"
    | "520010"
    | "520011"
    | "520012"
    | "520013"
    | "520014"
    | "520015"
    | "520016";
  organizer?: string;
  name: string;
  name_en?: string;
  season_year: number;
  type: "brevet" | "fleche" | "fest" | "cycling";
  acp_sanctioned?: boolean;
  event_status: "scheduled" | "cancelled" | "postponed";
  date_start: string;
  date_end?: string;
  distances_km: (
    | "50"
    | "100"
    | "120"
    | "150"
    | "200"
    | "250"
    | "300"
    | "360"
    | "400"
    | "600"
    | "1000"
    | "1200"
    | "1400"
    | "1600"
  )[];
  start_place?: string;
  elevation_m?: number;
  announcement_url?: string;
  results_url?: string;
  track_url?: string;
  source_key?: string;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  byline?: BylineSummary | null;
  bylines?: ContentBylineCredit[];
  terms?: Record<string, TaxonomyTerm[]>;
}

export interface ExternalEventReferences {
  club: ReferencePage<ExternalClub>;
}

declare module "emdash" {
  interface EmDashCollections {
    posts: Post;
    pages: Page;
    external_clubs: ExternalClub;
    external_events: ExternalEvent;
  }
  interface EmDashCollectionReferences {
    external_events: ExternalEventReferences;
  }
}

import type { Medal } from '../achievements/shelf';
import type { CatalogPage } from '../catalog/types';

export interface PublicArtist {
  playerRating?: number;
  ban?: { until: number | null };
  id: number;
  username: string;
  avatarUrl: string;
  bannerUrl: string;
  bio: string;
  achievements?: Medal[];
  verificationType: string;
  verificationDescription: string;
  chartCount: number;
  followersCount: number;
  createdAt: string;
  webUrl: string;
}

export interface ArtistsPageData {
  items: PublicArtist[];
  page: number;
  per_page: number;
  total: number;
  pages: number;
}

export interface ArtistPageData {
  artist: PublicArtist;
  charts: CatalogPage;
}
export interface ArtistsFilter {
  q: string;
  sort: 'charts' | 'new' | 'name';
  yellow_only: boolean;
}
export interface ArtistChartsFilter {
  q: string;
  sort: 'new' | 'hot' | 'rating';
}

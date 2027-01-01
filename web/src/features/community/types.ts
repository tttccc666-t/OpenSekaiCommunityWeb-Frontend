import type { EventExtras } from './eventPolicy';
import type { Chart } from '../catalog/types';
import type { EventMode, EventProfile } from './eventProfile';

export type Page<T> = { items: T[]; page: number; per_page: number; total: number; pages: number };
export type Announcement = {
  id: number;
  title: string;
  excerpt: string;
  author: { id: number; username: string };
  createdAt: string;
  updatedAt: string | null;
};
export type AnnouncementDetail = {
  announcement: Omit<Announcement, 'excerpt'> & { bodyMarkdown: string };
};
export type EventPhase = 'upcoming' | 'active' | 'ended' | 'unknown';
export type CommunityEvent = EventExtras & {
  profile?: EventProfile;
  id: number;
  title: string;
  summary: string;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  phase: EventPhase;
  entryCount: number;
  participantCount?: number;
  serverTime?: number;
  releasePending?: true;
};
export type EventEntry = {
  chart: Chart;
  submittedAt: string;
  reviewStatus: 'pending' | 'approved' | 'rejected' | null;
  reviewScore: number | null;
};
export type EventDetail = {
  event: CommunityEvent & { resultsMarkdown: string | null };
  entries: Page<EventEntry>;
};
export type Friend = { id: number; name: string; url: string; description: string };
export type Sponsor = { id: number; name: string; displayText: string; avatarUrl: string };
export type SponsorsPage = Page<Sponsor> & { sponsorUrl: string };
export type ResourceMap = {
  announcements: Page<Announcement>;
  announcement: AnnouncementDetail;
  events: Page<CommunityEvent>;
  event: EventDetail;
  friends: Page<Friend>;
  sponsors: SponsorsPage;
};
export type CommunityResource = keyof ResourceMap;
export type ListFilter = {
  q: string;
  sort: 'new' | 'old';
  state: 'all' | EventPhase;
  mode?: EventMode;
};

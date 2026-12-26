import type { SonolusLevel } from '../sonolus/contract';
import type { Chart } from '../catalog/types';

export interface ChartDetailData {
  chart: Chart;
  detail: {
    originalTitle: string;
    description: string;
    collaborationLabel: string;
    credits: {
      charter: string;
      composer: string;
      lyricist: string;
      arranger: string;
      singer: string;
    };
    publishedAt: string;
    updatedAt: string | null;
    revision: number;
    publicCommit?: number;
    sonolus?: SonolusLevel;
    views: number;
    downloads: number;
    dislikes: number;
    commentsCount: number;
    fillerSec: number;
    previewMode: string;
    imagePending: boolean;
    audioUrl: string | null;
    audioMimeType: string | null;
    imageUrl: string | null;
    videoUrl: string | null;
    links: {
      interactionsUrl: string;
      commentsUrl: string;
      downloadUrl: string;
      previewUrl: string;
    };
  };
}

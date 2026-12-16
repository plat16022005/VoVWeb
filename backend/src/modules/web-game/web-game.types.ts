export type WebGameLogAction =
  | 'CREATE_UPLOAD_SESSION'
  | 'ACTIVATE_BUILD'
  | 'HISTORICAL_BUILD'
  | 'UPDATE_RELEASE_CONFIG';

export type WebGameLogSource = 'audit' | 'history';

export interface WebGameActivityLog {
  id: string;
  action: WebGameLogAction;
  actionTitle: string;
  buildId: string;
  fileCount: number;
  totalSizeBytes: number;
  isActive: boolean;
  hasIndexHtml?: boolean;
  previousBuildId?: string;
  source: WebGameLogSource;
  details: string;
  performedBy: string;
  performedByName?: string;
  timestamp: number;
  createdAt: string;
}

export interface GameReleaseConfig {
  gameTitle: string;
  slogan: string;
  currentVersion: string;
  unityBuild: string;
  forceUpdate: boolean;
  downloadPcUrl: string;
  downloadAndroidUrl: string;
  downloadIosUrl: string;
  trailerUrl: string;
  trailerTitle: string;
  trailerDescription: string;
  discordUrl: string;
  facebookUrl: string;
  youtubeUrl: string;
  updatedBy: string;
  updatedAt: string;
}

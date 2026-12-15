export type WebGameLogAction =
  | 'CREATE_UPLOAD_SESSION'
  | 'ACTIVATE_BUILD'
  | 'HISTORICAL_BUILD';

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

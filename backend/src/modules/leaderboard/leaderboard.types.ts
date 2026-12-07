export type LeaderboardCategory =
  | 'combat_power'
  | 'level'
  | 'story'
  | 'arena'
  | 'strongest_valkyria';

export interface LeaderboardServerOption {
  serverId: string;
  name: string;
  status: string;
}

export interface PublicLeaderboardEntry {
  rank: number;
  playerName: string;
  level: number;
  avatarHeroId: string;
  avatarImage: string;
  primaryScore: number;
  secondaryScore: number;
  metricDisplay: string;
  subtitleText: string;
  heroId: string;
  heroName: string;
  heroLevel: number;
  heroStar: number;
  heroQuality: number;
  stageLabel: string;
  totalStars: number;
  wins: number;
  losses: number;
  isCurrentUser: boolean;
}

export interface PublicLeaderboardResponse {
  serverId: string;
  serverName: string;
  category: LeaderboardCategory;
  updatedAtUtc: string;
  totalPlayers: number;
  entries: PublicLeaderboardEntry[];
  myEntry: PublicLeaderboardEntry | null;
  requiresAuth: boolean;
}

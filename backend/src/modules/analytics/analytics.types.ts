export interface AnalyticsProviderBreakdown {
  Email: number;
  Google: number;
  Guest: number;
  Other: number;
}

export interface AnalyticsNewUsers {
  Today: number;
  Last7d: number;
  Last30d: number;
}

export interface AnalyticsEngagement {
  DAU: number;
  WAU: number;
  MAU: number;
  StickinessDauMau: number;
  StickinessDauWau: number;
}

export interface AnalyticsLifetime {
  TotalLogins: number;
  TotalPlaytimeSeconds: number;
  TotalSessions: number;
  GuestLinkedCount: number;
  TotalBattleStarts: number;
  TotalBattleWins: number;
  TotalArenaMatches: number;
  TotalGachaRolls: number;
  TotalShopPurchases: number;
  TotalGiftcodeRedemptions: number;
  TotalMailClaims: number;
  GoldEarned: number;
  GoldSpent: number;
  GemsEarned: number;
  GemsSpent: number;
  EnergySpent: number;
}

export interface AnalyticsPlaytimeOverview {
  TotalPlaytimeSeconds: number;
  TotalPlaytimeHours: number;
  TotalSessions: number;
  TrackedUsersCount: number;
  AvgPlaytimeMinutesPerUser: number;
  AvgSessionMinutes: number;
  TodayPlaytimeSeconds: number;
  TodayPlaytimeMinutes: number;
  TodaySessions: number;
  TodayAvgPlaytimeMinutesPerDau: number;
}

export interface AnalyticsOperations {
  TotalTickets: number;
  OpenTickets: number;
  ActiveGiftcodes: number;
  TotalGiftcodeRedemptions: number;
  ServerCount: number;
}

export type AnalyticsPlatformKey = 'pc' | 'web' | 'android' | 'ios' | 'other';

export type AnalyticsFpsBucketKey = '<30' | '30-45' | '45-60' | '60-90' | '90+';

export interface AnalyticsPlatformPerformanceItem {
  UsersCount: number;
  FpsTrackedUsersCount: number;
  PlaytimeHours: number;
  AvgFps: number;
}

export type AnalyticsPlatformCounts = Record<AnalyticsPlatformKey, number>;

export type AnalyticsPlatformPerformanceMap = Record<
  AnalyticsPlatformKey,
  AnalyticsPlatformPerformanceItem
>;

export interface AnalyticsPerformanceOverview {
  OverallAvgFps: number;
  FpsTrackedUsersCount: number;
  ByPlatform: AnalyticsPlatformPerformanceMap;
}

export interface AnalyticsOverview {
  TotalUsers: number;
  ProviderBreakdown: AnalyticsProviderBreakdown;
  PlatformBreakdown: AnalyticsPlatformCounts;
  PlatformPlaytimeHours: AnalyticsPlatformCounts;
  GuestLinkedCount: number;
  GuestConversionRate: number;
  RoleBreakdown: Record<string, number>;
  ActiveCount: number;
  BannedCount: number;
  BanRate: number;
  NewUsers: AnalyticsNewUsers;
  Engagement: AnalyticsEngagement;
  Playtime: AnalyticsPlaytimeOverview;
  Performance: AnalyticsPerformanceOverview;
  Lifetime: AnalyticsLifetime;
  Operations: AnalyticsOperations;
  LastRebuildAt: string;
  UpdatedAt: string;
}

export interface AnalyticsEconomyFlow {
  GoldEarned: number;
  GoldSpent: number;
  GemsEarned: number;
  GemsSpent: number;
  EnergySpent: number;
}

export interface AnalyticsDailyServerBreakdown {
  ActiveUsersCount: number;
  Events: number;
  PlaytimeSeconds: number;
  Sessions: number;
  BattleWins: number;
  GachaRolls: number;
  ArenaMatches: number;
  ShopPurchases: number;
}

export interface AnalyticsDailyPoint {
  Date: string;
  ActiveUsersCount: number;
  LoginCount: number;
  NewUsersCount: number;
  GuestLinkedCount: number;
  TotalEvents: number;
  TotalPlaytimeSeconds: number;
  TotalPlaytimeMinutes: number;
  TotalSessions: number;
  AvgPlaytimeMinutesPerUser: number;
  AvgSessionMinutes: number;
  AvgFps: number;
  PlatformPlaytimeSeconds: AnalyticsPlatformCounts;
  PlatformAvgFps: AnalyticsPlatformCounts;
  BattleStarts: number;
  BattleWins: number;
  ChapterChestClaims: number;
  ArenaMatches: number;
  ArenaWins: number;
  GachaRolls: number;
  GachaTenPulls: number;
  HeroUpgrades: number;
  EquipEnhances: number;
  ShopPurchases: number;
  GiftcodeRedemptions: number;
  MailClaims: number;
  Economy: AnalyticsEconomyFlow;
  ByServer: Record<string, AnalyticsDailyServerBreakdown>;
}

export interface AnalyticsHeroMetricItem {
  heroId: string;
  heroName: string;
  heroImage: string;
  count: number;
  ratePct: number;
}

export type AnalyticsLevelBucketKey =
  | '1-5'
  | '6-10'
  | '11-20'
  | '21-30'
  | '31-50'
  | '51+';

export type AnalyticsPlaytimeBucketKey =
  | '0m'
  | '<15m'
  | '15-60m'
  | '1-5h'
  | '5-20h'
  | '20h+';

export interface AnalyticsEconomyHoldings {
  TotalGold: number;
  AvgGold: number;
  TotalGems: number;
  AvgGems: number;
  TotalEnergy: number;
}

export interface AnalyticsServerSummary {
  ServerId: string;
  ServerName: string;
  PlayersCount: number;
  Active24h: number;
  Active7d: number;
  Active30d: number;
  AvgLevel: number;
  MaxLevel: number;
  AvgCombatPower: number;
  MaxCombatPower: number;
  AvgHeroesPerPlayer: number;
  AvgEquipsPerPlayer: number;
  LevelDistribution: Record<AnalyticsLevelBucketKey, number>;
  StageMaxDistribution: Record<string, number>;
  StageClearCounts: Record<string, number>;
  TutorialCompletionCounts: Record<string, number>;
  HeroOwnership: Record<string, number>;
  HeroFormationPickRate: Record<string, number>;
  HeroOwnershipList: AnalyticsHeroMetricItem[];
  HeroPickRateList: AnalyticsHeroMetricItem[];
  EquipmentRarityDist: Record<string, number>;
  TotalPlaytimeSeconds: number;
  TotalPlaytimeHours: number;
  TotalSessions: number;
  PlaytimeTrackedPlayers: number;
  AvgPlaytimeMinutesPerPlayer: number;
  AvgSessionMinutes: number;
  PlaytimeDistribution: Record<AnalyticsPlaytimeBucketKey, number>;
  PlatformBreakdown: AnalyticsPlatformCounts;
  AvgFps: number;
  FpsTrackedPlayers: number;
  FpsByPlatform: AnalyticsPlatformPerformanceMap;
  EconomyHoldings: AnalyticsEconomyHoldings;
  ArenaParticipants: number;
  UpdatedAt: string;
}

export interface AnalyticsTopPlayerRow {
  Uid: string;
  Username: string;
  InGameName: string;
  ServerId: string;
  ServerName: string;
  Provider: string;
  Platform: string;
  PlatformsUsed: string[];
  Level: number;
  TotalCombatPower: number;
  MaxStage: string;
  TotalGachaRolls: number;
  TotalActions: number;
  TotalPlaytimeSeconds: number;
  TotalPlaytimeMinutes: number;
  TotalSessions: number;
  AvgSessionMinutes: number;
  LongestSessionMinutes: number;
  AvgFps: number;
  LastFps: number;
  AvgFpsByPlatform: Record<string, number>;
  LastActiveAt: string;
}

export interface AnalyticsLifecycleSegments {
  New7d: number;
  ActiveCore: number;
  Casual: number;
  AtRisk7to14d: number;
  Churned14dPlus: number;
  Banned: number;
}

export interface AnalyticsRetentionSummary {
  AvgD1: number;
  AvgD3: number;
  AvgD7: number;
  AvgD14: number;
  AvgD30: number;
}

export interface AnalyticsUserSegments {
  Lifecycle: AnalyticsLifecycleSegments;
  ProviderCounts: AnalyticsProviderBreakdown;
  PlatformCounts: AnalyticsPlatformCounts;
  PlatformFpsSummary: AnalyticsPlatformPerformanceMap;
  FpsDistribution: Record<AnalyticsFpsBucketKey, number>;
  RetentionSummary: AnalyticsRetentionSummary;
  PlaytimeDistribution: Record<AnalyticsPlaytimeBucketKey, number>;
  TopCombatPower: AnalyticsTopPlayerRow[];
  TopLevel: AnalyticsTopPlayerRow[];
  TopGachaRollers: AnalyticsTopPlayerRow[];
  TopActivePlayers: AnalyticsTopPlayerRow[];
  TopPlaytimePlayers: AnalyticsTopPlayerRow[];
  UpdatedAt: string;
}

export interface AnalyticsFunnelStep {
  Key: string;
  Label: string;
  Count: number;
  ConversionFromStart: number;
  ConversionFromPrev: number;
}

export interface AnalyticsFunnel {
  TotalAccounts: number;
  Steps: AnalyticsFunnelStep[];
  UpdatedAt: string;
}

export interface AnalyticsRetentionCohort {
  SignupDate: string;
  CohortSize: number;
  EligibleDaysAge: number;
  D1Count: number | null;
  D1Rate: number | null;
  D3Count: number | null;
  D3Rate: number | null;
  D7Count: number | null;
  D7Rate: number | null;
  D14Count: number | null;
  D14Rate: number | null;
  D30Count: number | null;
  D30Rate: number | null;
  UpdatedAt: string;
}

export interface AnalyticsServerOption {
  serverId: string;
  name: string;
  status: string;
}

export interface AnalyticsDashboardResponse {
  days: number;
  serverFilter: string;
  availableServers: AnalyticsServerOption[];
  hasData: boolean;
  rebuiltAutomatically: boolean;
  warningMessage: string | null;
  overview: AnalyticsOverview | null;
  userSegments: AnalyticsUserSegments | null;
  funnel: AnalyticsFunnel | null;
  servers: Record<string, AnalyticsServerSummary>;
  dailySeries: AnalyticsDailyPoint[];
  retentionCohorts: AnalyticsRetentionCohort[];
  fetchedAt: string;
}

export interface AnalyticsRebuildResponse {
  success: boolean;
  message: string;
  rebuiltAt: string;
}

export interface PlayerUserStats {
  TotalActions: number;
  LastActiveAt: string;
  LastActiveDate: string;
  LastAction: string;
  BattleStarts: number;
  BattleWins: number;
  ChapterChestClaims: number;
  ArenaJoins: number;
  ArenaMatches: number;
  ArenaWins: number;
  ArenaLosses: number;
  GachaSessions: number;
  TotalGachaRolls: number;
  GachaTenPulls: number;
  GachaTicketsSpent: number;
  GachaGemsSpent: number;
  GachaNewHeroesCount: number;
  HeroLevelUps: number;
  HeroQualityPromotes: number;
  HeroStarPromotes: number;
  HeroSummonsFromShard: number;
  EquipChanges: number;
  EquipEnhances: number;
  EquipSalvages: number;
  ShopPurchases: number;
  ShopGoldSpent: number;
  ShopGemsSpent: number;
  GiftcodesRedeemed: number;
  MailClaims: number;
  ItemsUsed: number;
  TotalGoldEarned: number;
  TotalGoldSpent: number;
  TotalGemsEarned: number;
  TotalGemsSpent: number;
  TotalEnergySpent: number;
  TotalPlaytimeSeconds: number;
  TotalSessions: number;
  CurrentSessionSeconds: number;
  LongestSessionSeconds: number;
  AvgSessionSeconds: number;
  TodayPlaytimeSeconds: number;
  TodayPlaytimeDate: string;
  LastPlaytimeSessionId: string;
  LastPlaytimeHeartbeatAt: string;
  LastPlatform: string;
  PlatformsUsed: string[];
  PlaytimeByPlatform: Record<string, number>;
  AvgFps: number;
  LastFps: number;
  FpsWeightedSum: number;
  FpsWeightSeconds: number;
  FpsByPlatform: Record<
    string,
    {
      WeightedSum: number;
      WeightSeconds: number;
      AvgFps: number;
      LastFps: number;
    }
  >;
}

export interface PlayerAnalyticsDetailResponse {
  targetUid: string;
  serverId: string;
  serverName: string;
  masterUser: {
    Username: string;
    Email: string;
    Provider: string;
    Role: string;
    Status: string;
    IsBanned: boolean;
    CreatedAt: string;
    LastLogin: string;
    LinkedAt: string;
    LastServerId: string;
  };
  analyticsMeta: {
    accountAgeDays: number;
    daysSinceLastActive: number;
    lifecycleSegment: string;
    heroCount: number;
    equipCount: number;
    clearedStagesCount: number;
    totalStars: number;
    completedTutorialsCount: number;
    totalPlaytimeSeconds: number;
    totalPlaytimeMinutes: number;
    totalSessions: number;
    avgSessionMinutes: number;
    longestSessionMinutes: number;
    todayPlaytimeMinutes: number;
    lastPlatform: string;
    platformsUsed: string[];
    avgFps: number;
    lastFps: number;
    avgFpsByPlatform: Record<string, number>;
  };
  profile: {
    InGameName: string;
    Level: number;
    Exp: number;
    TotalCombatPower: number;
    AvatarId: string;
    RenameCount: number;
  };
  wallet: {
    Gold: number;
    Gems: number;
    Energy: number;
    MaxEnergy: number;
  };
  progress: {
    MaxStage: string;
    CompletedTutorials: string[];
  };
  stats: PlayerUserStats;
}

export type DatabaseUsageGranularity = 'hour' | 'day';

export type DatabaseUsageStatusCode =
  | 'OK'
  | 'MISSING_CREDENTIALS'
  | 'PERMISSION_DENIED'
  | 'API_UNAVAILABLE';

export interface DatabaseUsageTotals {
  Reads: number;
  Writes: number;
  Deletes: number;
  TotalOps: number;
}

export interface DatabaseUsageSeriesPoint {
  Key: string;
  Label: string;
  Reads: number;
  Writes: number;
  Deletes: number;
  TotalOps: number;
}

export interface DatabaseUsageClusterItem {
  DatabaseId: string;
  DisplayName: string;
  Reads: number;
  Writes: number;
  Deletes: number;
  TotalOps: number;
  SharePct: number;
}

export interface AnalyticsDatabaseUsageResponse {
  available: boolean;
  statusCode: DatabaseUsageStatusCode;
  message: string | null;
  days: number;
  granularity: DatabaseUsageGranularity;
  today: DatabaseUsageTotals;
  periodTotal: DatabaseUsageTotals;
  dailyAverage: DatabaseUsageTotals;
  peakPoint: {
    Key: string;
    Label: string;
    Reads: number;
    Writes: number;
    Deletes: number;
    TotalOps: number;
  } | null;
  dailyQuotaReference: {
    Reads: number;
    Writes: number;
    Deletes: number;
  };
  series: DatabaseUsageSeriesPoint[];
  byDatabase: DatabaseUsageClusterItem[];
  fetchedAt: string;
  cached: boolean;
}

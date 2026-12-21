"use client";

import { auth } from "@/lib/firebase";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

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

export type AnalyticsPlatformKey = "pc" | "web" | "android" | "ios" | "other";

export type AnalyticsFpsBucketKey = "<30" | "30-45" | "45-60" | "60-90" | "90+";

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
  | "1-5"
  | "6-10"
  | "11-20"
  | "21-30"
  | "31-50"
  | "51+";

export type AnalyticsPlaytimeBucketKey =
  | "0m"
  | "<15m"
  | "15-60m"
  | "1-5h"
  | "5-20h"
  | "20h+";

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

export type DatabaseUsageGranularity = "hour" | "day";

export type DatabaseUsageStatusCode =
  | "OK"
  | "MISSING_CREDENTIALS"
  | "PERMISSION_DENIED"
  | "API_UNAVAILABLE";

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

async function getBearerHeaders(): Promise<Record<string, string>> {
  if (auth && typeof auth.authStateReady === "function") {
    await auth.authStateReady();
  }
  const user = auth?.currentUser;
  if (!user) {
    throw new Error("Vui lòng đăng nhập tài khoản quản trị để xem thống kê.");
  }
  const token = await user.getIdToken();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

async function parseApiResponse<T>(res: Response, fallbackMsg: string): Promise<T> {
  const text = await res.text();
  let payload: Record<string, unknown> = {};
  if (text) {
    try {
      payload = JSON.parse(text) as Record<string, unknown>;
    } catch {
      payload = {};
    }
  }
  if (!res.ok) {
    const rawMessage = payload.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage.join(", ")
      : typeof rawMessage === "string"
        ? rawMessage
        : fallbackMsg;
    throw new Error(message || fallbackMsg);
  }
  return payload as T;
}

export const analyticsService = {
  async getDashboard(params: {
    days?: number;
    serverId?: string;
    forceRefresh?: boolean;
    autoRebuildIfMissing?: boolean;
  } = {}): Promise<AnalyticsDashboardResponse> {
    const headers = await getBearerHeaders();
    const qs = new URLSearchParams();
    if (params.days) qs.set("days", String(params.days));
    if (params.serverId) qs.set("serverId", params.serverId);
    if (params.forceRefresh) qs.set("refresh", "true");
    if (params.autoRebuildIfMissing === false) qs.set("autoRebuild", "false");

    const queryStr = qs.toString();
    const url = `${API_BASE_URL}/analytics/dashboard${queryStr ? `?${queryStr}` : ""}`;
    const res = await fetch(url, {
      method: "GET",
      headers,
      cache: "no-store",
    });
    return parseApiResponse<AnalyticsDashboardResponse>(
      res,
      "Không thể tải dữ liệu thống kê tổng quan."
    );
  },

  async rebuildAnalytics(serverId?: string): Promise<AnalyticsRebuildResponse> {
    const headers = await getBearerHeaders();
    const res = await fetch(`${API_BASE_URL}/analytics/rebuild`, {
      method: "POST",
      headers,
      body: JSON.stringify({ serverId: serverId || "" }),
    });
    return parseApiResponse<AnalyticsRebuildResponse>(
      res,
      "Không thể kích hoạt tổng hợp lại thống kê."
    );
  },

  async getPlayerAnalyticsDetail(
    uid: string,
    serverId?: string
  ): Promise<PlayerAnalyticsDetailResponse> {
    const headers = await getBearerHeaders();
    const qs = new URLSearchParams();
    if (serverId) qs.set("serverId", serverId);
    const queryStr = qs.toString();
    const url = `${API_BASE_URL}/analytics/players/${encodeURIComponent(uid)}${
      queryStr ? `?${queryStr}` : ""
    }`;
    const res = await fetch(url, {
      method: "GET",
      headers,
      cache: "no-store",
    });
    return parseApiResponse<PlayerAnalyticsDetailResponse>(
      res,
      "Không thể tải hồ sơ thống kê chi tiết của người chơi."
    );
  },

  async getDatabaseUsage(
    options: { days?: number; forceRefresh?: boolean } = {}
  ): Promise<AnalyticsDatabaseUsageResponse> {
    const headers = await getBearerHeaders();
    const qs = new URLSearchParams();
    if (options.days) qs.set("days", String(options.days));
    if (options.forceRefresh) qs.set("refresh", "true");
    const queryStr = qs.toString();
    const url = `${API_BASE_URL}/analytics/database-usage${
      queryStr ? `?${queryStr}` : ""
    }`;
    const res = await fetch(url, {
      method: "GET",
      headers,
      cache: "no-store",
    });
    return parseApiResponse<AnalyticsDatabaseUsageResponse>(
      res,
      "Không thể tải thống kê lưu lượng đọc/ghi/xóa dữ liệu."
    );
  },
};

export function formatCompactNumber(value: number | null | undefined): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) {
    return `${(num / 1_000_000_000).toFixed(2).replace(/\.00$/, "")}B`;
  }
  if (abs >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (abs >= 10_000) {
    return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return Math.round(num).toLocaleString("vi-VN");
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "—";
  }
  const rounded = Math.round(Number(value) * 100) / 100;
  return `${rounded}%`;
}

export function formatDateTimeVi(iso?: string): string {
  if (!iso) return "Chưa có";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return new Date(ms).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDurationMinutes(
  minutes: number | null | undefined
): string {
  const m = Number(minutes);
  if (!Number.isFinite(m) || m <= 0) return "0 phút";
  if (m < 60) {
    return `${Math.round(m * 10) / 10} phút`;
  }
  if (m < 600) {
    const hrs = Math.floor(m / 60);
    const remMins = Math.round(m % 60);
    if (remMins === 60) return `${hrs + 1}g 00p`;
    return `${hrs}g ${String(remMins).padStart(2, "0")}p`;
  }
  return `${Math.round((m / 60) * 10) / 10} giờ`;
}

export const PLAYTIME_BUCKET_ORDER: readonly AnalyticsPlaytimeBucketKey[] = [
  "0m",
  "<15m",
  "15-60m",
  "1-5h",
  "5-20h",
  "20h+",
];

const PLAYTIME_BUCKET_LABELS: Record<AnalyticsPlaytimeBucketKey, string> = {
  "0m": "Chưa ghi nhận (0p)",
  "<15m": "Dưới 15 phút",
  "15-60m": "15 – 60 phút",
  "1-5h": "1 – 5 giờ",
  "5-20h": "5 – 20 giờ",
  "20h+": "Trên 20 giờ",
};

export function getPlaytimeBucketLabel(
  bucket: AnalyticsPlaytimeBucketKey
): string {
  return PLAYTIME_BUCKET_LABELS[bucket] || bucket;
}

export const PLATFORM_ORDER: readonly AnalyticsPlatformKey[] = [
  "pc",
  "web",
  "android",
  "ios",
  "other",
];

const PLATFORM_LABELS: Record<AnalyticsPlatformKey, string> = {
  pc: "PC",
  web: "Web",
  android: "Android",
  ios: "iOS",
  other: "Khác",
};

export function getPlatformLabel(platform: string | null | undefined): string {
  const key = String(platform || "")
    .trim()
    .toLowerCase() as AnalyticsPlatformKey;
  if (!key) return "Chưa rõ";
  return PLATFORM_LABELS[key] || key.toUpperCase();
}

export const FPS_BUCKET_ORDER: readonly AnalyticsFpsBucketKey[] = [
  "<30",
  "30-45",
  "45-60",
  "60-90",
  "90+",
];

const FPS_BUCKET_META: Record<
  AnalyticsFpsBucketKey,
  { label: string; barColor: string; textClass: string }
> = {
  "<30": {
    label: "Dưới 30 FPS (Giật lag)",
    barColor: "bg-rose-400",
    textClass: "text-rose-300",
  },
  "30-45": {
    label: "30 – 45 FPS (Trung bình thấp)",
    barColor: "bg-amber-400",
    textClass: "text-amber-300",
  },
  "45-60": {
    label: "45 – 60 FPS (Khá mượt)",
    barColor: "bg-sky-400",
    textClass: "text-sky-300",
  },
  "60-90": {
    label: "60 – 90 FPS (Mượt chuẩn)",
    barColor: "bg-emerald-400",
    textClass: "text-emerald-300",
  },
  "90+": {
    label: "90+ FPS (Siêu mượt)",
    barColor: "bg-[#3fe9d6]",
    textClass: "text-[#3fe9d6]",
  },
};

export function getFpsBucketMeta(bucket: AnalyticsFpsBucketKey) {
  return (
    FPS_BUCKET_META[bucket] || {
      label: bucket,
      barColor: "bg-slate-400",
      textClass: "text-slate-300",
    }
  );
}

export function formatFps(fps: number | null | undefined): string {
  const val = Number(fps);
  if (!Number.isFinite(val) || val <= 0) return "Chưa có dữ liệu";
  const rounded = Math.round(val * 10) / 10;
  return `${rounded} FPS`;
}

export interface LifecycleMeta {
  key: string;
  label: string;
  description: string;
  barColor: string;
  badgeClass: string;
  cardBorderClass: string;
  textClass: string;
}

const LIFECYCLE_MAP: Record<string, LifecycleMeta> = {
  New7d: {
    key: "New7d",
    label: "Tân Thủ (≤7 Ngày)",
    description: "Tài khoản mới tạo trong 7 ngày gần nhất.",
    barColor: "bg-[#3fe9d6]",
    badgeClass: "bg-[#3fe9d6]/15 text-[#3fe9d6] border-[#3fe9d6]/30",
    cardBorderClass: "border-[#3fe9d6]/30",
    textClass: "text-[#3fe9d6]",
  },
  ActiveCore: {
    key: "ActiveCore",
    label: "Cốt Lõi Hoạt Động",
    description: "Hoạt động trong 7 ngày qua với ≥10 hành động hoặc đã vượt ải 1-3.",
    barColor: "bg-emerald-400",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    cardBorderClass: "border-emerald-500/30",
    textClass: "text-emerald-400",
  },
  Casual: {
    key: "Casual",
    label: "Giải Trí Nhẹ",
    description: "Có đăng nhập trong 7 ngày qua nhưng tần suất thao tác thấp.",
    barColor: "bg-blue-400",
    badgeClass: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    cardBorderClass: "border-blue-500/30",
    textClass: "text-blue-400",
  },
  AtRisk7to14d: {
    key: "AtRisk7to14d",
    label: "Nguy Cơ Rời Bỏ (7–14d)",
    description: "Từ 7 đến 14 ngày chưa đăng nhập lại, cần sự kiện hoặc thư nhắc.",
    barColor: "bg-amber-400",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    cardBorderClass: "border-amber-500/30",
    textClass: "text-amber-400",
  },
  Churned14dPlus: {
    key: "Churned14dPlus",
    label: "Đã Rời Bỏ (>14d)",
    description: "Quá 14 ngày không ghi nhận hoạt động.",
    barColor: "bg-slate-500",
    badgeClass: "bg-slate-500/15 text-slate-300 border-slate-500/30",
    cardBorderClass: "border-white/10",
    textClass: "text-slate-300",
  },
  Banned: {
    key: "Banned",
    label: "Tài Khoản Bị Khóa",
    description: "Đang bị đình chỉ do vi phạm quy định vận hành.",
    barColor: "bg-rose-500",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    cardBorderClass: "border-rose-500/30",
    textClass: "text-rose-400",
  },
};

export function getLifecycleMeta(segment: string): LifecycleMeta {
  return (
    LIFECYCLE_MAP[segment] || {
      key: segment,
      label: segment || "Không xác định",
      description: "Phân khúc người chơi hệ thống.",
      barColor: "bg-slate-400",
      badgeClass: "bg-white/10 text-slate-300 border-white/20",
      cardBorderClass: "border-white/10",
      textClass: "text-slate-300",
    }
  );
}

const TUTORIAL_LABELS: Record<string, string> = {
  tut_01_intro_sample: "Bước 01: Mở Đầu Đại Lục Veyra",
  tut_02_battle_combat: "Bước 02: Làm Quen Chiến Đấu (1-1)",
  tut_03_formation_setup: "Bước 03: Sắp Xếp Đội Hình",
  tut_04_stage_1_2: "Bước 04: Vượt Ải 1-2",
  tut_05_irina_craft_deploy_levelup: "Bước 05: Ghép & Nâng Cấp Irina",
  tut_06_equipment_enhance: "Bước 06: Cường Hóa Trang Bị",
  tut_07_arena_intro: "Bước 07: Giới Thiệu Đấu Trường",
  tut_08_gacha_x10_yuki_finale: "Bước 08: Triệu Hồi x10 Yuki (Hoàn Tất)",
};

export function getTutorialStepLabel(tutId: string): string {
  const clean = (tutId || "").trim();
  return TUTORIAL_LABELS[clean] || clean;
}

const EQUIP_RARITY_META: Record<
  string,
  { label: string; barColor: string; textClass: string; badgeClass: string }
> = {
  "0": {
    label: "Thường",
    barColor: "bg-slate-400",
    textClass: "text-slate-300",
    badgeClass: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  },
  "1": {
    label: "Lục",
    barColor: "bg-emerald-400",
    textClass: "text-emerald-300",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  "2": {
    label: "Lam",
    barColor: "bg-sky-400",
    textClass: "text-sky-300",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  "3": {
    label: "Tím",
    barColor: "bg-purple-400",
    textClass: "text-purple-300",
    badgeClass: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  },
  "4": {
    label: "Vàng",
    barColor: "bg-[#f5c767]",
    textClass: "text-[#f5c767]",
    badgeClass: "bg-[#f5c767]/15 text-[#f5c767] border-[#f5c767]/30",
  },
};

export function getEquipmentRarityLabel(rarity: string | number) {
  const key = String(rarity);
  return (
    EQUIP_RARITY_META[key] || {
      label: `Phẩm ${key}`,
      barColor: "bg-slate-400",
      textClass: "text-slate-300",
      badgeClass: "bg-white/10 text-slate-300 border-white/20",
    }
  );
}

export function getRetentionCellClass(rate: number | null): string {
  if (rate === null || rate === undefined) {
    return "bg-white/[0.02] text-slate-600 border-white/5";
  }
  if (rate >= 50) {
    return "bg-emerald-500/25 text-emerald-200 border-emerald-400/40 font-bold";
  }
  if (rate >= 30) {
    return "bg-[#3fe9d6]/20 text-[#3fe9d6] border-[#3fe9d6]/35 font-semibold";
  }
  if (rate >= 15) {
    return "bg-amber-500/20 text-amber-200 border-amber-400/35";
  }
  if (rate > 0) {
    return "bg-rose-500/15 text-rose-200 border-rose-400/30";
  }
  return "bg-white/[0.04] text-slate-400 border-white/10";
}

export function findBiggestFunnelDropoff(
  steps: AnalyticsFunnelStep[]
): {
  fromLabel: string;
  toLabel: string;
  dropCount: number;
  dropRatePct: number;
} | null {
  if (!Array.isArray(steps) || steps.length < 2) return null;
  let worst: {
    fromLabel: string;
    toLabel: string;
    dropCount: number;
    dropRatePct: number;
  } | null = null;

  for (let i = 1; i < steps.length; i++) {
    const prev = steps[i - 1];
    const curr = steps[i];
    if (prev.Count <= 0) continue;
    const dropCount = Math.max(0, prev.Count - curr.Count);
    const dropRatePct = Math.round((dropCount / prev.Count) * 10000) / 100;
    if (!worst || dropRatePct > worst.dropRatePct) {
      worst = {
        fromLabel: prev.Label,
        toLabel: curr.Label,
        dropCount,
        dropRatePct,
      };
    }
  }
  return worst;
}

export function buildDailyAnalyticsCsv(
  dailySeries: AnalyticsDailyPoint[]
): string {
  const headers = [
    "Ngày",
    "DAU",
    "Tài khoản mới",
    "Lượt đăng nhập",
    "Liên kết Guest",
    "Tổng thời gian chơi (phút)",
    "Số phiên chơi",
    "TB phút/DAU",
    "TB phút/phiên",
    "FPS trung bình",
    "Tổng sự kiện",
    "Bắt đầu trận PVE",
    "Thắng trận PVE",
    "Trận Đấu Trường",
    "Thắng Đấu Trường",
    "Lượt quay Gacha",
    "Lượt mua Cửa hàng",
    "Đổi Giftcode",
    "Nhận Thư",
    "Vàng kiếm",
    "Vàng tiêu",
    "Ngọc kiếm",
    "Ngọc tiêu",
    "Thể lực tiêu",
  ];

  const rows = dailySeries.map((d) => [
    d.Date,
    d.ActiveUsersCount,
    d.NewUsersCount,
    d.LoginCount,
    d.GuestLinkedCount,
    d.TotalPlaytimeMinutes,
    d.TotalSessions,
    d.AvgPlaytimeMinutesPerUser,
    d.AvgSessionMinutes,
    d.AvgFps,
    d.TotalEvents,
    d.BattleStarts,
    d.BattleWins,
    d.ArenaMatches,
    d.ArenaWins,
    d.GachaRolls,
    d.ShopPurchases,
    d.GiftcodeRedemptions,
    d.MailClaims,
    d.Economy.GoldEarned,
    d.Economy.GoldSpent,
    d.Economy.GemsEarned,
    d.Economy.GemsSpent,
    d.Economy.EnergySpent,
  ]);

  const csvBody = [
    headers.join(","),
    ...rows.map((r) => r.map((cell) => `"${String(cell)}"`).join(",")),
  ].join("\n");

  return `\uFEFF${csvBody}`;
}

export function buildDatabaseUsageCsv(
  usage: AnalyticsDatabaseUsageResponse
): string {
  const headers = [
    "Mốc Thời Gian",
    "Lượt Đọc",
    "Lượt Ghi",
    "Lượt Xóa",
    "Tổng Thao Tác",
  ];
  const rows = usage.series.map((point) => [
    point.Key,
    point.Reads,
    point.Writes,
    point.Deletes,
    point.TotalOps,
  ]);
  const csvBody = [
    headers.join(","),
    ...rows.map((r) => r.map((cell) => `"${String(cell)}"`).join(",")),
  ].join("\n");
  return `\uFEFF${csvBody}`;
}

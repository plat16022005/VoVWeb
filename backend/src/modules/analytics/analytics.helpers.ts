import {
  AnalyticsDailyPoint,
  AnalyticsDailyServerBreakdown,
  AnalyticsEconomyFlow,
  AnalyticsFpsBucketKey,
  AnalyticsFunnel,
  AnalyticsFunnelStep,
  AnalyticsHeroMetricItem,
  AnalyticsLevelBucketKey,
  AnalyticsOverview,
  AnalyticsPlatformCounts,
  AnalyticsPlatformKey,
  AnalyticsPlatformPerformanceMap,
  AnalyticsPlaytimeBucketKey,
  AnalyticsProviderBreakdown,
  AnalyticsRetentionCohort,
  AnalyticsServerSummary,
  AnalyticsTopPlayerRow,
  AnalyticsUserSegments,
  PlayerUserStats,
} from './analytics.types.js';

export interface HeroCatalogEntry {
  name: string;
  image: string;
}

export const DAY_MS = 24 * 60 * 60 * 1000;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const LEVEL_BUCKET_KEYS: readonly AnalyticsLevelBucketKey[] = [
  '1-5',
  '6-10',
  '11-20',
  '21-30',
  '31-50',
  '51+',
];
const PLAYTIME_BUCKET_KEYS: readonly AnalyticsPlaytimeBucketKey[] = [
  '0m',
  '<15m',
  '15-60m',
  '1-5h',
  '5-20h',
  '20h+',
];
const PLATFORM_KEYS: readonly AnalyticsPlatformKey[] = [
  'pc',
  'web',
  'android',
  'ios',
  'other',
];
const FPS_BUCKET_KEYS: readonly AnalyticsFpsBucketKey[] = [
  '<30',
  '30-45',
  '45-60',
  '60-90',
  '90+',
];

export function normalizePlatformKey(raw: unknown): AnalyticsPlatformKey | '' {
  const s = asString(raw).trim().toLowerCase();
  if (!s) return '';
  if (s.includes('android')) return 'android';
  if (s.includes('web')) return 'web';
  if (s.includes('ios') || s.includes('iphone') || s.includes('ipad')) {
    return 'ios';
  }
  if (
    s === 'pc' ||
    s.includes('windows') ||
    s.includes('osx') ||
    s.includes('mac') ||
    s.includes('linux') ||
    s.includes('standalone')
  ) {
    return 'pc';
  }
  return 'other';
}

export function normalizePlatformCounts(
  raw: unknown,
  roundDecimal = false,
): AnalyticsPlatformCounts {
  const rec = asRecord(raw);
  const out: AnalyticsPlatformCounts = {
    pc: 0,
    web: 0,
    android: 0,
    ios: 0,
    other: 0,
  };
  for (const key of PLATFORM_KEYS) {
    const val = Number(rec[key]);
    if (!Number.isFinite(val) || val <= 0) {
      out[key] = 0;
    } else {
      out[key] = roundDecimal ? Math.round(val * 100) / 100 : Math.trunc(val);
    }
  }
  return out;
}

export function normalizePlatformPerformanceMap(
  raw: unknown,
): AnalyticsPlatformPerformanceMap {
  const rec = asRecord(raw);
  const out = {} as AnalyticsPlatformPerformanceMap;
  for (const key of PLATFORM_KEYS) {
    const item = asRecord(rec[key]);
    const avgFpsRaw = Number(item.AvgFps);
    const playHoursRaw = Number(item.PlaytimeHours);
    out[key] = {
      UsersCount: Math.max(0, toSafeInt(item.UsersCount, 0)),
      FpsTrackedUsersCount: Math.max(
        0,
        toSafeInt(item.FpsTrackedUsersCount, 0),
      ),
      PlaytimeHours:
        Number.isFinite(playHoursRaw) && playHoursRaw > 0
          ? Math.round(playHoursRaw * 100) / 100
          : 0,
      AvgFps:
        Number.isFinite(avgFpsRaw) && avgFpsRaw > 0
          ? Math.round(avgFpsRaw * 10) / 10
          : 0,
    };
  }
  return out;
}

export function normalizeFpsDistribution(
  raw: unknown,
): Record<AnalyticsFpsBucketKey, number> {
  const rec = asRecord(raw);
  const out: Record<AnalyticsFpsBucketKey, number> = {
    '<30': 0,
    '30-45': 0,
    '45-60': 0,
    '60-90': 0,
    '90+': 0,
  };
  for (const key of FPS_BUCKET_KEYS) {
    out[key] = Math.max(0, toSafeInt(rec[key], 0));
  }
  return out;
}

export function normalizePlaytimeDistribution(
  raw: unknown,
): Record<AnalyticsPlaytimeBucketKey, number> {
  const rec = asRecord(raw);
  const out: Record<AnalyticsPlaytimeBucketKey, number> = {
    '0m': 0,
    '<15m': 0,
    '15-60m': 0,
    '1-5h': 0,
    '5-20h': 0,
    '20h+': 0,
  };
  for (const key of PLAYTIME_BUCKET_KEYS) {
    out[key] = Math.max(0, toSafeInt(rec[key], 0));
  }
  return out;
}

export function asRecord(val: unknown): Record<string, unknown> {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return {};
}

export function asString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return fallback;
}

export function toSafeInt(raw: unknown, fallback = 0): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.trunc(n);
}

export function toSafeFloat(raw: unknown, fallback = 0): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(n * 100) / 100;
}

export function toNullableInt(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

export function toNullableFloat(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

export function toPercent(num: number, den: number): number {
  if (!den || den <= 0) return 0;
  return Math.round((num / den) * 10000) / 100;
}

export function clampDays(raw?: number): number {
  const n = toSafeInt(raw, 30);
  return Math.min(60, Math.max(7, n));
}

export function parseTimeMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000;
  }
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isNaN(t) ? 0 : t;
  }
  if (typeof value === 'string' && value.trim()) {
    const t = Date.parse(value.trim());
    return Number.isNaN(t) ? 0 : t;
  }
  return 0;
}

export function getVietnamDateKey(ms = Date.now()): string {
  const vn = new Date(ms + VN_OFFSET_MS);
  const yy = vn.getUTCFullYear();
  const mm = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const parts = String(dateKey || '').split('-');
  if (parts.length !== 3) return dateKey;
  const y = Number(parts[0]);
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return dateKey;
  }
  const dt = new Date(Date.UTC(y, m, d) + deltaDays * DAY_MS);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function resolveHeroDisplayName(heroId: string): string {
  const clean = heroId.replace(/^hero_/i, '').trim();
  if (!clean) return 'Valkyria';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function normalizeProviderBreakdown(raw: unknown): AnalyticsProviderBreakdown {
  const rec = asRecord(raw);
  return {
    Email: Math.max(0, toSafeInt(rec.Email, 0)),
    Google: Math.max(0, toSafeInt(rec.Google, 0)),
    Guest: Math.max(0, toSafeInt(rec.Guest, 0)),
    Other: Math.max(0, toSafeInt(rec.Other, 0)),
  };
}

function normalizeEconomyFlow(raw: unknown): AnalyticsEconomyFlow {
  const rec = asRecord(raw);
  return {
    GoldEarned: Math.max(0, toSafeInt(rec.GoldEarned, 0)),
    GoldSpent: Math.max(0, toSafeInt(rec.GoldSpent, 0)),
    GemsEarned: Math.max(0, toSafeInt(rec.GemsEarned, 0)),
    GemsSpent: Math.max(0, toSafeInt(rec.GemsSpent, 0)),
    EnergySpent: Math.max(0, toSafeInt(rec.EnergySpent, 0)),
  };
}

function normalizeNumberMap(raw: unknown): Record<string, number> {
  const rec = asRecord(raw);
  const out: Record<string, number> = {};
  for (const [key, val] of Object.entries(rec)) {
    const clean = key.trim();
    if (!clean) continue;
    out[clean] = Math.max(0, toSafeInt(val, 0));
  }
  return out;
}

export function normalizeOverview(raw: unknown): AnalyticsOverview | null {
  const rec = asRecord(raw);
  if (Object.keys(rec).length === 0) return null;

  const newUsers = asRecord(rec.NewUsers);
  const engagement = asRecord(rec.Engagement);
  const playtime = asRecord(rec.Playtime);
  const performance = asRecord(rec.Performance);
  const lifetime = asRecord(rec.Lifetime);
  const ops = asRecord(rec.Operations);
  const providerBreakdown = normalizeProviderBreakdown(rec.ProviderBreakdown);
  const overallAvgFpsRaw = Number(performance.OverallAvgFps);

  const guestLinkedCount = Math.max(
    0,
    toSafeInt(rec.GuestLinkedCount ?? lifetime.GuestLinkedCount, 0),
  );
  const totalPlaytimeSec = Math.max(
    0,
    toSafeInt(playtime.TotalPlaytimeSeconds ?? lifetime.TotalPlaytimeSeconds, 0),
  );
  const totalSessions = Math.max(
    0,
    toSafeInt(playtime.TotalSessions ?? lifetime.TotalSessions, 0),
  );
  const trackedUsersCount = Math.max(
    0,
    toSafeInt(playtime.TrackedUsersCount, 0),
  );
  const todayPlaytimeSec = Math.max(
    0,
    toSafeInt(playtime.TodayPlaytimeSeconds, 0),
  );
  const dau = Math.max(0, toSafeInt(engagement.DAU, 0));

  return {
    TotalUsers: Math.max(0, toSafeInt(rec.TotalUsers, 0)),
    ProviderBreakdown: providerBreakdown,
    PlatformBreakdown: normalizePlatformCounts(rec.PlatformBreakdown, false),
    PlatformPlaytimeHours: normalizePlatformCounts(
      rec.PlatformPlaytimeHours,
      true,
    ),
    GuestLinkedCount: guestLinkedCount,
    GuestConversionRate: toSafeFloat(rec.GuestConversionRate, 0),
    RoleBreakdown: normalizeNumberMap(rec.RoleBreakdown),
    ActiveCount: Math.max(0, toSafeInt(rec.ActiveCount, 0)),
    BannedCount: Math.max(0, toSafeInt(rec.BannedCount, 0)),
    BanRate: toSafeFloat(rec.BanRate, 0),
    NewUsers: {
      Today: Math.max(0, toSafeInt(newUsers.Today, 0)),
      Last7d: Math.max(0, toSafeInt(newUsers.Last7d, 0)),
      Last30d: Math.max(0, toSafeInt(newUsers.Last30d, 0)),
    },
    Engagement: {
      DAU: dau,
      WAU: Math.max(0, toSafeInt(engagement.WAU, 0)),
      MAU: Math.max(0, toSafeInt(engagement.MAU, 0)),
      StickinessDauMau: toSafeFloat(engagement.StickinessDauMau, 0),
      StickinessDauWau: toSafeFloat(engagement.StickinessDauWau, 0),
    },
    Playtime: {
      TotalPlaytimeSeconds: totalPlaytimeSec,
      TotalPlaytimeHours:
        playtime.TotalPlaytimeHours !== undefined
          ? toSafeFloat(playtime.TotalPlaytimeHours, 0)
          : Math.round((totalPlaytimeSec / 3600) * 100) / 100,
      TotalSessions: totalSessions,
      TrackedUsersCount: trackedUsersCount,
      AvgPlaytimeMinutesPerUser:
        playtime.AvgPlaytimeMinutesPerUser !== undefined
          ? Math.round(Number(playtime.AvgPlaytimeMinutesPerUser) * 10) / 10
          : trackedUsersCount > 0
            ? Math.round((totalPlaytimeSec / trackedUsersCount / 60) * 10) / 10
            : 0,
      AvgSessionMinutes:
        playtime.AvgSessionMinutes !== undefined
          ? Math.round(Number(playtime.AvgSessionMinutes) * 10) / 10
          : totalSessions > 0
            ? Math.round((totalPlaytimeSec / totalSessions / 60) * 10) / 10
            : 0,
      TodayPlaytimeSeconds: todayPlaytimeSec,
      TodayPlaytimeMinutes:
        playtime.TodayPlaytimeMinutes !== undefined
          ? Math.round(Number(playtime.TodayPlaytimeMinutes) * 10) / 10
          : Math.round((todayPlaytimeSec / 60) * 10) / 10,
      TodaySessions: Math.max(0, toSafeInt(playtime.TodaySessions, 0)),
      TodayAvgPlaytimeMinutesPerDau:
        playtime.TodayAvgPlaytimeMinutesPerDau !== undefined
          ? Math.round(Number(playtime.TodayAvgPlaytimeMinutesPerDau) * 10) /
            10
          : dau > 0
            ? Math.round((todayPlaytimeSec / dau / 60) * 10) / 10
            : 0,
    },
    Performance: {
      OverallAvgFps:
        Number.isFinite(overallAvgFpsRaw) && overallAvgFpsRaw > 0
          ? Math.round(overallAvgFpsRaw * 10) / 10
          : 0,
      FpsTrackedUsersCount: Math.max(
        0,
        toSafeInt(performance.FpsTrackedUsersCount, 0),
      ),
      ByPlatform: normalizePlatformPerformanceMap(performance.ByPlatform),
    },
    Lifetime: {
      TotalLogins: Math.max(0, toSafeInt(lifetime.TotalLogins, 0)),
      TotalPlaytimeSeconds: totalPlaytimeSec,
      TotalSessions: totalSessions,
      GuestLinkedCount: guestLinkedCount,
      TotalBattleStarts: Math.max(0, toSafeInt(lifetime.TotalBattleStarts, 0)),
      TotalBattleWins: Math.max(0, toSafeInt(lifetime.TotalBattleWins, 0)),
      TotalArenaMatches: Math.max(0, toSafeInt(lifetime.TotalArenaMatches, 0)),
      TotalGachaRolls: Math.max(0, toSafeInt(lifetime.TotalGachaRolls, 0)),
      TotalShopPurchases: Math.max(0, toSafeInt(lifetime.TotalShopPurchases, 0)),
      TotalGiftcodeRedemptions: Math.max(
        0,
        toSafeInt(lifetime.TotalGiftcodeRedemptions, 0),
      ),
      TotalMailClaims: Math.max(0, toSafeInt(lifetime.TotalMailClaims, 0)),
      GoldEarned: Math.max(0, toSafeInt(lifetime.GoldEarned, 0)),
      GoldSpent: Math.max(0, toSafeInt(lifetime.GoldSpent, 0)),
      GemsEarned: Math.max(0, toSafeInt(lifetime.GemsEarned, 0)),
      GemsSpent: Math.max(0, toSafeInt(lifetime.GemsSpent, 0)),
      EnergySpent: Math.max(0, toSafeInt(lifetime.EnergySpent, 0)),
    },
    Operations: {
      TotalTickets: Math.max(0, toSafeInt(ops.TotalTickets, 0)),
      OpenTickets: Math.max(0, toSafeInt(ops.OpenTickets, 0)),
      ActiveGiftcodes: Math.max(0, toSafeInt(ops.ActiveGiftcodes, 0)),
      TotalGiftcodeRedemptions: Math.max(
        0,
        toSafeInt(ops.TotalGiftcodeRedemptions, 0),
      ),
      ServerCount: Math.max(0, toSafeInt(ops.ServerCount, 0)),
    },
    LastRebuildAt: asString(rec.LastRebuildAt),
    UpdatedAt: asString(rec.UpdatedAt),
  };
}

export function normalizeDailyPoint(
  dateKey: string,
  raw: unknown,
): AnalyticsDailyPoint {
  const rec = asRecord(raw);
  const byServerRaw = asRecord(rec.ByServer);
  const byServer: Record<string, AnalyticsDailyServerBreakdown> = {};

  for (const [sId, sVal] of Object.entries(byServerRaw)) {
    const sRec = asRecord(sVal);
    byServer[sId] = {
      ActiveUsersCount: Math.max(0, toSafeInt(sRec.ActiveUsersCount, 0)),
      Events: Math.max(0, toSafeInt(sRec.Events, 0)),
      PlaytimeSeconds: Math.max(0, toSafeInt(sRec.PlaytimeSeconds, 0)),
      Sessions: Math.max(0, toSafeInt(sRec.Sessions, 0)),
      BattleWins: Math.max(0, toSafeInt(sRec.BattleWins, 0)),
      GachaRolls: Math.max(0, toSafeInt(sRec.GachaRolls, 0)),
      ArenaMatches: Math.max(0, toSafeInt(sRec.ArenaMatches, 0)),
      ShopPurchases: Math.max(0, toSafeInt(sRec.ShopPurchases, 0)),
    };
  }

  const dau = Math.max(0, toSafeInt(rec.ActiveUsersCount, 0));
  const pSec = Math.max(0, toSafeInt(rec.TotalPlaytimeSeconds, 0));
  const pSess = Math.max(0, toSafeInt(rec.TotalSessions, 0));
  const dFpsSum = Number(rec.FpsWeightedSum) || 0;
  const dFpsWeight = Number(rec.FpsWeightSeconds) || 0;
  const rawPlatFps = asRecord(rec.PlatformFps);
  const platformAvgFps: AnalyticsPlatformCounts = {
    pc: 0,
    web: 0,
    android: 0,
    ios: 0,
    other: 0,
  };
  for (const pk of PLATFORM_KEYS) {
    const pf = asRecord(rawPlatFps[pk]);
    const pfSum = Number(pf.WeightedSum) || 0;
    const pfWeight = Number(pf.WeightSeconds) || 0;
    platformAvgFps[pk] =
      pfWeight > 0 ? Math.round((pfSum / pfWeight) * 10) / 10 : 0;
  }

  return {
    Date: asString(rec.Date, dateKey) || dateKey,
    ActiveUsersCount: dau,
    LoginCount: Math.max(0, toSafeInt(rec.LoginCount, 0)),
    NewUsersCount: Math.max(0, toSafeInt(rec.NewUsersCount, 0)),
    GuestLinkedCount: Math.max(0, toSafeInt(rec.GuestLinkedCount, 0)),
    TotalEvents: Math.max(0, toSafeInt(rec.TotalEvents, 0)),
    TotalPlaytimeSeconds: pSec,
    TotalPlaytimeMinutes: Math.round((pSec / 60) * 10) / 10,
    TotalSessions: pSess,
    AvgPlaytimeMinutesPerUser:
      dau > 0 ? Math.round((pSec / dau / 60) * 10) / 10 : 0,
    AvgSessionMinutes:
      pSess > 0 ? Math.round((pSec / pSess / 60) * 10) / 10 : 0,
    AvgFps: dFpsWeight > 0 ? Math.round((dFpsSum / dFpsWeight) * 10) / 10 : 0,
    PlatformPlaytimeSeconds: normalizePlatformCounts(
      rec.PlatformPlaytimeSeconds,
      false,
    ),
    PlatformAvgFps: platformAvgFps,
    BattleStarts: Math.max(0, toSafeInt(rec.BattleStarts, 0)),
    BattleWins: Math.max(0, toSafeInt(rec.BattleWins, 0)),
    ChapterChestClaims: Math.max(0, toSafeInt(rec.ChapterChestClaims, 0)),
    ArenaMatches: Math.max(0, toSafeInt(rec.ArenaMatches, 0)),
    ArenaWins: Math.max(0, toSafeInt(rec.ArenaWins, 0)),
    GachaRolls: Math.max(0, toSafeInt(rec.GachaRolls, 0)),
    GachaTenPulls: Math.max(0, toSafeInt(rec.GachaTenPulls, 0)),
    HeroUpgrades: Math.max(0, toSafeInt(rec.HeroUpgrades, 0)),
    EquipEnhances: Math.max(0, toSafeInt(rec.EquipEnhances, 0)),
    ShopPurchases: Math.max(0, toSafeInt(rec.ShopPurchases, 0)),
    GiftcodeRedemptions: Math.max(0, toSafeInt(rec.GiftcodeRedemptions, 0)),
    MailClaims: Math.max(0, toSafeInt(rec.MailClaims, 0)),
    Economy: normalizeEconomyFlow(rec.Economy),
    ByServer: byServer,
  };
}

export function filterDailySeriesByServer(
  series: AnalyticsDailyPoint[],
  serverId: string,
): AnalyticsDailyPoint[] {
  const cleanId = serverId.trim();
  if (!cleanId) return series;
  return series.map((point) => {
    const srv = point.ByServer[cleanId];
    const dau = srv ? srv.ActiveUsersCount : 0;
    const pSec = srv ? srv.PlaytimeSeconds : 0;
    const pSess = srv ? srv.Sessions : 0;
    return {
      ...point,
      ActiveUsersCount: dau,
      TotalEvents: srv ? srv.Events : 0,
      TotalPlaytimeSeconds: pSec,
      TotalPlaytimeMinutes: Math.round((pSec / 60) * 10) / 10,
      TotalSessions: pSess,
      AvgPlaytimeMinutesPerUser:
        dau > 0 ? Math.round((pSec / dau / 60) * 10) / 10 : 0,
      AvgSessionMinutes:
        pSess > 0 ? Math.round((pSec / pSess / 60) * 10) / 10 : 0,
      BattleWins: srv ? srv.BattleWins : 0,
      GachaRolls: srv ? srv.GachaRolls : 0,
      ArenaMatches: srv ? srv.ArenaMatches : 0,
      ShopPurchases: srv ? srv.ShopPurchases : 0,
    };
  });
}

export function buildHeroMetricList(
  countMap: Record<string, number>,
  totalPlayers: number,
  heroCatalog: Map<string, HeroCatalogEntry>,
): AnalyticsHeroMetricItem[] {
  return Object.entries(countMap)
    .map(([heroId, count]) => {
      const normalizedKey = heroId.trim().toLowerCase();
      const stripped = normalizedKey.replace(/^hero_/, '');
      const catalogHit =
        heroCatalog.get(normalizedKey) ||
        heroCatalog.get(stripped) ||
        heroCatalog.get(`hero_${stripped}`);
      return {
        heroId,
        heroName: catalogHit?.name || resolveHeroDisplayName(heroId),
        heroImage: catalogHit?.image || '',
        count,
        ratePct: toPercent(count, totalPlayers),
      };
    })
    .sort((a, b) => b.count - a.count || a.heroName.localeCompare(b.heroName));
}

export function normalizeServerSummary(
  serverId: string,
  raw: unknown,
  serverName: string,
  heroCatalog: Map<string, HeroCatalogEntry>,
): AnalyticsServerSummary {
  const rec = asRecord(raw);
  const playersCount = Math.max(0, toSafeInt(rec.PlayersCount, 0));
  const rawLevelDist = asRecord(rec.LevelDistribution);
  const levelDist: Record<AnalyticsLevelBucketKey, number> = {
    '1-5': 0,
    '6-10': 0,
    '11-20': 0,
    '21-30': 0,
    '31-50': 0,
    '51+': 0,
  };
  for (const key of LEVEL_BUCKET_KEYS) {
    levelDist[key] = Math.max(0, toSafeInt(rawLevelDist[key], 0));
  }

  const rawEquipRarity = asRecord(rec.EquipmentRarityDist);
  const equipRarityDist: Record<string, number> = {
    '0': Math.max(0, toSafeInt(rawEquipRarity['0'], 0)),
    '1': Math.max(0, toSafeInt(rawEquipRarity['1'], 0)),
    '2': Math.max(0, toSafeInt(rawEquipRarity['2'], 0)),
    '3': Math.max(0, toSafeInt(rawEquipRarity['3'], 0)),
    '4': Math.max(0, toSafeInt(rawEquipRarity['4'], 0)),
  };

  const heroOwnership = normalizeNumberMap(rec.HeroOwnership);
  const heroFormationPickRate = normalizeNumberMap(rec.HeroFormationPickRate);
  const econ = asRecord(rec.EconomyHoldings);
  const totalPlaytimeSec = Math.max(0, toSafeInt(rec.TotalPlaytimeSeconds, 0));
  const totalSessions = Math.max(0, toSafeInt(rec.TotalSessions, 0));
  const trackedPlayers = Math.max(0, toSafeInt(rec.PlaytimeTrackedPlayers, 0));

  return {
    ServerId: asString(rec.ServerId, serverId) || serverId,
    ServerName: serverName || serverId,
    PlayersCount: playersCount,
    Active24h: Math.max(0, toSafeInt(rec.Active24h, 0)),
    Active7d: Math.max(0, toSafeInt(rec.Active7d, 0)),
    Active30d: Math.max(0, toSafeInt(rec.Active30d, 0)),
    AvgLevel: toSafeFloat(rec.AvgLevel, 0),
    MaxLevel: Math.max(0, toSafeInt(rec.MaxLevel, 0)),
    AvgCombatPower: Math.max(0, toSafeInt(rec.AvgCombatPower, 0)),
    MaxCombatPower: Math.max(0, toSafeInt(rec.MaxCombatPower, 0)),
    AvgHeroesPerPlayer: toSafeFloat(rec.AvgHeroesPerPlayer, 0),
    AvgEquipsPerPlayer: toSafeFloat(rec.AvgEquipsPerPlayer, 0),
    LevelDistribution: levelDist,
    StageMaxDistribution: normalizeNumberMap(rec.StageMaxDistribution),
    StageClearCounts: normalizeNumberMap(rec.StageClearCounts),
    TutorialCompletionCounts: normalizeNumberMap(rec.TutorialCompletionCounts),
    HeroOwnership: heroOwnership,
    HeroFormationPickRate: heroFormationPickRate,
    HeroOwnershipList: buildHeroMetricList(heroOwnership, playersCount, heroCatalog),
    HeroPickRateList: buildHeroMetricList(
      heroFormationPickRate,
      playersCount,
      heroCatalog,
    ),
    EquipmentRarityDist: equipRarityDist,
    TotalPlaytimeSeconds: totalPlaytimeSec,
    TotalPlaytimeHours:
      rec.TotalPlaytimeHours !== undefined
        ? toSafeFloat(rec.TotalPlaytimeHours, 0)
        : Math.round((totalPlaytimeSec / 3600) * 100) / 100,
    TotalSessions: totalSessions,
    PlaytimeTrackedPlayers: trackedPlayers,
    AvgPlaytimeMinutesPerPlayer:
      rec.AvgPlaytimeMinutesPerPlayer !== undefined
        ? Math.round(Number(rec.AvgPlaytimeMinutesPerPlayer) * 10) / 10
        : trackedPlayers > 0
          ? Math.round((totalPlaytimeSec / trackedPlayers / 60) * 10) / 10
          : 0,
    AvgSessionMinutes:
      rec.AvgSessionMinutes !== undefined
        ? Math.round(Number(rec.AvgSessionMinutes) * 10) / 10
        : totalSessions > 0
          ? Math.round((totalPlaytimeSec / totalSessions / 60) * 10) / 10
          : 0,
    PlaytimeDistribution: normalizePlaytimeDistribution(
      rec.PlaytimeDistribution,
    ),
    PlatformBreakdown: normalizePlatformCounts(rec.PlatformBreakdown, false),
    AvgFps:
      Number.isFinite(Number(rec.AvgFps)) && Number(rec.AvgFps) > 0
        ? Math.round(Number(rec.AvgFps) * 10) / 10
        : 0,
    FpsTrackedPlayers: Math.max(0, toSafeInt(rec.FpsTrackedPlayers, 0)),
    FpsByPlatform: normalizePlatformPerformanceMap(rec.FpsByPlatform),
    EconomyHoldings: {
      TotalGold: Math.max(0, toSafeInt(econ.TotalGold, 0)),
      AvgGold: Math.max(0, toSafeInt(econ.AvgGold, 0)),
      TotalGems: Math.max(0, toSafeInt(econ.TotalGems, 0)),
      AvgGems: Math.max(0, toSafeInt(econ.AvgGems, 0)),
      TotalEnergy: Math.max(0, toSafeInt(econ.TotalEnergy, 0)),
    },
    ArenaParticipants: Math.max(0, toSafeInt(rec.ArenaParticipants, 0)),
    UpdatedAt: asString(rec.UpdatedAt),
  };
}

function normalizeTopPlayerRows(
  rawList: unknown,
  serverNameMap: Map<string, string>,
): AnalyticsTopPlayerRow[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((item) => {
      const rec = asRecord(item);
      const serverId = asString(rec.ServerId, 'server-1') || 'server-1';
      const avgFpsRaw = Number(rec.AvgFps);
      const lastFpsRaw = Number(rec.LastFps);
      const rawFpsByPlat = asRecord(rec.AvgFpsByPlatform);
      const avgFpsByPlatform: Record<string, number> = {};
      for (const [k, v] of Object.entries(rawFpsByPlat)) {
        const pk = normalizePlatformKey(k);
        const fv = Number(v);
        if (pk && Number.isFinite(fv) && fv > 0) {
          avgFpsByPlatform[pk] = Math.round(fv * 10) / 10;
        }
      }
      const platformsUsed = Array.isArray(rec.PlatformsUsed)
        ? rec.PlatformsUsed.map((p) => normalizePlatformKey(p)).filter(
            (p): p is AnalyticsPlatformKey => Boolean(p),
          )
        : [];

      return {
        Uid: asString(rec.Uid),
        Username: asString(rec.Username),
        InGameName: asString(rec.InGameName, 'Valkyria') || 'Valkyria',
        ServerId: serverId,
        ServerName: serverNameMap.get(serverId) || serverId,
        Provider: asString(rec.Provider, 'Email') || 'Email',
        Platform: normalizePlatformKey(rec.Platform) || '',
        PlatformsUsed: Array.from(new Set(platformsUsed)),
        Level: Math.max(1, toSafeInt(rec.Level, 1)),
        TotalCombatPower: Math.max(0, toSafeInt(rec.TotalCombatPower, 0)),
        MaxStage: asString(rec.MaxStage, '1-1') || '1-1',
        TotalGachaRolls: Math.max(0, toSafeInt(rec.TotalGachaRolls, 0)),
        TotalActions: Math.max(0, toSafeInt(rec.TotalActions, 0)),
        TotalPlaytimeSeconds: Math.max(
          0,
          toSafeInt(rec.TotalPlaytimeSeconds, 0),
        ),
        TotalPlaytimeMinutes:
          rec.TotalPlaytimeMinutes !== undefined
            ? Math.round(Number(rec.TotalPlaytimeMinutes) * 10) / 10
            : Math.round(
                (Math.max(0, toSafeInt(rec.TotalPlaytimeSeconds, 0)) / 60) * 10,
              ) / 10,
        TotalSessions: Math.max(0, toSafeInt(rec.TotalSessions, 0)),
        AvgSessionMinutes:
          rec.AvgSessionMinutes !== undefined
            ? Math.round(Number(rec.AvgSessionMinutes) * 10) / 10
            : 0,
        LongestSessionMinutes:
          rec.LongestSessionMinutes !== undefined
            ? Math.round(Number(rec.LongestSessionMinutes) * 10) / 10
            : 0,
        AvgFps:
          Number.isFinite(avgFpsRaw) && avgFpsRaw > 0
            ? Math.round(avgFpsRaw * 10) / 10
            : 0,
        LastFps:
          Number.isFinite(lastFpsRaw) && lastFpsRaw > 0
            ? Math.round(lastFpsRaw * 10) / 10
            : 0,
        AvgFpsByPlatform: avgFpsByPlatform,
        LastActiveAt: asString(rec.LastActiveAt),
      };
    })
    .filter((row) => row.Uid.length > 0);
}

export function normalizeUserSegments(
  raw: unknown,
  serverNameMap: Map<string, string>,
): AnalyticsUserSegments | null {
  const rec = asRecord(raw);
  if (Object.keys(rec).length === 0) return null;

  const lifecycle = asRecord(rec.Lifecycle);
  const retention = asRecord(rec.RetentionSummary);

  return {
    Lifecycle: {
      New7d: Math.max(0, toSafeInt(lifecycle.New7d, 0)),
      ActiveCore: Math.max(0, toSafeInt(lifecycle.ActiveCore, 0)),
      Casual: Math.max(0, toSafeInt(lifecycle.Casual, 0)),
      AtRisk7to14d: Math.max(0, toSafeInt(lifecycle.AtRisk7to14d, 0)),
      Churned14dPlus: Math.max(0, toSafeInt(lifecycle.Churned14dPlus, 0)),
      Banned: Math.max(0, toSafeInt(lifecycle.Banned, 0)),
    },
    ProviderCounts: normalizeProviderBreakdown(rec.ProviderCounts),
    PlatformCounts: normalizePlatformCounts(rec.PlatformCounts, false),
    PlatformFpsSummary: normalizePlatformPerformanceMap(rec.PlatformFpsSummary),
    FpsDistribution: normalizeFpsDistribution(rec.FpsDistribution),
    RetentionSummary: {
      AvgD1: toSafeFloat(retention.AvgD1, 0),
      AvgD3: toSafeFloat(retention.AvgD3, 0),
      AvgD7: toSafeFloat(retention.AvgD7, 0),
      AvgD14: toSafeFloat(retention.AvgD14, 0),
      AvgD30: toSafeFloat(retention.AvgD30, 0),
    },
    PlaytimeDistribution: normalizePlaytimeDistribution(
      rec.PlaytimeDistribution,
    ),
    TopCombatPower: normalizeTopPlayerRows(rec.TopCombatPower, serverNameMap),
    TopLevel: normalizeTopPlayerRows(rec.TopLevel, serverNameMap),
    TopGachaRollers: normalizeTopPlayerRows(rec.TopGachaRollers, serverNameMap),
    TopActivePlayers: normalizeTopPlayerRows(
      rec.TopActivePlayers,
      serverNameMap,
    ),
    TopPlaytimePlayers: normalizeTopPlayerRows(
      rec.TopPlaytimePlayers,
      serverNameMap,
    ),
    UpdatedAt: asString(rec.UpdatedAt),
  };
}

export function normalizeFunnel(raw: unknown): AnalyticsFunnel | null {
  const rec = asRecord(raw);
  if (Object.keys(rec).length === 0) return null;

  const rawSteps = Array.isArray(rec.Steps) ? rec.Steps : [];
  const steps: AnalyticsFunnelStep[] = rawSteps.map((st) => {
    const sRec = asRecord(st);
    return {
      Key: asString(sRec.Key),
      Label: asString(sRec.Label),
      Count: Math.max(0, toSafeInt(sRec.Count, 0)),
      ConversionFromStart: toSafeFloat(sRec.ConversionFromStart, 0),
      ConversionFromPrev: toSafeFloat(sRec.ConversionFromPrev, 0),
    };
  });

  return {
    TotalAccounts: Math.max(0, toSafeInt(rec.TotalAccounts, 0)),
    Steps: steps,
    UpdatedAt: asString(rec.UpdatedAt),
  };
}

export function normalizeRetentionCohort(
  raw: unknown,
): AnalyticsRetentionCohort | null {
  const rec = asRecord(raw);
  const signupDate = asString(rec.SignupDate).trim();
  if (!signupDate) return null;

  return {
    SignupDate: signupDate,
    CohortSize: Math.max(0, toSafeInt(rec.CohortSize, 0)),
    EligibleDaysAge: Math.max(0, toSafeInt(rec.EligibleDaysAge, 0)),
    D1Count: toNullableInt(rec.D1Count),
    D1Rate: toNullableFloat(rec.D1Rate),
    D3Count: toNullableInt(rec.D3Count),
    D3Rate: toNullableFloat(rec.D3Rate),
    D7Count: toNullableInt(rec.D7Count),
    D7Rate: toNullableFloat(rec.D7Rate),
    D14Count: toNullableInt(rec.D14Count),
    D14Rate: toNullableFloat(rec.D14Rate),
    D30Count: toNullableInt(rec.D30Count),
    D30Rate: toNullableFloat(rec.D30Rate),
    UpdatedAt: asString(rec.UpdatedAt),
  };
}

export function normalizePlayerStats(raw: unknown): PlayerUserStats {
  const rec = asRecord(raw);
  const rawPlayByPlat = asRecord(rec.PlaytimeByPlatform);
  const playtimeByPlatform: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawPlayByPlat)) {
    const pk = normalizePlatformKey(k);
    const sec = Math.max(0, toSafeInt(v, 0));
    if (pk && sec > 0) {
      playtimeByPlatform[pk] = (playtimeByPlatform[pk] || 0) + sec;
    }
  }

  const rawFpsByPlat = asRecord(rec.FpsByPlatform);
  const fpsByPlatform: PlayerUserStats['FpsByPlatform'] = {};
  for (const [k, v] of Object.entries(rawFpsByPlat)) {
    const pk = normalizePlatformKey(k);
    if (!pk) continue;
    const obj = asRecord(v);
    const wSum = Number(obj.WeightedSum) || 0;
    const wSec = Number(obj.WeightSeconds) || 0;
    const avgRaw = Number(obj.AvgFps) || 0;
    const lastRaw = Number(obj.LastFps) || 0;
    fpsByPlatform[pk] = {
      WeightedSum: Math.max(0, Math.round(wSum * 10) / 10),
      WeightSeconds: Math.max(0, Math.trunc(wSec)),
      AvgFps:
        wSec > 0 && wSum > 0
          ? Math.round((wSum / wSec) * 10) / 10
          : Math.round(avgRaw * 10) / 10,
      LastFps: lastRaw > 0 ? Math.round(lastRaw * 10) / 10 : 0,
    };
  }

  const platformsUsed = Array.isArray(rec.PlatformsUsed)
    ? rec.PlatformsUsed.map((p) => normalizePlatformKey(p)).filter(
        (p): p is AnalyticsPlatformKey => Boolean(p),
      )
    : [];

  const fpsSum = Number(rec.FpsWeightedSum) || 0;
  const fpsWeight = Number(rec.FpsWeightSeconds) || 0;
  const avgFpsVal =
    fpsWeight > 0 && fpsSum > 0
      ? Math.round((fpsSum / fpsWeight) * 10) / 10
      : Math.max(0, Math.round((Number(rec.AvgFps) || 0) * 10) / 10);
  const lastFpsVal = Math.max(
    0,
    Math.round((Number(rec.LastFps) || 0) * 10) / 10,
  );

  return {
    TotalActions: Math.max(0, toSafeInt(rec.TotalActions, 0)),
    LastActiveAt: asString(rec.LastActiveAt),
    LastActiveDate: asString(rec.LastActiveDate),
    LastAction: asString(rec.LastAction),
    BattleStarts: Math.max(0, toSafeInt(rec.BattleStarts, 0)),
    BattleWins: Math.max(0, toSafeInt(rec.BattleWins, 0)),
    ChapterChestClaims: Math.max(0, toSafeInt(rec.ChapterChestClaims, 0)),
    ArenaJoins: Math.max(0, toSafeInt(rec.ArenaJoins, 0)),
    ArenaMatches: Math.max(0, toSafeInt(rec.ArenaMatches, 0)),
    ArenaWins: Math.max(0, toSafeInt(rec.ArenaWins, 0)),
    ArenaLosses: Math.max(0, toSafeInt(rec.ArenaLosses, 0)),
    GachaSessions: Math.max(0, toSafeInt(rec.GachaSessions, 0)),
    TotalGachaRolls: Math.max(0, toSafeInt(rec.TotalGachaRolls, 0)),
    GachaTenPulls: Math.max(0, toSafeInt(rec.GachaTenPulls, 0)),
    GachaTicketsSpent: Math.max(0, toSafeInt(rec.GachaTicketsSpent, 0)),
    GachaGemsSpent: Math.max(0, toSafeInt(rec.GachaGemsSpent, 0)),
    GachaNewHeroesCount: Math.max(0, toSafeInt(rec.GachaNewHeroesCount, 0)),
    HeroLevelUps: Math.max(0, toSafeInt(rec.HeroLevelUps, 0)),
    HeroQualityPromotes: Math.max(0, toSafeInt(rec.HeroQualityPromotes, 0)),
    HeroStarPromotes: Math.max(0, toSafeInt(rec.HeroStarPromotes, 0)),
    HeroSummonsFromShard: Math.max(0, toSafeInt(rec.HeroSummonsFromShard, 0)),
    EquipChanges: Math.max(0, toSafeInt(rec.EquipChanges, 0)),
    EquipEnhances: Math.max(0, toSafeInt(rec.EquipEnhances, 0)),
    EquipSalvages: Math.max(0, toSafeInt(rec.EquipSalvages, 0)),
    ShopPurchases: Math.max(0, toSafeInt(rec.ShopPurchases, 0)),
    ShopGoldSpent: Math.max(0, toSafeInt(rec.ShopGoldSpent, 0)),
    ShopGemsSpent: Math.max(0, toSafeInt(rec.ShopGemsSpent, 0)),
    GiftcodesRedeemed: Math.max(0, toSafeInt(rec.GiftcodesRedeemed, 0)),
    MailClaims: Math.max(0, toSafeInt(rec.MailClaims, 0)),
    ItemsUsed: Math.max(0, toSafeInt(rec.ItemsUsed, 0)),
    TotalGoldEarned: Math.max(0, toSafeInt(rec.TotalGoldEarned, 0)),
    TotalGoldSpent: Math.max(0, toSafeInt(rec.TotalGoldSpent, 0)),
    TotalGemsEarned: Math.max(0, toSafeInt(rec.TotalGemsEarned, 0)),
    TotalGemsSpent: Math.max(0, toSafeInt(rec.TotalGemsSpent, 0)),
    TotalEnergySpent: Math.max(0, toSafeInt(rec.TotalEnergySpent, 0)),
    TotalPlaytimeSeconds: Math.max(0, toSafeInt(rec.TotalPlaytimeSeconds, 0)),
    TotalSessions: Math.max(0, toSafeInt(rec.TotalSessions, 0)),
    CurrentSessionSeconds: Math.max(0, toSafeInt(rec.CurrentSessionSeconds, 0)),
    LongestSessionSeconds: Math.max(0, toSafeInt(rec.LongestSessionSeconds, 0)),
    AvgSessionSeconds: Math.max(0, toSafeInt(rec.AvgSessionSeconds, 0)),
    TodayPlaytimeSeconds: Math.max(0, toSafeInt(rec.TodayPlaytimeSeconds, 0)),
    TodayPlaytimeDate: asString(rec.TodayPlaytimeDate),
    LastPlaytimeSessionId: asString(rec.LastPlaytimeSessionId),
    LastPlaytimeHeartbeatAt: asString(rec.LastPlaytimeHeartbeatAt),
    LastPlatform: normalizePlatformKey(rec.LastPlatform) || '',
    PlatformsUsed: Array.from(new Set(platformsUsed)),
    PlaytimeByPlatform: playtimeByPlatform,
    AvgFps: avgFpsVal,
    LastFps: lastFpsVal,
    FpsWeightedSum: Math.max(0, Math.round(fpsSum * 10) / 10),
    FpsWeightSeconds: Math.max(0, Math.trunc(fpsWeight)),
    FpsByPlatform: fpsByPlatform,
  };
}

export function classifyLifecycleSegment(params: {
  isBanned: boolean;
  createdMs: number;
  lastActiveMs: number;
  totalActions: number;
  clearedStage13: boolean;
  nowMs: number;
}): string {
  const { isBanned, createdMs, lastActiveMs, totalActions, clearedStage13, nowMs } =
    params;
  if (isBanned) return 'Banned';
  if (createdMs > 0 && nowMs - createdMs <= 7 * DAY_MS) return 'New7d';
  if (lastActiveMs > 0 && nowMs - lastActiveMs <= 7 * DAY_MS) {
    return totalActions >= 10 || clearedStage13 ? 'ActiveCore' : 'Casual';
  }
  if (lastActiveMs > 0 && nowMs - lastActiveMs <= 14 * DAY_MS) {
    return 'AtRisk7to14d';
  }
  return 'Churned14dPlus';
}

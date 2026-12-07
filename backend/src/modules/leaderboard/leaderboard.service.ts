import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { GachaFirebaseService } from '../gacha/gacha-firebase.service.js';
import { PlayerDataService } from '../player-data/player-data.service.js';
import {
  LeaderboardCategory,
  LeaderboardServerOption,
  PublicLeaderboardEntry,
  PublicLeaderboardResponse,
} from './leaderboard.types.js';

export const VALID_LEADERBOARD_CATEGORIES: readonly LeaderboardCategory[] = [
  'combat_power',
  'level',
  'story',
  'arena',
  'strongest_valkyria',
];

export const SORT_FIELD_BY_CATEGORY: Record<
  Exclude<LeaderboardCategory, 'arena'>,
  string
> = {
  level: 'LevelSortKey',
  combat_power: 'CombatPowerSortKey',
  story: 'StorySortKey',
  strongest_valkyria: 'BestHeroSortKey',
};

export const DEFAULT_HERO_ID = 'hero_hitomi';
const HERO_CONFIGS_COLLECTION = 'HeroConfigs';
const CHARACTERS_COLLECTION = 'Characters';
const VALID_SERVER_ID_REGEX = /^[a-z0-9-]+$/;

const SUMMARY_RAM_TTL_MS = 30_000;
const SNAPSHOT_TTL_MS = 120_000;
const ARENA_RAM_TTL_MS = 15_000;
const HERO_CATALOG_TTL_MS = 5 * 60_000;
const SERVERS_CACHE_TTL_MS = 30_000;
const TOP_CACHE_LIMIT = 50;

export interface HeroVisualInfo {
  name: string;
  image: string;
}

export interface InternalLeaderboardEntry extends PublicLeaderboardEntry {
  _uid: string;
}

interface CachedLeaderboardBucket {
  updatedAtMs: number;
  updatedAtUtc: string;
  totalPlayers: number;
  entries: InternalLeaderboardEntry[];
}

function asStr(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return fallback;
}

function asInt(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function asRound(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

export function normalizeLeaderboardCategory(raw?: string): LeaderboardCategory {
  const cleaned = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (
    VALID_LEADERBOARD_CATEGORIES.includes(cleaned as LeaderboardCategory)
  ) {
    return cleaned as LeaderboardCategory;
  }
  return 'combat_power';
}

export function formatLeaderboardNumber(val: unknown): string {
  const n = Math.max(0, asRound(val, 0));
  return n.toLocaleString('en-US');
}

export function resolveHeroDisplayName(heroId: string): string {
  const clean = (heroId || 'Hitomi').replace(/^hero_/i, '').trim();
  if (!clean) return 'Valkyrie';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function isPermissionDeniedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : asStr(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes('(403)') ||
    lower.includes('permission_denied') ||
    lower.includes('permission denied') ||
    lower.includes('missing or insufficient permissions')
  );
}

export function formatSummaryDoc(
  docData: Record<string, unknown> | null | undefined,
  rank: number,
  category: Exclude<LeaderboardCategory, 'arena'>,
): InternalLeaderboardEntry {
  const p = docData || {};
  const userId = asStr(p.UserId);
  const playerName = asStr(p.PlayerName).trim() || 'Valkyrie';
  const level = Math.max(1, asInt(p.Level, 1));
  const exp = Math.max(0, asInt(p.Exp, 0));
  const avatarHeroId = asStr(p.AvatarHeroId).trim() || DEFAULT_HERO_ID;
  const combatPower = Math.max(0, asRound(p.CombatPower, 0));
  const stageLabel = asStr(p.StageLabel).trim() || '1-1';
  const stageOrder = Math.max(1001, asInt(p.StageOrder, 1001));
  const totalStars = Math.max(0, asInt(p.TotalStars, 0));
  const clearedCount = Math.max(0, asInt(p.ClearedCount, 0));

  if (category === 'level') {
    return {
      _uid: userId,
      rank,
      playerName,
      level,
      avatarHeroId,
      avatarImage: '',
      primaryScore: level,
      secondaryScore: combatPower,
      metricDisplay: `Lv.${level}`,
      subtitleText: `EXP ${formatLeaderboardNumber(exp)} · Lực chiến ${formatLeaderboardNumber(combatPower)}`,
      heroId: '',
      heroName: '',
      heroLevel: 0,
      heroStar: 0,
      heroQuality: 0,
      stageLabel,
      totalStars,
      wins: 0,
      losses: 0,
      isCurrentUser: false,
    };
  }

  if (category === 'story') {
    return {
      _uid: userId,
      rank,
      playerName,
      level,
      avatarHeroId,
      avatarImage: '',
      primaryScore: stageOrder,
      secondaryScore: totalStars,
      metricDisplay: `Ải ${stageLabel}`,
      subtitleText: `Lv.${level} · ★ ${totalStars} Sao · ${clearedCount} ải đã vượt`,
      heroId: '',
      heroName: '',
      heroLevel: 0,
      heroStar: 0,
      heroQuality: 0,
      stageLabel,
      totalStars,
      wins: 0,
      losses: 0,
      isCurrentUser: false,
    };
  }

  if (category === 'strongest_valkyria') {
    const heroId =
      asStr(p.BestHeroId).trim() || avatarHeroId || DEFAULT_HERO_ID;
    const heroName =
      asStr(p.BestHeroName).trim() || resolveHeroDisplayName(heroId);
    const heroCp = Math.max(0, asRound(p.BestHeroCp, 0));
    const heroLevel = Math.max(1, asInt(p.BestHeroLevel, 1));
    const heroStar = Math.max(1, asInt(p.BestHeroStar, 1));
    const heroQuality = Math.max(0, asInt(p.BestHeroQuality, 0));

    return {
      _uid: userId,
      rank,
      playerName,
      level,
      avatarHeroId: heroId,
      avatarImage: '',
      primaryScore: heroCp,
      secondaryScore: heroStar,
      metricDisplay: formatLeaderboardNumber(heroCp),
      subtitleText: `Chủ sở hữu: ${playerName} (Lv.${level}) · ★${heroStar} · Lv.${heroLevel}`,
      heroId,
      heroName,
      heroLevel,
      heroStar,
      heroQuality,
      stageLabel: '',
      totalStars: 0,
      wins: 0,
      losses: 0,
      isCurrentUser: false,
    };
  }

  return {
    _uid: userId,
    rank,
    playerName,
    level,
    avatarHeroId,
    avatarImage: '',
    primaryScore: combatPower,
    secondaryScore: level,
    metricDisplay: formatLeaderboardNumber(combatPower),
    subtitleText: `Cấp ${level} · Ải ${stageLabel} · ★ ${totalStars} Sao`,
    heroId: '',
    heroName: '',
    heroLevel: 0,
    heroStar: 0,
    heroQuality: 0,
    stageLabel,
    totalStars,
    wins: 0,
    losses: 0,
    isCurrentUser: false,
  };
}

export function mapArenaDoc(
  docId: string,
  d: Record<string, unknown> | null | undefined,
): InternalLeaderboardEntry {
  const data = d || {};
  const uid = asStr(data.UserId).trim() || docId;
  const rank = Math.max(1, asInt(data.Rank, 1));
  const cp = Math.max(0, asRound(data.ArenaCombatPower, 0));
  const wins = Math.max(0, asInt(data.Wins, 0));
  const losses = Math.max(0, asInt(data.Losses, 0));
  const level = Math.max(1, asInt(data.Level, 1));
  const team = Array.isArray(data.ArenaTeam) ? data.ArenaTeam : [];
  let avatarHeroId = asStr(data.AvatarHeroId).trim();
  if (!avatarHeroId && team.length > 0 && team[0] && typeof team[0] === 'object') {
    const first = team[0] as Record<string, unknown>;
    avatarHeroId = asStr(first.HeroId).trim() || asStr(first.heroId).trim();
  }
  if (!avatarHeroId) avatarHeroId = DEFAULT_HERO_ID;

  return {
    _uid: uid,
    rank,
    playerName: asStr(data.InGameName).trim() || 'Valkyrie',
    level,
    avatarHeroId,
    avatarImage: '',
    primaryScore: cp,
    secondaryScore: rank,
    metricDisplay: `Hạng #${rank}`,
    subtitleText: `Lv.${level} · LC ${formatLeaderboardNumber(cp)} · Thắng ${wins} / Bại ${losses}`,
    heroId: '',
    heroName: '',
    heroLevel: 0,
    heroStar: 0,
    heroQuality: 0,
    stageLabel: '',
    totalStars: 0,
    wins,
    losses,
    isCurrentUser: false,
  };
}

function normalizeCacheSnapshotEntry(
  raw: unknown,
  fallbackRank: number,
): InternalLeaderboardEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  const uid = asStr(d.userId).trim() || asStr(d.UserId).trim();
  const rank = Math.max(1, asInt(d.rank, fallbackRank));
  return {
    _uid: uid,
    rank,
    playerName: asStr(d.playerName).trim() || 'Valkyrie',
    level: Math.max(1, asInt(d.level, 1)),
    avatarHeroId: asStr(d.avatarHeroId).trim() || DEFAULT_HERO_ID,
    avatarImage: '',
    primaryScore: Math.max(0, asRound(d.primaryScore, 0)),
    secondaryScore: Math.max(0, asRound(d.secondaryScore, 0)),
    metricDisplay: asStr(d.metricDisplay),
    subtitleText: asStr(d.subtitleText),
    heroId: asStr(d.heroId).trim(),
    heroName: asStr(d.heroName).trim(),
    heroLevel: Math.max(0, asInt(d.heroLevel, 0)),
    heroStar: Math.max(0, asInt(d.heroStar, 0)),
    heroQuality: Math.max(0, asInt(d.heroQuality, 0)),
    stageLabel: asStr(d.stageLabel).trim(),
    totalStars: Math.max(0, asInt(d.totalStars, 0)),
    wins: Math.max(0, asInt(d.wins, 0)),
    losses: Math.max(0, asInt(d.losses, 0)),
    isCurrentUser: false,
  };
}

@Injectable()
export class LeaderboardService {
  private readonly logger = new Logger(LeaderboardService.name);

  private cachedServers: {
    expiresAt: number;
    items: LeaderboardServerOption[];
  } | null = null;
  private cachedHeroMap: {
    expiresAt: number;
    map: Map<string, HeroVisualInfo>;
  } | null = null;
  private readonly summaryRamCache = new Map<string, CachedLeaderboardBucket>();
  private readonly arenaRamCache = new Map<string, CachedLeaderboardBucket>();

  constructor(
    private readonly firebase: GachaFirebaseService,
    private readonly playerData: PlayerDataService,
  ) {}

  private registerHeroAlias(
    map: Map<string, HeroVisualInfo>,
    rawId: string,
    info: HeroVisualInfo,
  ): void {
    const clean = rawId.trim().toLowerCase();
    if (!clean) return;
    map.set(clean, info);
    const stripped = clean.replace(/^hero_/, '');
    if (stripped) {
      map.set(stripped, info);
      map.set(`hero_${stripped}`, info);
    }
  }

  private resolveHeroVisual(
    heroMap: Map<string, HeroVisualInfo>,
    heroId: string,
  ): HeroVisualInfo {
    const key = (heroId || DEFAULT_HERO_ID).trim().toLowerCase();
    const hit =
      heroMap.get(key) ||
      heroMap.get(key.replace(/^hero_/, '')) ||
      heroMap.get(`hero_${key.replace(/^hero_/, '')}`);
    return (
      hit || {
        name: resolveHeroDisplayName(heroId),
        image: '',
      }
    );
  }

  private async loadHeroVisualMap(
    token: string,
  ): Promise<Map<string, HeroVisualInfo>> {
    const now = Date.now();
    if (this.cachedHeroMap && now < this.cachedHeroMap.expiresAt) {
      return this.cachedHeroMap.map;
    }

    const map = new Map<string, HeroVisualInfo>();
    const [heroConfigDocs, charDocs] = await Promise.all([
      this.firebase.listDocuments(HERO_CONFIGS_COLLECTION, token).catch(() => []),
      this.firebase.listDocuments(CHARACTERS_COLLECTION, token).catch(() => []),
    ]);

    for (const doc of charDocs) {
      const id = this.firebase.extractDocId(doc.name);
      const raw = this.firebase.docToObject(doc);
      const name =
        asStr(raw.name).trim() || asStr(raw.Name).trim() || resolveHeroDisplayName(id);
      const image = asStr(raw.image).trim() || asStr(raw.Image).trim();
      this.registerHeroAlias(map, id, { name, image });
    }

    const profileByDocId = new Map<string, Record<string, unknown>>();
    await Promise.all(
      heroConfigDocs.map(async (doc) => {
        const docId = this.firebase.extractDocId(doc.name);
        try {
          const profileDoc = await this.firebase.getDocument(
            `${HERO_CONFIGS_COLLECTION}/${docId}/Profile/info`,
            token,
          );
          if (profileDoc) {
            profileByDocId.set(docId, this.firebase.docToObject(profileDoc));
          }
        } catch {
          // Bỏ qua nếu tướng chưa có hồ sơ ảnh mở rộng
        }
      }),
    );

    for (const doc of heroConfigDocs) {
      const id = this.firebase.extractDocId(doc.name);
      const raw = this.firebase.docToObject(doc);
      const profileRaw = profileByDocId.get(id) || {};
      const heroIdField = asStr(raw.HeroId).trim() || id;
      const existing =
        map.get(id.toLowerCase()) ||
        map.get(heroIdField.toLowerCase()) ||
        map.get(id.toLowerCase().replace(/^hero_/, ''));

      const image =
        asStr(profileRaw.Image).trim() ||
        asStr(profileRaw.image).trim() ||
        asStr(profileRaw.AvatarUrl).trim() ||
        asStr(raw.Image).trim() ||
        asStr(raw.image).trim() ||
        existing?.image ||
        '';
      const name =
        asStr(raw.HeroName).trim() ||
        asStr(raw.Name).trim() ||
        asStr(profileRaw.HeroName).trim() ||
        existing?.name ||
        resolveHeroDisplayName(heroIdField);

      this.registerHeroAlias(map, id, { name, image });
      this.registerHeroAlias(map, heroIdField, { name, image });
    }

    this.cachedHeroMap = {
      expiresAt: now + HERO_CATALOG_TTL_MS,
      map,
    };
    return map;
  }

  private toPublicEntry(
    entry: InternalLeaderboardEntry,
    callerUid: string,
    category: LeaderboardCategory,
    heroMap: Map<string, HeroVisualInfo>,
  ): PublicLeaderboardEntry {
    const targetHeroId =
      category === 'strongest_valkyria' && entry.heroId
        ? entry.heroId
        : entry.avatarHeroId;
    const visual = this.resolveHeroVisual(heroMap, targetHeroId);
    const { _uid, ...rest } = entry;
    return {
      ...rest,
      avatarImage: entry.avatarImage || visual.image,
      heroName:
        category === 'strongest_valkyria'
          ? entry.heroName || visual.name
          : entry.heroName,
      isCurrentUser: Boolean(callerUid && _uid === callerUid),
    };
  }

  async getServers(
    authHeader?: string,
  ): Promise<{ servers: LeaderboardServerOption[] }> {
    const now = Date.now();
    if (this.cachedServers && now < this.cachedServers.expiresAt) {
      return { servers: this.cachedServers.items };
    }

    const token = await this.firebase.getPublicOrServiceToken(authHeader);
    const rawServers = await this.playerData.getRegisteredServers(token);
    const items: LeaderboardServerOption[] = rawServers.map((s) => ({
      serverId: s.ServerId,
      name: s.Name,
      status: s.Status,
    }));

    this.cachedServers = {
      expiresAt: now + SERVERS_CACHE_TTL_MS,
      items,
    };
    return { servers: items };
  }

  private async resolveTargetServer(
    authHeader: string | undefined,
    rawServerId?: string,
  ): Promise<LeaderboardServerOption> {
    const { servers } = await this.getServers(authHeader);
    const cleaned =
      typeof rawServerId === 'string' ? rawServerId.trim().toLowerCase() : '';

    if (cleaned) {
      if (
        cleaned === 'default' ||
        cleaned === '(default)' ||
        cleaned === 'all' ||
        !VALID_SERVER_ID_REGEX.test(cleaned)
      ) {
        throw new BadRequestException('Mã máy chủ không hợp lệ.');
      }
      if (servers.length > 0) {
        const matched = servers.find((s) => s.serverId === cleaned);
        if (!matched) {
          throw new BadRequestException(
            `Không tìm thấy máy chủ "${cleaned}" trong danh sách hoạt động.`,
          );
        }
        return matched;
      }
      return { serverId: cleaned, name: cleaned, status: 'Normal' };
    }

    if (servers.length > 0) {
      return servers[0];
    }
    return { serverId: 'server-1', name: 'Máy Chủ 1', status: 'Normal' };
  }

  private async loadArenaBucket(
    serverId: string,
    token: string,
  ): Promise<CachedLeaderboardBucket> {
    const now = Date.now();
    const hit = this.arenaRamCache.get(serverId);
    if (hit && now - hit.updatedAtMs < ARENA_RAM_TTL_MS) {
      return hit;
    }

    const docs = await this.firebase.runQuery(
      'Leaderboards/Arena',
      {
        from: [{ collectionId: 'Rankings' }],
        orderBy: [{ field: { fieldPath: 'Rank' }, direction: 'ASCENDING' }],
        limit: TOP_CACHE_LIMIT,
      },
      token,
      serverId,
    );

    const entries = docs.map((doc) =>
      mapArenaDoc(
        this.firebase.extractDocId(doc.name),
        this.firebase.docToObject(doc),
      ),
    );

    const bucket: CachedLeaderboardBucket = {
      updatedAtMs: now,
      updatedAtUtc: new Date(now).toISOString(),
      totalPlayers: entries.length,
      entries,
    };
    this.arenaRamCache.set(serverId, bucket);
    return bucket;
  }

  private async loadSummaryBucket(
    serverId: string,
    category: Exclude<LeaderboardCategory, 'arena'>,
    token: string,
  ): Promise<CachedLeaderboardBucket> {
    const ramKey = `${serverId}:${category}`;
    const now = Date.now();
    const ramHit = this.summaryRamCache.get(ramKey);
    if (ramHit && now - ramHit.updatedAtMs < SUMMARY_RAM_TTL_MS) {
      return ramHit;
    }

    let staleSnapshotEntries: InternalLeaderboardEntry[] = [];
    let staleTotalPlayers = 0;
    let staleUpdatedAtUtc = '';

    const cacheDoc = await this.firebase
      .getDocument(`Leaderboards/Cache_${category}`, token, serverId)
      .catch((err: unknown) => {
        if (isPermissionDeniedError(err)) throw err;
        return null;
      });

    if (cacheDoc) {
      const cacheData = this.firebase.docToObject(cacheDoc);
      const updatedAtMs = Number(cacheData.updatedAtMs || 0);
      const ageMs = now - updatedAtMs;
      const rawList = Array.isArray(cacheData.rawEntries)
        ? cacheData.rawEntries
        : [];
      const normalized = rawList
        .map((item, idx) => normalizeCacheSnapshotEntry(item, idx + 1))
        .filter((item): item is InternalLeaderboardEntry => item !== null);

      staleSnapshotEntries = normalized;
      staleTotalPlayers = Math.max(
        normalized.length,
        asInt(cacheData.totalPlayers, 0),
      );
      staleUpdatedAtUtc = asStr(cacheData.updatedAtUtc).trim();

      if (normalized.length > 0 && ageMs >= 0 && ageMs < SNAPSHOT_TTL_MS) {
        const fromSnap: CachedLeaderboardBucket = {
          updatedAtMs,
          updatedAtUtc: staleUpdatedAtUtc || new Date(updatedAtMs).toISOString(),
          totalPlayers: staleTotalPlayers,
          entries: normalized,
        };
        this.summaryRamCache.set(ramKey, fromSnap);
        return fromSnap;
      }
    }

    const sortField = SORT_FIELD_BY_CATEGORY[category];
    const [topDocs, metaDoc] = await Promise.all([
      this.firebase.runQuery(
        'Leaderboards/Summary',
        {
          from: [{ collectionId: 'Rankings' }],
          orderBy: [{ field: { fieldPath: sortField }, direction: 'DESCENDING' }],
          limit: TOP_CACHE_LIMIT,
        },
        token,
        serverId,
      ),
      this.firebase
        .getDocument('Leaderboards/Summary', token, serverId)
        .catch(() => null),
    ]);

    const entries: InternalLeaderboardEntry[] = [];
    let rankCounter = 0;
    for (const doc of topDocs) {
      const d = this.firebase.docToObject(doc);
      if (
        category === 'strongest_valkyria' &&
        (!d.HasBestHero || !(Number(d.BestHeroCp) > 0))
      ) {
        continue;
      }
      rankCounter += 1;
      const docId = this.firebase.extractDocId(doc.name);
      entries.push(
        formatSummaryDoc({ UserId: docId, ...d }, rankCounter, category),
      );
    }

    const metaObj = metaDoc ? this.firebase.docToObject(metaDoc) : {};
    const finalEntries =
      entries.length > 0 ? entries : staleSnapshotEntries;
    const totalPlayers = Math.max(
      finalEntries.length,
      asInt(metaObj.totalSynced, 0),
      staleTotalPlayers,
    );
    const updatedAtUtc =
      entries.length > 0
        ? new Date(now).toISOString()
        : staleUpdatedAtUtc || new Date(now).toISOString();

    const bucket: CachedLeaderboardBucket = {
      updatedAtMs: now,
      updatedAtUtc,
      totalPlayers,
      entries: finalEntries,
    };
    this.summaryRamCache.set(ramKey, bucket);
    return bucket;
  }

  private async resolveCallerEntry(
    callerUid: string,
    serverId: string,
    category: LeaderboardCategory,
    bucketEntries: InternalLeaderboardEntry[],
    token: string,
    heroMap: Map<string, HeroVisualInfo>,
  ): Promise<PublicLeaderboardEntry | null> {
    if (!callerUid) return null;

    const inTop = bucketEntries.find((e) => e._uid === callerUid);
    if (inTop) {
      return this.toPublicEntry(inTop, callerUid, category, heroMap);
    }

    if (category === 'arena') {
      const doc = await this.firebase
        .getDocument(`Leaderboards/Arena/Rankings/${callerUid}`, token, serverId)
        .catch(() => null);
      if (!doc) return null;
      const mapped = mapArenaDoc(callerUid, this.firebase.docToObject(doc));
      return this.toPublicEntry(mapped, callerUid, category, heroMap);
    }

    const doc = await this.firebase
      .getDocument(`Leaderboards/Summary/Rankings/${callerUid}`, token, serverId)
      .catch(() => null);
    if (!doc) return null;
    const data = this.firebase.docToObject(doc);
    if (
      category === 'strongest_valkyria' &&
      (!data.HasBestHero || !(Number(data.BestHeroCp) > 0))
    ) {
      return null;
    }
    const formatted = formatSummaryDoc({ UserId: callerUid, ...data }, 0, category);
    return this.toPublicEntry(formatted, callerUid, category, heroMap);
  }

  async getLeaderboard(
    authHeader: string | undefined,
    params: { serverId?: string; category?: string; limit?: unknown } = {},
  ): Promise<PublicLeaderboardResponse> {
    let callerUid = '';
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const verified = await this.firebase.verifyFirebaseIdToken(authHeader);
        callerUid = verified.uid;
      } catch {
        // Khách hoặc token hết hạn vẫn xem được dữ liệu công khai
      }
    }

    const token = await this.firebase.getPublicOrServiceToken(authHeader);
    const server = await this.resolveTargetServer(authHeader, params.serverId);
    const category = normalizeLeaderboardCategory(params.category);
    const parsedLimit = Number(params.limit);
    const limit = Number.isFinite(parsedLimit)
      ? Math.max(1, Math.min(TOP_CACHE_LIMIT, Math.trunc(parsedLimit)))
      : 20;

    try {
      const [bucket, heroMap] = await Promise.all([
        category === 'arena'
          ? this.loadArenaBucket(server.serverId, token)
          : this.loadSummaryBucket(server.serverId, category, token),
        this.loadHeroVisualMap(token),
      ]);

      const entries = bucket.entries
        .slice(0, limit)
        .map((e) => this.toPublicEntry(e, callerUid, category, heroMap));

      const myEntry = await this.resolveCallerEntry(
        callerUid,
        server.serverId,
        category,
        bucket.entries,
        token,
        heroMap,
      );

      const totalPlayers = Math.max(
        bucket.totalPlayers,
        myEntry && myEntry.rank > 0 ? myEntry.rank : 0,
      );

      return {
        serverId: server.serverId,
        serverName: server.name,
        category,
        updatedAtUtc: bucket.updatedAtUtc,
        totalPlayers,
        entries,
        myEntry,
        requiresAuth: false,
      };
    } catch (err: unknown) {
      if (isPermissionDeniedError(err)) {
        return {
          serverId: server.serverId,
          serverName: server.name,
          category,
          updatedAtUtc: new Date().toISOString(),
          totalPlayers: 0,
          entries: [],
          myEntry: null,
          requiresAuth: true,
        };
      }
      this.logger.warn(
        `Không thể tải bảng xếp hạng (${server.serverId}/${category}): ${
          err instanceof Error ? err.message : 'unknown'
        }`,
      );
      throw err;
    }
  }
}

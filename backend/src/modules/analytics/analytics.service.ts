import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  FirestoreRestDocument,
  GachaFirebaseService,
} from '../gacha/gacha-firebase.service.js';
import { AuthenticatedOperator } from '../gacha/gacha.types.js';
import {
  DAY_MS,
  HeroCatalogEntry,
  asRecord,
  asString,
  classifyLifecycleSegment,
  clampDays,
  filterDailySeriesByServer,
  getVietnamDateKey,
  normalizeDailyPoint,
  normalizeFunnel,
  normalizeOverview,
  normalizePlayerStats,
  normalizeRetentionCohort,
  normalizeServerSummary,
  normalizeUserSegments,
  parseTimeMs,
  shiftDateKey,
  toSafeInt,
} from './analytics.helpers.js';
import {
  AnalyticsDashboardResponse,
  AnalyticsDailyPoint,
  AnalyticsRebuildResponse,
  AnalyticsRetentionCohort,
  AnalyticsServerOption,
  AnalyticsServerSummary,
  PlayerAnalyticsDetailResponse,
} from './analytics.types.js';

const SERVER_LIST_DOC_PATH = 'GameConfig/ServerList';
const HERO_CONFIGS_COLLECTION = 'HeroConfigs';
const CHARACTERS_COLLECTION = 'Characters';
const USERS_COLLECTION = 'Users';

const VALID_SERVER_ID_REGEX = /^[a-z0-9-]+$/;
const VALID_UID_REGEX = /^[A-Za-z0-9_.:-]{1,128}$/;

const SERVER_CATALOG_TTL_MS = 60_000;
const HERO_CATALOG_TTL_MS = 5 * 60_000;
const DASHBOARD_CACHE_TTL_MS = 30_000;
const REBUILD_REQUEST_TIMEOUT_MS = 25_000;

interface CachedDashboardEntry {
  expiresAt: number;
  data: AnalyticsDashboardResponse;
}

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  private serverCatalogCache: {
    expiresAt: number;
    items: AnalyticsServerOption[];
    nameMap: Map<string, string>;
  } | null = null;

  private heroCatalogCache: {
    expiresAt: number;
    map: Map<string, HeroCatalogEntry>;
  } | null = null;

  private readonly dashboardCache = new Map<string, CachedDashboardEntry>();

  constructor(private readonly firebase: GachaFirebaseService) {}

  clearDashboardCache(): void {
    this.dashboardCache.clear();
  }

  private getRebuildCallableUrl(): string {
    const customUrl = process.env.FIREBASE_ANALYTICS_REBUILD_URL?.trim();
    if (customUrl) return customUrl;
    return `https://asia-southeast1-${this.firebase.projectId}.cloudfunctions.net/rebuildGameAnalytics`;
  }

  private validateServerId(raw?: string): string {
    const clean = (raw || '').trim();
    if (!clean) return '';
    if (!VALID_SERVER_ID_REGEX.test(clean)) {
      throw new BadRequestException(
        'Mã cụm máy chủ không hợp lệ (chỉ gồm chữ thường, số và dấu gạch nối).',
      );
    }
    return clean;
  }

  private async getServerCatalog(token: string): Promise<{
    items: AnalyticsServerOption[];
    nameMap: Map<string, string>;
  }> {
    const now = Date.now();
    if (this.serverCatalogCache && now < this.serverCatalogCache.expiresAt) {
      return {
        items: this.serverCatalogCache.items,
        nameMap: this.serverCatalogCache.nameMap,
      };
    }

    const doc = await this.firebase
      .getDocument(SERVER_LIST_DOC_PATH, token)
      .catch(() => null);

    const items: AnalyticsServerOption[] = [];
    const nameMap = new Map<string, string>();

    if (doc) {
      const obj = this.firebase.docToObject(doc);
      for (const [serverId, rawVal] of Object.entries(obj)) {
        if (!VALID_SERVER_ID_REGEX.test(serverId)) continue;
        const rec = asRecord(rawVal);
        const name = asString(rec.Name, serverId).trim() || serverId;
        const status = asString(rec.Status, 'Normal').trim() || 'Normal';
        items.push({ serverId, name, status });
        nameMap.set(serverId, name);
      }
      items.sort((a, b) => a.serverId.localeCompare(b.serverId));
    }

    if (items.length === 0) {
      items.push({ serverId: 'server-1', name: 'Veyra-01', status: 'Normal' });
      nameMap.set('server-1', 'Veyra-01');
    }

    this.serverCatalogCache = {
      expiresAt: now + SERVER_CATALOG_TTL_MS,
      items,
      nameMap,
    };

    return { items, nameMap };
  }

  private registerHeroAlias(
    map: Map<string, HeroCatalogEntry>,
    rawId: string,
    entry: HeroCatalogEntry,
  ): void {
    const clean = rawId.trim().toLowerCase();
    if (!clean) return;
    map.set(clean, entry);
    const stripped = clean.replace(/^hero_/, '');
    if (stripped) {
      map.set(stripped, entry);
      map.set(`hero_${stripped}`, entry);
    }
  }

  private async getHeroCatalog(
    token: string,
  ): Promise<Map<string, HeroCatalogEntry>> {
    const now = Date.now();
    if (this.heroCatalogCache && now < this.heroCatalogCache.expiresAt) {
      return this.heroCatalogCache.map;
    }

    const map = new Map<string, HeroCatalogEntry>();
    const [charDocs, heroDocs] = await Promise.all([
      this.firebase
        .listDocuments(CHARACTERS_COLLECTION, token, 200)
        .catch(() => [] as FirestoreRestDocument[]),
      this.firebase
        .listDocuments(HERO_CONFIGS_COLLECTION, token, 200)
        .catch(() => [] as FirestoreRestDocument[]),
    ]);

    for (const d of charDocs) {
      const obj = this.firebase.docToObject(d);
      const docId = this.firebase.extractDocId(d.name);
      const name = asString(obj.name || obj.Name).trim();
      const image = asString(
        obj.image || obj.Image || obj.avatar || obj.Avatar,
      ).trim();
      if (!name) continue;
      const entry: HeroCatalogEntry = { name, image };
      this.registerHeroAlias(map, docId, entry);
      const explicitId = asString(obj.heroId || obj.HeroId || obj.id).trim();
      if (explicitId) this.registerHeroAlias(map, explicitId, entry);
      this.registerHeroAlias(map, name.toLowerCase(), entry);
    }

    for (const d of heroDocs) {
      const obj = this.firebase.docToObject(d);
      const docId = this.firebase.extractDocId(d.name);
      const name = asString(obj.HeroName || obj.Name || obj.name).trim();
      const existing = map.get(docId.toLowerCase());
      const image =
        asString(obj.AvatarUrl || obj.Image || obj.image).trim() ||
        existing?.image ||
        '';
      if (name || image) {
        const entry: HeroCatalogEntry = {
          name: name || existing?.name || docId,
          image,
        };
        this.registerHeroAlias(map, docId, entry);
        const explicitId = asString(obj.HeroId || obj.heroId).trim();
        if (explicitId) this.registerHeroAlias(map, explicitId, entry);
      }
    }

    this.heroCatalogCache = {
      expiresAt: now + HERO_CATALOG_TTL_MS,
      map,
    };

    return map;
  }

  private async invokeRemoteRebuild(
    rawUserIdToken: string,
    serverId: string,
  ): Promise<void> {
    if (!rawUserIdToken) {
      throw new ServiceUnavailableException(
        'Thiếu mã xác thực phiên để kích hoạt tác vụ tổng hợp thống kê.',
      );
    }

    const url = this.getRebuildCallableUrl();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REBUILD_REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rawUserIdToken}`,
        },
        body: JSON.stringify({
          data: {
            serverId: serverId || '',
          },
        }),
        signal: controller.signal,
      });

      const rawText = await response.text();
      let parsed: Record<string, unknown> = {};
      if (rawText) {
        try {
          parsed = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          parsed = {};
        }
      }

      if (!response.ok || parsed.error) {
        const errRec = asRecord(parsed.error);
        const remoteMsg = asString(errRec.message).trim();
        throw new BadGatewayException(
          remoteMsg ||
            `Không thể hoàn tất tác vụ tổng hợp dữ liệu (mã ${response.status}).`,
        );
      }
    } catch (err: unknown) {
      if (
        err instanceof BadGatewayException ||
        err instanceof ServiceUnavailableException
      ) {
        throw err;
      }
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`[invokeRemoteRebuild] Lỗi gọi tác vụ tổng hợp: ${message}`);
      throw new ServiceUnavailableException(
        'Dịch vụ tổng hợp thống kê hiện chưa sẵn sàng hoặc hết thời gian phản hồi. Vui lòng thử lại sau.',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private async readAnalyticsSnapshot(
    token: string,
    days: number,
    serverFilter: string,
    availableServers: AnalyticsServerOption[],
    serverNameMap: Map<string, string>,
    heroCatalog: Map<string, HeroCatalogEntry>,
  ) {
    const todayKey = getVietnamDateKey(Date.now());
    const dayKeys: string[] = [];
    for (let i = days - 1; i >= 0; i--) {
      dayKeys.push(shiftDateKey(todayKey, -i));
    }

    const [
      overviewDoc,
      segmentsDoc,
      funnelDoc,
      serverDocs,
      cohortDocs,
      ...dailyDocs
    ] = await Promise.all([
      this.firebase.getDocument('Analytics/Overview', token).catch(() => null),
      this.firebase
        .getDocument('Analytics/UserSegments', token)
        .catch(() => null),
      this.firebase.getDocument('Analytics/Funnels', token).catch(() => null),
      this.firebase
        .listDocuments('Analytics/Servers/Items', token, 100)
        .catch(() => [] as FirestoreRestDocument[]),
      this.firebase
        .listDocuments('Analytics/Retention/Cohorts', token, 100)
        .catch(() => [] as FirestoreRestDocument[]),
      ...dayKeys.map((k) =>
        this.firebase
          .getDocument(`Analytics/Daily/Days/${k}`, token)
          .catch(() => null),
      ),
    ]);

    const overview = overviewDoc
      ? normalizeOverview(this.firebase.docToObject(overviewDoc))
      : null;
    const userSegments = segmentsDoc
      ? normalizeUserSegments(
          this.firebase.docToObject(segmentsDoc),
          serverNameMap,
        )
      : null;
    const funnel = funnelDoc
      ? normalizeFunnel(this.firebase.docToObject(funnelDoc))
      : null;

    const servers: Record<string, AnalyticsServerSummary> = {};
    for (const sDoc of serverDocs) {
      const sId = this.firebase.extractDocId(sDoc.name);
      if (!sId) continue;
      if (serverFilter && sId !== serverFilter) continue;
      const obj = this.firebase.docToObject(sDoc);
      const srvName = serverNameMap.get(sId) || sId;
      servers[sId] = normalizeServerSummary(sId, obj, srvName, heroCatalog);
    }

    const rawDailySeries: AnalyticsDailyPoint[] = dayKeys.map((k, idx) => {
      const dDoc = dailyDocs[idx];
      const obj = dDoc ? this.firebase.docToObject(dDoc) : {};
      return normalizeDailyPoint(k, obj);
    });

    const dailySeries = serverFilter
      ? filterDailySeriesByServer(rawDailySeries, serverFilter)
      : rawDailySeries;

    const retentionCohorts: AnalyticsRetentionCohort[] = cohortDocs
      .map((cDoc) => normalizeRetentionCohort(this.firebase.docToObject(cDoc)))
      .filter((c): c is AnalyticsRetentionCohort => c !== null)
      .sort((a, b) => b.SignupDate.localeCompare(a.SignupDate))
      .slice(0, 30);

    const hasData = Boolean(
      overview ||
        userSegments ||
        funnel ||
        Object.keys(servers).length > 0 ||
        retentionCohorts.length > 0,
    );

    return {
      days,
      serverFilter,
      availableServers,
      hasData,
      overview,
      userSegments,
      funnel,
      servers,
      dailySeries,
      retentionCohorts,
    };
  }

  async getDashboard(
    operator: AuthenticatedOperator,
    rawUserIdToken: string,
    options: {
      days?: number;
      serverId?: string;
      forceRefresh?: boolean;
      autoRebuildIfMissing?: boolean;
    } = {},
  ): Promise<AnalyticsDashboardResponse> {
    const days = clampDays(options.days);
    const serverFilter = this.validateServerId(options.serverId);
    const cacheKey = `${days}:${serverFilter}`;
    const now = Date.now();

    if (!options.forceRefresh) {
      const cached = this.dashboardCache.get(cacheKey);
      if (cached && now < cached.expiresAt) {
        return cached.data;
      }
    }

    const token = operator.authTokenForFirestore;
    const [{ items: availableServers, nameMap: serverNameMap }, heroCatalog] =
      await Promise.all([
        this.getServerCatalog(token),
        this.getHeroCatalog(token),
      ]);

    let snapshot = await this.readAnalyticsSnapshot(
      token,
      days,
      serverFilter,
      availableServers,
      serverNameMap,
      heroCatalog,
    );

    let rebuiltAutomatically = false;
    let warningMessage: string | null = null;

    const shouldAutoRebuild =
      options.autoRebuildIfMissing !== false &&
      (!snapshot.overview ||
        !snapshot.userSegments ||
        !snapshot.funnel ||
        Object.keys(snapshot.servers).length === 0);

    if (shouldAutoRebuild) {
      try {
        await this.invokeRemoteRebuild(rawUserIdToken, serverFilter);
        snapshot = await this.readAnalyticsSnapshot(
          token,
          days,
          serverFilter,
          availableServers,
          serverNameMap,
          heroCatalog,
        );
        rebuiltAutomatically = true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        this.logger.warn(
          `[getDashboard] Không thể tự động tổng hợp lần đầu: ${msg}`,
        );
        if (!snapshot.hasData) {
          warningMessage =
            'Chưa có dữ liệu thống kê tổng hợp trên hệ thống. Vui lòng kích hoạt tác vụ tổng hợp hoặc đợi chu kỳ đồng bộ tự động mỗi 6 giờ.';
        } else {
          warningMessage =
            'Một số chỉ số thống kê đang chờ đồng bộ hoàn tất. Bạn có thể bấm "Tổng Hợp Ngay" để cập nhật tức thì.';
        }
      }
    }

    const result: AnalyticsDashboardResponse = {
      ...snapshot,
      rebuiltAutomatically,
      warningMessage,
      fetchedAt: new Date().toISOString(),
    };

    this.dashboardCache.set(cacheKey, {
      expiresAt: Date.now() + DASHBOARD_CACHE_TTL_MS,
      data: result,
    });

    return result;
  }

  async rebuildAnalytics(
    _operator: AuthenticatedOperator,
    rawUserIdToken: string,
    serverId?: string,
  ): Promise<AnalyticsRebuildResponse> {
    const cleanServerId = this.validateServerId(serverId);
    await this.invokeRemoteRebuild(rawUserIdToken, cleanServerId);
    this.clearDashboardCache();

    return {
      success: true,
      message: cleanServerId
        ? `Đã tổng hợp lại toàn bộ dữ liệu thống kê cho cụm máy chủ ${cleanServerId} thành công.`
        : 'Đã tổng hợp lại toàn bộ dữ liệu thống kê hệ thống thành công.',
      rebuiltAt: new Date().toISOString(),
    };
  }

  async getPlayerAnalyticsDetail(
    operator: AuthenticatedOperator,
    targetUid: string,
    serverId?: string,
  ): Promise<PlayerAnalyticsDetailResponse> {
    const cleanUid = (targetUid || '').trim();
    if (!cleanUid || !VALID_UID_REGEX.test(cleanUid)) {
      throw new BadRequestException('Định danh tài khoản người chơi không hợp lệ.');
    }

    const token = operator.authTokenForFirestore;
    const [userDoc, { items: availableServers, nameMap: serverNameMap }] =
      await Promise.all([
        this.firebase.getDocument(`${USERS_COLLECTION}/${cleanUid}`, token),
        this.getServerCatalog(token),
      ]);

    if (!userDoc) {
      throw new NotFoundException(
        'Không tìm thấy hồ sơ người chơi trên hệ thống.',
      );
    }

    const masterUser = this.firebase.docToObject(userDoc);
    const rawRole = asString(masterUser.Role).trim().toLowerCase();
    if (rawRole && rawRole !== 'player') {
      throw new NotFoundException(
        'Không tìm thấy hồ sơ người chơi trên hệ thống.',
      );
    }
    const requestedServer = this.validateServerId(serverId);
    const fallbackServer =
      this.validateServerId(asString(masterUser.LastServerId)) ||
      availableServers[0]?.serverId ||
      'server-1';
    const resolvedServerId = requestedServer || fallbackServer;
    const serverName =
      serverNameMap.get(resolvedServerId) || resolvedServerId;

    const basePath = `${USERS_COLLECTION}/${cleanUid}/UserData`;
    const [profDoc, walletDoc, progressDoc, statsDoc, heroesDoc, equipsDoc] =
      await Promise.all([
        this.firebase
          .getDocument(`${basePath}/Profile`, token, resolvedServerId)
          .catch(() => null),
        this.firebase
          .getDocument(`${basePath}/Wallet`, token, resolvedServerId)
          .catch(() => null),
        this.firebase
          .getDocument(`${basePath}/Progress`, token, resolvedServerId)
          .catch(() => null),
        this.firebase
          .getDocument(`${basePath}/Stats`, token, resolvedServerId)
          .catch(() => null),
        this.firebase
          .getDocument(`${basePath}/Heroes`, token, resolvedServerId)
          .catch(() => null),
        this.firebase
          .getDocument(`${basePath}/Equipments`, token, resolvedServerId)
          .catch(() => null),
      ]);

    const profileObj = profDoc ? this.firebase.docToObject(profDoc) : {};
    const walletObj = walletDoc ? this.firebase.docToObject(walletDoc) : {};
    const progressObj = progressDoc ? this.firebase.docToObject(progressDoc) : {};
    const statsObj = statsDoc ? this.firebase.docToObject(statsDoc) : {};
    const heroesObj = heroesDoc ? this.firebase.docToObject(heroesDoc) : {};
    const equipsObj = equipsDoc ? this.firebase.docToObject(equipsDoc) : {};

    const normalizedStats = normalizePlayerStats(statsObj);

    const starsMap = asRecord(progressObj.StarsWon);
    let clearedStagesCount = 0;
    let totalStars = 0;
    let clearedStage13 = false;
    for (const [stageKey, starVal] of Object.entries(starsMap)) {
      const stars = toSafeInt(starVal, 0);
      if (stars > 0) {
        clearedStagesCount++;
        totalStars += stars;
        if (stageKey.trim().toLowerCase() === '1-3') {
          clearedStage13 = true;
        }
      }
    }

    const completedTutorials = Array.isArray(progressObj.CompletedTutorials)
      ? progressObj.CompletedTutorials.map((t) => asString(t)).filter(Boolean)
      : [];

    const heroCount = Object.values(heroesObj).filter(
      (v) => v && typeof v === 'object',
    ).length;
    const equipCount = Object.values(equipsObj).filter(
      (v) => v && typeof v === 'object',
    ).length;

    const nowMs = Date.now();
    const createdMs = parseTimeMs(masterUser.CreatedAt);
    const lastLoginMs = parseTimeMs(masterUser.LastLogin);
    const lastStatMs = parseTimeMs(normalizedStats.LastActiveAt);
    const lastActiveMs = Math.max(lastLoginMs, lastStatMs, createdMs);

    const accountAgeDays =
      createdMs > 0 ? Math.max(0, Math.floor((nowMs - createdMs) / DAY_MS)) : 0;
    const daysSinceLastActive =
      lastActiveMs > 0
        ? Math.max(0, Math.floor((nowMs - lastActiveMs) / DAY_MS))
        : 0;

    const isBanned =
      Boolean(masterUser.IsBanned) ||
      asString(masterUser.Status).trim().toLowerCase() === 'banned';

    const lifecycleSegment = classifyLifecycleSegment({
      isBanned,
      createdMs,
      lastActiveMs,
      totalActions: normalizedStats.TotalActions,
      clearedStage13,
      nowMs,
    });

    const todayKey = getVietnamDateKey(nowMs);
    const totalPlaytimeSeconds = normalizedStats.TotalPlaytimeSeconds;
    const totalSessions = normalizedStats.TotalSessions;
    const todayPlaytimeSec =
      normalizedStats.TodayPlaytimeDate === todayKey
        ? normalizedStats.TodayPlaytimeSeconds
        : 0;

    const avgFpsByPlatform: Record<string, number> = {};
    for (const [pk, pObj] of Object.entries(normalizedStats.FpsByPlatform)) {
      if (pObj.AvgFps > 0) {
        avgFpsByPlatform[pk] = pObj.AvgFps;
      }
    }

    return {
      targetUid: cleanUid,
      serverId: resolvedServerId,
      serverName,
      masterUser: {
        Username: asString(masterUser.Username),
        Email: asString(masterUser.Email),
        Provider: asString(masterUser.Provider, 'Email') || 'Email',
        Role: asString(masterUser.Role, 'player') || 'player',
        Status: asString(masterUser.Status, 'active') || 'active',
        IsBanned: isBanned,
        CreatedAt: asString(masterUser.CreatedAt),
        LastLogin: asString(masterUser.LastLogin),
        LinkedAt: asString(masterUser.LinkedAt),
        LastServerId: asString(masterUser.LastServerId, resolvedServerId),
      },
      analyticsMeta: {
        accountAgeDays,
        daysSinceLastActive,
        lifecycleSegment,
        heroCount,
        equipCount,
        clearedStagesCount,
        totalStars,
        completedTutorialsCount: completedTutorials.length,
        totalPlaytimeSeconds,
        totalPlaytimeMinutes:
          Math.round((totalPlaytimeSeconds / 60) * 10) / 10,
        totalSessions,
        avgSessionMinutes:
          totalSessions > 0
            ? Math.round((totalPlaytimeSeconds / totalSessions / 60) * 10) / 10
            : 0,
        longestSessionMinutes:
          Math.round((normalizedStats.LongestSessionSeconds / 60) * 10) / 10,
        todayPlaytimeMinutes: Math.round((todayPlaytimeSec / 60) * 10) / 10,
        lastPlatform: normalizedStats.LastPlatform,
        platformsUsed: normalizedStats.PlatformsUsed,
        avgFps: normalizedStats.AvgFps,
        lastFps: normalizedStats.LastFps,
        avgFpsByPlatform,
      },
      profile: {
        InGameName:
          asString(profileObj.InGameName).trim() ||
          asString(masterUser.Username).trim() ||
          'Valkyria',
        Level: Math.max(1, toSafeInt(profileObj.Level, 1)),
        Exp: Math.max(0, toSafeInt(profileObj.Exp, 0)),
        TotalCombatPower: Math.max(
          0,
          Math.round(Number(profileObj.TotalCombatPower) || 0),
        ),
        AvatarId: asString(profileObj.AvatarId, 'hero_hitomi') || 'hero_hitomi',
        RenameCount: Math.max(0, toSafeInt(profileObj.RenameCount, 0)),
      },
      wallet: {
        Gold: Math.max(0, toSafeInt(walletObj.Gold, 0)),
        Gems: Math.max(0, toSafeInt(walletObj.Gems, 0)),
        Energy: Math.max(0, toSafeInt(walletObj.Energy, 0)),
        MaxEnergy: Math.max(0, toSafeInt(walletObj.MaxEnergy, 120)),
      },
      progress: {
        MaxStage: asString(progressObj.MaxStage, '1-1') || '1-1',
        CompletedTutorials: completedTutorials,
      },
      stats: normalizedStats,
    };
  }
}

import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { GachaFirebaseService } from '../gacha/gacha-firebase.service.js';
import { AuthenticatedOperator } from '../gacha/gacha.types.js';
import { AnalyticsController } from './analytics.controller.js';
import { AnalyticsDatabaseUsageService } from './analytics-database-usage.service.js';
import {
  classifyLifecycleSegment,
  clampDays,
  filterDailySeriesByServer,
  getVietnamDateKey,
  normalizeDailyPoint,
  normalizeOverview,
  normalizePlatformKey,
  normalizeServerSummary,
  normalizeUserSegments,
  shiftDateKey,
  toPercent,
} from './analytics.helpers.js';
import { AnalyticsService } from './analytics.service.js';

type Doc = { name: string; data: Record<string, unknown> };

describe('Analytics Module', () => {
  let service: AnalyticsService;
  let controller: AnalyticsController;
  let store: Map<string, Record<string, unknown>>;

  const keyFor = (path: string, db?: string) =>
    db && db !== '(default)' ? `${db}|${path}` : path;

  const docsUnder = (prefix: string, db?: string): Doc[] => {
    const scoped = keyFor(prefix, db);
    return [...store.entries()]
      .filter(
        ([path]) =>
          path.startsWith(`${scoped}/`) &&
          !path.slice(scoped.length + 1).includes('/'),
      )
      .map(([name, data]) => ({ name, data }));
  };

  const firebaseMock = {
    projectId: 'valkyria-of-verya',
    getDocument: vi.fn(async (path: string, _token?: string, db?: string) => {
      const k = keyFor(path, db);
      return store.has(k) ? { name: k, data: store.get(k)! } : null;
    }),
    listDocuments: vi.fn(
      async (path: string, _token?: string, _ps?: number, db?: string) =>
        docsUnder(path, db),
    ),
    extractDocId: vi.fn((name: string) => name.split('/').pop() || ''),
    docToObject: vi.fn((doc: Doc) => doc.data),
    authorizeOperator: vi.fn(),
  };

  const adminOperator: AuthenticatedOperator = {
    uid: 'admin-1',
    email: 'admin@veyra.io',
    username: 'Admin',
    role: 'Admin',
    permissions: [],
    authTokenForFirestore: 'sa-or-user-token',
  };

  const databaseUsageMock = {
    getDatabaseUsage: vi.fn(),
  };

  beforeEach(() => {
    store = new Map();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    service = new AnalyticsService(
      firebaseMock as unknown as GachaFirebaseService,
    );
    controller = new AnalyticsController(
      service,
      firebaseMock as unknown as GachaFirebaseService,
      databaseUsageMock as unknown as AnalyticsDatabaseUsageService,
    );
  });

  describe('analytics.helpers', () => {
    it('tính khóa ngày UTC+7, shiftDateKey, clampDays và toPercent chính xác', () => {
      // 2026-12-09T18:00:00.000Z => 2026-12-10 01:00 UTC+7
      const ms = Date.parse('2026-12-09T18:00:00.000Z');
      expect(getVietnamDateKey(ms)).toBe('2026-12-10');
      expect(shiftDateKey('2026-12-10', -2)).toBe('2026-12-08');
      expect(clampDays(3)).toBe(7);
      expect(clampDays(120)).toBe(60);
      expect(clampDays(undefined)).toBe(30);
      expect(toPercent(42, 115)).toBe(36.52);
      expect(toPercent(10, 0)).toBe(0);
      expect(normalizePlatformKey('WindowsPlayer')).toBe('pc');
      expect(normalizePlatformKey('WebGLPlayer')).toBe('web');
      expect(normalizePlatformKey('Android')).toBe('android');
      expect(normalizePlatformKey('iOS')).toBe('ios');
      expect(normalizePlatformKey('Console')).toBe('other');
    });

    it('chuẩn hóa Overview, DailyPoint và lọc DailySeries theo server', () => {
      const overview = normalizeOverview({
        TotalUsers: 124,
        ProviderBreakdown: { Email: 54, Google: 40, Guest: 30 },
        Engagement: { DAU: 42, WAU: 85, MAU: 115, StickinessDauMau: 36.52 },
        Playtime: {
          TotalPlaytimeSeconds: 185400,
          TotalPlaytimeHours: 51.5,
          TotalSessions: 640,
          TrackedUsersCount: 98,
          AvgPlaytimeMinutesPerUser: 31.5,
          AvgSessionMinutes: 4.8,
          TodayPlaytimeSeconds: 14200,
          TodayPlaytimeMinutes: 236.7,
          TodaySessions: 54,
          TodayAvgPlaytimeMinutesPerDau: 5.6,
        },
        PlatformBreakdown: { pc: 45, web: 15, android: 38, ios: 12, other: 2 },
        PlatformPlaytimeHours: { pc: 28.5, android: 18.2, web: 4.8 },
        Performance: {
          OverallAvgFps: 57.4,
          FpsTrackedUsersCount: 92,
          ByPlatform: {
            pc: { UsersCount: 45, FpsTrackedUsersCount: 40, PlaytimeHours: 28.5, AvgFps: 72.5 },
            android: { UsersCount: 38, FpsTrackedUsersCount: 34, PlaytimeHours: 18.2, AvgFps: 49.2 },
          },
        },
        Lifetime: { TotalGachaRolls: 1650, GoldEarned: 48500000 },
      });
      expect(overview?.TotalUsers).toBe(124);
      expect(overview?.Engagement.DAU).toBe(42);
      expect(overview?.Playtime.TotalPlaytimeHours).toBe(51.5);
      expect(overview?.Playtime.TodaySessions).toBe(54);
      expect(overview?.PlatformBreakdown.pc).toBe(45);
      expect(overview?.Performance.OverallAvgFps).toBe(57.4);
      expect(overview?.Performance.ByPlatform.pc.AvgFps).toBe(72.5);
      expect(overview?.Lifetime.TotalGachaRolls).toBe(1650);

      const d1 = normalizeDailyPoint('2026-12-09', {
        ActiveUsersCount: 40,
        TotalPlaytimeSeconds: 24000,
        TotalSessions: 80,
        FpsWeightedSum: 59400,
        FpsWeightSeconds: 1000,
        PlatformPlaytimeSeconds: { pc: 12000, android: 12000 },
        PlatformFps: {
          pc: { WeightedSum: 36000, WeightSeconds: 500 },
          android: { WeightedSum: 23400, WeightSeconds: 500 },
        },
        BattleWins: 120,
        ByServer: {
          'server-1': {
            ActiveUsersCount: 25,
            Events: 300,
            PlaytimeSeconds: 15000,
            Sessions: 50,
            BattleWins: 80,
            GachaRolls: 50,
            ArenaMatches: 12,
            ShopPurchases: 4,
          },
        },
      });
      expect(d1.TotalPlaytimeMinutes).toBe(400);
      expect(d1.AvgPlaytimeMinutesPerUser).toBe(10);
      expect(d1.AvgSessionMinutes).toBe(5);
      expect(d1.AvgFps).toBe(59.4);
      expect(d1.PlatformAvgFps.pc).toBe(72);
      expect(d1.PlatformAvgFps.android).toBe(46.8);
      expect(d1.PlatformPlaytimeSeconds.pc).toBe(12000);

      const filtered = filterDailySeriesByServer([d1], 'server-1');
      expect(filtered[0].ActiveUsersCount).toBe(25);
      expect(filtered[0].TotalEvents).toBe(300);
      expect(filtered[0].TotalPlaytimeSeconds).toBe(15000);
      expect(filtered[0].TotalPlaytimeMinutes).toBe(250);
      expect(filtered[0].TotalSessions).toBe(50);
      expect(filtered[0].AvgPlaytimeMinutesPerUser).toBe(10);
      expect(filtered[0].AvgSessionMinutes).toBe(5);
      expect(filtered[0].BattleWins).toBe(80);
      expect(filtered[0].GachaRolls).toBe(50);

      const emptySrv = filterDailySeriesByServer([d1], 'server-99');
      expect(emptySrv[0].ActiveUsersCount).toBe(0);
      expect(emptySrv[0].TotalPlaytimeSeconds).toBe(0);
    });

    it('làm giàu danh sách tướng từ HeroCatalog và phân loại lifecycle', () => {
      const heroMap = new Map([
        ['hero_hitomi', { name: 'Hitomi', image: '/hitomi.png' }],
      ]);
      const srv = normalizeServerSummary(
        'server-1',
        {
          PlayersCount: 10,
          HeroOwnership: { hero_hitomi: 10, hero_yuki: 4 },
          HeroFormationPickRate: { hero_hitomi: 8 },
          PlatformBreakdown: { pc: 6, android: 4 },
          AvgFps: 61.2,
          FpsTrackedPlayers: 8,
          FpsByPlatform: {
            pc: { UsersCount: 6, FpsTrackedUsersCount: 5, PlaytimeHours: 12.5, AvgFps: 68.4 },
          },
        },
        'Veyra 01',
        heroMap,
      );
      expect(srv.ServerName).toBe('Veyra 01');
      expect(srv.AvgFps).toBe(61.2);
      expect(srv.FpsByPlatform.pc.AvgFps).toBe(68.4);

      const segments = normalizeUserSegments(
        {
          PlatformCounts: { pc: 50, web: 10, android: 35, ios: 5, other: 0 },
          FpsDistribution: { '<30': 4, '30-45': 12, '45-60': 25, '60-90': 40, '90+': 9 },
        },
        new Map([['server-1', 'Veyra 01']]),
      );
      expect(segments?.PlatformCounts.pc).toBe(50);
      expect(segments?.FpsDistribution['60-90']).toBe(40);
      expect(srv.HeroOwnershipList[0]).toEqual({
        heroId: 'hero_hitomi',
        heroName: 'Hitomi',
        heroImage: '/hitomi.png',
        count: 10,
        ratePct: 100,
      });
      expect(srv.HeroOwnershipList[1].heroName).toBe('Yuki');

      const now = Date.parse('2026-12-09T12:00:00.000Z');
      expect(
        classifyLifecycleSegment({
          isBanned: true,
          createdMs: now,
          lastActiveMs: now,
          totalActions: 50,
          clearedStage13: true,
          nowMs: now,
        }),
      ).toBe('Banned');
      expect(
        classifyLifecycleSegment({
          isBanned: false,
          createdMs: now - 2 * 86_400_000,
          lastActiveMs: now,
          totalActions: 5,
          clearedStage13: false,
          nowMs: now,
        }),
      ).toBe('New7d');
      expect(
        classifyLifecycleSegment({
          isBanned: false,
          createdMs: now - 20 * 86_400_000,
          lastActiveMs: now - 10 * 86_400_000,
          totalActions: 5,
          clearedStage13: false,
          nowMs: now,
        }),
      ).toBe('AtRisk7to14d');
    });
  });

  describe('AnalyticsService.getDashboard', () => {
    beforeEach(() => {
      store.set('GameConfig/ServerList', {
        'server-1': { Name: 'Veyra 01', Status: 'Normal' },
        'server-2': { Name: 'Veyra 02', Status: 'New' },
      });
      store.set('Characters/char_hitomi', {
        heroId: 'hero_hitomi',
        name: 'Hitomi',
        image: 'https://cdn.veyra.io/hitomi.png',
      });
    });

    it('đọc đầy đủ snapshot, làm giàu tên server/tướng và dùng RAM cache', async () => {
      const todayKey = getVietnamDateKey(Date.now());
      store.set('Analytics/Overview', {
        TotalUsers: 120,
        Engagement: { DAU: 45, WAU: 80, MAU: 110 },
      });
      store.set('Analytics/UserSegments', {
        Lifecycle: { New7d: 20, ActiveCore: 60 },
        TopCombatPower: [
          {
            Uid: 'u1',
            Username: 'chihuy1',
            InGameName: 'Arthur',
            ServerId: 'server-1',
            Level: 30,
            TotalCombatPower: 95000,
          },
        ],
      });
      store.set('Analytics/Funnels', {
        TotalAccounts: 120,
        Steps: [
          {
            Key: 'account_created',
            Label: 'Tạo tài khoản',
            Count: 120,
            ConversionFromStart: 100,
            ConversionFromPrev: 100,
          },
        ],
      });
      store.set('Analytics/Servers/Items/server-1', {
        ServerId: 'server-1',
        PlayersCount: 100,
        HeroOwnership: { hero_hitomi: 80 },
      });
      store.set('Analytics/Servers/Items/server-2', {
        ServerId: 'server-2',
        PlayersCount: 20,
      });
      store.set('Analytics/Retention/Cohorts/2026-12-08', {
        SignupDate: '2026-12-08',
        CohortSize: 10,
        D1Count: 6,
        D1Rate: 60,
      });
      store.set(`Analytics/Daily/Days/${todayKey}`, {
        Date: todayKey,
        ActiveUsersCount: 45,
        ByServer: {
          'server-1': { ActiveUsersCount: 35, Events: 200 },
        },
      });

      const res = await service.getDashboard(adminOperator, 'user-id-token', {
        days: 7,
      });

      expect(res.hasData).toBe(true);
      expect(res.rebuiltAutomatically).toBe(false);
      expect(res.overview?.TotalUsers).toBe(120);
      expect(res.servers['server-1'].ServerName).toBe('Veyra 01');
      expect(res.servers['server-1'].HeroOwnershipList[0].heroName).toBe(
        'Hitomi',
      );
      expect(res.userSegments?.TopCombatPower[0].ServerName).toBe('Veyra 01');
      expect(res.dailySeries).toHaveLength(7);
      expect(res.retentionCohorts).toHaveLength(1);

      // Lần 2 dùng RAM cache, không gọi getDocument thêm
      const callsBefore = firebaseMock.getDocument.mock.calls.length;
      const cached = await service.getDashboard(adminOperator, 'user-id-token', {
        days: 7,
      });
      expect(cached.overview?.TotalUsers).toBe(120);
      expect(firebaseMock.getDocument.mock.calls.length).toBe(callsBefore);

      // Lọc theo server-1
      const srvFiltered = await service.getDashboard(
        adminOperator,
        'user-id-token',
        { days: 7, serverId: 'server-1' },
      );
      expect(Object.keys(srvFiltered.servers)).toEqual(['server-1']);
      expect(srvFiltered.dailySeries[6].ActiveUsersCount).toBe(35);
    });

    it('tự động gọi rebuildGameAnalytics bằng rawUserIdToken khi thiếu dữ liệu và fallback an toàn khi lỗi', async () => {
      const fetchMock = vi.fn().mockRejectedValue(new Error('Network down'));
      vi.stubGlobal('fetch', fetchMock);

      const res = await service.getDashboard(adminOperator, 'raw-firebase-jwt', {
        days: 7,
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith(
        'https://asia-southeast1-valkyria-of-verya.cloudfunctions.net/rebuildGameAnalytics',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer raw-firebase-jwt',
          }),
        }),
      );
      expect(res.hasData).toBe(false);
      expect(res.warningMessage).toBeTruthy();
    });

    it('từ chối serverId sai định dạng', async () => {
      await expect(
        service.getDashboard(adminOperator, 'token', {
          serverId: 'INVALID_SERVER!',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('AnalyticsService.rebuildAnalytics', () => {
    it('gửi yêu cầu tổng hợp với Bearer rawUserIdToken và xóa cache', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        text: async () => JSON.stringify({ result: { success: true } }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await service.rebuildAnalytics(
        adminOperator,
        'user-jwt-123',
        'server-1',
      );
      expect(res.success).toBe(true);
      expect(res.message).toContain('server-1');
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('rebuildGameAnalytics'),
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer user-jwt-123',
          }),
          body: JSON.stringify({ data: { serverId: 'server-1' } }),
        }),
      );
    });

    it('ném ServiceUnavailableException khi thiếu token', async () => {
      await expect(
        service.rebuildAnalytics(adminOperator, '', ''),
      ).rejects.toThrow(ServiceUnavailableException);
    });
  });

  describe('AnalyticsService.getPlayerAnalyticsDetail', () => {
    it('tổng hợp đầy đủ hồ sơ, tiến độ và 34 trường Stats từ shard server', async () => {
      store.set('GameConfig/ServerList', {
        'server-1': { Name: 'Veyra 01', Status: 'Normal' },
      });
      store.set('Users/player-1', {
        UserId: 'player-1',
        Username: 'ChiHuyA',
        Email: 'a@veyra.io',
        Provider: 'Google',
        Role: 'player',
        Status: 'active',
        IsBanned: false,
        CreatedAt: '2026-11-01T00:00:00.000Z',
        LastLogin: new Date().toISOString(),
        LastServerId: 'server-1',
      });
      store.set('server-1|Users/player-1/UserData/Profile', {
        InGameName: 'ValkyriaA',
        Level: 28,
        TotalCombatPower: 82500,
      });
      store.set('server-1|Users/player-1/UserData/Wallet', {
        Gold: 150000,
        Gems: 1200,
        Energy: 95,
        MaxEnergy: 120,
      });
      store.set('server-1|Users/player-1/UserData/Progress', {
        MaxStage: '2-4',
        StarsWon: { '1-1': 3, '1-2': 3, '1-3': 2 },
        CompletedTutorials: ['tut_01_intro_sample', 'tut_02_battle_combat'],
      });
      store.set('server-1|Users/player-1/UserData/Stats', {
        TotalActions: 42,
        BattleStarts: 20,
        BattleWins: 18,
        TotalGachaRolls: 30,
        ArenaMatches: 10,
        ArenaWins: 7,
        TotalGoldEarned: 500000,
        TotalPlaytimeSeconds: 5400,
        TotalSessions: 6,
        LongestSessionSeconds: 1800,
        TodayPlaytimeSeconds: 900,
        TodayPlaytimeDate: getVietnamDateKey(Date.now()),
        LastPlatform: 'Android',
        PlatformsUsed: ['android', 'pc'],
        PlaytimeByPlatform: { android: 3600, pc: 1800 },
        AvgFps: 56.8,
        LastFps: 59.5,
        FpsWeightedSum: 272640,
        FpsWeightSeconds: 4800,
        FpsByPlatform: {
          android: { WeightedSum: 144000, WeightSeconds: 3000, AvgFps: 48.0, LastFps: 52.0 },
          pc: { WeightedSum: 128640, WeightSeconds: 1800, AvgFps: 71.5, LastFps: 72.0 },
        },
        LastActiveAt: new Date().toISOString(),
      });
      store.set('server-1|Users/player-1/UserData/Heroes', {
        hero_hitomi: { HeroId: 'hero_hitomi', Level: 28 },
        hero_yuki: { HeroId: 'hero_yuki', Level: 25 },
      });
      store.set('server-1|Users/player-1/UserData/Equipments', {
        eq_1: { TemplateId: 'sword_01' },
      });

      const detail = await service.getPlayerAnalyticsDetail(
        adminOperator,
        'player-1',
      );

      expect(detail.serverId).toBe('server-1');
      expect(detail.serverName).toBe('Veyra 01');
      expect(detail.analyticsMeta.lifecycleSegment).toBe('ActiveCore');
      expect(detail.analyticsMeta.clearedStagesCount).toBe(3);
      expect(detail.analyticsMeta.totalStars).toBe(8);
      expect(detail.analyticsMeta.heroCount).toBe(2);
      expect(detail.analyticsMeta.equipCount).toBe(1);
      expect(detail.analyticsMeta.totalPlaytimeMinutes).toBe(90);
      expect(detail.analyticsMeta.totalSessions).toBe(6);
      expect(detail.analyticsMeta.avgSessionMinutes).toBe(15);
      expect(detail.analyticsMeta.longestSessionMinutes).toBe(30);
      expect(detail.analyticsMeta.todayPlaytimeMinutes).toBe(15);
      expect(detail.analyticsMeta.lastPlatform).toBe('android');
      expect(detail.analyticsMeta.platformsUsed).toEqual(['android', 'pc']);
      expect(detail.analyticsMeta.avgFps).toBe(56.8);
      expect(detail.analyticsMeta.lastFps).toBe(59.5);
      expect(detail.analyticsMeta.avgFpsByPlatform.pc).toBe(71.5);
      expect(detail.stats.LastPlatform).toBe('android');
      expect(detail.stats.TotalActions).toBe(42);
      expect(detail.stats.TotalGachaRolls).toBe(30);
      expect(detail.stats.TotalGoldEarned).toBe(500000);
    });

    it('ném NotFoundException nếu không tìm thấy người chơi và BadRequestException nếu uid rỗng', async () => {
      await expect(
        service.getPlayerAnalyticsDetail(adminOperator, ''),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.getPlayerAnalyticsDetail(adminOperator, 'missing-uid'),
      ).rejects.toThrow(NotFoundException);

      store.set('Users/admin-1', {
        UserId: 'admin-1',
        Username: 'Admin',
        Role: 'Admin',
      });
      store.set('Users/manager-1', {
        UserId: 'manager-1',
        Username: 'Manager',
        Role: 'Manager',
      });

      await expect(
        service.getPlayerAnalyticsDetail(adminOperator, 'admin-1'),
      ).rejects.toThrow(NotFoundException);
      await expect(
        service.getPlayerAnalyticsDetail(adminOperator, 'manager-1'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('AnalyticsController RBAC', () => {
    it('kiểm tra authorizeOperator với đúng nhóm quyền analytics_reports', async () => {
      firebaseMock.authorizeOperator.mockRejectedValueOnce(
        new ForbiddenException('Không có quyền'),
      );

      await expect(
        controller.getDashboard('Bearer mgr-token', '30'),
      ).rejects.toThrow(ForbiddenException);

      expect(firebaseMock.authorizeOperator).toHaveBeenCalledWith(
        'Bearer mgr-token',
        expect.objectContaining({
          permissionGroupId: 'analytics_reports',
          requiredAnyPermissions: [
            'analytics.overview.view',
            'analytics.gameplay.view',
            'analytics.retention.view',
          ],
        }),
      );
    });

    it('endpoint database-usage bắt buộc quyền adminOnly', async () => {
      firebaseMock.authorizeOperator.mockRejectedValueOnce(
        new ForbiddenException('Admin only'),
      );

      await expect(
        controller.getDatabaseUsage('Bearer mgr-token', '7', 'false'),
      ).rejects.toThrow(ForbiddenException);

      expect(firebaseMock.authorizeOperator).toHaveBeenCalledWith(
        'Bearer mgr-token',
        { adminOnly: true },
      );
    });
  });
});

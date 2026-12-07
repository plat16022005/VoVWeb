import { BadRequestException } from '@nestjs/common';
import { GachaFirebaseService } from '../gacha/gacha-firebase.service.js';
import { PlayerDataService } from '../player-data/player-data.service.js';
import {
  LeaderboardService,
  formatLeaderboardNumber,
  formatSummaryDoc,
  mapArenaDoc,
  normalizeLeaderboardCategory,
} from './leaderboard.service.js';

type Doc = { name: string; data: Record<string, unknown> };

describe('LeaderboardService', () => {
  let service: LeaderboardService;
  let store: Map<string, Record<string, unknown>>;
  let verifyTokenResult: { uid: string; email: string; idToken: string } | null;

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
    verifyFirebaseIdToken: vi.fn(async (header?: string) => {
      if (!header || !verifyTokenResult) {
        throw new Error('Unauthorized');
      }
      return verifyTokenResult;
    }),
    getPublicOrServiceToken: vi.fn(async () => 'public-token'),
    getDocument: vi.fn(async (path: string, _token?: string, db?: string) => {
      const k = keyFor(path, db);
      return store.has(k) ? { name: k, data: store.get(k)! } : null;
    }),
    listDocuments: vi.fn(
      async (path: string, _token?: string, _ps?: number, db?: string) =>
        docsUnder(path, db),
    ),
    runQuery: vi.fn(
      async (
        parent: string,
        q: {
          from: Array<{ collectionId: string }>;
          orderBy?: Array<{
            field: { fieldPath: string };
            direction?: 'ASCENDING' | 'DESCENDING';
          }>;
          limit?: number;
        },
        _token?: string,
        db?: string,
      ) => {
        const coll = q.from[0].collectionId;
        const rows = docsUnder(parent ? `${parent}/${coll}` : coll, db);
        const order = q.orderBy?.[0];
        if (order) {
          const field = order.field.fieldPath;
          const dir = order.direction === 'ASCENDING' ? 1 : -1;
          rows.sort(
            (a, b) =>
              ((Number(a.data[field]) || 0) - (Number(b.data[field]) || 0)) *
              dir,
          );
        }
        return q.limit ? rows.slice(0, q.limit) : rows;
      },
    ),
    extractDocId: vi.fn((name: string) => name.split('/').pop() || ''),
    docToObject: vi.fn((doc: Doc) => doc.data),
  };

  const playerDataMock = {
    getRegisteredServers: vi.fn(async () => [
      { ServerId: 'server-1', Name: 'Veyra 01', Status: 'Normal' },
      { ServerId: 'server-2', Name: 'Veyra 02', Status: 'New' },
    ]),
  };

  beforeEach(() => {
    store = new Map();
    verifyTokenResult = null;
    vi.clearAllMocks();

    store.set('HeroConfigs/hero_hitomi', {
      HeroId: 'hero_hitomi',
      HeroName: 'Hitomi',
    });
    store.set('HeroConfigs/hero_hitomi/Profile/info', {
      Image: 'https://cdn.test/hitomi.png',
    });
    store.set('HeroConfigs/hero_elena', {
      HeroId: 'hero_elena',
      HeroName: 'Elena',
    });
    store.set('HeroConfigs/hero_elena/Profile/info', {
      Image: 'https://cdn.test/elena.png',
    });

    service = new LeaderboardService(
      firebaseMock as unknown as GachaFirebaseService,
      playerDataMock as unknown as PlayerDataService,
    );
  });

  it('chuẩn hóa category và định dạng số chính xác', () => {
    expect(normalizeLeaderboardCategory('LEVEL')).toBe('level');
    expect(normalizeLeaderboardCategory('unknown')).toBe('combat_power');
    expect(formatLeaderboardNumber(125400)).toBe('125,400');
  });

  it('trả danh sách máy chủ và cache trên RAM', async () => {
    const first = await service.getServers();
    const second = await service.getServers();
    expect(first.servers).toEqual([
      { serverId: 'server-1', name: 'Veyra 01', status: 'Normal' },
      { serverId: 'server-2', name: 'Veyra 02', status: 'New' },
    ]);
    expect(second.servers).toHaveLength(2);
    expect(playerDataMock.getRegisteredServers).toHaveBeenCalledTimes(1);
  });

  it('từ chối serverId không hợp lệ hoặc chưa đăng ký', async () => {
    await expect(
      service.getLeaderboard(undefined, { serverId: '../Users' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.getLeaderboard(undefined, { serverId: 'server-99' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('đọc từ Cache_{category} khi còn hạn, gắn ảnh tướng và ẩn userId', async () => {
    store.set('server-1|Leaderboards/Cache_combat_power', {
      category: 'combat_power',
      updatedAtMs: Date.now() - 10_000,
      updatedAtUtc: '2026-12-07T02:00:00.000Z',
      totalPlayers: 42,
      rawEntries: [
        {
          rank: 1,
          userId: 'uid_secret_1',
          playerName: 'ChiHuyTop1',
          level: 70,
          avatarHeroId: 'hero_hitomi',
          primaryScore: 950000,
          secondaryScore: 70,
          metricDisplay: '950,000',
          subtitleText: 'Cấp 70 · Ải 5-10 · ★ 90 Sao',
        },
      ],
    });

    const res = await service.getLeaderboard(undefined, {
      category: 'combat_power',
    });

    expect(res.serverId).toBe('server-1');
    expect(res.serverName).toBe('Veyra 01');
    expect(res.totalPlayers).toBe(42);
    expect(res.requiresAuth).toBe(false);
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0].avatarImage).toBe('https://cdn.test/hitomi.png');
    expect(res.entries[0]).not.toHaveProperty('userId');
    expect(res.entries[0]).not.toHaveProperty('_uid');
    expect(firebaseMock.runQuery).not.toHaveBeenCalled();

    // Lần gọi thứ 2 dùng RAM cache
    await service.getLeaderboard(undefined, { category: 'combat_power' });
    expect(firebaseMock.getDocument).toHaveBeenCalledTimes(3); // 1 Cache + 2 Hero Profile/info ở lần đầu
  });

  it('truy vấn Summary/Rankings khi cache hết hạn và lọc Valkyria hợp lệ', async () => {
    store.set('server-2|Leaderboards/Cache_strongest_valkyria', {
      updatedAtMs: Date.now() - 500_000,
      rawEntries: [],
    });
    store.set('server-2|Leaderboards/Summary', { totalSynced: 15 });
    store.set('server-2|Leaderboards/Summary/Rankings/u1', {
      UserId: 'u1',
      PlayerName: 'CommanderA',
      Level: 60,
      HasBestHero: true,
      BestHeroId: 'hero_elena',
      BestHeroName: 'Elena',
      BestHeroCp: 320000,
      BestHeroLevel: 60,
      BestHeroStar: 5,
      BestHeroQuality: 4,
      BestHeroSortKey: 320000005060,
    });
    store.set('server-2|Leaderboards/Summary/Rankings/u2', {
      UserId: 'u2',
      PlayerName: 'CommanderNoHero',
      Level: 10,
      HasBestHero: false,
      BestHeroCp: 0,
      BestHeroSortKey: 0,
    });

    const res = await service.getLeaderboard(undefined, {
      serverId: 'server-2',
      category: 'strongest_valkyria',
    });

    expect(res.totalPlayers).toBe(15);
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0]).toMatchObject({
      rank: 1,
      playerName: 'CommanderA',
      heroId: 'hero_elena',
      heroName: 'Elena',
      heroStar: 5,
      heroQuality: 4,
      avatarImage: 'https://cdn.test/elena.png',
      metricDisplay: '320,000',
    });
  });

  it('đọc Đấu Trường Arena theo Rank tăng dần và lấy AvatarHeroId từ ArenaTeam', async () => {
    store.set('server-1|Leaderboards/Arena/Rankings/u_arena', {
      UserId: 'u_arena',
      InGameName: 'ArenaKing',
      Level: 65,
      Rank: 1,
      ArenaCombatPower: 480000,
      Wins: 25,
      Losses: 2,
      ArenaTeam: [{ HeroId: 'hero_elena' }],
    });

    const res = await service.getLeaderboard(undefined, {
      serverId: 'server-1',
      category: 'arena',
    });

    expect(res.entries).toHaveLength(1);
    expect(res.entries[0]).toMatchObject({
      rank: 1,
      playerName: 'ArenaKing',
      avatarHeroId: 'hero_elena',
      avatarImage: 'https://cdn.test/elena.png',
      metricDisplay: 'Hạng #1',
      wins: 25,
      losses: 2,
    });
  });

  it('đánh dấu isCurrentUser và trả myEntry ngoài Top khi người chơi đã đăng nhập', async () => {
    verifyTokenResult = {
      uid: 'u_outside',
      email: 'player@veyra.game',
      idToken: 'tok',
    };
    store.set('server-1|Leaderboards/Cache_level', {
      category: 'level',
      updatedAtMs: Date.now() - 5_000,
      updatedAtUtc: '2026-12-07T02:00:00.000Z',
      totalPlayers: 60,
      rawEntries: [
        {
          rank: 1,
          userId: 'u_top',
          playerName: 'TopOne',
          level: 70,
          primaryScore: 70,
          secondaryScore: 500000,
          metricDisplay: 'Lv.70',
          subtitleText: 'EXP 9,000 · Lực chiến 500,000',
        },
      ],
    });
    store.set('server-1|Leaderboards/Summary/Rankings/u_outside', {
      UserId: 'u_outside',
      PlayerName: 'MeOutside',
      Level: 12,
      Exp: 350,
      CombatPower: 18000,
      LevelSortKey: 12000018000,
    });

    const res = await service.getLeaderboard('Bearer valid-jwt', {
      serverId: 'server-1',
      category: 'level',
      limit: 1,
    });

    expect(res.entries).toHaveLength(1);
    expect(res.entries[0].isCurrentUser).toBe(false);
    expect(res.myEntry).toMatchObject({
      rank: 0,
      playerName: 'MeOutside',
      metricDisplay: 'Lv.12',
      isCurrentUser: true,
    });
  });

  it('trả requiresAuth=true khi thiếu quyền đọc mà không cache lỗi', async () => {
    firebaseMock.getDocument.mockRejectedValueOnce(
      new Error('Missing or insufficient permissions (403)'),
    );
    const blocked = await service.getLeaderboard(undefined, {
      serverId: 'server-1',
      category: 'story',
    });
    expect(blocked.requiresAuth).toBe(true);
    expect(blocked.entries).toEqual([]);

    // Lần gọi sau vẫn thử lại bình thường (không cache lỗi)
    store.set('server-1|Leaderboards/Summary/Rankings/u_story', {
      UserId: 'u_story',
      PlayerName: 'StoryHero',
      Level: 40,
      StageLabel: '3-8',
      StageOrder: 3008,
      TotalStars: 45,
      ClearedCount: 18,
      StorySortKey: 3008000450000,
    });
    const ok = await service.getLeaderboard(undefined, {
      serverId: 'server-1',
      category: 'story',
    });
    expect(ok.requiresAuth).toBe(false);
    expect(ok.entries).toHaveLength(1);
    expect(ok.entries[0].metricDisplay).toBe('Ải 3-8');
  });

  it('formatSummaryDoc & mapArenaDoc xử lý đầy đủ giá trị mặc định', () => {
    const sum = formatSummaryDoc({}, 3, 'combat_power');
    expect(sum.rank).toBe(3);
    expect(sum.playerName).toBe('Valkyrie');
    expect(sum.avatarHeroId).toBe('hero_hitomi');

    const arena = mapArenaDoc('uid_a', {});
    expect(arena._uid).toBe('uid_a');
    expect(arena.metricDisplay).toBe('Hạng #1');
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  analyticsService,
  buildDailyAnalyticsCsv,
  buildDatabaseUsageCsv,
  findBiggestFunnelDropoff,
  formatCompactNumber,
  formatDurationMinutes,
  formatFps,
  formatPercent,
  getEquipmentRarityLabel,
  getFpsBucketMeta,
  getLifecycleMeta,
  getPlatformLabel,
  getPlaytimeBucketLabel,
  getRetentionCellClass,
  getTutorialStepLabel,
} from "./analytics.service";

const { mockGetIdToken } = vi.hoisted(() => ({
  mockGetIdToken: vi.fn(async () => "mock-firebase-id-token"),
}));

vi.mock("@/lib/firebase", () => ({
  auth: {
    currentUser: {
      uid: "admin-1",
      getIdToken: mockGetIdToken,
    },
  },
}));

describe("analytics.service", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("định dạng số gọn, phần trăm và nhãn phân khúc/tutorial/trang bị chính xác", () => {
    expect(formatCompactNumber(48_500_000)).toBe("48.5M");
    expect(formatCompactNumber(92_000)).toBe("92K");
    expect(formatCompactNumber(1520)).toBe("1.520");

    expect(formatPercent(36.52)).toBe("36.52%");
    expect(formatPercent(null)).toBe("—");
    expect(formatPercent(undefined)).toBe("—");

    expect(getLifecycleMeta("ActiveCore").label).toBe("Cốt Lõi Hoạt Động");
    expect(getLifecycleMeta("AtRisk7to14d").label).toContain("Nguy Cơ Rời Bỏ");

    expect(getTutorialStepLabel("tut_08_gacha_x10_yuki_finale")).toContain(
      "Yuki"
    );
    expect(getEquipmentRarityLabel(4).label).toBe("Vàng");
    expect(getRetentionCellClass(null)).toContain("text-slate-600");
    expect(getRetentionCellClass(55)).toContain("emerald");

    expect(formatDurationMinutes(0)).toBe("0 phút");
    expect(formatDurationMinutes(45.5)).toBe("45.5 phút");
    expect(formatDurationMinutes(125)).toBe("2g 05p");
    expect(formatDurationMinutes(3090)).toBe("51.5 giờ");
    expect(getPlaytimeBucketLabel("1-5h")).toBe("1 – 5 giờ");

    expect(getPlatformLabel("pc")).toBe("PC");
    expect(getPlatformLabel("android")).toBe("Android");
    expect(getPlatformLabel("")).toBe("Chưa rõ");
    expect(formatFps(59.44)).toBe("59.4 FPS");
    expect(formatFps(0)).toBe("Chưa có dữ liệu");
    expect(getFpsBucketMeta("60-90").label).toContain("60 – 90 FPS");
  });

  it("tìm đúng bước rớt tỷ lệ lớn nhất trên phễu và tạo CSV có BOM UTF-8", () => {
    const drop = findBiggestFunnelDropoff([
      {
        Key: "s1",
        Label: "Tạo tài khoản",
        Count: 100,
        ConversionFromStart: 100,
        ConversionFromPrev: 100,
      },
      {
        Key: "s2",
        Label: "Vào máy chủ",
        Count: 80,
        ConversionFromStart: 80,
        ConversionFromPrev: 80,
      },
      {
        Key: "s3",
        Label: "Vượt ải 1-1",
        Count: 40,
        ConversionFromStart: 40,
        ConversionFromPrev: 50,
      },
    ]);

    expect(drop).toEqual({
      fromLabel: "Vào máy chủ",
      toLabel: "Vượt ải 1-1",
      dropCount: 40,
      dropRatePct: 50,
    });

    const csv = buildDailyAnalyticsCsv([
      {
        Date: "2026-12-09",
        ActiveUsersCount: 42,
        LoginCount: 60,
        NewUsersCount: 5,
        GuestLinkedCount: 2,
        TotalEvents: 350,
        TotalPlaytimeSeconds: 18000,
        TotalPlaytimeMinutes: 300,
        TotalSessions: 30,
        AvgPlaytimeMinutesPerUser: 7.1,
        AvgSessionMinutes: 10,
        AvgFps: 58.6,
        PlatformPlaytimeSeconds: { pc: 10000, web: 2000, android: 6000, ios: 0, other: 0 },
        PlatformAvgFps: { pc: 65.2, web: 52.0, android: 48.5, ios: 0, other: 0 },
        BattleStarts: 120,
        BattleWins: 95,
        ChapterChestClaims: 10,
        ArenaMatches: 30,
        ArenaWins: 18,
        GachaRolls: 80,
        GachaTenPulls: 6,
        HeroUpgrades: 25,
        EquipEnhances: 15,
        ShopPurchases: 12,
        GiftcodeRedemptions: 8,
        MailClaims: 20,
        Economy: {
          GoldEarned: 500000,
          GoldSpent: 200000,
          GemsEarned: 1500,
          GemsSpent: 900,
          EnergySpent: 600,
        },
        ByServer: {},
      },
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("2026-12-09");
    expect(csv).toContain("Tổng thời gian chơi (phút)");
    expect(csv).toContain("FPS trung bình");
    expect(csv).toContain('"58.6"');
    expect(csv).toContain('"300"');
    expect(csv).toContain('"42"');
    expect(csv).toContain('"500000"');
  });

  it("gọi đúng endpoints /analytics/dashboard, /analytics/rebuild và /analytics/players/:uid", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        text: async () =>
          JSON.stringify({
            days: 14,
            serverFilter: "server-1",
            availableServers: [],
            hasData: true,
            rebuiltAutomatically: false,
            warningMessage: null,
            overview: null,
            userSegments: null,
            funnel: null,
            servers: {},
            dailySeries: [],
            retentionCohorts: [],
            fetchedAt: "2026-12-09T16:00:00.000Z",
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () =>
          JSON.stringify({
            success: true,
            message: "OK",
            rebuiltAt: "2026-12-09T16:00:00.000Z",
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () =>
          JSON.stringify({
            targetUid: "u-1",
            serverId: "server-1",
          }),
      });
    vi.stubGlobal("fetch", fetchMock);

    await analyticsService.getDashboard({
      days: 14,
      serverId: "server-1",
      forceRefresh: true,
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        "/analytics/dashboard?days=14&serverId=server-1&refresh=true"
      ),
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({
          Authorization: "Bearer mock-firebase-id-token",
        }),
      })
    );

    await analyticsService.rebuildAnalytics("server-1");
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("/analytics/rebuild"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ serverId: "server-1" }),
      })
    );

    await analyticsService.getPlayerAnalyticsDetail("u-1", "server-1");
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining("/analytics/players/u-1?serverId=server-1"),
      expect.objectContaining({ method: "GET" })
    );
  });

  it("gọi endpoint /analytics/database-usage và xuất CSV lưu lượng chuẩn UTF-8 BOM", async () => {
    const mockUsagePayload = {
      available: true,
      statusCode: "OK" as const,
      message: null,
      days: 7,
      granularity: "day" as const,
      today: { Reads: 1200, Writes: 300, Deletes: 15, TotalOps: 1515 },
      periodTotal: { Reads: 8000, Writes: 2100, Deletes: 90, TotalOps: 10190 },
      dailyAverage: { Reads: 1143, Writes: 300, Deletes: 13, TotalOps: 1456 },
      peakPoint: {
        Key: "2026-12-15",
        Label: "15/12",
        Reads: 1200,
        Writes: 300,
        Deletes: 15,
        TotalOps: 1515,
      },
      dailyQuotaReference: { Reads: 50000, Writes: 20000, Deletes: 20000 },
      series: [
        {
          Key: "2026-12-15",
          Label: "15/12",
          Reads: 1200,
          Writes: 300,
          Deletes: 15,
          TotalOps: 1515,
        },
      ],
      byDatabase: [],
      fetchedAt: "2026-12-15T03:00:00.000Z",
      cached: false,
    };

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify(mockUsagePayload),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await analyticsService.getDatabaseUsage({
      days: 14,
      forceRefresh: true,
    });
    expect(res.today.Reads).toBe(1200);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/analytics/database-usage?days=14&refresh=true"),
      expect.objectContaining({ method: "GET" })
    );

    const csv = buildDatabaseUsageCsv(mockUsagePayload);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Lượt Đọc");
    expect(csv).toContain('"2026-12-15"');
    expect(csv).toContain('"1515"');
  });
});

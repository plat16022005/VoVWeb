import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import AnalyticsDashboardContent from "./AnalyticsDashboardContent";
import type { AnalyticsDashboardResponse } from "@/services/analytics.service";

const {
  mockGetDashboard,
  mockRebuildAnalytics,
  mockGetPlayerDetail,
  mockGetDatabaseUsage,
} = vi.hoisted(() => ({
  mockGetDashboard: vi.fn(),
  mockRebuildAnalytics: vi.fn(),
  mockGetPlayerDetail: vi.fn(),
  mockGetDatabaseUsage: vi.fn(),
}));

vi.mock("@/services/audio.service", () => ({
  soundEngine: {
    playClick: vi.fn(),
  },
}));

vi.mock("@/services/analytics.service", async () => {
  const actual = await vi.importActual<
    typeof import("@/services/analytics.service")
  >("@/services/analytics.service");
  return {
    ...actual,
    analyticsService: {
      getDashboard: (...args: unknown[]) => mockGetDashboard(...args),
      rebuildAnalytics: (...args: unknown[]) => mockRebuildAnalytics(...args),
      getPlayerAnalyticsDetail: (...args: unknown[]) =>
        mockGetPlayerDetail(...args),
      getDatabaseUsage: (...args: unknown[]) => mockGetDatabaseUsage(...args),
    },
  };
});

const MOCK_DASHBOARD: AnalyticsDashboardResponse = {
  days: 30,
  serverFilter: "",
  availableServers: [
    { serverId: "server-1", name: "Veyra-01", status: "Normal" },
  ],
  hasData: true,
  rebuiltAutomatically: false,
  warningMessage: null,
  fetchedAt: "2026-12-09T16:00:00.000Z",
  overview: {
    TotalUsers: 124,
    ProviderBreakdown: { Email: 54, Google: 40, Guest: 30, Other: 0 },
    PlatformBreakdown: { pc: 55, web: 12, android: 40, ios: 15, other: 2 },
    PlatformPlaytimeHours: { pc: 28.5, web: 3.2, android: 15.8, ios: 3.8, other: 0.2 },
    GuestLinkedCount: 12,
    GuestConversionRate: 75.81,
    RoleBreakdown: { player: 121, admin: 1, manager: 2 },
    ActiveCount: 122,
    BannedCount: 2,
    BanRate: 1.61,
    NewUsers: { Today: 5, Last7d: 28, Last30d: 95 },
    Engagement: {
      DAU: 42,
      WAU: 85,
      MAU: 115,
      StickinessDauMau: 36.52,
      StickinessDauWau: 49.41,
    },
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
    Performance: {
      OverallAvgFps: 59.4,
      FpsTrackedUsersCount: 95,
      ByPlatform: {
        pc: { UsersCount: 55, FpsTrackedUsersCount: 48, PlaytimeHours: 28.5, AvgFps: 72.1 },
        web: { UsersCount: 12, FpsTrackedUsersCount: 9, PlaytimeHours: 3.2, AvgFps: 51.4 },
        android: { UsersCount: 40, FpsTrackedUsersCount: 30, PlaytimeHours: 15.8, AvgFps: 47.8 },
        ios: { UsersCount: 15, FpsTrackedUsersCount: 7, PlaytimeHours: 3.8, AvgFps: 56.2 },
        other: { UsersCount: 2, FpsTrackedUsersCount: 1, PlaytimeHours: 0.2, AvgFps: 44.0 },
      },
    },
    Lifetime: {
      TotalLogins: 512,
      TotalPlaytimeSeconds: 185400,
      TotalSessions: 640,
      GuestLinkedCount: 12,
      TotalBattleStarts: 1840,
      TotalBattleWins: 1520,
      TotalArenaMatches: 420,
      TotalGachaRolls: 1650,
      TotalShopPurchases: 215,
      TotalGiftcodeRedemptions: 98,
      TotalMailClaims: 310,
      GoldEarned: 48500000,
      GoldSpent: 22100000,
      GemsEarned: 92000,
      GemsSpent: 78000,
      EnergySpent: 9200,
    },
    Operations: {
      TotalTickets: 18,
      OpenTickets: 3,
      ActiveGiftcodes: 4,
      TotalGiftcodeRedemptions: 98,
      ServerCount: 2,
    },
    LastRebuildAt: "2026-12-09T16:00:00.000Z",
    UpdatedAt: "2026-12-09T16:00:00.000Z",
  },
  dailySeries: [
    {
      Date: "2026-12-09",
      ActiveUsersCount: 42,
      LoginCount: 68,
      NewUsersCount: 5,
      GuestLinkedCount: 2,
      TotalEvents: 420,
      TotalPlaytimeSeconds: 14200,
      TotalPlaytimeMinutes: 236.7,
      TotalSessions: 54,
      AvgPlaytimeMinutesPerUser: 5.6,
      AvgSessionMinutes: 4.4,
      AvgFps: 59.4,
      PlatformPlaytimeSeconds: { pc: 8000, web: 1200, android: 4000, ios: 1000, other: 0 },
      PlatformAvgFps: { pc: 72.1, web: 51.4, android: 47.8, ios: 56.2, other: 0 },
      BattleStarts: 150,
      BattleWins: 125,
      ChapterChestClaims: 12,
      ArenaMatches: 35,
      ArenaWins: 21,
      GachaRolls: 110,
      GachaTenPulls: 8,
      HeroUpgrades: 30,
      EquipEnhances: 22,
      ShopPurchases: 14,
      GiftcodeRedemptions: 9,
      MailClaims: 25,
      Economy: {
        GoldEarned: 1500000,
        GoldSpent: 600000,
        GemsEarned: 3200,
        GemsSpent: 2100,
        EnergySpent: 450,
      },
      ByServer: {},
    },
  ],
  servers: {
    "server-1": {
      ServerId: "server-1",
      ServerName: "Veyra-01",
      PlayersCount: 100,
      Active24h: 35,
      Active7d: 72,
      Active30d: 95,
      AvgLevel: 18.5,
      MaxLevel: 45,
      AvgCombatPower: 42000,
      MaxCombatPower: 128000,
      AvgHeroesPerPlayer: 4.2,
      AvgEquipsPerPlayer: 9.5,
      LevelDistribution: {
        "1-5": 15,
        "6-10": 20,
        "11-20": 35,
        "21-30": 20,
        "31-50": 10,
        "51+": 0,
      },
      StageMaxDistribution: { "1-3": 30, "2-1": 25 },
      StageClearCounts: { "1-1": 90, "1-3": 60 },
      TutorialCompletionCounts: { tut_01_intro_sample: 95 },
      HeroOwnership: { hero_hitomi: 100 },
      HeroFormationPickRate: { hero_hitomi: 82 },
      HeroOwnershipList: [
        {
          heroId: "hero_hitomi",
          heroName: "Hitomi",
          heroImage: "",
          count: 100,
          ratePct: 100,
        },
      ],
      HeroPickRateList: [
        {
          heroId: "hero_hitomi",
          heroName: "Hitomi",
          heroImage: "",
          count: 82,
          ratePct: 82,
        },
      ],
      EquipmentRarityDist: { "0": 200, "1": 150, "2": 80, "3": 40, "4": 10 },
      TotalPlaytimeSeconds: 150000,
      TotalPlaytimeHours: 41.67,
      TotalSessions: 500,
      PlaytimeTrackedPlayers: 85,
      AvgPlaytimeMinutesPerPlayer: 29.4,
      AvgSessionMinutes: 5.0,
      PlaytimeDistribution: {
        "0m": 15,
        "<15m": 20,
        "15-60m": 30,
        "1-5h": 25,
        "5-20h": 8,
        "20h+": 2,
      },
      PlatformBreakdown: { pc: 45, web: 10, android: 32, ios: 12, other: 1 },
      AvgFps: 60.2,
      FpsTrackedPlayers: 80,
      FpsByPlatform: {
        pc: { UsersCount: 45, FpsTrackedUsersCount: 40, PlaytimeHours: 22.4, AvgFps: 71.8 },
        web: { UsersCount: 10, FpsTrackedUsersCount: 8, PlaytimeHours: 2.5, AvgFps: 52.0 },
        android: { UsersCount: 32, FpsTrackedUsersCount: 24, PlaytimeHours: 13.0, AvgFps: 48.1 },
        ios: { UsersCount: 12, FpsTrackedUsersCount: 7, PlaytimeHours: 3.5, AvgFps: 57.0 },
        other: { UsersCount: 1, FpsTrackedUsersCount: 1, PlaytimeHours: 0.27, AvgFps: 44.0 },
      },
      EconomyHoldings: {
        TotalGold: 12000000,
        AvgGold: 120000,
        TotalGems: 45000,
        AvgGems: 450,
        TotalEnergy: 8000,
      },
      ArenaParticipants: 48,
      UpdatedAt: "2026-12-09T16:00:00.000Z",
    },
  },
  funnel: {
    TotalAccounts: 124,
    Steps: [
      {
        Key: "account_created",
        Label: "Tạo tài khoản",
        Count: 124,
        ConversionFromStart: 100,
        ConversionFromPrev: 100,
      },
      {
        Key: "stage_1_1_cleared",
        Label: "Vượt ải 1-1",
        Count: 92,
        ConversionFromStart: 74.19,
        ConversionFromPrev: 74.19,
      },
    ],
    UpdatedAt: "2026-12-09T16:00:00.000Z",
  },
  userSegments: {
    Lifecycle: {
      New7d: 28,
      ActiveCore: 52,
      Casual: 20,
      AtRisk7to14d: 12,
      Churned14dPlus: 10,
      Banned: 2,
    },
    ProviderCounts: { Email: 54, Google: 40, Guest: 30, Other: 0 },
    PlatformCounts: { pc: 55, web: 12, android: 40, ios: 15, other: 2 },
    PlatformFpsSummary: {
      pc: { UsersCount: 55, FpsTrackedUsersCount: 48, PlaytimeHours: 28.5, AvgFps: 72.1 },
      web: { UsersCount: 12, FpsTrackedUsersCount: 9, PlaytimeHours: 3.2, AvgFps: 51.4 },
      android: { UsersCount: 40, FpsTrackedUsersCount: 30, PlaytimeHours: 15.8, AvgFps: 47.8 },
      ios: { UsersCount: 15, FpsTrackedUsersCount: 7, PlaytimeHours: 3.8, AvgFps: 56.2 },
      other: { UsersCount: 2, FpsTrackedUsersCount: 1, PlaytimeHours: 0.2, AvgFps: 44.0 },
    },
    FpsDistribution: {
      "<30": 4,
      "30-45": 15,
      "45-60": 32,
      "60-90": 36,
      "90+": 8,
    },
    RetentionSummary: { AvgD1: 58.2, AvgD3: 41.5, AvgD7: 28.0, AvgD14: 19.4, AvgD30: 12.1 },
    PlaytimeDistribution: {
      "0m": 26,
      "<15m": 24,
      "15-60m": 34,
      "1-5h": 28,
      "5-20h": 10,
      "20h+": 2,
    },
    TopCombatPower: [
      {
        Uid: "uid-secret-999",
        Username: "chihuy_top1",
        InGameName: "KaelenVeyra",
        ServerId: "server-1",
        ServerName: "Veyra-01",
        Provider: "Google",
        Platform: "pc",
        PlatformsUsed: ["pc", "android"],
        Level: 45,
        TotalCombatPower: 128000,
        MaxStage: "2-5",
        TotalGachaRolls: 180,
        TotalActions: 310,
        TotalPlaytimeSeconds: 25200,
        TotalPlaytimeMinutes: 420,
        TotalSessions: 35,
        AvgSessionMinutes: 12,
        LongestSessionMinutes: 45,
        AvgFps: 68.5,
        LastFps: 71.2,
        AvgFpsByPlatform: { pc: 72.4, android: 49.0 },
        LastActiveAt: "2026-12-09T15:30:00.000Z",
      },
    ],
    TopLevel: [],
    TopGachaRollers: [],
    TopActivePlayers: [],
    TopPlaytimePlayers: [
      {
        Uid: "uid-secret-999",
        Username: "chihuy_top1",
        InGameName: "KaelenVeyra",
        ServerId: "server-1",
        ServerName: "Veyra-01",
        Provider: "Google",
        Platform: "pc",
        PlatformsUsed: ["pc", "android"],
        Level: 45,
        TotalCombatPower: 128000,
        MaxStage: "2-5",
        TotalGachaRolls: 180,
        TotalActions: 310,
        TotalPlaytimeSeconds: 25200,
        TotalPlaytimeMinutes: 420,
        TotalSessions: 35,
        AvgSessionMinutes: 12,
        LongestSessionMinutes: 45,
        AvgFps: 68.5,
        LastFps: 71.2,
        AvgFpsByPlatform: { pc: 72.4, android: 49.0 },
        LastActiveAt: "2026-12-09T15:30:00.000Z",
      },
    ],
    UpdatedAt: "2026-12-09T16:00:00.000Z",
  },
  retentionCohorts: [
    {
      SignupDate: "2026-12-08",
      CohortSize: 12,
      EligibleDaysAge: 1,
      D1Count: 7,
      D1Rate: 58.33,
      D3Count: null,
      D3Rate: null,
      D7Count: null,
      D7Rate: null,
      D14Count: null,
      D14Rate: null,
      D30Count: null,
      D30Rate: null,
      UpdatedAt: "2026-12-09T16:00:00.000Z",
    },
  ],
};

describe("AnalyticsDashboardContent", () => {
  afterEach(() => {
    cleanup();
    mockGetDashboard.mockReset();
    mockRebuildAnalytics.mockReset();
    mockGetPlayerDetail.mockReset();
    mockGetDatabaseUsage.mockReset();
  });

  it("hiển thị đầy đủ KPI, chuyển tab và không rò rỉ thuật ngữ nội bộ", async () => {
    mockGetDashboard.mockResolvedValue(MOCK_DASHBOARD);
    mockGetDatabaseUsage.mockResolvedValue({
      available: true,
      statusCode: "OK",
      message: null,
      days: 7,
      granularity: "day",
      selectedDatabaseId: "",
      selectedDatabaseName: "Tất Cả Cụm Dữ Liệu",
      availableDatabases: [
        { DatabaseId: "(default)", DisplayName: "Hệ Thống Chính" },
      ],
      today: { Reads: 100, Writes: 20, Deletes: 1, TotalOps: 121 },
      periodTotal: { Reads: 500, Writes: 80, Deletes: 5, TotalOps: 585 },
      dailyAverage: { Reads: 71, Writes: 11, Deletes: 1, TotalOps: 83 },
      peakPoint: null,
      dailyQuotaReference: { Reads: 50000, Writes: 20000, Deletes: 20000 },
      series: [],
      byDatabase: [],
      fetchedAt: "2026-12-15T03:40:00.000Z",
      cached: false,
    });

    const { container } = render(
      <AnalyticsDashboardContent
        portal="admin"
        canViewOverview={true}
        canViewGameplay={true}
        canViewRetention={true}
        canViewPlayerDetail={true}
        canRebuild={true}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("124")).toBeTruthy();
    });
    expect(screen.getByText("75.81%")).toBeTruthy();
    expect(screen.getByText("51.5 giờ")).toBeTruthy();
    expect(screen.getByText(/FPS Trung Bình Toàn Bộ: 59\.4 FPS/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thời Gian Chơi" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Hiệu Năng (FPS)" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tổng Hợp Ngay" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Lưu Lượng Dữ Liệu" })
    ).toBeTruthy();

    // Chuyển sang tab Máy Chủ & Meta Tướng
    fireEvent.click(screen.getByRole("button", { name: "Máy Chủ & Meta Tướng" }));
    expect(screen.getAllByText("Hitomi").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Phân Bố Thời Gian Chơi Tích Lũy/i)).toBeTruthy();
    expect(screen.getByText(/Nền Tảng & Hiệu Năng FPS — Veyra-01/i)).toBeTruthy();

    // Chuyển sang tab Phễu Tân Thủ & Giữ Chân
    fireEvent.click(
      screen.getByRole("button", { name: "Phễu Tân Thủ & Giữ Chân" })
    );
    expect(screen.getAllByText("Vượt ải 1-1").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("2026-12-08")).toBeTruthy();

    // Chuyển sang tab Phân Khúc & Top 20
    fireEvent.click(screen.getByRole("button", { name: "Phân Khúc & Top 20" }));
    expect(screen.getByText("KaelenVeyra")).toBeTruthy();
    expect(screen.getByText(/Phân Bố Khung Hình \(FPS\) Toàn Game/i)).toBeTruthy();
    expect(screen.getAllByText("68.5 FPS").length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole("button", { name: "Top Thời Gian Chơi" }));
    expect(screen.getByText("7g 00p")).toBeTruthy();

    // Kiểm tra bảo mật UI (Rule 9) và cốt truyện (Rule 2)
    const renderedText = container.textContent || "";
    for (const forbidden of [
      "Firestore",
      "Firebase",
      "Cloud Functions",
      "Subcollection",
      "UID:",
      "uid-secret-999",
      "Astral",
      "Unreal Engine",
    ]) {
      expect(renderedText).not.toContain(forbidden);
    }
  }, 15000);

  it("ẩn tab và nút Tổng Hợp Ngay theo quyền Manager RBAC và mở modal chi tiết người chơi", async () => {
    mockGetDashboard.mockResolvedValue(MOCK_DASHBOARD);
    mockGetPlayerDetail.mockResolvedValue({
      targetUid: "uid-secret-999",
      serverId: "server-1",
      serverName: "Veyra-01",
      masterUser: {
        Username: "chihuy_top1",
        Email: "a@veyra.io",
        Provider: "Google",
        Role: "player",
        Status: "active",
        IsBanned: false,
        CreatedAt: "2026-12-01T00:00:00.000Z",
        LastLogin: "2026-12-09T15:30:00.000Z",
        LinkedAt: "",
        LastServerId: "server-1",
      },
      analyticsMeta: {
        accountAgeDays: 8,
        daysSinceLastActive: 0,
        lifecycleSegment: "ActiveCore",
        heroCount: 6,
        equipCount: 14,
        clearedStagesCount: 10,
        totalStars: 28,
        completedTutorialsCount: 8,
        totalPlaytimeSeconds: 25200,
        totalPlaytimeMinutes: 420,
        totalSessions: 35,
        avgSessionMinutes: 12,
        longestSessionMinutes: 45,
        todayPlaytimeMinutes: 30,
        lastPlatform: "pc",
        platformsUsed: ["pc", "android"],
        avgFps: 68.5,
        lastFps: 71.2,
        avgFpsByPlatform: { pc: 72.4, android: 49.0 },
      },
      profile: {
        InGameName: "KaelenVeyra",
        Level: 45,
        Exp: 100,
        TotalCombatPower: 128000,
        AvatarId: "hero_hitomi",
        RenameCount: 1,
      },
      wallet: { Gold: 500000, Gems: 2400, Energy: 110, MaxEnergy: 120 },
      progress: { MaxStage: "2-5", CompletedTutorials: [] },
      stats: {
        TotalActions: 310,
        LastActiveAt: "2026-12-09T15:30:00.000Z",
        LastActiveDate: "2026-12-09",
        LastAction: "ARENA_BATTLE_RESULT",
        BattleStarts: 80,
        BattleWins: 72,
        ChapterChestClaims: 4,
        ArenaJoins: 15,
        ArenaMatches: 40,
        ArenaWins: 30,
        ArenaLosses: 10,
        GachaSessions: 25,
        TotalGachaRolls: 180,
        GachaTenPulls: 15,
        GachaTicketsSpent: 30,
        GachaGemsSpent: 24000,
        GachaNewHeroesCount: 6,
        HeroLevelUps: 40,
        HeroQualityPromotes: 8,
        HeroStarPromotes: 4,
        HeroSummonsFromShard: 1,
        EquipChanges: 20,
        EquipEnhances: 35,
        EquipSalvages: 12,
        ShopPurchases: 14,
        ShopGoldSpent: 120000,
        ShopGemsSpent: 3000,
        GiftcodesRedeemed: 3,
        MailClaims: 18,
        ItemsUsed: 25,
        TotalGoldEarned: 2000000,
        TotalGoldSpent: 1500000,
        TotalGemsEarned: 30000,
        TotalGemsSpent: 27600,
        TotalEnergySpent: 1200,
        TotalPlaytimeSeconds: 25200,
        TotalSessions: 35,
        CurrentSessionSeconds: 300,
        LongestSessionSeconds: 2700,
        AvgSessionSeconds: 720,
        TodayPlaytimeSeconds: 1800,
        TodayPlaytimeDate: "2026-12-09",
        LastPlaytimeSessionId: "sess_1",
        LastPlaytimeHeartbeatAt: "2026-12-09T15:30:00.000Z",
        LastPlatform: "PC",
        PlatformsUsed: ["pc", "android"],
        PlaytimeByPlatform: { pc: 19800, android: 5400 },
        AvgFps: 68.5,
        LastFps: 71.2,
        FpsWeightedSum: 1726200,
        FpsWeightSeconds: 25200,
        FpsByPlatform: {
          pc: { WeightedSum: 1433520, WeightSeconds: 19800, AvgFps: 72.4, LastFps: 71.2 },
          android: { WeightedSum: 264600, WeightSeconds: 5400, AvgFps: 49.0, LastFps: 50.0 },
        },
      },
    });

    render(
      <AnalyticsDashboardContent
        portal="manager"
        canViewOverview={false}
        canViewGameplay={false}
        canViewRetention={true}
        canViewPlayerDetail={true}
        canRebuild={false}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("58.2%")).toBeTruthy();
    });

    expect(
      screen.queryByRole("button", { name: "Tổng Quan & Kinh Tế" })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Máy Chủ & Meta Tướng" })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Tổng Hợp Ngay" })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Lưu Lượng Dữ Liệu" })
    ).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Phân Khúc & Top 20" }));
    expect(screen.getByText("KaelenVeyra")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Chi Tiết" }));

    await waitFor(() => {
      expect(screen.getByText("Hồ Sơ Phân Tích Người Chơi")).toBeTruthy();
    });
    expect(screen.getByText("ARENA_BATTLE_RESULT")).toBeTruthy();
    expect(screen.getByText(/45 phút · PC/i)).toBeTruthy();
    expect(screen.getByText(/FPS TB: 68\.5 FPS/i)).toBeTruthy();
    expect(screen.getAllByText("72.4 FPS").length).toBeGreaterThanOrEqual(1);
  });
});

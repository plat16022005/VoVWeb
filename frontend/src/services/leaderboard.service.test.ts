import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LEADERBOARD_CATEGORIES,
  formatLeaderboardUpdatedAt,
  getHeroQualityMeta,
  getLeaderboardCategoryMeta,
  leaderboardService,
  resolveEntryDisplayTitle,
} from "./leaderboard.service";

const FORBIDDEN_KEYWORDS = [
  "Astral",
  "Nhà Khai Phá",
  "Unreal Engine",
  "đội tàu",
  "chuyến tàu",
  "Firestore",
  "Subcollection",
];

describe("leaderboard.service", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("cung cấp đủ 5 danh mục BXH khớp với game và tuân thủ quy chuẩn cốt truyện Veyra", () => {
    expect(LEADERBOARD_CATEGORIES.map((c) => c.id)).toEqual([
      "combat_power",
      "level",
      "story",
      "arena",
      "strongest_valkyria",
    ]);

    const combined = JSON.stringify(LEADERBOARD_CATEGORIES).toLowerCase();
    for (const word of FORBIDDEN_KEYWORDS) {
      expect(combined).not.toContain(word.toLowerCase());
    }
  });

  it("trả về metadata danh mục, phẩm chất tướng và tiêu đề hiển thị chính xác", () => {
    expect(getLeaderboardCategoryMeta("arena").label).toBe("Đấu Trường");
    expect(getHeroQualityMeta(4).label).toBe("Vàng");
    expect(getHeroQualityMeta(99).label).toBe("Thường");

    expect(
      resolveEntryDisplayTitle(
        { playerName: "ChiHuyA", heroName: "Hitomi" },
        "strongest_valkyria"
      )
    ).toBe("Hitomi");
    expect(
      resolveEntryDisplayTitle(
        { playerName: "ChiHuyA", heroName: "Hitomi" },
        "combat_power"
      )
    ).toBe("ChiHuyA");

    expect(formatLeaderboardUpdatedAt("invalid-date")).toBe("");
    expect(formatLeaderboardUpdatedAt("2026-12-07T02:00:00.000Z")).toBeTruthy();
  });

  it("gọi API /leaderboard/servers và /leaderboard với đầy đủ query params", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          servers: [{ serverId: "server-1", name: "Veyra 01", status: "Normal" }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          serverId: "server-1",
          serverName: "Veyra 01",
          category: "story",
          updatedAtUtc: "2026-12-07T02:00:00.000Z",
          totalPlayers: 10,
          entries: [],
          myEntry: null,
          requiresAuth: false,
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const serversRes = await leaderboardService.getServers();
    expect(serversRes.servers).toHaveLength(1);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(/\/leaderboard\/servers$/),
      expect.objectContaining({ method: "GET" })
    );

    const boardRes = await leaderboardService.getLeaderboard({
      serverId: "server-1",
      category: "story",
      limit: 50,
    });
    expect(boardRes.category).toBe("story");
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("/leaderboard?serverId=server-1&category=story&limit=50"),
      expect.objectContaining({ method: "GET" })
    );
  });

  it("ném lỗi dễ hiểu khi API trả về mã lỗi", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({ message: "Mã máy chủ không hợp lệ." }),
      })
    );

    await expect(
      leaderboardService.getLeaderboard({ serverId: "bad" })
    ).rejects.toThrow("Mã máy chủ không hợp lệ.");
  });
});

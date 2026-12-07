import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GiftcodeDocument,
  PublicGiftcodeItem,
  computeGiftcodeStatus,
  formatGiftcodeExpiry,
  formatGiftcodeRewardBadges,
  formatGiftcodeServers,
  generateClientRandomCode,
  getCampaignCategoryMeta,
  giftcodesService,
  pickPrimaryWelcomeGiftcode,
} from "./giftcodes.service";

function makeGiftcode(
  overrides: Partial<GiftcodeDocument> = {}
): GiftcodeDocument {
  return {
    Code: "VOV2026",
    Title: "Quà Tân Thủ",
    Description: "",
    CodeType: "COMMON",
    CampaignCategory: "LAUNCH",
    CampaignName: "Open Beta",
    IsActive: true,
    IsPublicDisplay: true,
    MaxRedemptions: 100,
    CurrentRedemptions: 10,
    MaxPerUser: 1,
    AllowedServers: ["ALL"],
    StartsAt: "",
    ExpiresAt: "",
    Rewards: { Gold: 1000, Gems: 50, Energy: 0, Items: [] },
    CreatedAt: "2026-11-01T00:00:00Z",
    UpdatedAt: "2026-11-01T00:00:00Z",
    CreatedBy: "Admin",
    UpdatedBy: "Admin",
    ...overrides,
  };
}

describe("giftcodes.service helpers", () => {
  const nowMs = new Date("2026-11-27T12:00:00Z").getTime();

  it("computeGiftcodeStatus nhận diện đúng 5 trạng thái vòng đời của mã quà tặng", () => {
    expect(computeGiftcodeStatus(makeGiftcode(), nowMs)).toBe("ACTIVE");

    expect(
      computeGiftcodeStatus(makeGiftcode({ IsActive: false }), nowMs)
    ).toBe("DISABLED");

    expect(
      computeGiftcodeStatus(
        makeGiftcode({ ExpiresAt: "2026-11-20T00:00:00Z" }),
        nowMs
      )
    ).toBe("EXPIRED");

    expect(
      computeGiftcodeStatus(
        makeGiftcode({ MaxRedemptions: 50, CurrentRedemptions: 50 }),
        nowMs
      )
    ).toBe("DEPLETED");

    expect(
      computeGiftcodeStatus(
        makeGiftcode({ StartsAt: "2026-12-01T00:00:00Z" }),
        nowMs
      )
    ).toBe("SCHEDULED");
  });

  it("generateClientRandomCode sinh mã đúng độ dài và không chứa ký tự dễ nhầm (0, O, 1, I, L)", () => {
    const code = generateClientRandomCode(12);
    expect(code).toHaveLength(12);
    expect(code).not.toMatch(/[0O1IL]/);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("getCampaignCategoryMeta trả về thông tin chiến dịch tương ứng", () => {
    expect(getCampaignCategoryMeta("COMPENSATION").shortLabel).toBe("Đền Bù");
    expect(getCampaignCategoryMeta("UNKNOWN").value).toBe("EVENT");
  });

  it("formatGiftcodeRewardBadges, formatGiftcodeExpiry, formatGiftcodeServers và pickPrimaryWelcomeGiftcode hoạt động chính xác", () => {
    const badges = formatGiftcodeRewardBadges({
      Gold: 100000,
      Gems: 1000,
      Energy: 0,
      Items: [
        {
          ItemId: "item_04",
          ItemName: "Lõi cộng hưởng sơ cấp",
          Quantity: 10,
          Rarity: 3,
        },
      ],
    });
    expect(badges).toEqual([
      { label: "100.000 Vàng", tone: "gold" },
      { label: "1.000 Ngọc", tone: "cyan" },
      { label: "Lõi cộng hưởng sơ cấp x10", tone: "purple" },
    ]);

    expect(formatGiftcodeExpiry("")).toBe("HSD: Không giới hạn");
    expect(formatGiftcodeExpiry("invalid")).toBe("HSD: Không giới hạn");
    expect(formatGiftcodeExpiry("2026-12-31T00:00:00Z")).toMatch(/^HSD: /);

    expect(formatGiftcodeServers(["ALL"])).toBe("Tất cả cụm");
    expect(formatGiftcodeServers(["server-1", "server-2"])).toBe(
      "server-1, server-2"
    );

    const eventCode: PublicGiftcodeItem = {
      Code: "EVENT99",
      Title: "Sự kiện",
      Description: "",
      CampaignCategory: "EVENT",
      CampaignName: "",
      ExpiresAt: "",
      AllowedServers: ["ALL"],
      Rewards: { Gold: 1000, Gems: 0, Energy: 0, Items: [] },
    };
    const launchCode: PublicGiftcodeItem = {
      ...eventCode,
      Code: "CODETANTHU",
      Title: "Quà tân thủ",
      CampaignCategory: "LAUNCH",
    };
    expect(pickPrimaryWelcomeGiftcode([eventCode, launchCode])?.Code).toBe(
      "CODETANTHU"
    );
    expect(pickPrimaryWelcomeGiftcode([])).toBeNull();
  });

  it("giftcodesService.getPublicGiftcodes tải danh sách mã công khai từ API", async () => {
    const mockList: PublicGiftcodeItem[] = [
      {
        Code: "CODETANTHU",
        Title: "Quà tân thủ",
        Description: "",
        CampaignCategory: "LAUNCH",
        CampaignName: "",
        ExpiresAt: "",
        AllowedServers: ["ALL"],
        Rewards: { Gold: 100000, Gems: 1000, Energy: 0, Items: [] },
      },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => mockList,
      })
    );

    const res = await giftcodesService.getPublicGiftcodes();
    expect(res).toEqual(mockList);
  });
});

import type {
  GiftcodeRewards,
  PublicGiftcodeItem,
} from "@/services/giftcodes.service";

export interface GiftcodeRewardBadge {
  label: string;
  tone: "gold" | "cyan" | "emerald" | "purple";
}

export function formatGiftcodeExpiry(expiresAt?: string): string {
  if (!expiresAt || !expiresAt.trim()) return "HSD: Không giới hạn";
  const d = new Date(expiresAt);
  if (Number.isNaN(d.getTime())) return "HSD: Không giới hạn";
  return `HSD: ${d.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })}`;
}

export function formatGiftcodeServers(allowedServers?: string[]): string {
  if (
    !allowedServers ||
    allowedServers.length === 0 ||
    allowedServers.includes("ALL")
  ) {
    return "Tất cả cụm";
  }
  return allowedServers.join(", ");
}

export function formatGiftcodeRewardBadges(
  rewards: GiftcodeRewards
): GiftcodeRewardBadge[] {
  const badges: GiftcodeRewardBadge[] = [];
  if (rewards.Gold > 0) {
    badges.push({
      label: `${rewards.Gold.toLocaleString("vi-VN")} Vàng`,
      tone: "gold",
    });
  }
  if (rewards.Gems > 0) {
    badges.push({
      label: `${rewards.Gems.toLocaleString("vi-VN")} Ngọc`,
      tone: "cyan",
    });
  }
  if (rewards.Energy > 0) {
    badges.push({
      label: `${rewards.Energy.toLocaleString("vi-VN")} Thể Lực`,
      tone: "emerald",
    });
  }
  for (const item of rewards.Items || []) {
    badges.push({
      label: `${item.ItemName || item.ItemId} x${item.Quantity}`,
      tone: "purple",
    });
  }
  return badges;
}

export function pickPrimaryWelcomeGiftcode(
  list: PublicGiftcodeItem[]
): PublicGiftcodeItem | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list.find((g) => g.CampaignCategory === "LAUNCH") || list[0];
}

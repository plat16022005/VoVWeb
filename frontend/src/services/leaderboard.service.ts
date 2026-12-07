import { auth } from "@/lib/firebase";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

export type LeaderboardCategory =
  | "combat_power"
  | "level"
  | "story"
  | "arena"
  | "strongest_valkyria";

export interface LeaderboardServerOption {
  serverId: string;
  name: string;
  status: string;
}

export interface PublicLeaderboardEntry {
  rank: number;
  playerName: string;
  level: number;
  avatarHeroId: string;
  avatarImage: string;
  primaryScore: number;
  secondaryScore: number;
  metricDisplay: string;
  subtitleText: string;
  heroId: string;
  heroName: string;
  heroLevel: number;
  heroStar: number;
  heroQuality: number;
  stageLabel: string;
  totalStars: number;
  wins: number;
  losses: number;
  isCurrentUser: boolean;
}

export interface PublicLeaderboardResponse {
  serverId: string;
  serverName: string;
  category: LeaderboardCategory;
  updatedAtUtc: string;
  totalPlayers: number;
  entries: PublicLeaderboardEntry[];
  myEntry: PublicLeaderboardEntry | null;
  requiresAuth: boolean;
}

export interface LeaderboardCategoryMeta {
  id: LeaderboardCategory;
  label: string;
  scoreHeader: string;
  subtitle: string;
}

export const LEADERBOARD_CATEGORIES: LeaderboardCategoryMeta[] = [
  {
    id: "combat_power",
    label: "Lực Chiến",
    scoreHeader: "Tổng Lực Chiến",
    subtitle: "Xếp hạng theo Tổng Lực Chiến đội hình xuất trận mạnh nhất",
  },
  {
    id: "level",
    label: "Cấp Độ",
    scoreHeader: "Cấp Hiện Tại",
    subtitle: "Xếp hạng theo Cấp độ Chỉ Huy (đồng cấp xét EXP & Lực chiến)",
  },
  {
    id: "story",
    label: "Cốt Truyện",
    scoreHeader: "Ải Cao Nhất",
    subtitle: "Xếp hạng theo Tiến độ ải Cốt truyện & Tổng số sao tích lũy",
  },
  {
    id: "arena",
    label: "Đấu Trường",
    scoreHeader: "Hạng Đấu Trường",
    subtitle: "Bảng vinh danh các đấu sĩ top đầu Đấu Trường PvP trên lục địa Veyra",
  },
  {
    id: "strongest_valkyria",
    label: "Valkyria",
    scoreHeader: "Lực Chiến Tướng",
    subtitle: "Vinh danh Valkyria đơn thể sở hữu Lực Chiến cá nhân cao nhất máy chủ",
  },
];

export interface HeroQualityMeta {
  label: string;
  badgeClass: string;
}

const HERO_QUALITY_MAP: Record<number, HeroQualityMeta> = {
  0: {
    label: "Thường",
    badgeClass: "bg-slate-500/20 text-slate-300 border-slate-400/40",
  },
  1: {
    label: "Lục",
    badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-400/40",
  },
  2: {
    label: "Lam",
    badgeClass: "bg-sky-500/20 text-sky-300 border-sky-400/40",
  },
  3: {
    label: "Tím",
    badgeClass: "bg-purple-500/20 text-purple-300 border-purple-400/40",
  },
  4: {
    label: "Vàng",
    badgeClass: "bg-amber-500/20 text-amber-300 border-amber-400/50",
  },
  5: {
    label: "Đỏ",
    badgeClass: "bg-rose-500/20 text-rose-300 border-rose-400/50",
  },
};

export function getLeaderboardCategoryMeta(
  category: LeaderboardCategory
): LeaderboardCategoryMeta {
  return (
    LEADERBOARD_CATEGORIES.find((c) => c.id === category) ||
    LEADERBOARD_CATEGORIES[0]
  );
}

export function getHeroQualityMeta(quality: number): HeroQualityMeta {
  return HERO_QUALITY_MAP[quality] || HERO_QUALITY_MAP[0];
}

export function resolveEntryDisplayTitle(
  entry: Pick<PublicLeaderboardEntry, "playerName" | "heroName">,
  category: LeaderboardCategory
): string {
  if (category === "strongest_valkyria" && entry.heroName?.trim()) {
    return entry.heroName.trim();
  }
  return entry.playerName?.trim() || "Chỉ Huy Veyra";
}

export function formatLeaderboardUpdatedAt(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function getOptionalAuthToken(): Promise<string> {
  if (!auth) return "";
  try {
    if (typeof auth.authStateReady === "function") {
      await auth.authStateReady();
    }
    if (!auth.currentUser) return "";
    return await auth.currentUser.getIdToken();
  } catch {
    return "";
  }
}

async function fetchJson<T>(path: string): Promise<T> {
  const token = await getOptionalAuthToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}/leaderboard${path}`, {
    method: "GET",
    headers,
  });

  if (!res.ok) {
    const payload = (await res.json().catch(() => null)) as {
      message?: string | string[];
    } | null;
    const msg = Array.isArray(payload?.message)
      ? payload.message[0]
      : payload?.message || `Không thể tải bảng xếp hạng (Mã ${res.status}).`;
    throw new Error(msg);
  }

  return (await res.json()) as T;
}

export const leaderboardService = {
  getServers(): Promise<{ servers: LeaderboardServerOption[] }> {
    return fetchJson<{ servers: LeaderboardServerOption[] }>("/servers");
  },

  getLeaderboard(params: {
    serverId?: string;
    category?: LeaderboardCategory;
    limit?: number;
  } = {}): Promise<PublicLeaderboardResponse> {
    const qs = new URLSearchParams();
    if (params.serverId) qs.set("serverId", params.serverId);
    if (params.category) qs.set("category", params.category);
    if (params.limit) qs.set("limit", String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return fetchJson<PublicLeaderboardResponse>(suffix);
  },
};

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { soundEngine } from "@/services/audio.service";
import { useAuth } from "@/services/auth.service";
import {
  LEADERBOARD_CATEGORIES,
  LeaderboardCategory,
  LeaderboardServerOption,
  PublicLeaderboardEntry,
  PublicLeaderboardResponse,
  formatLeaderboardUpdatedAt,
  getHeroQualityMeta,
  getLeaderboardCategoryMeta,
  leaderboardService,
  resolveEntryDisplayTitle,
} from "@/services/leaderboard.service";

interface LeaderboardSectionProps {
  onOpenPlayModal: () => void;
}

const REFRESH_COOLDOWN_MS = 5000;
const INITIAL_VISIBLE_ROWS = 10;

function PortraitAvatar({
  imageUrl,
  fallbackName,
  sizeClass,
  ringClass,
}: {
  imageUrl: string;
  fallbackName: string;
  sizeClass: string;
  ringClass: string;
}) {
  const [failed, setFailed] = useState(false);
  const showImg = Boolean(imageUrl) && !failed;
  const initial = (fallbackName || "V").charAt(0).toUpperCase();

  return (
    <div
      className={`relative rounded-full overflow-hidden border-2 shrink-0 flex items-center justify-center bg-gradient-to-tr from-[#5b21b6] via-[#312e81] to-[#0e7490] ${sizeClass} ${ringClass}`}
    >
      {showImg ? (
        <Image
          src={imageUrl}
          alt={fallbackName}
          fill
          unoptimized
          sizes="64px"
          className="object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="font-bold text-white font-[family-name:var(--font-rajdhani)]">
          {initial}
        </span>
      )}
    </div>
  );
}

function getRankBadgeClass(rank: number): string {
  if (rank === 1) {
    return "bg-amber-400 text-[#090d24] shadow-[0_0_12px_rgba(251,191,36,0.65)]";
  }
  if (rank === 2) {
    return "bg-slate-200 text-[#090d24] shadow-[0_0_10px_rgba(226,232,240,0.5)]";
  }
  if (rank === 3) {
    return "bg-amber-700 text-white shadow-[0_0_10px_rgba(180,83,9,0.55)]";
  }
  return "bg-white/5 text-slate-300 border border-white/10";
}

function getPodiumCardTheme(rank: number): {
  wrapper: string;
  rankLabel: string;
  scoreColor: string;
  ringClass: string;
} {
  if (rank === 1) {
    return {
      wrapper:
        "bg-gradient-to-b from-[#251d47]/95 via-[#12163b]/95 to-[#090d24]/95 border-[#f5c767]/70 shadow-[0_0_28px_rgba(245,199,103,0.18)] md:-translate-y-2",
      rankLabel: "text-[#f5c767]",
      scoreColor: "text-[#f5c767]",
      ringClass: "border-[#f5c767]",
    };
  }
  if (rank === 2) {
    return {
      wrapper:
        "bg-gradient-to-b from-[#171c3f]/95 to-[#090d24]/95 border-slate-300/45 shadow-[0_0_20px_rgba(203,213,225,0.10)]",
      rankLabel: "text-slate-200",
      scoreColor: "text-slate-100",
      ringClass: "border-slate-300",
    };
  }
  return {
    wrapper:
      "bg-gradient-to-b from-[#1e1838]/95 to-[#090d24]/95 border-amber-600/45 shadow-[0_0_20px_rgba(217,119,6,0.10)]",
    rankLabel: "text-amber-400",
    scoreColor: "text-amber-300",
    ringClass: "border-amber-600",
  };
}

export default function LeaderboardSection({
  onOpenPlayModal,
}: LeaderboardSectionProps) {
  const currentUser = useAuth();
  const [servers, setServers] = useState<LeaderboardServerOption[]>([]);
  const [selectedServer, setSelectedServer] = useState<string>("");
  const [category, setCategory] = useState<LeaderboardCategory>("combat_power");
  const [fetchLimit, setFetchLimit] = useState<number>(20);
  const [expanded, setExpanded] = useState<boolean>(false);

  const [data, setData] = useState<PublicLeaderboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const [refreshNote, setRefreshNote] = useState<string>("");
  const [reloadTick, setReloadTick] = useState<number>(0);

  const lastRefreshRef = useRef<number>(0);
  const categoryMeta = useMemo(
    () => getLeaderboardCategoryMeta(category),
    [category]
  );

  // Tải danh sách máy chủ hoạt động
  useEffect(() => {
    let active = true;
    leaderboardService
      .getServers()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.servers) ? res.servers : [];
        setServers(list);
        if (list.length > 0) {
          setSelectedServer((prev) =>
            prev && list.some((s) => s.serverId === prev)
              ? prev
              : list[0].serverId
          );
        }
      })
      .catch(() => {
        // Nếu chưa tải được danh sách máy chủ, request BXH vẫn tự dùng máy chủ mặc định
      });
    return () => {
      active = false;
    };
  }, []);

  // Tải dữ liệu BXH theo máy chủ + danh mục + trạng thái đăng nhập
  useEffect(() => {
    let active = true;

    leaderboardService
      .getLeaderboard({
        serverId: selectedServer || undefined,
        category,
        limit: fetchLimit,
      })
      .then((res) => {
        if (!active) return;
        setData(res);
        setError("");
        if (!selectedServer && res.serverId) {
          setSelectedServer(res.serverId);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải bảng xếp hạng lúc này."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedServer, category, fetchLimit, reloadTick, currentUser?.id]);

  const handleSelectCategory = (next: LeaderboardCategory) => {
    if (next === category) return;
    soundEngine.playClick();
    setLoading(true);
    setError("");
    setCategory(next);
    setExpanded(false);
    setFetchLimit(20);
    setRefreshNote("");
  };

  const handleServerChange = (nextServerId: string) => {
    soundEngine.playClick();
    setLoading(true);
    setError("");
    setSelectedServer(nextServerId);
    setExpanded(false);
    setFetchLimit(20);
    setRefreshNote("");
  };

  const handleManualRefresh = useCallback(() => {
    soundEngine.playClick();
    const now = Date.now();
    if (now - lastRefreshRef.current < REFRESH_COOLDOWN_MS) {
      setRefreshNote("Vui lòng chờ vài giây trước khi làm mới lại.");
      return;
    }
    lastRefreshRef.current = now;
    setLoading(true);
    setError("");
    setRefreshNote("");
    setReloadTick((t) => t + 1);
  }, []);

  const handleToggleExpand = () => {
    soundEngine.playClick();
    if (!expanded) {
      setExpanded(true);
      if (fetchLimit < 50) {
        setLoading(true);
        setFetchLimit(50);
      }
    } else {
      setExpanded(false);
    }
  };

  const entries = useMemo(() => data?.entries ?? [], [data]);
  const topThree = useMemo(() => {
    const first3 = entries.slice(0, 3);
    if (first3.length === 3) {
      // Bố cục bục vinh danh #2 - #1 - #3 trên màn hình lớn
      return [first3[1], first3[0], first3[2]];
    }
    return first3;
  }, [entries]);

  const visibleEntries = useMemo(() => {
    if (expanded) return entries;
    return entries.slice(0, INITIAL_VISIBLE_ROWS);
  }, [entries, expanded]);

  const updatedTimeLabel = useMemo(
    () => formatLeaderboardUpdatedAt(data?.updatedAtUtc),
    [data?.updatedAtUtc]
  );

  const renderEntryBadges = (entry: PublicLeaderboardEntry) => (
    <div className="flex flex-wrap items-center gap-1.5">
      {entry.isCurrentUser && (
        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#3fe9d6]/15 text-[#3fe9d6] border border-[#3fe9d6]/40">
          BẠN
        </span>
      )}
      {category === "strongest_valkyria" && (
        <span
          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
            getHeroQualityMeta(entry.heroQuality).badgeClass
          }`}
        >
          {getHeroQualityMeta(entry.heroQuality).label} · ★
          {Math.max(1, entry.heroStar)}
        </span>
      )}
    </div>
  );

  return (
    <section
      id="leaderboard"
      className="relative w-full py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-b from-[#04050d] via-[#080d24] to-[#04050d] border-t border-b border-[#f5c767]/15 flex justify-center"
    >
      <div className="w-full max-w-7xl mx-auto flex flex-col items-center">
        {/* Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 text-xs font-bold tracking-widest text-[#f5c767] uppercase font-[family-name:var(--font-rajdhani)] mb-2">
            <span className="hsr-diamond" /> BẢNG CHIẾN TÍCH <span className="hsr-diamond" />
          </div>
          <h2 className="text-3xl sm:text-5xl font-black text-white uppercase font-[family-name:var(--font-rajdhani)]">
            BẢNG XẾP HẠNG <span className="text-gold-gradient">CHỈ HUY VEYRA</span>
          </h2>
          <p className="text-slate-400 text-sm max-w-2xl mx-auto mt-2">
            {categoryMeta.subtitle}
          </p>
        </div>

        {/* Main Container */}
        <div className="w-full max-w-5xl mx-auto space-y-5">
          {/* Controls Bar: 5 Category Tabs + Server Selector + Refresh */}
          <div className="hsr-card p-4 bg-[#0a0d26]/90 border-[#f5c767]/25 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              {/* 5 Danh Mục Xếp Hạng */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-1.5">
                {LEADERBOARD_CATEGORIES.map((tab) => {
                  const active = tab.id === category;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleSelectCategory(tab.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider font-[family-name:var(--font-rajdhani)] border transition-all cursor-pointer ${
                        active
                          ? "bg-[#f5c767]/20 text-[#f5c767] border-[#f5c767]/60 shadow-[0_0_12px_rgba(245,199,103,0.2)]"
                          : "bg-white/5 text-slate-300 border-white/10 hover:text-white hover:border-white/25"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Chọn Máy Chủ + Làm Mới */}
              <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2">
                {servers.length > 0 && (
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <span className="text-[11px] font-mono uppercase text-slate-400">
                      Máy chủ
                    </span>
                    <select
                      aria-label="Chọn máy chủ xếp hạng"
                      value={selectedServer}
                      onChange={(e) => handleServerChange(e.target.value)}
                      className="px-3 py-1.5 rounded-xl bg-[#060919] border border-white/15 text-xs font-semibold text-white focus:outline-none focus:border-[#f5c767] cursor-pointer"
                    >
                      {servers.map((sv) => (
                        <option
                          key={sv.serverId}
                          value={sv.serverId}
                          className="bg-[#0b0e24]"
                        >
                          {sv.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <button
                  type="button"
                  onClick={handleManualRefresh}
                  disabled={loading}
                  className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-mono text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  {loading ? "Đang tải..." : "Làm Mới"}
                </button>
              </div>
            </div>

            {/* Meta Status Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] font-mono text-slate-400">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#3fe9d6]">
                  <span className="w-2 h-2 rounded-full bg-[#3fe9d6] animate-pulse" />
                  {data?.serverName ||
                    servers.find((s) => s.serverId === selectedServer)?.name ||
                    "Veyra"}
                </span>
                {data && !data.requiresAuth && (
                  <span>
                    Tổng{" "}
                    <strong className="text-white">
                      {data.totalPlayers.toLocaleString("en-US")}
                    </strong>{" "}
                    Chỉ Huy
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {refreshNote && (
                  <span className="text-amber-300">{refreshNote}</span>
                )}
                {updatedTimeLabel && (
                  <span>Cập nhật lúc {updatedTimeLabel}</span>
                )}
              </div>
            </div>
          </div>

          {/* Content States */}
          {loading ? (
            <div className="hsr-card p-6 bg-[#0a0d26]/90 border-[#f5c767]/25 space-y-3">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="h-14 rounded-xl bg-white/[0.04] border border-white/5 animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <div className="hsr-card p-10 bg-[#0a0d26]/90 border-rose-500/30 text-center space-y-3">
              <p className="text-sm text-rose-300">{error}</p>
              <button
                type="button"
                onClick={handleManualRefresh}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-mono text-white cursor-pointer"
              >
                Thử Lại
              </button>
            </div>
          ) : data?.requiresAuth ? (
            <div className="hsr-card p-10 bg-[#0a0d26]/90 border-[#3fe9d6]/30 text-center space-y-4">
              <h3 className="text-xl font-bold uppercase text-white font-[family-name:var(--font-rajdhani)]">
                Đăng Nhập Để Xem Bảng Xếp Hạng Máy Chủ
              </h3>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Vui lòng đăng nhập tài khoản Chỉ Huy để tra cứu thứ hạng máy chủ và vị trí của chính bạn trên bảng chiến tích Veyra.
              </p>
              <div className="flex justify-center">
                <Link
                  href="/login"
                  onClick={() => soundEngine.playClick()}
                  className="hsr-btn-gold py-2.5 px-6 text-xs font-bold"
                >
                  <span>ĐĂNG NHẬP NGAY</span>
                </Link>
              </div>
            </div>
          ) : entries.length === 0 ? (
            <div className="hsr-card p-10 bg-[#0a0d26]/90 border-[#f5c767]/25 text-center space-y-3">
              <p className="text-sm text-slate-300">
                Máy chủ này chưa ghi nhận dữ liệu chiến tích cho danh mục{" "}
                <strong className="text-[#f5c767]">{categoryMeta.label}</strong>.
              </p>
              <button
                type="button"
                onClick={onOpenPlayModal}
                className="hsr-btn-gold py-2 px-5 text-xs font-bold cursor-pointer"
              >
                <span>TRỞ THÀNH NGƯỜI ĐẦU TIÊN</span>
              </button>
            </div>
          ) : (
            <>
              {/* Podium Top 3 */}
              {topThree.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end pt-2">
                  {topThree.map((entry) => {
                    const theme = getPodiumCardTheme(entry.rank);
                    const displayTitle = resolveEntryDisplayTitle(
                      entry,
                      category
                    );
                    const orderClass =
                      topThree.length === 3
                        ? entry.rank === 1
                          ? "order-1 md:order-2"
                          : entry.rank === 2
                            ? "order-2 md:order-1"
                            : "order-3 md:order-3"
                        : "";
                    return (
                      <div
                        key={`podium-${entry.rank}-${displayTitle}`}
                        onClick={() => soundEngine.playClick()}
                        className={`rounded-2xl border p-5 flex flex-col items-center text-center gap-3 transition-transform hover:-translate-y-1 cursor-pointer ${theme.wrapper} ${orderClass}`}
                      >
                        <div className="w-full flex items-center justify-between">
                          <span
                            className={`text-xs font-mono font-extrabold uppercase tracking-wider ${theme.rankLabel}`}
                          >
                            Hạng #{entry.rank}
                          </span>
                          {renderEntryBadges(entry)}
                        </div>

                        <PortraitAvatar
                          key={`${entry.avatarImage}-${displayTitle}`}
                          imageUrl={entry.avatarImage}
                          fallbackName={displayTitle}
                          sizeClass={
                            entry.rank === 1
                              ? "w-16 h-16 text-xl"
                              : "w-14 h-14 text-lg"
                          }
                          ringClass={theme.ringClass}
                        />

                        <div className="min-w-0 w-full">
                          <div className="font-bold text-base text-white truncate">
                            {displayTitle}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {entry.subtitleText}
                          </div>
                        </div>

                        <div className="w-full pt-2 border-t border-white/10">
                          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                            {categoryMeta.scoreHeader}
                          </div>
                          <div
                            className={`text-xl font-black font-mono mt-0.5 ${theme.scoreColor}`}
                          >
                            {entry.metricDisplay}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Full Table */}
              <div className="hsr-card overflow-hidden bg-[#0a0d26]/90 border-[#f5c767]/30">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#12163b] text-xs uppercase font-[family-name:var(--font-rajdhani)] text-[#f5c767] tracking-wider border-b border-white/10">
                      <tr>
                        <th className="py-3.5 px-4 sm:px-6 text-center w-20">
                          Hạng
                        </th>
                        <th className="py-3.5 px-4 sm:px-6">
                          {category === "strongest_valkyria"
                            ? "Valkyria & Chủ Sở Hữu"
                            : "Chỉ Huy"}
                        </th>
                        <th className="py-3.5 px-4 sm:px-6 text-right">
                          {categoryMeta.scoreHeader}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {visibleEntries.map((entry) => {
                        const displayTitle = resolveEntryDisplayTitle(
                          entry,
                          category
                        );
                        return (
                          <tr
                            key={`row-${entry.rank}-${displayTitle}`}
                            onClick={() => soundEngine.playClick()}
                            className={`transition-colors cursor-pointer ${
                              entry.isCurrentUser
                                ? "bg-[#3fe9d6]/10 hover:bg-[#3fe9d6]/15"
                                : "hover:bg-white/5"
                            }`}
                          >
                            <td className="py-3.5 px-4 sm:px-6 text-center font-bold font-mono">
                              <span
                                className={`inline-flex items-center justify-center min-w-8 h-8 px-2 rounded-full text-xs font-extrabold ${getRankBadgeClass(
                                  entry.rank
                                )}`}
                              >
                                {entry.rank <= 3
                                  ? entry.rank
                                  : `#${entry.rank}`}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 sm:px-6">
                              <div className="flex items-center gap-3 min-w-0">
                                <PortraitAvatar
                                  key={`${entry.avatarImage}-${displayTitle}`}
                                  imageUrl={entry.avatarImage}
                                  fallbackName={displayTitle}
                                  sizeClass="w-10 h-10 text-sm"
                                  ringClass={
                                    entry.isCurrentUser
                                      ? "border-[#3fe9d6]"
                                      : entry.rank <= 3
                                        ? "border-[#f5c767]/70"
                                        : "border-white/20"
                                  }
                                />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`font-bold truncate ${
                                        entry.rank === 1
                                          ? "text-[#f5c767]"
                                          : "text-white"
                                      }`}
                                    >
                                      {displayTitle}
                                    </span>
                                    {renderEntryBadges(entry)}
                                  </div>
                                  <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                    {entry.subtitleText}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 sm:px-6 text-right font-mono font-bold whitespace-nowrap">
                              <span
                                className={
                                  entry.rank <= 3
                                    ? "text-[#f5c767] text-base"
                                    : "text-slate-100"
                                }
                              >
                                {entry.metricDisplay}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pinned My Rank (khi người chơi đã đăng nhập & có nhân vật trên máy chủ) */}
                {data?.myEntry && (
                  <div className="px-4 sm:px-6 py-3.5 bg-[#0e1538] border-t border-[#3fe9d6]/30 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="px-2.5 py-1 rounded-lg bg-[#3fe9d6]/15 border border-[#3fe9d6]/40 text-xs font-mono font-bold text-[#3fe9d6] shrink-0">
                        {data.myEntry.rank > 0
                          ? `Hạng #${data.myEntry.rank}`
                          : "Ngoài Top 50"}
                      </span>
                      <PortraitAvatar
                        key={`${data.myEntry.avatarImage}-${data.myEntry.rank}`}
                        imageUrl={data.myEntry.avatarImage}
                        fallbackName={resolveEntryDisplayTitle(
                          data.myEntry,
                          category
                        )}
                        sizeClass="w-9 h-9 text-xs"
                        ringClass="border-[#3fe9d6]"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          Vị trí của bạn:{" "}
                          {resolveEntryDisplayTitle(data.myEntry, category)}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {data.myEntry.subtitleText}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono text-sm font-bold text-[#3fe9d6] shrink-0">
                      {data.myEntry.metricDisplay}
                    </div>
                  </div>
                )}

                {/* Expand + Join CTA Bar */}
                <div className="p-4 bg-[#0e1338] border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    {entries.length > INITIAL_VISIBLE_ROWS && (
                      <button
                        type="button"
                        onClick={handleToggleExpand}
                        className="px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-mono font-bold text-[#3fe9d6] cursor-pointer"
                      >
                        {expanded
                          ? "Thu gọn Top 10"
                          : `Xem Top ${Math.max(50, entries.length)}`}
                      </button>
                    )}
                    <span className="text-slate-400">
                      Bạn muốn ghi tên mình lên Bảng Chiến Tích? Hãy bước vào vùng đất Veyra ngay hôm nay!
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenPlayModal}
                    className="hsr-btn-gold py-1.5 px-4 text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    <span>THAM GIA TRANH HẠNG</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

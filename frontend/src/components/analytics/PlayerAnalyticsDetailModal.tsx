"use client";

import {
  PLATFORM_ORDER,
  PlayerAnalyticsDetailResponse,
  formatCompactNumber,
  formatDateTimeVi,
  formatDurationMinutes,
  formatFps,
  getLifecycleMeta,
  getPlatformLabel,
} from "@/services/analytics.service";

interface PlayerAnalyticsDetailModalProps {
  isOpen: boolean;
  isLoading: boolean;
  error: string | null;
  detail: PlayerAnalyticsDetailResponse | null;
  onClose: () => void;
}

export default function PlayerAnalyticsDetailModal({
  isOpen,
  isLoading,
  error,
  detail,
  onClose,
}: PlayerAnalyticsDetailModalProps) {
  if (!isOpen) return null;

  const lifecycleMeta = detail
    ? getLifecycleMeta(detail.analyticsMeta.lifecycleSegment)
    : null;

  const arenaMatches = detail?.stats.ArenaMatches ?? 0;
  const arenaWins = detail?.stats.ArenaWins ?? 0;
  const arenaWinRate =
    arenaMatches > 0 ? Math.round((arenaWins / arenaMatches) * 1000) / 10 : 0;

  const battleStarts = detail?.stats.BattleStarts ?? 0;
  const battleWins = detail?.stats.BattleWins ?? 0;
  const pveWinRate =
    battleStarts > 0
      ? Math.round((battleWins / battleStarts) * 1000) / 10
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết thống kê người chơi"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#080c21] border border-[#3fe9d6]/30 shadow-2xl p-5 sm:p-7 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#3fe9d6]/15 text-[#3fe9d6] border border-[#3fe9d6]/30 text-[10px] font-mono font-bold uppercase">
                Hồ Sơ Phân Tích Người Chơi
              </span>
              {lifecycleMeta && (
                <span
                  className={`px-2.5 py-0.5 rounded-full border text-[10px] font-mono font-bold ${lifecycleMeta.badgeClass}`}
                >
                  {lifecycleMeta.label}
                </span>
              )}
              {detail?.masterUser.IsBanned && (
                <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-mono font-bold">
                  Đang Bị Khóa
                </span>
              )}
            </div>
            <h3 className="text-xl font-bold text-white font-[family-name:var(--font-rajdhani)] uppercase tracking-wide">
              {detail?.profile.InGameName || "Đang tải hồ sơ..."}
            </h3>
            {detail && (
              <p className="text-xs font-mono text-slate-400">
                Tài khoản: {detail.masterUser.Username || "Chưa đặt"} · Cụm:{" "}
                <span className="text-[#f5c767]">{detail.serverName}</span> ·
                Phương thức: {detail.masterUser.Provider} · Tuổi tài khoản:{" "}
                {detail.analyticsMeta.accountAgeDays} ngày
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        {isLoading && (
          <div className="py-12 text-center text-xs font-mono text-[#3fe9d6]">
            Đang tải dữ liệu phân tích chi tiết của Chỉ Huy...
          </div>
        )}

        {!isLoading && error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-mono text-rose-200">
            {error}
          </div>
        )}

        {!isLoading && !error && detail && (
          <div className="space-y-5">
            {/* Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-[#050716] border border-white/10">
                <div className="text-[11px] font-mono text-slate-400">
                  Cấp & Lực Chiến
                </div>
                <div className="text-lg font-bold font-[family-name:var(--font-rajdhani)] text-[#f5c767]">
                  Lv.{detail.profile.Level} ·{" "}
                  {formatCompactNumber(detail.profile.TotalCombatPower)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#050716] border border-white/10">
                <div className="text-[11px] font-mono text-slate-400">
                  Tiến Độ Chiến Dịch
                </div>
                <div className="text-lg font-bold font-[family-name:var(--font-rajdhani)] text-[#3fe9d6]">
                  Ải {detail.progress.MaxStage} · ★{" "}
                  {detail.analyticsMeta.totalStars}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#050716] border border-white/10">
                <div className="text-[11px] font-mono text-slate-400">
                  Kho Tướng & Trang Bị
                </div>
                <div className="text-lg font-bold font-[family-name:var(--font-rajdhani)] text-white">
                  {detail.analyticsMeta.heroCount} Tướng ·{" "}
                  {detail.analyticsMeta.equipCount} Món
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#050716] border border-white/10">
                <div className="text-[11px] font-mono text-slate-400">
                  Số Dư Ví Hiện Tại
                </div>
                <div className="text-xs font-mono text-slate-200 mt-1">
                  Vàng:{" "}
                  <strong className="text-[#f5c767]">
                    {formatCompactNumber(detail.wallet.Gold)}
                  </strong>{" "}
                  · Ngọc:{" "}
                  <strong className="text-[#3fe9d6]">
                    {formatCompactNumber(detail.wallet.Gems)}
                  </strong>
                </div>
              </div>
            </div>

            {/* Detailed Activity Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs font-mono">
              <div className="p-4 rounded-xl bg-[#050716] border border-[#3fe9d6]/25 space-y-2">
                <div className="text-[#3fe9d6] font-bold uppercase">
                  Thời Gian Chơi &amp; Phiên
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Tổng / Hôm nay:</span>
                  <span className="text-white font-semibold">
                    {formatDurationMinutes(
                      detail.analyticsMeta.totalPlaytimeMinutes
                    )}{" "}
                    /{" "}
                    {formatDurationMinutes(
                      detail.analyticsMeta.todayPlaytimeMinutes
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Số phiên / TB phiên:</span>
                  <span className="text-white">
                    {detail.analyticsMeta.totalSessions} phiên ·{" "}
                    {formatDurationMinutes(
                      detail.analyticsMeta.avgSessionMinutes
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Phiên lâu nhất / Thiết bị:</span>
                  <span className="text-[#f5c767]">
                    {formatDurationMinutes(
                      detail.analyticsMeta.longestSessionMinutes
                    )}{" "}
                    ·{" "}
                    {getPlatformLabel(
                      detail.analyticsMeta.lastPlatform ||
                        detail.stats.LastPlatform
                    )}
                  </span>
                </div>
              </div>

              <div className="md:col-span-2 lg:col-span-3 p-4 rounded-xl bg-[#050716] border border-[#f5c767]/25 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-[#f5c767] font-bold uppercase">
                    Nền Tảng &amp; Hiệu Năng FPS
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#3fe9d6]/15 border border-[#3fe9d6]/30 text-[#3fe9d6] font-bold">
                      FPS TB: {formatFps(detail.analyticsMeta.avgFps)}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-white/5 border border-white/10 text-slate-300">
                      FPS gần nhất: {formatFps(detail.analyticsMeta.lastFps)}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-white/5 border border-white/10 text-slate-300">
                      Nền tảng cuối:{" "}
                      <strong className="text-white">
                        {getPlatformLabel(
                          detail.analyticsMeta.lastPlatform ||
                            detail.stats.LastPlatform
                        )}
                      </strong>
                    </span>
                  </div>
                </div>

                {detail.analyticsMeta.platformsUsed &&
                  detail.analyticsMeta.platformsUsed.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-slate-400">Đã đăng nhập trên:</span>
                      {detail.analyticsMeta.platformsUsed.map((pk) => (
                        <span
                          key={pk}
                          className="px-2 py-0.5 rounded-md bg-[#3fe9d6]/10 border border-[#3fe9d6]/25 text-[#3fe9d6]"
                        >
                          {getPlatformLabel(pk)}
                        </span>
                      ))}
                    </div>
                  )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  {PLATFORM_ORDER.filter((pk) => {
                    const hasUsed =
                      detail.analyticsMeta.platformsUsed?.includes(pk);
                    const hasFps =
                      (detail.analyticsMeta.avgFpsByPlatform?.[pk] ?? 0) > 0;
                    const hasPlaytime =
                      (detail.stats.PlaytimeByPlatform?.[pk] ?? 0) > 0;
                    return hasUsed || hasFps || hasPlaytime;
                  }).map((pk) => {
                    const pFps =
                      detail.analyticsMeta.avgFpsByPlatform?.[pk] ??
                      detail.stats.FpsByPlatform?.[pk]?.AvgFps ??
                      0;
                    const pSeconds =
                      detail.stats.PlaytimeByPlatform?.[pk] ?? 0;
                    const pMinutes = Math.round((pSeconds / 60) * 10) / 10;
                    return (
                      <div
                        key={pk}
                        className="p-2.5 rounded-lg bg-white/[0.03] border border-white/10 space-y-1"
                      >
                        <div className="font-bold text-white uppercase">
                          {getPlatformLabel(pk)}
                        </div>
                        <div className="text-[#f5c767]">
                          {formatFps(pFps)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {formatDurationMinutes(pMinutes)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#050716] border border-white/10 space-y-2">
                <div className="text-[#3fe9d6] font-bold uppercase">
                  Chiến Đấu & Chiến Dịch
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Bắt đầu / Thắng PVE:</span>
                  <span className="text-white">
                    {battleStarts} / {battleWins} ({pveWinRate}%)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Mở rương chương:</span>
                  <span className="text-white">
                    {detail.stats.ChapterChestClaims}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Ải đã vượt / Tut:</span>
                  <span className="text-white">
                    {detail.analyticsMeta.clearedStagesCount} ải ·{" "}
                    {detail.analyticsMeta.completedTutorialsCount} bước
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#050716] border border-white/10 space-y-2">
                <div className="text-rose-300 font-bold uppercase">
                  Đấu Trường PvP
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Lượt vào / Số trận:</span>
                  <span className="text-white">
                    {detail.stats.ArenaJoins} / {arenaMatches}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Thắng / Bại:</span>
                  <span className="text-white">
                    {arenaWins} / {detail.stats.ArenaLosses}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Tỷ lệ thắng PvP:</span>
                  <span className="text-emerald-300 font-bold">
                    {arenaWinRate}%
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#050716] border border-white/10 space-y-2">
                <div className="text-[#f5c767] font-bold uppercase">
                  Triệu Hồi Gacha
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Tổng lượt / Phiên x10:</span>
                  <span className="text-white">
                    {detail.stats.TotalGachaRolls} /{" "}
                    {detail.stats.GachaTenPulls}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Vé / Ngọc đã dùng:</span>
                  <span className="text-white">
                    {detail.stats.GachaTicketsSpent} vé ·{" "}
                    {formatCompactNumber(detail.stats.GachaGemsSpent)} ngọc
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Tướng mới nhận:</span>
                  <span className="text-[#f5c767] font-bold">
                    {detail.stats.GachaNewHeroesCount}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#050716] border border-white/10 space-y-2">
                <div className="text-purple-300 font-bold uppercase">
                  Phát Triển Tướng & Trang Bị
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Tăng cấp / Đột phá:</span>
                  <span className="text-white">
                    {detail.stats.HeroLevelUps} /{" "}
                    {detail.stats.HeroQualityPromotes}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Nâng sao / Ghép mảnh:</span>
                  <span className="text-white">
                    {detail.stats.HeroStarPromotes} /{" "}
                    {detail.stats.HeroSummonsFromShard}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">
                    Cường hóa / Phân giải đồ:
                  </span>
                  <span className="text-white">
                    {detail.stats.EquipEnhances} /{" "}
                    {detail.stats.EquipSalvages}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#050716] border border-white/10 space-y-2">
                <div className="text-emerald-300 font-bold uppercase">
                  Cửa Hàng, Giftcode & Thư
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Mua cửa hàng:</span>
                  <span className="text-white">
                    {detail.stats.ShopPurchases} lượt
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Giftcode / Hòm thư:</span>
                  <span className="text-white">
                    {detail.stats.GiftcodesRedeemed} /{" "}
                    {detail.stats.MailClaims}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Tổng hành động:</span>
                  <span className="text-[#3fe9d6] font-bold">
                    {detail.stats.TotalActions.toLocaleString("vi-VN")}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#050716] border border-white/10 space-y-2">
                <div className="text-amber-300 font-bold uppercase">
                  Dòng Chảy Tài Nguyên Cá Nhân
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Vàng (+ / -):</span>
                  <span className="text-white">
                    +{formatCompactNumber(detail.stats.TotalGoldEarned)} / -
                    {formatCompactNumber(detail.stats.TotalGoldSpent)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Ngọc (+ / -):</span>
                  <span className="text-white">
                    +{formatCompactNumber(detail.stats.TotalGemsEarned)} / -
                    {formatCompactNumber(detail.stats.TotalGemsSpent)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Thể lực tiêu hao:</span>
                  <span className="text-white">
                    {formatCompactNumber(detail.stats.TotalEnergySpent)}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
              <span>
                Hoạt động cuối:{" "}
                <strong className="text-slate-200">
                  {formatDateTimeVi(
                    detail.stats.LastActiveAt || detail.masterUser.LastLogin
                  )}
                </strong>{" "}
                ({detail.analyticsMeta.daysSinceLastActive} ngày trước)
              </span>
              <span>
                Hành động gần nhất:{" "}
                <strong className="text-[#3fe9d6]">
                  {detail.stats.LastAction || "Chưa ghi nhận"}
                </strong>
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

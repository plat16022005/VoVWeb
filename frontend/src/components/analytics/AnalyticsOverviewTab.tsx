"use client";

import {
  AnalyticsDailyPoint,
  AnalyticsOverview,
  PLATFORM_ORDER,
  formatCompactNumber,
  formatDurationMinutes,
  formatFps,
  formatPercent,
  getPlatformLabel,
} from "@/services/analytics.service";
import AnalyticsTrendChart from "./AnalyticsTrendChart";

interface AnalyticsOverviewTabProps {
  overview: AnalyticsOverview | null;
  dailySeries: AnalyticsDailyPoint[];
  selectedServerLabel?: string;
}

export default function AnalyticsOverviewTab({
  overview,
  dailySeries,
  selectedServerLabel,
}: AnalyticsOverviewTabProps) {
  const totalUsers = overview?.TotalUsers ?? 0;
  const activeCount = overview?.ActiveCount ?? 0;
  const bannedCount = overview?.BannedCount ?? 0;
  const dau = overview?.Engagement.DAU ?? 0;
  const wau = overview?.Engagement.WAU ?? 0;
  const mau = overview?.Engagement.MAU ?? 0;

  const providers = [
    {
      label: "Email",
      count: overview?.ProviderBreakdown.Email ?? 0,
      color: "bg-[#3fe9d6]",
      text: "text-[#3fe9d6]",
    },
    {
      label: "Google",
      count: overview?.ProviderBreakdown.Google ?? 0,
      color: "bg-[#f5c767]",
      text: "text-[#f5c767]",
    },
    {
      label: "Khách (Guest)",
      count: overview?.ProviderBreakdown.Guest ?? 0,
      color: "bg-purple-400",
      text: "text-purple-300",
    },
    {
      label: "Khác",
      count: overview?.ProviderBreakdown.Other ?? 0,
      color: "bg-slate-400",
      text: "text-slate-300",
    },
  ];

  const battleStarts = overview?.Lifetime.TotalBattleStarts ?? 0;
  const battleWins = overview?.Lifetime.TotalBattleWins ?? 0;
  const battleWinRate =
    battleStarts > 0 ? Math.round((battleWins / battleStarts) * 1000) / 10 : 0;

  const goldEarned = overview?.Lifetime.GoldEarned ?? 0;
  const goldSpent = overview?.Lifetime.GoldSpent ?? 0;
  const goldSinkRate =
    goldEarned > 0 ? Math.round((goldSpent / goldEarned) * 1000) / 10 : 0;

  const gemsEarned = overview?.Lifetime.GemsEarned ?? 0;
  const gemsSpent = overview?.Lifetime.GemsSpent ?? 0;
  const gemsSinkRate =
    gemsEarned > 0 ? Math.round((gemsSpent / gemsEarned) * 1000) / 10 : 0;

  const kpiCards = [
    {
      title: "Tổng Tài Khoản Hệ Thống",
      value: formatCompactNumber(totalUsers),
      badge: `+${overview?.NewUsers.Today ?? 0} hôm nay`,
      subtext: `+${overview?.NewUsers.Last7d ?? 0} (7 ngày) · +${overview?.NewUsers.Last30d ?? 0} (30 ngày)`,
      accent: "border-[#3fe9d6]/30 text-[#3fe9d6]",
    },
    {
      title: "Người Chơi Hoạt Động (DAU)",
      value: formatCompactNumber(dau),
      badge: `DAU/MAU ${formatPercent(overview?.Engagement.StickinessDauMau)}`,
      subtext: `WAU: ${formatCompactNumber(wau)} · MAU: ${formatCompactNumber(mau)} · DAU/WAU ${formatPercent(overview?.Engagement.StickinessDauWau)}`,
      accent: "border-emerald-500/30 text-emerald-400",
    },
    {
      title: "Chuyển Đổi Tài Khoản Chính Thức",
      value: formatPercent(overview?.GuestConversionRate),
      badge: `${overview?.GuestLinkedCount ?? 0} lượt liên kết`,
      subtext: `Email: ${overview?.ProviderBreakdown.Email ?? 0} · Google: ${overview?.ProviderBreakdown.Google ?? 0} · Guest: ${overview?.ProviderBreakdown.Guest ?? 0}`,
      accent: "border-[#f5c767]/30 text-[#f5c767]",
    },
    {
      title: "Vận Hành & An Toàn Hệ Thống",
      value: `${overview?.Operations.ServerCount ?? 0} Cụm`,
      badge: `${overview?.Operations.OpenTickets ?? 0}/${overview?.Operations.TotalTickets ?? 0} phiếu mở`,
      subtext: `Hoạt động: ${activeCount} · Bị khóa: ${bannedCount} (${formatPercent(overview?.BanRate)}) · ${overview?.Operations.ActiveGiftcodes ?? 0} giftcode mở`,
      accent: "border-purple-500/30 text-purple-300",
    },
  ];

  const lifetimeItems = [
    {
      label: "Tổng Lượt Đăng Nhập",
      value: formatCompactNumber(overview?.Lifetime.TotalLogins ?? 0),
      sub: `${overview?.Lifetime.GuestLinkedCount ?? 0} lượt nâng cấp Guest`,
    },
    {
      label: "Chiến Dịch PVE (Thắng/Trận)",
      value: `${formatCompactNumber(battleWins)} / ${formatCompactNumber(battleStarts)}`,
      sub: `Tỷ lệ thắng ${battleWinRate}%`,
    },
    {
      label: "Trận Đấu Trường PvP",
      value: formatCompactNumber(overview?.Lifetime.TotalArenaMatches ?? 0),
      sub: "Tổng số trận đã hoàn tất",
    },
    {
      label: "Lượt Triệu Hồi Gacha",
      value: formatCompactNumber(overview?.Lifetime.TotalGachaRolls ?? 0),
      sub: "Tích lũy toàn bộ banner",
    },
    {
      label: "Giao Dịch Cửa Hàng",
      value: formatCompactNumber(overview?.Lifetime.TotalShopPurchases ?? 0),
      sub: "Lượt mua vật phẩm & gói",
    },
    {
      label: "Giftcode & Hòm Thư",
      value: `${formatCompactNumber(overview?.Lifetime.TotalGiftcodeRedemptions ?? 0)} / ${formatCompactNumber(overview?.Lifetime.TotalMailClaims ?? 0)}`,
      sub: "Lượt nhập mã / nhận quà thư",
    },
  ];

  const playtimeCards = [
    {
      title: "Tổng Thời Gian Chơi",
      value: `${overview?.Playtime.TotalPlaytimeHours ?? 0} giờ`,
      badge: `${overview?.Playtime.TrackedUsersCount ?? 0} người chơi`,
      subtext: `Tổng ${formatCompactNumber(overview?.Playtime.TotalPlaytimeSeconds ?? 0)} giây · ${formatCompactNumber(overview?.Playtime.TotalSessions ?? 0)} phiên`,
      accent: "border-[#3fe9d6]/25",
    },
    {
      title: "TB Thời Gian / Người Chơi",
      value: formatDurationMinutes(
        overview?.Playtime.AvgPlaytimeMinutesPerUser
      ),
      badge: `TB ${formatDurationMinutes(overview?.Playtime.AvgSessionMinutes)}/phiên`,
      subtext: "Tính trên các tài khoản đã ghi nhận phiên chơi",
      accent: "border-[#f5c767]/25",
    },
    {
      title: "Thời Gian Chơi Hôm Nay",
      value: formatDurationMinutes(overview?.Playtime.TodayPlaytimeMinutes),
      badge: `${overview?.Playtime.TodaySessions ?? 0} phiên hôm nay`,
      subtext: `Tương đương ${formatCompactNumber(overview?.Playtime.TodayPlaytimeSeconds ?? 0)} giây tích lũy trong ngày`,
      accent: "border-emerald-500/25",
    },
    {
      title: "TB Thời Gian / DAU Hôm Nay",
      value: formatDurationMinutes(
        overview?.Playtime.TodayAvgPlaytimeMinutesPerDau
      ),
      badge: `DAU ${dau}`,
      subtext: "Mức độ gắn bó trung bình của mỗi người chơi trong ngày",
      accent: "border-purple-500/25",
    },
  ];

  return (
    <div className="space-y-6">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <div
            key={card.title}
            className={`relative overflow-hidden rounded-2xl p-5 bg-[#090c21]/90 backdrop-blur-md border ${card.accent} shadow-lg`}
          >
            <div className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-2">
              {card.title}
            </div>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <span className="text-3xl font-extrabold font-[family-name:var(--font-rajdhani)] text-white">
                {card.value}
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-200 shrink-0">
                {card.badge}
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-400 leading-relaxed">
              {card.subtext}
            </p>
          </div>
        ))}
      </div>

      {/* 4 Playtime KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {playtimeCards.map((card) => (
          <div
            key={card.title}
            className={`rounded-2xl p-4 sm:p-5 bg-[#090c21]/85 border ${card.accent} shadow-lg`}
          >
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
              {card.title}
            </div>
            <div className="flex items-baseline justify-between gap-2 mb-1">
              <span className="text-2xl font-extrabold font-[family-name:var(--font-rajdhani)] text-white">
                {card.value}
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-300 shrink-0">
                {card.badge}
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-400 leading-relaxed">
              {card.subtext}
            </p>
          </div>
        ))}
      </div>

      {/* Daily Trend Chart */}
      <AnalyticsTrendChart
        dailySeries={dailySeries}
        serverLabel={selectedServerLabel}
      />

      {/* Platform & FPS Survey Overview */}
      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
              Khảo Sát Nền Tảng & Hiệu Năng FPS Toàn Game
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Phân bổ thiết bị người chơi sử dụng, tổng giờ chơi và FPS trung bình gia quyền theo thời gian thực tế.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="px-3 py-1.5 rounded-xl bg-[#3fe9d6]/15 border border-[#3fe9d6]/30 text-[#3fe9d6] font-bold">
              FPS Trung Bình Toàn Bộ: {formatFps(overview?.Performance.OverallAvgFps)}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-300">
              Đã ghi nhận FPS:{" "}
              <strong className="text-white">
                {(overview?.Performance.FpsTrackedUsersCount ?? 0).toLocaleString("vi-VN")}
              </strong>{" "}
              người chơi
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {PLATFORM_ORDER.map((pk) => {
            const perf = overview?.Performance.ByPlatform[pk];
            const usersCount =
              perf?.UsersCount ?? overview?.PlatformBreakdown[pk] ?? 0;
            const playtimeHours =
              perf?.PlaytimeHours ?? overview?.PlatformPlaytimeHours[pk] ?? 0;
            const avgFps = perf?.AvgFps ?? 0;
            const fpsTracked = perf?.FpsTrackedUsersCount ?? 0;
            const totalPlatformUsers = PLATFORM_ORDER.reduce(
              (sum, key) =>
                sum +
                (overview?.Performance.ByPlatform[key]?.UsersCount ??
                  overview?.PlatformBreakdown[key] ??
                  0),
              0
            );
            const sharePct =
              totalPlatformUsers > 0
                ? Math.round((usersCount / totalPlatformUsers) * 1000) / 10
                : 0;

            return (
              <div
                key={pk}
                className="rounded-xl p-4 bg-[#050716] border border-white/10 space-y-2"
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="font-bold text-white uppercase">
                    {getPlatformLabel(pk)}
                  </span>
                  <span className="text-[11px] text-[#3fe9d6] font-semibold">
                    {sharePct}%
                  </span>
                </div>
                <div className="text-2xl font-extrabold font-[family-name:var(--font-rajdhani)] text-white">
                  {usersCount.toLocaleString("vi-VN")}{" "}
                  <span className="text-xs font-mono font-normal text-slate-400">
                    người chơi
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#3fe9d6] to-[#f5c767]"
                    style={{ width: `${Math.min(100, Math.max(0, sharePct))}%` }}
                  />
                </div>
                <div className="pt-1 space-y-0.5 text-[11px] font-mono text-slate-400">
                  <div className="flex items-center justify-between">
                    <span>FPS TB:</span>
                    <strong className="text-[#f5c767]">{formatFps(avgFps)}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Giờ chơi:</span>
                    <strong className="text-slate-200">{playtimeHours} giờ</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Có đo FPS:</span>
                    <strong className="text-slate-300">
                      {fpsTracked.toLocaleString("vi-VN")}
                    </strong>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Provider Breakdown & Lifetime Economy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Provider & Role Breakdown */}
        <div className="lg:col-span-5 rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-5 shadow-xl">
          <div className="border-b border-white/10 pb-3">
            <h3 className="text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
              Cơ Cấu Tài Khoản & Phương Thức Đăng Ký
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Phân bổ phương thức đăng nhập và vai trò quản lý trên hệ thống.
            </p>
          </div>

          {/* Stacked Bar */}
          <div className="h-3.5 w-full rounded-full bg-[#050716] overflow-hidden flex border border-white/10">
            {providers.map((p) => {
              const pct = totalUsers > 0 ? (p.count / totalUsers) * 100 : 0;
              if (pct <= 0) return null;
              return (
                <div
                  key={p.label}
                  style={{ width: `${pct}%` }}
                  className={`${p.color} h-full transition-all`}
                  title={`${p.label}: ${p.count}`}
                />
              );
            })}
          </div>

          <div className="space-y-2.5">
            {providers.map((p) => {
              const pct =
                totalUsers > 0
                  ? Math.round((p.count / totalUsers) * 1000) / 10
                  : 0;
              return (
                <div
                  key={p.label}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#050716] border border-white/5 text-xs font-mono"
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`w-2.5 h-2.5 rounded-full ${p.color}`} />
                    <span className="text-slate-200 font-semibold">
                      {p.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`font-bold ${p.text}`}>
                      {p.count.toLocaleString("vi-VN")}
                    </span>
                    <span className="text-slate-400 w-12 text-right">
                      {pct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Role Breakdown */}
          <div className="pt-2 border-t border-white/10">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2">
              Phân Bổ Vai Trò Tài Khoản
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(overview?.RoleBreakdown || {}).map(
                ([roleKey, count]) => (
                  <span
                    key={roleKey}
                    className="px-3 py-1 rounded-xl bg-white/5 border border-white/10 text-xs font-mono text-slate-200"
                  >
                    <span className="uppercase text-slate-400">{roleKey}:</span>{" "}
                    <strong className="text-white">{count}</strong>
                  </span>
                )
              )}
              {Object.keys(overview?.RoleBreakdown || {}).length === 0 && (
                <span className="text-xs font-mono text-slate-500">
                  Chưa có dữ liệu vai trò.
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Lifetime Counters & Economy Sink */}
        <div className="lg:col-span-7 rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-5 shadow-xl">
          <div className="border-b border-white/10 pb-3">
            <h3 className="text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
              Chỉ Số Tích Lũy Toàn Thời Gian & Cân Đối Kinh Tế
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Tổng hợp toàn bộ lượt thao tác gameplay và lưu lượng tài nguyên
              Vàng / Ngọc / Thể lực.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {lifetimeItems.map((item) => (
              <div
                key={item.label}
                className="p-3.5 rounded-xl bg-[#050716] border border-white/5 space-y-1"
              >
                <div className="text-[11px] font-mono text-slate-400">
                  {item.label}
                </div>
                <div className="text-xl font-bold font-[family-name:var(--font-rajdhani)] text-white">
                  {item.value}
                </div>
                <div className="text-[10px] font-mono text-slate-500">
                  {item.sub}
                </div>
              </div>
            ))}
          </div>

          {/* Economy Balance Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div className="p-4 rounded-xl bg-[#050716] border border-[#f5c767]/25 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#f5c767] font-bold">Vàng (Gold)</span>
                <span className="text-slate-400">Sink {goldSinkRate}%</span>
              </div>
              <div className="text-xs font-mono text-slate-300">
                Kiếm:{" "}
                <strong className="text-emerald-300">
                  +{formatCompactNumber(goldEarned)}
                </strong>
              </div>
              <div className="text-xs font-mono text-slate-300">
                Tiêu:{" "}
                <strong className="text-rose-300">
                  -{formatCompactNumber(goldSpent)}
                </strong>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#050716] border border-[#3fe9d6]/25 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#3fe9d6] font-bold">Ngọc (Gems)</span>
                <span className="text-slate-400">Sink {gemsSinkRate}%</span>
              </div>
              <div className="text-xs font-mono text-slate-300">
                Kiếm:{" "}
                <strong className="text-emerald-300">
                  +{formatCompactNumber(gemsEarned)}
                </strong>
              </div>
              <div className="text-xs font-mono text-slate-300">
                Tiêu:{" "}
                <strong className="text-rose-300">
                  -{formatCompactNumber(gemsSpent)}
                </strong>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#050716] border border-emerald-500/25 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-emerald-300 font-bold">Thể Lực</span>
                <span className="text-slate-400">Tiêu hao</span>
              </div>
              <div className="text-2xl font-bold font-[family-name:var(--font-rajdhani)] text-white">
                {formatCompactNumber(overview?.Lifetime.EnergySpent ?? 0)}
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Tổng điểm đã dùng vào phó bản
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

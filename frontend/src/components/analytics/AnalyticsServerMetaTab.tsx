"use client";

import { useMemo, useState } from "react";
import {
  AnalyticsLevelBucketKey,
  AnalyticsServerSummary,
  PLATFORM_ORDER,
  PLAYTIME_BUCKET_ORDER,
  formatCompactNumber,
  formatDurationMinutes,
  formatFps,
  getEquipmentRarityLabel,
  getPlatformLabel,
  getPlaytimeBucketLabel,
  getTutorialStepLabel,
} from "@/services/analytics.service";

interface AnalyticsServerMetaTabProps {
  servers: Record<string, AnalyticsServerSummary>;
  selectedServerFilter: string;
}

const LEVEL_BUCKET_ORDER: readonly AnalyticsLevelBucketKey[] = [
  "1-5",
  "6-10",
  "11-20",
  "21-30",
  "31-50",
  "51+",
];

export default function AnalyticsServerMetaTab({
  servers,
  selectedServerFilter,
}: AnalyticsServerMetaTabProps) {
  const serverList = useMemo(
    () =>
      Object.values(servers).sort((a, b) =>
        a.ServerId.localeCompare(b.ServerId)
      ),
    [servers]
  );

  const [focusedServerId, setFocusedServerId] = useState<string>("");

  const activeServer = useMemo(() => {
    if (selectedServerFilter && servers[selectedServerFilter]) {
      return servers[selectedServerFilter];
    }
    if (focusedServerId && servers[focusedServerId]) {
      return servers[focusedServerId];
    }
    return serverList[0] || null;
  }, [selectedServerFilter, focusedServerId, servers, serverList]);

  if (serverList.length === 0) {
    return (
      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-12 text-center text-xs font-mono text-slate-400">
        Chưa có dữ liệu thống kê chi tiết theo từng cụm máy chủ.
      </div>
    );
  }

  const maxLevelBucketCount = activeServer
    ? Math.max(
        1,
        ...LEVEL_BUCKET_ORDER.map(
          (k) => activeServer.LevelDistribution[k] || 0
        )
      )
    : 1;

  const maxPlaytimeBucketCount = activeServer
    ? Math.max(
        1,
        ...PLAYTIME_BUCKET_ORDER.map(
          (k) => activeServer.PlaytimeDistribution[k] || 0
        )
      )
    : 1;

  const totalEquipsInServer = activeServer
    ? Math.max(
        1,
        Object.values(activeServer.EquipmentRarityDist).reduce(
          (sum, v) => sum + v,
          0
        )
      )
    : 1;

  const stageMaxRows = activeServer
    ? Object.entries(activeServer.StageMaxDistribution).sort(
        (a, b) => b[1] - a[1]
      )
    : [];

  const stageClearRows = activeServer
    ? Object.entries(activeServer.StageClearCounts).sort((a, b) =>
        a[0].localeCompare(b[0])
      )
    : [];

  const tutorialRows = activeServer
    ? Object.entries(activeServer.TutorialCompletionCounts).sort((a, b) =>
        a[0].localeCompare(b[0])
      )
    : [];

  return (
    <div className="space-y-6">
      {/* 1. Server Comparison Table */}
      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
              So Sánh Chỉ Số Các Cụm Máy Chủ
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Chọn một cụm máy chủ bên dưới để xem phân bố cấp độ, tiến độ vượt
              ải và meta Valkyria chi tiết.
            </p>
          </div>
          <span className="text-xs font-mono text-[#3fe9d6]">
            {serverList.length} cụm máy chủ
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="border-b border-white/10 text-slate-400 uppercase text-[11px]">
                <th className="py-3 px-3">Máy Chủ</th>
                <th className="py-3 px-3 text-right">Người Chơi</th>
                <th className="py-3 px-3 text-right">Active 24h / 7d / 30d</th>
                <th className="py-3 px-3 text-right">Cấp TB / Max</th>
                <th className="py-3 px-3 text-right">Lực Chiến TB / Max</th>
                <th className="py-3 px-3 text-right">Thời Gian Chơi</th>
                <th className="py-3 px-3 text-right">Hiệu Năng FPS</th>
                <th className="py-3 px-3 text-right">Đấu Trường</th>
                <th className="py-3 px-3 text-right">Tài Sản Lưu Trữ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {serverList.map((srv) => {
                const isSelected = activeServer?.ServerId === srv.ServerId;
                return (
                  <tr
                    key={srv.ServerId}
                    onClick={() => setFocusedServerId(srv.ServerId)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-[#f5c767]/10"
                        : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <td className="py-3 px-3">
                      <div className="font-bold text-white flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isSelected ? "bg-[#f5c767]" : "bg-[#3fe9d6]"
                          }`}
                        />
                        <span>{srv.ServerName}</span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        TB {srv.AvgHeroesPerPlayer} tướng ·{" "}
                        {srv.AvgEquipsPerPlayer} trang bị
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right text-white font-bold">
                      {srv.PlayersCount.toLocaleString("vi-VN")}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-300">
                      <span className="text-emerald-300">{srv.Active24h}</span>{" "}
                      / {srv.Active7d} / {srv.Active30d}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-300">
                      {srv.AvgLevel} /{" "}
                      <strong className="text-[#3fe9d6]">{srv.MaxLevel}</strong>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-300">
                      {formatCompactNumber(srv.AvgCombatPower)} /{" "}
                      <strong className="text-[#f5c767]">
                        {formatCompactNumber(srv.MaxCombatPower)}
                      </strong>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-300">
                      <div>
                        <strong className="text-[#3fe9d6]">
                          {srv.TotalPlaytimeHours}g
                        </strong>{" "}
                        ({srv.TotalSessions} phiên)
                      </div>
                      <div className="text-[10px] text-slate-400">
                        TB{" "}
                        {formatDurationMinutes(srv.AvgPlaytimeMinutesPerPlayer)}
                        /người
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-300">
                      <div>
                        <strong className="text-[#f5c767]">
                          {formatFps(srv.AvgFps)}
                        </strong>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {srv.FpsTrackedPlayers.toLocaleString("vi-VN")} đo FPS
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-300">
                      {srv.ArenaParticipants.toLocaleString("vi-VN")}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-300">
                      <div>
                        Vàng:{" "}
                        <strong className="text-[#f5c767]">
                          {formatCompactNumber(srv.EconomyHoldings.TotalGold)}
                        </strong>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Ngọc:{" "}
                        <span className="text-[#3fe9d6]">
                          {formatCompactNumber(srv.EconomyHoldings.TotalGems)}
                        </span>{" "}
                        (TB {formatCompactNumber(srv.EconomyHoldings.AvgGems)})
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {activeServer && (
        <>
          {/* 2. Level Distribution & Equipment Rarity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h4 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
                  Phân Bố Cấp Độ — {activeServer.ServerName}
                </h4>
                <span className="text-xs font-mono text-slate-400">
                  TB Lv.{activeServer.AvgLevel}
                </span>
              </div>

              <div className="space-y-3">
                {LEVEL_BUCKET_ORDER.map((bucket) => {
                  const val = activeServer.LevelDistribution[bucket] || 0;
                  const pct = Math.round((val / maxLevelBucketCount) * 100);
                  return (
                    <div key={bucket} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-slate-300">Cấp {bucket}</span>
                        <span className="text-white font-bold">
                          {val.toLocaleString("vi-VN")} Chỉ Huy
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#050716] overflow-hidden border border-white/5">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#3fe9d6] to-blue-400"
                          style={{ width: `${val > 0 ? Math.max(4, pct) : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h4 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
                  Phân Bố Phẩm Trang Bị — {activeServer.ServerName}
                </h4>
                <span className="text-xs font-mono text-slate-400">
                  TB {activeServer.AvgEquipsPerPlayer} món/người
                </span>
              </div>

              <div className="space-y-3">
                {["0", "1", "2", "3", "4"].map((rarKey) => {
                  const meta = getEquipmentRarityLabel(rarKey);
                  const count = activeServer.EquipmentRarityDist[rarKey] || 0;
                  const pct =
                    Math.round((count / totalEquipsInServer) * 1000) / 10;
                  return (
                    <div key={rarKey} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className={`font-semibold ${meta.textClass}`}>
                          Phẩm {meta.label}
                        </span>
                        <span className="text-slate-200">
                          <strong>{count.toLocaleString("vi-VN")}</strong>{" "}
                          <span className="text-slate-400">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#050716] overflow-hidden border border-white/5">
                        <div
                          className={`h-full rounded-full ${meta.barColor}`}
                          style={{
                            width: `${count > 0 ? Math.max(3, pct) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2b. Playtime Distribution */}
          <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
                  Phân Bố Thời Gian Chơi Tích Lũy — {activeServer.ServerName}
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Tổng {activeServer.TotalPlaytimeHours} giờ ·{" "}
                  {activeServer.TotalSessions} phiên · TB{" "}
                  {formatDurationMinutes(activeServer.AvgSessionMinutes)}/phiên
                </p>
              </div>
              <span className="text-xs font-mono text-[#3fe9d6]">
                {activeServer.PlaytimeTrackedPlayers} /{" "}
                {activeServer.PlayersCount} Chỉ Huy có dữ liệu
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {PLAYTIME_BUCKET_ORDER.map((bucket) => {
                const count = activeServer.PlaytimeDistribution[bucket] || 0;
                const pct = Math.round((count / maxPlaytimeBucketCount) * 100);
                return (
                  <div
                    key={bucket}
                    className="p-3 rounded-xl bg-[#050716] border border-white/5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-slate-300">
                        {getPlaytimeBucketLabel(bucket)}
                      </span>
                      <span className="text-[#f5c767] font-bold">
                        {count.toLocaleString("vi-VN")}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white/5 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#3fe9d6] to-[#f5c767]"
                        style={{ width: `${count > 0 ? Math.max(4, pct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2c. Server Platform & FPS Breakdown */}
          <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
                  Nền Tảng & Hiệu Năng FPS — {activeServer.ServerName}
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Phân bổ thiết bị và tốc độ khung hình trung bình của Chỉ Huy trên cụm máy chủ này.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="px-2.5 py-1 rounded-lg bg-[#3fe9d6]/15 border border-[#3fe9d6]/30 text-[#3fe9d6] font-bold">
                  FPS TB: {formatFps(activeServer.AvgFps)}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-300">
                  Có đo FPS: {activeServer.FpsTrackedPlayers.toLocaleString("vi-VN")}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {PLATFORM_ORDER.map((pk) => {
                const count =
                  activeServer.FpsByPlatform?.[pk]?.UsersCount ??
                  activeServer.PlatformBreakdown?.[pk] ??
                  0;
                const fpsItem = activeServer.FpsByPlatform?.[pk];
                const avgFps = fpsItem?.AvgFps ?? 0;
                const playtimeHours = fpsItem?.PlaytimeHours ?? 0;
                return (
                  <div
                    key={pk}
                    className="p-3.5 rounded-xl bg-[#050716] border border-white/5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="font-bold text-white uppercase">
                        {getPlatformLabel(pk)}
                      </span>
                      <span className="text-[#f5c767] font-semibold">
                        {formatFps(avgFps)}
                      </span>
                    </div>
                    <div className="text-lg font-extrabold font-[family-name:var(--font-rajdhani)] text-[#3fe9d6]">
                      {count.toLocaleString("vi-VN")}{" "}
                      <span className="text-[11px] font-mono font-normal text-slate-400">
                        người
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      Thời lượng: <strong className="text-slate-200">{playtimeHours}g</strong>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Hero Meta: Ownership & Formation Pick Rate */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="border-b border-white/10 pb-3">
                <h4 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
                  Tỷ Lệ Sở Hữu Chiến Binh Valkyria
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Số người chơi sở hữu từng Valkyria trên {activeServer.ServerName}.
                </p>
              </div>

              {activeServer.HeroOwnershipList.length === 0 ? (
                <div className="py-8 text-center text-xs font-mono text-slate-500">
                  Chưa có dữ liệu sở hữu Valkyria.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {activeServer.HeroOwnershipList.map((hero) => (
                    <div
                      key={hero.heroId}
                      className="p-2.5 rounded-xl bg-[#050716] border border-white/5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-mono">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {hero.heroImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={hero.heroImage}
                              alt={hero.heroName}
                              className="w-7 h-7 rounded-lg object-cover border border-white/15 shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-lg bg-[#3fe9d6]/15 border border-[#3fe9d6]/30 flex items-center justify-center text-[11px] font-bold text-[#3fe9d6] shrink-0">
                              {hero.heroName.charAt(0)}
                            </div>
                          )}
                          <span className="text-white font-semibold truncate">
                            {hero.heroName}
                          </span>
                        </div>
                        <span className="text-[#3fe9d6] font-bold shrink-0">
                          {hero.count} ({hero.ratePct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#3fe9d6]"
                          style={{
                            width: `${Math.min(100, Math.max(3, hero.ratePct))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="border-b border-white/10 pb-3">
                <h4 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
                  Tỷ Lệ Chọn Vào Đội Hình Chính (Pick Rate)
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Mức độ ưa chuộng của các Valkyria trong đội hình xuất chiến.
                </p>
              </div>

              {activeServer.HeroPickRateList.length === 0 ? (
                <div className="py-8 text-center text-xs font-mono text-slate-500">
                  Chưa có dữ liệu đội hình xuất chiến.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {activeServer.HeroPickRateList.map((hero) => (
                    <div
                      key={hero.heroId}
                      className="p-2.5 rounded-xl bg-[#050716] border border-white/5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-mono">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {hero.heroImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={hero.heroImage}
                              alt={hero.heroName}
                              className="w-7 h-7 rounded-lg object-cover border border-white/15 shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-lg bg-[#f5c767]/15 border border-[#f5c767]/30 flex items-center justify-center text-[11px] font-bold text-[#f5c767] shrink-0">
                              {hero.heroName.charAt(0)}
                            </div>
                          )}
                          <span className="text-white font-semibold truncate">
                            {hero.heroName}
                          </span>
                        </div>
                        <span className="text-[#f5c767] font-bold shrink-0">
                          {hero.count} ({hero.ratePct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#f5c767]"
                          style={{
                            width: `${Math.min(100, Math.max(3, hero.ratePct))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 4. Campaign Progress & Tutorials */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="border-b border-white/10 pb-3">
                <h4 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
                  Tiến Độ Ải Chiến Dịch ({activeServer.ServerName})
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Số Chỉ Huy đang dừng ở ải tối đa và số lượt đã vượt từng ải.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-[11px] font-mono uppercase text-slate-400">
                    Đang Dừng Ở Ải Tối Đa
                  </div>
                  {stageMaxRows.length === 0 ? (
                    <div className="text-xs font-mono text-slate-500">
                      Chưa có dữ liệu.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {stageMaxRows.map(([stage, cnt]) => (
                        <div
                          key={stage}
                          className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#050716] border border-white/5 text-xs font-mono"
                        >
                          <span className="text-slate-200">Ải {stage}</span>
                          <strong className="text-[#f5c767]">{cnt}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-mono uppercase text-slate-400">
                    Số Người Đã Vượt Ải
                  </div>
                  {stageClearRows.length === 0 ? (
                    <div className="text-xs font-mono text-slate-500">
                      Chưa có dữ liệu.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {stageClearRows.map(([stage, cnt]) => (
                        <div
                          key={stage}
                          className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#050716] border border-white/5 text-xs font-mono"
                        >
                          <span className="text-slate-200">Ải {stage}</span>
                          <strong className="text-emerald-300">{cnt}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="border-b border-white/10 pb-3">
                <h4 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
                  Hoàn Thành Hướng Dẫn Tân Thủ
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Số lượng Chỉ Huy đã hoàn thành từng mốc hướng dẫn trên{" "}
                  {activeServer.ServerName}.
                </p>
              </div>

              {tutorialRows.length === 0 ? (
                <div className="py-8 text-center text-xs font-mono text-slate-500">
                  Chưa có dữ liệu hoàn thành hướng dẫn.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {tutorialRows.map(([tutId, cnt]) => {
                    const pct =
                      activeServer.PlayersCount > 0
                        ? Math.round((cnt / activeServer.PlayersCount) * 1000) /
                          10
                        : 0;
                    return (
                      <div
                        key={tutId}
                        className="p-2.5 rounded-xl bg-[#050716] border border-white/5 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-mono">
                          <span className="text-slate-200 truncate">
                            {getTutorialStepLabel(tutId)}
                          </span>
                          <span className="text-[#3fe9d6] font-bold shrink-0">
                            {cnt} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#3fe9d6]"
                            style={{
                              width: `${Math.min(100, Math.max(3, pct))}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import {
  AnalyticsTopPlayerRow,
  AnalyticsUserSegments,
  FPS_BUCKET_ORDER,
  PLATFORM_ORDER,
  PLAYTIME_BUCKET_ORDER,
  formatCompactNumber,
  formatDateTimeVi,
  formatDurationMinutes,
  formatFps,
  getFpsBucketMeta,
  getLifecycleMeta,
  getPlatformLabel,
  getPlaytimeBucketLabel,
} from "@/services/analytics.service";

type LeaderboardTab = "cp" | "level" | "gacha" | "active" | "playtime";

interface AnalyticsSegmentsTopTabProps {
  userSegments: AnalyticsUserSegments | null;
  canViewPlayerDetail: boolean;
  onSelectPlayer: (player: AnalyticsTopPlayerRow) => void;
}

const LIFECYCLE_KEYS = [
  "New7d",
  "ActiveCore",
  "Casual",
  "AtRisk7to14d",
  "Churned14dPlus",
  "Banned",
] as const;

export default function AnalyticsSegmentsTopTab({
  userSegments,
  canViewPlayerDetail,
  onSelectPlayer,
}: AnalyticsSegmentsTopTabProps) {
  const [topTab, setTopTab] = useState<LeaderboardTab>("cp");
  const [searchQuery, setSearchQuery] = useState("");

  const lifecycle = userSegments?.Lifecycle;
  const totalLifecycle = useMemo(() => {
    if (!lifecycle) return 0;
    return LIFECYCLE_KEYS.reduce((sum, key) => sum + (lifecycle[key] || 0), 0);
  }, [lifecycle]);

  const rawRows: AnalyticsTopPlayerRow[] = useMemo(() => {
    if (!userSegments) return [];
    if (topTab === "level") return userSegments.TopLevel;
    if (topTab === "gacha") return userSegments.TopGachaRollers;
    if (topTab === "active") return userSegments.TopActivePlayers;
    if (topTab === "playtime") return userSegments.TopPlaytimePlayers;
    return userSegments.TopCombatPower;
  }, [userSegments, topTab]);

  const totalPlaytimeBucketUsers = useMemo(() => {
    if (!userSegments?.PlaytimeDistribution) return 0;
    return PLAYTIME_BUCKET_ORDER.reduce(
      (sum, k) => sum + (userSegments.PlaytimeDistribution[k] || 0),
      0
    );
  }, [userSegments]);

  const totalFpsBucketUsers = useMemo(() => {
    if (!userSegments?.FpsDistribution) return 0;
    return FPS_BUCKET_ORDER.reduce(
      (sum, k) => sum + (userSegments.FpsDistribution[k] || 0),
      0
    );
  }, [userSegments]);

  const totalPlatformSegmentUsers = useMemo(() => {
    if (!userSegments?.PlatformCounts) return 0;
    return PLATFORM_ORDER.reduce(
      (sum, k) => sum + (userSegments.PlatformCounts[k] || 0),
      0
    );
  }, [userSegments]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rawRows;
    return rawRows.filter(
      (r) =>
        r.InGameName.toLowerCase().includes(q) ||
        r.Username.toLowerCase().includes(q) ||
        r.ServerName.toLowerCase().includes(q)
    );
  }, [rawRows, searchQuery]);

  return (
    <div className="space-y-6">
      {/* 1. Lifecycle Segmentation */}
      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
              Phân Khúc Vòng Đời Người Chơi
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Phân loại tự động dựa trên tuổi tài khoản, tần suất thao tác và
              khoảng thời gian chưa đăng nhập lại.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-300">
            Tổng phân loại: {totalLifecycle.toLocaleString("vi-VN")} tài khoản
          </span>
        </div>

        {/* Distribution Bar */}
        <div className="h-3.5 w-full rounded-full bg-[#050716] overflow-hidden flex border border-white/10">
          {LIFECYCLE_KEYS.map((key) => {
            const count = lifecycle ? lifecycle[key] : 0;
            const pct = totalLifecycle > 0 ? (count / totalLifecycle) * 100 : 0;
            if (pct <= 0) return null;
            const meta = getLifecycleMeta(key);
            return (
              <div
                key={key}
                style={{ width: `${pct}%` }}
                className={`${meta.barColor} h-full`}
                title={`${meta.label}: ${count}`}
              />
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {LIFECYCLE_KEYS.map((key) => {
            const count = lifecycle ? lifecycle[key] : 0;
            const pct =
              totalLifecycle > 0
                ? Math.round((count / totalLifecycle) * 1000) / 10
                : 0;
            const meta = getLifecycleMeta(key);
            return (
              <div
                key={key}
                className={`p-4 rounded-xl bg-[#050716] border ${meta.cardBorderClass} space-y-1.5`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-mono font-bold ${meta.textClass}`}
                  >
                    {meta.label}
                  </span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/5 text-slate-300">
                    {pct}%
                  </span>
                </div>
                <div className="text-2xl font-extrabold font-[family-name:var(--font-rajdhani)] text-white">
                  {count.toLocaleString("vi-VN")}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {meta.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* 1b. Global Playtime Distribution */}
      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
              Phân Bố Thời Gian Chơi Toàn Game
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Phân nhóm người chơi theo tổng thời gian trải nghiệm tích lũy.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-300">
            Tổng mẫu: {totalPlaytimeBucketUsers.toLocaleString("vi-VN")} tài
            khoản
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {PLAYTIME_BUCKET_ORDER.map((bucket) => {
            const count = userSegments?.PlaytimeDistribution?.[bucket] ?? 0;
            const pct =
              totalPlaytimeBucketUsers > 0
                ? Math.round((count / totalPlaytimeBucketUsers) * 1000) / 10
                : 0;
            return (
              <div
                key={bucket}
                className="p-3.5 rounded-xl bg-[#050716] border border-white/10 space-y-1"
              >
                <div className="text-[11px] font-mono text-slate-400">
                  {getPlaytimeBucketLabel(bucket)}
                </div>
                <div className="text-xl font-extrabold font-[family-name:var(--font-rajdhani)] text-[#3fe9d6]">
                  {count.toLocaleString("vi-VN")}
                </div>
                <div className="text-[10px] font-mono text-slate-500">
                  {pct}% tổng số
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 1c. Global Platform & FPS Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
                Thống Kê Nền Tảng Người Chơi
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Phân bổ người chơi và FPS trung bình theo từng nền tảng sử dụng.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-300">
              Tổng: {totalPlatformSegmentUsers.toLocaleString("vi-VN")} tài khoản
            </span>
          </div>

          <div className="space-y-2.5">
            {PLATFORM_ORDER.map((pk) => {
              const count = userSegments?.PlatformCounts?.[pk] ?? 0;
              const summary = userSegments?.PlatformFpsSummary?.[pk];
              const avgFps = summary?.AvgFps ?? 0;
              const playtimeHours = summary?.PlaytimeHours ?? 0;
              const pct =
                totalPlatformSegmentUsers > 0
                  ? Math.round((count / totalPlatformSegmentUsers) * 1000) / 10
                  : 0;
              return (
                <div
                  key={pk}
                  className="p-3 rounded-xl bg-[#050716] border border-white/10 space-y-1.5 text-xs font-mono"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white uppercase">
                      {getPlatformLabel(pk)}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="text-[#f5c767] font-semibold">
                        {formatFps(avgFps)}
                      </span>
                      <span className="text-[#3fe9d6] font-bold">
                        {count.toLocaleString("vi-VN")} ({pct}%)
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#3fe9d6] to-[#f5c767]"
                      style={{ width: `${count > 0 ? Math.max(3, pct) : 0}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Giờ chơi nền tảng: {playtimeHours}g</span>
                    <span>
                      Có đo FPS:{" "}
                      {(summary?.FpsTrackedUsersCount ?? 0).toLocaleString("vi-VN")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
                Phân Bố Khung Hình (FPS) Toàn Game
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Phân loại trải nghiệm mượt/giật theo FPS trung bình của từng Chỉ Huy.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-300">
              Tổng mẫu: {totalFpsBucketUsers.toLocaleString("vi-VN")} người chơi
            </span>
          </div>

          <div className="space-y-3">
            {FPS_BUCKET_ORDER.map((bucket) => {
              const meta = getFpsBucketMeta(bucket);
              const count = userSegments?.FpsDistribution?.[bucket] ?? 0;
              const pct =
                totalFpsBucketUsers > 0
                  ? Math.round((count / totalFpsBucketUsers) * 1000) / 10
                  : 0;
              return (
                <div key={bucket} className="space-y-1 text-xs font-mono">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-semibold ${meta.textClass}`}>
                      {meta.label}
                    </span>
                    <span className="text-slate-200">
                      <strong>{count.toLocaleString("vi-VN")}</strong>{" "}
                      <span className="text-slate-400">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#050716] overflow-hidden border border-white/5">
                    <div
                      className={`h-full rounded-full ${meta.barColor}`}
                      style={{ width: `${count > 0 ? Math.max(3, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Top 20 Leaderboards */}
      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
              Bảng Xếp Hạng Top 20 Chỉ Huy Nổi Bật
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Xếp hạng liên cụm máy chủ theo Lực Chiến, Cấp Độ, Lượt Quay Gacha
              và Mức Độ Tích Cực.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
            {(
              [
                { key: "cp", label: "Top Lực Chiến" },
                { key: "level", label: "Top Cấp Độ" },
                { key: "gacha", label: "Top Quay Gacha" },
                { key: "active", label: "Top Hoạt Động" },
                { key: "playtime", label: "Top Thời Gian Chơi" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTopTab(tab.key)}
                className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer ${
                  topTab === tab.key
                    ? "bg-[#f5c767] text-[#060814] border-[#f5c767] font-bold"
                    : "bg-white/5 border-white/10 text-slate-300 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search Input */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên nhân vật, tên tài khoản hoặc máy chủ..."
            className="w-full sm:max-w-md px-3.5 py-2 rounded-xl bg-[#050716] border border-white/10 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-[#3fe9d6]"
          />
          <span className="text-xs font-mono text-slate-400">
            Hiển thị {filteredRows.length} / {rawRows.length} Chỉ Huy
          </span>
        </div>

        {filteredRows.length === 0 ? (
          <div className="py-10 text-center text-xs font-mono text-slate-500">
            Không tìm thấy Chỉ Huy phù hợp.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-white/10 text-slate-400 uppercase text-[11px]">
                  <th className="py-3 px-2.5">#</th>
                  <th className="py-3 px-2.5">Chỉ Huy</th>
                  <th className="py-3 px-2.5">Cụm Máy Chủ</th>
                  <th className="py-3 px-2.5 text-right">Cấp</th>
                  <th className="py-3 px-2.5 text-right">Lực Chiến</th>
                  <th className="py-3 px-2.5 text-center">Ải Tối Đa</th>
                  <th className="py-3 px-2.5 text-right">Gacha</th>
                  <th className="py-3 px-2.5 text-right">Hành Động</th>
                  <th className="py-3 px-2.5 text-right">Thời Gian Chơi</th>
                  <th className="py-3 px-2.5 text-right">Nền Tảng & FPS</th>
                  <th className="py-3 px-2.5">Hoạt Động Cuối</th>
                  {canViewPlayerDetail && (
                    <th className="py-3 px-2.5 text-right">Phân Tích</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredRows.map((row, idx) => (
                  <tr
                    key={`${row.Uid}-${row.ServerId}-${idx}`}
                    className="hover:bg-white/[0.02]"
                  >
                    <td className="py-2.5 px-2.5 font-bold text-[#f5c767]">
                      #{idx + 1}
                    </td>
                    <td className="py-2.5 px-2.5">
                      <div className="font-semibold text-white">
                        {row.InGameName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {row.Username || "Chưa đặt tên"} · {row.Provider}
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-slate-300">
                      {row.ServerName}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-[#3fe9d6] font-bold">
                      Lv.{row.Level}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-[#f5c767] font-bold">
                      {formatCompactNumber(row.TotalCombatPower)}
                    </td>
                    <td className="py-2.5 px-2.5 text-center text-slate-300">
                      {row.MaxStage}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-200">
                      {row.TotalGachaRolls.toLocaleString("vi-VN")}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-200">
                      {row.TotalActions.toLocaleString("vi-VN")}
                    </td>
                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                      <div className="text-[#3fe9d6] font-semibold">
                        {formatDurationMinutes(row.TotalPlaytimeMinutes)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {row.TotalSessions} phiên
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                      <div className="text-slate-200 font-semibold">
                        {getPlatformLabel(row.Platform)}
                      </div>
                      <div className="text-[10px] text-[#f5c767]">
                        {formatFps(row.AvgFps)}
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 text-slate-400 whitespace-nowrap">
                      {formatDateTimeVi(row.LastActiveAt)}
                    </td>
                    {canViewPlayerDetail && (
                      <td className="py-2.5 px-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectPlayer(row)}
                          className="px-2.5 py-1 rounded-lg bg-[#3fe9d6]/15 hover:bg-[#3fe9d6]/25 text-[#3fe9d6] border border-[#3fe9d6]/30 text-[11px] font-semibold transition-all cursor-pointer"
                        >
                          Chi Tiết
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

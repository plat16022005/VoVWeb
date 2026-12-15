"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AnalyticsDashboardResponse,
  AnalyticsTopPlayerRow,
  PlayerAnalyticsDetailResponse,
  analyticsService,
  buildDailyAnalyticsCsv,
  formatDateTimeVi,
} from "@/services/analytics.service";
import { soundEngine } from "@/services/audio.service";
import AnalyticsOverviewTab from "./AnalyticsOverviewTab";
import AnalyticsFunnelRetentionTab from "./AnalyticsFunnelRetentionTab";
import AnalyticsServerMetaTab from "./AnalyticsServerMetaTab";
import AnalyticsSegmentsTopTab from "./AnalyticsSegmentsTopTab";
import AnalyticsDatabaseUsageTab from "./AnalyticsDatabaseUsageTab";
import PlayerAnalyticsDetailModal from "./PlayerAnalyticsDetailModal";

export type AnalyticsSubTab =
  | "overview"
  | "funnel_retention"
  | "servers_meta"
  | "segments_top"
  | "database_usage";

interface AnalyticsDashboardContentProps {
  portal: "admin" | "manager";
  canViewOverview: boolean;
  canViewGameplay: boolean;
  canViewRetention: boolean;
  canViewPlayerDetail: boolean;
  canRebuild: boolean;
  onToast?: (type: "success" | "error" | "info", message: string) => void;
}

export default function AnalyticsDashboardContent({
  portal,
  canViewOverview,
  canViewGameplay,
  canViewRetention,
  canViewPlayerDetail,
  canRebuild,
  onToast,
}: AnalyticsDashboardContentProps) {
  const availableTabs = useMemo(() => {
    const tabs: Array<{ key: AnalyticsSubTab; label: string }> = [];
    if (canViewOverview) {
      tabs.push({ key: "overview", label: "Tổng Quan & Kinh Tế" });
    }
    if (canViewGameplay) {
      tabs.push({ key: "servers_meta", label: "Máy Chủ & Meta Tướng" });
    }
    if (canViewGameplay || canViewRetention) {
      tabs.push({ key: "funnel_retention", label: "Phễu Tân Thủ & Giữ Chân" });
    }
    if (canViewRetention) {
      tabs.push({ key: "segments_top", label: "Phân Khúc & Top 20" });
    }
    if (portal === "admin") {
      tabs.push({ key: "database_usage", label: "Lưu Lượng Dữ Liệu" });
    }
    return tabs;
  }, [canViewOverview, canViewGameplay, canViewRetention, portal]);

  const [selectedTab, setSelectedTab] = useState<AnalyticsSubTab>(
    () => availableTabs[0]?.key || "overview"
  );
  const [days, setDays] = useState<number>(30);
  const [serverFilter, setServerFilter] = useState<string>("");
  const [dashboard, setDashboard] = useState<AnalyticsDashboardResponse | null>(
    null
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isRebuilding, setIsRebuilding] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Player Detail Modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailData, setDetailData] =
    useState<PlayerAnalyticsDetailResponse | null>(null);

  const activeTab = availableTabs.some((t) => t.key === selectedTab)
    ? selectedTab
    : availableTabs[0]?.key || "overview";

  const loadDashboard = useCallback(
    async (opts: { forceRefresh?: boolean; silent?: boolean } = {}) => {
      if (availableTabs.length === 0) {
        setLoading(false);
        return;
      }
      if (opts.forceRefresh) setIsRefreshing(true);
      else if (!opts.silent) setLoading(true);
      setErrorMsg(null);

      try {
        const res = await analyticsService.getDashboard({
          days,
          serverId: serverFilter,
          forceRefresh: opts.forceRefresh,
        });
        setDashboard(res);
        if (opts.forceRefresh) {
          onToast?.("info", "Đã cập nhật số liệu thống kê mới nhất.");
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : "Không thể tải dữ liệu thống kê.";
        setErrorMsg(msg);
        onToast?.("error", msg);
      } finally {
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [availableTabs.length, days, serverFilter, onToast]
  );

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleRebuild = async () => {
    if (!canRebuild || isRebuilding) return;
    soundEngine.playClick();
    setIsRebuilding(true);
    try {
      const res = await analyticsService.rebuildAnalytics(serverFilter);
      onToast?.("success", res.message);
      await loadDashboard({ forceRefresh: true, silent: true });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể tổng hợp lại dữ liệu thống kê.";
      onToast?.("error", msg);
    } finally {
      setIsRebuilding(false);
    }
  };

  const handleExportCsv = () => {
    if (!dashboard || dashboard.dailySeries.length === 0) {
      onToast?.("info", "Không có dữ liệu chuỗi ngày để xuất CSV.");
      return;
    }
    soundEngine.playClick();
    const csv = buildDailyAnalyticsCsv(dashboard.dailySeries);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `veyra-analytics-${days}d${
      serverFilter ? `-${serverFilter}` : ""
    }.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast?.("success", "Đã xuất báo cáo thống kê theo ngày (.csv).");
  };

  const handleSelectPlayer = async (player: AnalyticsTopPlayerRow) => {
    if (!canViewPlayerDetail) return;
    soundEngine.playClick();
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setDetailData(null);

    try {
      const detail = await analyticsService.getPlayerAnalyticsDetail(
        player.Uid,
        player.ServerId
      );
      setDetailData(detail);
    } catch (err: unknown) {
      setDetailError(
        err instanceof Error
          ? err.message
          : "Không thể tải chi tiết thống kê người chơi."
      );
    } finally {
      setDetailLoading(false);
    }
  };

  if (availableTabs.length === 0) {
    return (
      <div className="py-16 text-center rounded-2xl bg-[#090d24]/90 border border-white/10 p-6 space-y-2">
        <h3 className="text-lg font-bold text-white font-[family-name:var(--font-rajdhani)] uppercase">
          Chưa Có Quyền Xem Thống Kê
        </h3>
        <p className="text-xs font-mono text-slate-400">
          Tài khoản chưa được cấp quyền xem các báo cáo trong phân hệ Thống Kê
          &amp; Báo Cáo.
        </p>
      </div>
    );
  }

  const selectedServerLabel = serverFilter
    ? dashboard?.availableServers.find((s) => s.serverId === serverFilter)
        ?.name || serverFilter
    : undefined;

  const accentTabActive =
    portal === "manager"
      ? "bg-[#f5c767] text-[#060814] border-[#f5c767] font-bold shadow-[0_0_15px_rgba(245,199,103,0.3)]"
      : "bg-[#3fe9d6] text-[#060814] border-[#3fe9d6] font-bold shadow-[0_0_15px_rgba(63,233,214,0.3)]";

  return (
    <div className="space-y-6">
      {/* Control Toolbar */}
      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shadow-xl">
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
          {/* Time Range */}
          <div className="flex items-center gap-1 bg-[#050716] p-1 rounded-xl border border-white/10">
            {[7, 14, 30, 60].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setDays(d);
                }}
                className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  days === d
                    ? "bg-white/15 text-white font-bold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {d} ngày
              </button>
            ))}
          </div>

          {/* Server Filter */}
          <select
            aria-label="Lọc theo cụm máy chủ"
            value={serverFilter}
            onChange={(e) => setServerFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#050716] border border-white/10 text-slate-200 focus:outline-none focus:border-[#3fe9d6]"
          >
            <option value="">Tất cả cụm máy chủ</option>
            {(dashboard?.availableServers || []).map((srv) => (
              <option key={srv.serverId} value={srv.serverId}>
                {srv.name} ({srv.serverId})
              </option>
            ))}
          </select>

          {dashboard?.overview?.LastRebuildAt && (
            <span className="text-[11px] text-slate-400 px-2">
              Đồng bộ lần cuối:{" "}
              <strong className="text-slate-200">
                {formatDateTimeVi(dashboard.overview.LastRebuildAt)}
              </strong>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <button
            type="button"
            onClick={() => void loadDashboard({ forceRefresh: true })}
            disabled={isRefreshing || loading}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 transition-all disabled:opacity-50 cursor-pointer"
          >
            {isRefreshing ? "Đang tải..." : "Làm Mới"}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!dashboard || dashboard.dailySeries.length === 0}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-[#f5c767]/30 text-[#f5c767] transition-all disabled:opacity-50 cursor-pointer"
          >
            Xuất CSV
          </button>

          {canRebuild && (
            <button
              type="button"
              onClick={() => void handleRebuild()}
              disabled={isRebuilding}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#3fe9d6] to-[#f5c767] text-[#060814] font-bold hover:brightness-110 transition-all disabled:opacity-60 cursor-pointer"
            >
              {isRebuilding ? "Đang Tổng Hợp..." : "Tổng Hợp Ngay"}
            </button>
          )}
        </div>
      </div>

      {/* Warning Banner */}
      {dashboard?.warningMessage && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs font-mono text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span>{dashboard.warningMessage}</span>
          {canRebuild && (
            <button
              type="button"
              onClick={() => void handleRebuild()}
              disabled={isRebuilding}
              className="px-3 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-100 font-bold shrink-0 cursor-pointer"
            >
              Kích Hoạt Tổng Hợp
            </button>
          )}
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3 text-xs font-mono">
        {availableTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSelectedTab(tab.key);
            }}
            className={`px-4 py-2 rounded-xl border transition-all cursor-pointer ${
              activeTab === tab.key
                ? accentTabActive
                : "bg-white/5 border-white/10 text-slate-300 hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Body States */}
      {activeTab === "database_usage" && portal === "admin" ? (
        <AnalyticsDatabaseUsageTab />
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-32 rounded-2xl bg-[#090d24]/80 border border-white/10 animate-pulse p-5"
            />
          ))}
        </div>
      ) : errorMsg ? (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-6 text-center space-y-3">
          <div className="text-sm font-bold text-rose-200 font-mono">
            {errorMsg}
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard({ forceRefresh: true })}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-mono text-white cursor-pointer"
          >
            Thử Lại
          </button>
        </div>
      ) : (
        <>
          {activeTab === "overview" && (
            <AnalyticsOverviewTab
              overview={dashboard?.overview || null}
              dailySeries={dashboard?.dailySeries || []}
              selectedServerLabel={selectedServerLabel}
            />
          )}

          {activeTab === "servers_meta" && (
            <AnalyticsServerMetaTab
              servers={dashboard?.servers || {}}
              selectedServerFilter={serverFilter}
            />
          )}

          {activeTab === "funnel_retention" && (
            <AnalyticsFunnelRetentionTab
              funnel={dashboard?.funnel || null}
              retentionSummary={
                dashboard?.userSegments?.RetentionSummary || null
              }
              retentionCohorts={dashboard?.retentionCohorts || []}
            />
          )}

          {activeTab === "segments_top" && (
            <AnalyticsSegmentsTopTab
              userSegments={dashboard?.userSegments || null}
              canViewPlayerDetail={canViewPlayerDetail}
              onSelectPlayer={(player) => void handleSelectPlayer(player)}
            />
          )}
        </>
      )}

      {/* Player Analytics Detail Modal */}
      <PlayerAnalyticsDetailModal
        isOpen={detailOpen}
        isLoading={detailLoading}
        error={detailError}
        detail={detailData}
        onClose={() => setDetailOpen(false)}
      />
    </div>
  );
}

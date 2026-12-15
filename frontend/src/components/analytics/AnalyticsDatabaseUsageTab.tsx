"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AnalyticsDatabaseUsageResponse,
  DatabaseUsageSeriesPoint,
  analyticsService,
  buildDatabaseUsageCsv,
  formatCompactNumber,
  formatDateTimeVi,
} from "@/services/analytics.service";
import { soundEngine } from "@/services/audio.service";

interface UsageSeriesMeta {
  key: "reads" | "writes" | "deletes";
  label: string;
  color: string;
  getValue: (point: DatabaseUsageSeriesPoint) => number;
}

const USAGE_SERIES: UsageSeriesMeta[] = [
  {
    key: "reads",
    label: "Lượt Đọc (Reads)",
    color: "#3fe9d6",
    getValue: (p) => p.Reads,
  },
  {
    key: "writes",
    label: "Lượt Ghi (Writes)",
    color: "#f5c767",
    getValue: (p) => p.Writes,
  },
  {
    key: "deletes",
    label: "Lượt Xóa (Deletes)",
    color: "#fb7185",
    getValue: (p) => p.Deletes,
  },
];

const RANGE_OPTIONS = [
  { days: 1, label: "24 giờ" },
  { days: 7, label: "7 ngày" },
  { days: 14, label: "14 ngày" },
  { days: 30, label: "30 ngày" },
] as const;

export default function AnalyticsDatabaseUsageTab() {
  const [days, setDays] = useState<number>(7);
  const [usage, setUsage] = useState<AnalyticsDatabaseUsageResponse | null>(
    null
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => new Set());
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const loadUsage = useCallback(
    async (opts: { forceRefresh?: boolean } = {}) => {
      if (opts.forceRefresh) setIsRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);

      try {
        const res = await analyticsService.getDatabaseUsage({
          days,
          forceRefresh: opts.forceRefresh,
        });
        setUsage(res);
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Không thể tải số liệu lưu lượng dữ liệu."
        );
      } finally {
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [days]
  );

  useEffect(() => {
    let active = true;
    analyticsService
      .getDatabaseUsage({ days })
      .then((res) => {
        if (!active) return;
        setUsage(res);
        setErrorMsg(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Không thể tải số liệu lưu lượng dữ liệu."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days]);

  const activeSeries = useMemo(
    () => USAGE_SERIES.filter((s) => !hiddenKeys.has(s.key)),
    [hiddenKeys]
  );

  const toggleSeries = (key: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else if (USAGE_SERIES.filter((s) => !next.has(s.key)).length > 1) {
        next.add(key);
      }
      return next;
    });
  };

  const handleExportCsv = () => {
    if (!usage || usage.series.length === 0) return;
    soundEngine.playClick();
    const csv = buildDatabaseUsageCsv(usage);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `veyra-data-usage-${usage.days}d.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const series = useMemo(() => usage?.series ?? [], [usage]);
  const chartWidth = 860;
  const chartHeight = 290;
  const padLeft = 58;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 38;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;

  const { maxVal, yTicks } = useMemo(() => {
    let peak = 0;
    for (const point of series) {
      for (const s of activeSeries) {
        const val = s.getValue(point);
        if (val > peak) peak = val;
      }
    }
    const safeMax = peak > 0 ? Math.ceil(peak * 1.15) : 100;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(safeMax * r));
    return { maxVal: safeMax, yTicks: ticks };
  }, [series, activeSeries]);

  const count = series.length;
  const getX = (idx: number) => {
    if (count <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (count - 1)) * plotW;
  };
  const getY = (val: number) => {
    const ratio = Math.min(1, Math.max(0, val / (maxVal || 1)));
    return padTop + plotH - ratio * plotH;
  };

  const labelStep = count > 20 ? 4 : count > 10 ? 2 : 1;
  const hoveredPoint =
    hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : null;

  const readPct = usage
    ? Math.min(
        100,
        Math.round(
          (usage.today.Reads / Math.max(1, usage.dailyQuotaReference.Reads)) *
            1000
        ) / 10
      )
    : 0;
  const writePct = usage
    ? Math.min(
        100,
        Math.round(
          (usage.today.Writes / Math.max(1, usage.dailyQuotaReference.Writes)) *
            1000
        ) / 10
      )
    : 0;
  const deletePct = usage
    ? Math.min(
        100,
        Math.round(
          (usage.today.Deletes /
            Math.max(1, usage.dailyQuotaReference.Deletes)) *
            1000
        ) / 10
      )
    : 0;

  return (
    <div className="space-y-6">
      {/* Sub-toolbar */}
      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#3fe9d6]" />
            <h3 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
              Lưu Lượng Thao Tác Dữ Liệu (Đọc / Ghi / Xóa)
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Theo dõi số lượt đọc, ghi và xóa dữ liệu thực tế trên toàn hệ thống
            và từng cụm máy chủ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <div className="flex items-center gap-1 bg-[#050716] p-1 rounded-xl border border-white/10">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  if (days !== opt.days) {
                    setLoading(true);
                    setErrorMsg(null);
                    setDays(opt.days);
                    setHoverIdx(null);
                  }
                }}
                className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                  days === opt.days
                    ? "bg-white/15 text-white font-bold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              void loadUsage({ forceRefresh: true });
            }}
            disabled={loading || isRefreshing}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 transition-all disabled:opacity-50 cursor-pointer"
          >
            {isRefreshing ? "Đang tải..." : "Làm Mới Dữ Liệu"}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!usage || !usage.available || usage.series.length === 0}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-[#f5c767]/30 text-[#f5c767] transition-all disabled:opacity-50 cursor-pointer"
          >
            Xuất CSV Lưu Lượng
          </button>
        </div>
      </div>

      {loading ? (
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
            onClick={() => void loadUsage({ forceRefresh: true })}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-mono text-white cursor-pointer"
          >
            Thử Lại
          </button>
        </div>
      ) : usage && !usage.available ? (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-6 space-y-3">
          <div className="text-sm font-bold text-amber-200 font-mono">
            Chưa Thể Tải Số Liệu Lưu Lượng Dữ Liệu
          </div>
          <p className="text-xs font-mono text-amber-100/90 leading-relaxed">
            {usage.message ||
              "Hệ thống chưa nhận được dữ liệu đo lưu lượng thao tác. Vui lòng kiểm tra cấu hình quyền truy cập giám sát trên máy chủ."}
          </p>
          <button
            type="button"
            onClick={() => void loadUsage({ forceRefresh: true })}
            className="px-4 py-2 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-xs font-mono font-bold text-amber-100 cursor-pointer"
          >
            Kiểm Tra Lại
          </button>
        </div>
      ) : usage ? (
        <>
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl p-5 bg-[#090c21]/90 border border-[#3fe9d6]/30 shadow-lg space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 uppercase">
                <span>Lượt Đọc (Hôm Nay)</span>
                <span className="text-[#3fe9d6] font-bold">{readPct}% mức ngày</span>
              </div>
              <div className="text-3xl font-extrabold font-[family-name:var(--font-rajdhani)] text-white">
                {usage.today.Reads.toLocaleString("vi-VN")}
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#3fe9d6]"
                  style={{ width: `${readPct}%` }}
                />
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Tổng {days === 1 ? "24h" : `${days}d`}:{" "}
                <strong className="text-slate-200">
                  {formatCompactNumber(usage.periodTotal.Reads)}
                </strong>{" "}
                · TB{" "}
                <strong className="text-slate-200">
                  {formatCompactNumber(usage.dailyAverage.Reads)}
                </strong>
                /ngày
              </div>
            </div>

            <div className="rounded-2xl p-5 bg-[#090c21]/90 border border-[#f5c767]/30 shadow-lg space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 uppercase">
                <span>Lượt Ghi (Hôm Nay)</span>
                <span className="text-[#f5c767] font-bold">{writePct}% mức ngày</span>
              </div>
              <div className="text-3xl font-extrabold font-[family-name:var(--font-rajdhani)] text-white">
                {usage.today.Writes.toLocaleString("vi-VN")}
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#f5c767]"
                  style={{ width: `${writePct}%` }}
                />
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Tổng {days === 1 ? "24h" : `${days}d`}:{" "}
                <strong className="text-slate-200">
                  {formatCompactNumber(usage.periodTotal.Writes)}
                </strong>{" "}
                · TB{" "}
                <strong className="text-slate-200">
                  {formatCompactNumber(usage.dailyAverage.Writes)}
                </strong>
                /ngày
              </div>
            </div>

            <div className="rounded-2xl p-5 bg-[#090c21]/90 border border-rose-500/30 shadow-lg space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 uppercase">
                <span>Lượt Xóa (Hôm Nay)</span>
                <span className="text-rose-300 font-bold">{deletePct}% mức ngày</span>
              </div>
              <div className="text-3xl font-extrabold font-[family-name:var(--font-rajdhani)] text-white">
                {usage.today.Deletes.toLocaleString("vi-VN")}
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                <div
                  className="h-full rounded-full bg-rose-400"
                  style={{ width: `${deletePct}%` }}
                />
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                Tổng {days === 1 ? "24h" : `${days}d`}:{" "}
                <strong className="text-slate-200">
                  {formatCompactNumber(usage.periodTotal.Deletes)}
                </strong>{" "}
                · TB{" "}
                <strong className="text-slate-200">
                  {formatCompactNumber(usage.dailyAverage.Deletes)}
                </strong>
                /ngày
              </div>
            </div>

            <div className="rounded-2xl p-5 bg-[#090c21]/90 border border-purple-500/30 shadow-lg space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 uppercase">
                <span>Tổng Lưu Lượng Kỳ</span>
                <span className="text-purple-300 font-bold">
                  {usage.granularity === "hour" ? "Theo giờ" : `${days} ngày`}
                </span>
              </div>
              <div className="text-3xl font-extrabold font-[family-name:var(--font-rajdhani)] text-white">
                {formatCompactNumber(usage.periodTotal.TotalOps)}
              </div>
              <div className="text-[11px] font-mono text-slate-300">
                Đỉnh cao:{" "}
                <strong className="text-[#f5c767]">
                  {usage.peakPoint
                    ? `${usage.peakPoint.Label} (${formatCompactNumber(usage.peakPoint.TotalOps)})`
                    : "Chưa có dữ liệu"}
                </strong>
              </div>
              <div className="text-[10px] font-mono text-slate-500">
                Cập nhật: {formatDateTimeVi(usage.fetchedAt)}
              </div>
            </div>
          </div>

          {/* Interactive Trend Chart */}
          <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
                  Biểu Đồ Xu Hướng Đọc / Ghi / Xóa (
                  {usage.granularity === "hour" ? "24 Giờ" : `${series.length} Ngày`})
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Số liệu thống kê theo múi giờ Việt Nam (UTC+7). Bấm vào chú
                  thích để ẩn hoặc hiện từng đường chỉ số.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {USAGE_SERIES.map((s) => {
                const isHidden = hiddenKeys.has(s.key);
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => toggleSeries(s.key)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono border transition-all cursor-pointer ${
                      isHidden
                        ? "bg-white/[0.02] border-white/5 text-slate-500 opacity-60"
                        : "bg-white/5 border-white/15 text-slate-200 hover:border-white/30"
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>

            {series.length === 0 ? (
              <div className="py-12 text-center text-xs font-mono text-slate-400">
                Chưa có dữ liệu chuỗi thời gian trong khoảng đã chọn.
              </div>
            ) : (
              <div>
                <div className="overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                    className="w-full min-w-[640px] h-auto select-none"
                    role="img"
                    aria-label="Biểu đồ lưu lượng đọc ghi xóa dữ liệu"
                  >
                    {yTicks.map((tick, idx) => {
                      const y = getY(tick);
                      return (
                        <g key={`tick-${idx}`}>
                          <line
                            x1={padLeft}
                            x2={chartWidth - padRight}
                            y1={y}
                            y2={y}
                            stroke="rgba(255,255,255,0.07)"
                            strokeDasharray="3 4"
                          />
                          <text
                            x={padLeft - 8}
                            y={y + 4}
                            textAnchor="end"
                            fill="#94a3b8"
                            fontSize="10"
                            fontFamily="monospace"
                          >
                            {formatCompactNumber(tick)}
                          </text>
                        </g>
                      );
                    })}

                    {series.map((p, idx) => {
                      if (idx % labelStep !== 0 && idx !== count - 1) return null;
                      return (
                        <text
                          key={`x-${p.Key}`}
                          x={getX(idx)}
                          y={chartHeight - 12}
                          textAnchor="middle"
                          fill="#94a3b8"
                          fontSize="10"
                          fontFamily="monospace"
                        >
                          {p.Label}
                        </text>
                      );
                    })}

                    {hoverIdx !== null && series[hoverIdx] && (
                      <line
                        x1={getX(hoverIdx)}
                        x2={getX(hoverIdx)}
                        y1={padTop}
                        y2={padTop + plotH}
                        stroke="rgba(245,199,103,0.45)"
                        strokeWidth="1.5"
                      />
                    )}

                    {activeSeries.map((s) => {
                      const pointsAttr = series
                        .map(
                          (p, idx) =>
                            `${getX(idx).toFixed(1)},${getY(s.getValue(p)).toFixed(1)}`
                        )
                        .join(" ");
                      return (
                        <g key={s.key}>
                          <polyline
                            fill="none"
                            stroke={s.color}
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={pointsAttr}
                          />
                          {series.map((p, idx) => {
                            const val = s.getValue(p);
                            const isHovered = hoverIdx === idx;
                            return (
                              <circle
                                key={`${s.key}-${p.Key}`}
                                cx={getX(idx)}
                                cy={getY(val)}
                                r={isHovered ? 5 : count <= 14 ? 3.2 : 2}
                                fill={s.color}
                                stroke="#060814"
                                strokeWidth={isHovered ? 2 : 1}
                              />
                            );
                          })}
                        </g>
                      );
                    })}

                    {series.map((p, idx) => {
                      const colW = count > 1 ? plotW / (count - 1) : plotW;
                      const x = getX(idx) - colW / 2;
                      return (
                        <rect
                          key={`hit-${p.Key}`}
                          x={Math.max(padLeft, x)}
                          y={padTop}
                          width={colW}
                          height={plotH}
                          fill="transparent"
                          className="cursor-crosshair"
                          onMouseEnter={() => setHoverIdx(idx)}
                          onMouseLeave={() => setHoverIdx(null)}
                        />
                      );
                    })}
                  </svg>
                </div>

                <div className="mt-2 min-h-[38px] px-4 py-2 rounded-xl bg-[#060814]/90 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  {hoveredPoint ? (
                    <>
                      <span className="text-[#f5c767] font-bold">
                        Mốc {hoveredPoint.Key}
                      </span>
                      <div className="flex flex-wrap items-center gap-4">
                        {activeSeries.map((s) => (
                          <span key={s.key} className="flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: s.color }}
                            />
                            <span className="text-slate-400">{s.label}:</span>
                            <span className="text-white font-bold">
                              {s.getValue(hoveredPoint).toLocaleString("vi-VN")}
                            </span>
                          </span>
                        ))}
                      </div>
                    </>
                  ) : (
                    <span className="text-slate-500">
                      Di chuột lên biểu đồ để xem chi tiết lượt đọc, ghi, xóa theo
                      từng mốc thời gian.
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Per-Cluster Breakdown Table */}
          <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h4 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
                  Phân Tách Lưu Lượng Theo Cụm Dữ Liệu
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Thống kê tỷ trọng lưu lượng đọc/ghi/xóa trên hệ thống trung tâm
                  và từng cụm máy chủ trò chơi.
                </p>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Độ trễ đồng bộ tự nhiên 1–3 phút · Lưu lịch sử tối đa 42 ngày
              </span>
            </div>

            {usage.byDatabase.length === 0 ? (
              <div className="py-8 text-center text-xs font-mono text-slate-400">
                Chưa phát sinh lưu lượng thao tác nào trong khoảng thời gian đã
                chọn.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400 uppercase text-[11px]">
                      <th className="py-3 px-3">Cụm Dữ Liệu</th>
                      <th className="py-3 px-3 text-right">Lượt Đọc</th>
                      <th className="py-3 px-3 text-right">Lượt Ghi</th>
                      <th className="py-3 px-3 text-right">Lượt Xóa</th>
                      <th className="py-3 px-3 text-right">Tổng Thao Tác</th>
                      <th className="py-3 px-3 text-right">Tỷ Trọng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {usage.byDatabase.map((db) => (
                      <tr key={db.DatabaseId} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-3 font-bold text-white">
                          {db.DisplayName}
                        </td>
                        <td className="py-3 px-3 text-right text-[#3fe9d6] font-semibold">
                          {db.Reads.toLocaleString("vi-VN")}
                        </td>
                        <td className="py-3 px-3 text-right text-[#f5c767] font-semibold">
                          {db.Writes.toLocaleString("vi-VN")}
                        </td>
                        <td className="py-3 px-3 text-right text-rose-300 font-semibold">
                          {db.Deletes.toLocaleString("vi-VN")}
                        </td>
                        <td className="py-3 px-3 text-right text-white font-bold">
                          {db.TotalOps.toLocaleString("vi-VN")}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center gap-2 justify-end">
                            <div className="w-20 h-1.5 rounded-full bg-white/5 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#3fe9d6] to-[#f5c767]"
                                style={{
                                  width: `${Math.min(100, Math.max(0, db.SharePct))}%`,
                                }}
                              />
                            </div>
                            <span className="text-slate-300 w-12 text-right">
                              {db.SharePct}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

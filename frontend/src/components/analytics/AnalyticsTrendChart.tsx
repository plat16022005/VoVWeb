"use client";

import { useMemo, useState } from "react";
import {
  AnalyticsDailyPoint,
  formatCompactNumber,
} from "@/services/analytics.service";

export type ChartMode =
  | "growth"
  | "playtime"
  | "performance"
  | "gameplay"
  | "economy";

interface SeriesConfig {
  key: string;
  label: string;
  color: string;
  getValue: (d: AnalyticsDailyPoint) => number;
}

const CHART_SERIES_BY_MODE: Record<ChartMode, SeriesConfig[]> = {
  growth: [
    {
      key: "dau",
      label: "DAU Hoạt Động",
      color: "#3fe9d6",
      getValue: (d) => d.ActiveUsersCount,
    },
    {
      key: "newUsers",
      label: "Tài Khoản Mới",
      color: "#f5c767",
      getValue: (d) => d.NewUsersCount,
    },
    {
      key: "logins",
      label: "Lượt Đăng Nhập",
      color: "#a855f7",
      getValue: (d) => d.LoginCount,
    },
    {
      key: "linked",
      label: "Liên Kết Guest",
      color: "#34d399",
      getValue: (d) => d.GuestLinkedCount,
    },
  ],
  playtime: [
    {
      key: "totalMinutes",
      label: "Tổng Thời Gian (phút)",
      color: "#3fe9d6",
      getValue: (d) => d.TotalPlaytimeMinutes,
    },
    {
      key: "avgDauMinutes",
      label: "TB Phút / DAU",
      color: "#f5c767",
      getValue: (d) => d.AvgPlaytimeMinutesPerUser,
    },
    {
      key: "avgSessionMinutes",
      label: "TB Phút / Phiên",
      color: "#c084fc",
      getValue: (d) => d.AvgSessionMinutes,
    },
    {
      key: "sessions",
      label: "Số Phiên Chơi",
      color: "#34d399",
      getValue: (d) => d.TotalSessions,
    },
  ],
  performance: [
    {
      key: "overallFps",
      label: "FPS Trung Bình Toàn Game",
      color: "#3fe9d6",
      getValue: (d) => d.AvgFps ?? 0,
    },
    {
      key: "pcFps",
      label: "FPS PC",
      color: "#f5c767",
      getValue: (d) => d.PlatformAvgFps?.pc ?? 0,
    },
    {
      key: "androidFps",
      label: "FPS Android",
      color: "#34d399",
      getValue: (d) => d.PlatformAvgFps?.android ?? 0,
    },
    {
      key: "webFps",
      label: "FPS Web",
      color: "#c084fc",
      getValue: (d) => d.PlatformAvgFps?.web ?? 0,
    },
    {
      key: "iosFps",
      label: "FPS iOS",
      color: "#38bdf8",
      getValue: (d) => d.PlatformAvgFps?.ios ?? 0,
    },
  ],
  gameplay: [
    {
      key: "battleStarts",
      label: "Bắt Đầu Trận PVE",
      color: "#38bdf8",
      getValue: (d) => d.BattleStarts,
    },
    {
      key: "battleWins",
      label: "Thắng Trận PVE",
      color: "#34d399",
      getValue: (d) => d.BattleWins,
    },
    {
      key: "arena",
      label: "Trận Đấu Trường",
      color: "#f43f5e",
      getValue: (d) => d.ArenaMatches,
    },
    {
      key: "gacha",
      label: "Lượt Quay Gacha",
      color: "#f5c767",
      getValue: (d) => d.GachaRolls,
    },
    {
      key: "shop",
      label: "Mua Cửa Hàng",
      color: "#c084fc",
      getValue: (d) => d.ShopPurchases,
    },
  ],
  economy: [
    {
      key: "goldEarned",
      label: "Vàng Kiếm",
      color: "#f5c767",
      getValue: (d) => d.Economy.GoldEarned,
    },
    {
      key: "goldSpent",
      label: "Vàng Tiêu",
      color: "#fb923c",
      getValue: (d) => d.Economy.GoldSpent,
    },
    {
      key: "gemsEarned",
      label: "Ngọc Kiếm",
      color: "#3fe9d6",
      getValue: (d) => d.Economy.GemsEarned,
    },
    {
      key: "gemsSpent",
      label: "Ngọc Tiêu",
      color: "#a855f7",
      getValue: (d) => d.Economy.GemsSpent,
    },
    {
      key: "energySpent",
      label: "Thể Lực Tiêu",
      color: "#34d399",
      getValue: (d) => d.Economy.EnergySpent,
    },
  ],
};

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

interface AnalyticsTrendChartProps {
  dailySeries: AnalyticsDailyPoint[];
  serverLabel?: string;
}

export default function AnalyticsTrendChart({
  dailySeries,
  serverLabel,
}: AnalyticsTrendChartProps) {
  const [mode, setMode] = useState<ChartMode>("growth");
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => new Set());
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const allSeries = CHART_SERIES_BY_MODE[mode];
  const activeSeries = useMemo(
    () => allSeries.filter((s) => !hiddenKeys.has(s.key)),
    [allSeries, hiddenKeys]
  );

  const toggleSeries = (key: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else if (allSeries.filter((s) => !next.has(s.key)).length > 1) {
        next.add(key);
      }
      return next;
    });
  };

  const chartWidth = 860;
  const chartHeight = 290;
  const padLeft = 56;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 38;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;

  const { maxVal, yTicks } = useMemo(() => {
    let peak = 0;
    for (const d of dailySeries) {
      for (const s of activeSeries) {
        const v = s.getValue(d);
        if (v > peak) peak = v;
      }
    }
    const safeMax = peak > 0 ? Math.ceil(peak * 1.15) : 10;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) =>
      Math.round(safeMax * ratio)
    );
    return { maxVal: safeMax, yTicks: ticks };
  }, [dailySeries, activeSeries]);

  const count = dailySeries.length;
  const getX = (idx: number) => {
    if (count <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (count - 1)) * plotW;
  };
  const getY = (val: number) => {
    const ratio = Math.min(1, Math.max(0, val / (maxVal || 1)));
    return padTop + plotH - ratio * plotH;
  };

  const labelStep = count > 20 ? 5 : count > 10 ? 2 : 1;
  const hoveredPoint =
    hoverIdx !== null && dailySeries[hoverIdx] ? dailySeries[hoverIdx] : null;

  return (
    <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 shadow-xl space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#3fe9d6]" />
            <h3 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
              Biểu Đồ Xu Hướng Theo Ngày ({dailySeries.length} Ngày)
            </h3>
            {serverLabel && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#f5c767]/15 text-[#f5c767] border border-[#f5c767]/30">
                {serverLabel}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Theo dõi biến động theo múi giờ Việt Nam (UTC+7). Bấm vào chú thích
            để ẩn/hiện từng chỉ số.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
          {(
            [
              { key: "growth", label: "Hoạt Động & Tăng Trưởng" },
              { key: "playtime", label: "Thời Gian Chơi" },
              { key: "performance", label: "Hiệu Năng (FPS)" },
              { key: "gameplay", label: "Gameplay & Chiến Đấu" },
              { key: "economy", label: "Lưu Thông Kinh Tế" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setMode(tab.key);
                setHiddenKeys(new Set());
                setHoverIdx(null);
              }}
              className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer ${
                mode === tab.key
                  ? "bg-[#3fe9d6]/20 border-[#3fe9d6] text-[#3fe9d6] font-bold"
                  : "bg-white/5 border-white/10 text-slate-300 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Legend */}
      <div className="flex flex-wrap items-center gap-2">
        {allSeries.map((s) => {
          const isHidden = hiddenKeys.has(s.key);
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => toggleSeries(s.key)}
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono border transition-all cursor-pointer ${
                isHidden
                  ? "bg-white/[0.02] border-white/5 text-slate-500 line-through opacity-60"
                  : "bg-white/[0.05] border-white/15 text-slate-200 hover:border-white/30"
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

      {/* SVG Chart */}
      {dailySeries.length === 0 ? (
        <div className="py-16 text-center text-xs font-mono text-slate-400">
          Chưa có chuỗi dữ liệu theo ngày để hiển thị biểu đồ.
        </div>
      ) : (
        <div className="relative w-full overflow-x-auto">
          <div className="min-w-[620px]">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full h-auto select-none"
              role="img"
              aria-label="Biểu đồ xu hướng thống kê theo ngày"
            >
              {/* Horizontal Grid + Y Axis Labels */}
              {yTicks.map((tickVal, idx) => {
                const y = getY(tickVal);
                return (
                  <g key={`${tickVal}-${idx}`}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={chartWidth - padRight}
                      y2={y}
                      stroke="rgba(255,255,255,0.08)"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {formatCompactNumber(tickVal)}
                    </text>
                  </g>
                );
              })}

              {/* X Axis Labels */}
              {dailySeries.map((d, idx) => {
                const showLabel =
                  idx === 0 ||
                  idx === dailySeries.length - 1 ||
                  idx % labelStep === 0;
                if (!showLabel) return null;
                return (
                  <text
                    key={d.Date}
                    x={getX(idx)}
                    y={chartHeight - 10}
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {formatShortDate(d.Date)}
                  </text>
                );
              })}

              {/* Hover Vertical Guide */}
              {hoverIdx !== null && (
                <line
                  x1={getX(hoverIdx)}
                  y1={padTop}
                  x2={getX(hoverIdx)}
                  y2={padTop + plotH}
                  stroke="rgba(245,199,103,0.45)"
                  strokeWidth="1.5"
                />
              )}

              {/* Data Polylines & Points */}
              {activeSeries.map((s) => {
                const points = dailySeries
                  .map((d, idx) => `${getX(idx)},${getY(s.getValue(d))}`)
                  .join(" ");
                return (
                  <g key={s.key}>
                    <polyline
                      fill="none"
                      stroke={s.color}
                      strokeWidth="2.4"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={points}
                    />
                    {dailySeries.map((d, idx) => {
                      const cx = getX(idx);
                      const cy = getY(s.getValue(d));
                      const isActive = hoverIdx === idx;
                      return (
                        <circle
                          key={`${s.key}-${d.Date}`}
                          cx={cx}
                          cy={cy}
                          r={isActive ? 5 : 2.6}
                          fill={s.color}
                          stroke="#060814"
                          strokeWidth={isActive ? 2 : 1}
                        />
                      );
                    })}
                  </g>
                );
              })}

              {/* Invisible Hover Columns */}
              {dailySeries.map((d, idx) => {
                const colW = count > 1 ? plotW / (count - 1) : plotW;
                const x = getX(idx) - colW / 2;
                return (
                  <rect
                    key={`hit-${d.Date}`}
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

          {/* Hover Tooltip Summary Bar */}
          <div className="mt-2 min-h-[38px] px-4 py-2 rounded-xl bg-[#060814]/90 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            {hoveredPoint ? (
              <>
                <span className="text-[#f5c767] font-bold">
                  Ngày {hoveredPoint.Date}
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
                        {mode === "performance"
                          ? `${Math.round(s.getValue(hoveredPoint) * 10) / 10} FPS`
                          : formatCompactNumber(s.getValue(hoveredPoint))}
                      </span>
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <span className="text-slate-500">
                Di chuột lên biểu đồ để xem số liệu chi tiết từng ngày.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

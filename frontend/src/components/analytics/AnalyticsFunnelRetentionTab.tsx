"use client";

import {
  AnalyticsFunnel,
  AnalyticsRetentionCohort,
  AnalyticsRetentionSummary,
  findBiggestFunnelDropoff,
  formatPercent,
  getRetentionCellClass,
} from "@/services/analytics.service";

interface AnalyticsFunnelRetentionTabProps {
  funnel: AnalyticsFunnel | null;
  retentionSummary: AnalyticsRetentionSummary | null;
  retentionCohorts: AnalyticsRetentionCohort[];
}

export default function AnalyticsFunnelRetentionTab({
  funnel,
  retentionSummary,
  retentionCohorts,
}: AnalyticsFunnelRetentionTabProps) {
  const steps = funnel?.Steps || [];
  const biggestDrop = findBiggestFunnelDropoff(steps);

  const summaryItems = [
    { key: "D1", label: "Giữ Chân Ngày 1 (D1)", val: retentionSummary?.AvgD1 },
    { key: "D3", label: "Giữ Chân Ngày 3 (D3)", val: retentionSummary?.AvgD3 },
    { key: "D7", label: "Giữ Chân Ngày 7 (D7)", val: retentionSummary?.AvgD7 },
    {
      key: "D14",
      label: "Giữ Chân Ngày 14 (D14)",
      val: retentionSummary?.AvgD14,
    },
    {
      key: "D30",
      label: "Giữ Chân Ngày 30 (D30)",
      val: retentionSummary?.AvgD30,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Retention Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {summaryItems.map((item) => (
          <div
            key={item.key}
            className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-4 shadow-lg"
          >
            <div className="text-[11px] font-mono text-slate-400 uppercase">
              {item.label}
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-extrabold font-[family-name:var(--font-rajdhani)] text-[#3fe9d6]">
              {formatPercent(item.val)}
            </div>
          </div>
        ))}
      </div>

      {/* 2. Onboarding & Feature Funnel */}
      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-5 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
              Phễu Chuyển Đổi Tân Thủ & Tính Năng (15 Bước)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Theo dõi tỷ lệ Chỉ Huy hoàn thành từ lúc tạo tài khoản đến các mốc
              chiến dịch, Gacha, Đấu trường và Cửa hàng.
            </p>
          </div>
          <span className="text-xs font-mono px-3 py-1 rounded-xl bg-white/5 border border-white/10 text-slate-300 shrink-0">
            Tổng mẫu: {(funnel?.TotalAccounts ?? 0).toLocaleString("vi-VN")} tài
            khoản
          </span>
        </div>

        {biggestDrop && biggestDrop.dropRatePct > 0 && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono">
            <div className="text-amber-200">
              <strong className="text-amber-300 uppercase">
                Điểm Rơi Lớn Nhất:
              </strong>{" "}
              Từ <strong>{biggestDrop.fromLabel}</strong> sang{" "}
              <strong>{biggestDrop.toLabel}</strong>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-200 font-bold shrink-0">
              Rớt {biggestDrop.dropRatePct}% (-{biggestDrop.dropCount} tài
              khoản)
            </span>
          </div>
        )}

        {steps.length === 0 ? (
          <div className="py-12 text-center text-xs font-mono text-slate-400">
            Chưa có dữ liệu phễu chuyển đổi.
          </div>
        ) : (
          <div className="space-y-2.5">
            {steps.map((step, idx) => {
              const barPct = Math.min(
                100,
                Math.max(2, step.ConversionFromStart)
              );
              return (
                <div
                  key={step.Key || idx}
                  className="p-3 rounded-xl bg-[#050716] border border-white/5 space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs font-mono">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-[10px] text-[#3fe9d6] font-bold shrink-0">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="text-slate-100 font-semibold truncate">
                        {step.Label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <span className="text-white font-bold">
                        {step.Count.toLocaleString("vi-VN")} tài khoản
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#3fe9d6]/15 text-[#3fe9d6] border border-[#3fe9d6]/30">
                        Từ đầu: {formatPercent(step.ConversionFromStart)}
                      </span>
                      {idx > 0 && (
                        <span className="px-2 py-0.5 rounded bg-[#f5c767]/15 text-[#f5c767] border border-[#f5c767]/30">
                          Bước trước: {formatPercent(step.ConversionFromPrev)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/5 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#3fe9d6] to-[#f5c767] transition-all"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Cohort Retention Matrix */}
      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="border-b border-white/10 pb-3">
          <h3 className="text-base sm:text-lg font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
            Ma Trận Giữ Chân Theo Cohort (30 Ngày Gần Nhất)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Tỷ lệ người chơi quay lại sau N ngày kể từ ngày đăng ký. Các ô{" "}
            <span className="text-slate-300 font-mono">—</span> là nhóm chưa đủ
            tuổi N ngày.
          </p>
        </div>

        {retentionCohorts.length === 0 ? (
          <div className="py-12 text-center text-xs font-mono text-slate-400">
            Chưa có dữ liệu Cohort giữ chân.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-white/10 text-slate-400 uppercase text-[11px]">
                  <th className="py-3 px-3">Ngày Đăng Ký</th>
                  <th className="py-3 px-3 text-right">Quy Mô</th>
                  <th className="py-3 px-3 text-center">D1</th>
                  <th className="py-3 px-3 text-center">D3</th>
                  <th className="py-3 px-3 text-center">D7</th>
                  <th className="py-3 px-3 text-center">D14</th>
                  <th className="py-3 px-3 text-center">D30</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {retentionCohorts.map((row) => (
                  <tr key={row.SignupDate} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-3 text-white font-semibold whitespace-nowrap">
                      {row.SignupDate}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-300">
                      {row.CohortSize.toLocaleString("vi-VN")}
                    </td>
                    {(
                      [
                        { count: row.D1Count, rate: row.D1Rate },
                        { count: row.D3Count, rate: row.D3Rate },
                        { count: row.D7Count, rate: row.D7Rate },
                        { count: row.D14Count, rate: row.D14Rate },
                        { count: row.D30Count, rate: row.D30Rate },
                      ] as const
                    ).map((cell, idx) => (
                      <td key={idx} className="py-2 px-2 text-center">
                        <div
                          className={`px-2 py-1.5 rounded-lg border ${getRetentionCellClass(
                            cell.rate
                          )}`}
                          title={
                            cell.count !== null
                              ? `${cell.count}/${row.CohortSize} người chơi quay lại`
                              : "Chưa đủ số ngày"
                          }
                        >
                          {cell.rate !== null ? (
                            <span>
                              {formatPercent(cell.rate)}{" "}
                              <span className="text-[10px] opacity-75">
                                ({cell.count ?? 0})
                              </span>
                            </span>
                          ) : (
                            "—"
                          )}
                        </div>
                      </td>
                    ))}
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

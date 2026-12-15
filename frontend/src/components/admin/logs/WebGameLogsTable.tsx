"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  WebGameActivityLog,
  WebGameLogAction,
  formatWebGameBytes,
  getWebGameLogActionMeta,
  webGameService,
} from "@/services/webGame.service";
import { soundEngine } from "@/services/audio.service";

type ActionFilter = "ALL" | WebGameLogAction;

interface WebGameLogsTableProps {
  refreshTrigger?: number;
}

function formatLogTimestamp(log: WebGameActivityLog): {
  date: string;
  time: string;
} {
  const ts =
    log.timestamp || (log.createdAt ? new Date(log.createdAt).getTime() : 0);
  if (!ts || Number.isNaN(ts)) {
    return { date: "—", time: "—" };
  }
  const d = new Date(ts);
  return {
    date: d.toLocaleDateString("vi-VN"),
    time: d.toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
  };
}

function getBuildStatusBadge(log: WebGameActivityLog): {
  label: string;
  badgeClass: string;
} {
  if (log.isActive) {
    return {
      label: "Đang phát hành",
      badgeClass:
        "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 font-bold",
    };
  }
  if (log.hasIndexHtml === false) {
    return {
      label: "Thiếu tệp khởi chạy",
      badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    };
  }
  if (log.action === "CREATE_UPLOAD_SESSION") {
    return {
      label: "Phiên chuẩn bị",
      badgeClass: "bg-[#3fe9d6]/15 text-[#3fe9d6] border-[#3fe9d6]/30",
    };
  }
  return {
    label: "Đã lưu trữ",
    badgeClass: "bg-white/5 text-slate-300 border-white/15",
  };
}

function escapeCsvCell(value: string | number | undefined): string {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

export default function WebGameLogsTable({
  refreshTrigger = 0,
}: WebGameLogsTableProps) {
  const [logs, setLogs] = useState<WebGameActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [actionFilter, setActionFilter] = useState<ActionFilter>("ALL");

  const loadLogs = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError("");
    try {
      const data = await webGameService.getLogs(100, forceRefresh);
      setLogs(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải nhật ký tải lên bản build game."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    webGameService
      .getLogs(100, refreshTrigger > 0)
      .then((data) => {
        if (active) {
          setLogs(data);
          setError("");
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Không thể tải nhật ký tải lên bản build game."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTrigger]);

  const stats = useMemo(() => {
    let activations = 0;
    let sessions = 0;
    let historical = 0;
    logs.forEach((l) => {
      if (l.action === "ACTIVATE_BUILD") activations += 1;
      else if (l.action === "CREATE_UPLOAD_SESSION") sessions += 1;
      else if (l.action === "HISTORICAL_BUILD") historical += 1;
    });
    return {
      total: logs.length,
      activations,
      sessions,
      historical,
    };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return logs.filter((l) => {
      if (actionFilter !== "ALL" && l.action !== actionFilter) return false;
      if (!q) return true;
      const formatted = formatLogTimestamp(l);
      return (
        l.actionTitle.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q) ||
        l.performedBy.toLowerCase().includes(q) ||
        formatted.date.toLowerCase().includes(q)
      );
    });
  }, [logs, actionFilter, searchTerm]);

  const handleExportCsv = () => {
    soundEngine.playClick();
    const headers = [
      "Thời Gian",
      "Hành Động",
      "Trạng Thái",
      "Số Tệp",
      "Dung Lượng",
      "Chi Tiết",
      "Người Thực Hiện",
    ];
    const rows = filteredLogs.map((l) => {
      const formatted = formatLogTimestamp(l);
      const status = getBuildStatusBadge(l);
      return [
        `${formatted.date} ${formatted.time}`,
        l.actionTitle,
        status.label,
        l.fileCount,
        formatWebGameBytes(l.totalSizeBytes),
        l.details,
        l.performedBy,
      ]
        .map(escapeCsvCell)
        .join(",");
    });

    const csvContent =
      "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vov_webgl_logs_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const filterButtons: { id: ActionFilter; label: string }[] = [
    { id: "ALL", label: "Tất cả" },
    { id: "ACTIVATE_BUILD", label: "Phát Hành Mới" },
    { id: "CREATE_UPLOAD_SESSION", label: "Khởi Tạo Tải Lên" },
    { id: "UPDATE_RELEASE_CONFIG", label: "Link Tải & Trailer" },
    { id: "HISTORICAL_BUILD", label: "Lịch Sử Cũ Khôi Phục" },
  ];

  return (
    <div className="space-y-5 font-[family-name:var(--font-inter)] animate-fade-in">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-2xl bg-[#090d24]/80 border border-[#3fe9d6]/25">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#3fe9d6]" />
            <h3 className="text-base font-bold text-white uppercase tracking-wider font-[family-name:var(--font-rajdhani)]">
              Nhật Ký Tải Lên &amp; Phát Hành Game WebGL
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            Ghi nhận các lần khởi tạo tải lên, kích hoạt phát hành mới và tự động
            khôi phục các bản đã tải lên từ các tuần trước từ kho lưu trữ bản build.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              void loadLogs(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 text-xs font-mono font-bold transition-all cursor-pointer"
          >
            Làm mới
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
            className="px-3.5 py-2 rounded-xl bg-[#f5c767]/15 hover:bg-[#f5c767]/25 text-[#f5c767] border border-[#f5c767]/35 disabled:opacity-40 text-xs font-mono font-bold transition-all cursor-pointer"
          >
            Xuất CSV ({filteredLogs.length})
          </button>
        </div>
      </div>

      {/* Info Notice for Historical Recovery */}
      {stats.historical > 0 && (
        <div className="px-4 py-3 rounded-xl bg-[#f5c767]/10 border border-[#f5c767]/30 text-xs text-amber-100 leading-relaxed">
          Hệ thống đã tự động khôi phục{" "}
          <strong className="text-[#f5c767]">{stats.historical}</strong> bản build
          cũ từ những tuần trước (đầy đủ mốc thời gian, số lượng tệp và tổng dung
          lượng). Các lần tải lên từ thời điểm này trở đi sẽ ghi đầy đủ tên quản
          trị viên thực hiện.
        </div>
      )}

      {/* Summary Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#090d24]/80 border border-white/10">
          <div className="text-[11px] font-mono text-slate-400">Tổng Bản Ghi</div>
          <div className="text-2xl font-black text-white mt-1 font-[family-name:var(--font-rajdhani)]">
            {stats.total}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#090d24]/80 border border-emerald-500/20">
          <div className="text-[11px] font-mono text-emerald-300">
            Lần Phát Hành Mới
          </div>
          <div className="text-2xl font-black text-emerald-300 mt-1 font-[family-name:var(--font-rajdhani)]">
            {stats.activations}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#090d24]/80 border border-[#3fe9d6]/20">
          <div className="text-[11px] font-mono text-[#3fe9d6]">
            Phiên Khởi Tạo Tải Lên
          </div>
          <div className="text-2xl font-black text-[#3fe9d6] mt-1 font-[family-name:var(--font-rajdhani)]">
            {stats.sessions}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl bg-[#090d24]/80 border border-[#f5c767]/20">
          <div className="text-[11px] font-mono text-[#f5c767]">
            Lịch Sử Cũ Khôi Phục
          </div>
          <div className="text-2xl font-black text-[#f5c767] mt-1 font-[family-name:var(--font-rajdhani)]">
            {stats.historical}
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterButtons.map((btn) => {
            const active = actionFilter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setActionFilter(btn.id);
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-bold transition-all cursor-pointer ${
                  active
                    ? "bg-[#3fe9d6] text-[#050716] border-[#3fe9d6]"
                    : "bg-[#090d24]/80 text-slate-300 border-white/10 hover:border-[#3fe9d6]/40 hover:text-white"
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Tìm theo ngày, hành động, chi tiết hoặc người thực hiện..."
          className="w-full lg:w-80 px-3.5 py-2 rounded-xl bg-[#090d24]/80 border border-white/10 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-[#3fe9d6]"
        />
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 overflow-hidden shadow-xl">
        {loading ? (
          <div className="py-12 text-center text-xs font-mono text-slate-400">
            Đang tải nhật ký tải lên và khôi phục lịch sử bản build...
          </div>
        ) : error ? (
          <div className="py-10 px-4 text-center text-xs font-mono text-rose-300">
            {error}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="py-12 text-center text-xs font-mono text-slate-400">
            Chưa có bản ghi nhật ký tải lên WebGL nào phù hợp.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-white/10 text-slate-400 uppercase text-[11px] bg-[#060919]">
                  <th className="py-3 px-4">Thời Gian</th>
                  <th className="py-3 px-4">Hành Động</th>
                  <th className="py-3 px-4">Trạng Thái</th>
                  <th className="py-3 px-4 text-right">Quy Mô Bản Build</th>
                  <th className="py-3 px-4">Chi Tiết</th>
                  <th className="py-3 px-4">Người Thực Hiện</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredLogs.map((log) => {
                  const formatted = formatLogTimestamp(log);
                  const actionMeta = getWebGameLogActionMeta(log.action);
                  const statusBadge = getBuildStatusBadge(log);
                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-white font-semibold">
                          {formatted.date}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {formatted.time}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold mb-1 ${actionMeta.badgeClass}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${actionMeta.dotClass}`}
                          />
                          <span>{actionMeta.label}</span>
                        </div>
                        <div className="text-[11px] text-slate-300">
                          {log.actionTitle}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full border text-[11px] ${statusBadge.badgeClass}`}
                        >
                          {statusBadge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="text-white font-bold">
                          {log.fileCount.toLocaleString("vi-VN")} tệp
                        </div>
                        <div className="text-[11px] text-[#3fe9d6]">
                          {formatWebGameBytes(log.totalSizeBytes)}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-md text-slate-300 font-[family-name:var(--font-inter)]">
                        {log.details}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-200">
                        {log.performedBy}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

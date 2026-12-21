"use client";

import { useEffect, useState, useMemo } from "react";
import {
  MailActivityLog,
  MailLogAction,
  getMailCategoryMeta,
  mailService,
} from "@/services/mail.service";
import { soundEngine } from "@/services/audio.service";
import {
  AuditLogFilterBar,
  AuditLogKpiGrid,
  csvEscape,
  downloadAuditLogsCsv,
  formatAuditTimestamp,
} from "./AuditLogTableChrome";

type ActionFilter = "ALL" | MailLogAction;

const ACTION_CONFIG: Record<
  MailLogAction,
  {
    label: string;
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
    dotColor: string;
  }
> = {
  SEND_GLOBAL_MAIL: {
    label: "GỬI TOÀN SERVER",
    badgeBg: "bg-[#3fe9d6]/15",
    badgeText: "text-[#3fe9d6]",
    badgeBorder: "border-[#3fe9d6]/35",
    dotColor: "bg-[#3fe9d6]",
  },
  SEND_PERSONAL_MAIL: {
    label: "GỬI CÁ NHÂN",
    badgeBg: "bg-emerald-500/15",
    badgeText: "text-emerald-300",
    badgeBorder: "border-emerald-500/35",
    dotColor: "bg-emerald-400",
  },
  SEND_BULK_PERSONAL_MAIL: {
    label: "GỬI NHÓM CÁ NHÂN",
    badgeBg: "bg-[#f5c767]/15",
    badgeText: "text-[#f5c767]",
    badgeBorder: "border-[#f5c767]/35",
    dotColor: "bg-[#f5c767]",
  },
  REVOKE_MAIL: {
    label: "THU HỒI THƯ",
    badgeBg: "bg-amber-500/15",
    badgeText: "text-amber-300",
    badgeBorder: "border-amber-500/35",
    dotColor: "bg-amber-400",
  },
  RESTORE_MAIL: {
    label: "KHÔI PHỤC THƯ",
    badgeBg: "bg-sky-500/15",
    badgeText: "text-sky-300",
    badgeBorder: "border-sky-500/35",
    dotColor: "bg-sky-400",
  },
  DELETE_MAIL: {
    label: "XÓA THƯ",
    badgeBg: "bg-rose-500/15",
    badgeText: "text-rose-300",
    badgeBorder: "border-rose-500/35",
    dotColor: "bg-rose-400",
  },
};

export default function MailLogsTable() {
  const [logs, setLogs] = useState<MailActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionFilter, setActionFilter] = useState<ActionFilter>("ALL");

  const reloadLogs = () => {
    setLoading(true);
    mailService
      .getMailLogs(200)
      .then((data) => {
        setLogs(data);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    let active = true;
    mailService
      .getMailLogs(200)
      .then((data) => {
        if (active) {
          setLogs(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    return {
      total: logs.length,
      globalSent: logs.filter((l) => l.action === "SEND_GLOBAL_MAIL").length,
      personalSent: logs.filter(
        (l) =>
          l.action === "SEND_PERSONAL_MAIL" ||
          l.action === "SEND_BULK_PERSONAL_MAIL"
      ).length,
      withRewards: logs.filter((l) => l.hasRewards).length,
      revokedOrDeleted: logs.filter(
        (l) => l.action === "REVOKE_MAIL" || l.action === "DELETE_MAIL"
      ).length,
    };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      const matchAction = actionFilter === "ALL" || log.action === actionFilter;
      const matchSearch =
        !q ||
        log.mailId.toLowerCase().includes(q) ||
        log.title.toLowerCase().includes(q) ||
        log.targetSummary.toLowerCase().includes(q) ||
        log.performedBy.toLowerCase().includes(q) ||
        (log.details || "").toLowerCase().includes(q);
      return matchAction && matchSearch;
    });
  }, [logs, searchQuery, actionFilter]);

  const formatTimestamp = formatAuditTimestamp;

  const handleExportCSV = () => {
    soundEngine.playClick();
    if (filteredLogs.length === 0) return;

    const headers = [
      "Thời Gian",
      "Hành Động",
      "Mã Thư",
      "Tiêu Đề",
      "Phân Loại",
      "Đối Tượng Nhận",
      "Kèm Quà",
      "Chi Tiết Kiểm Toán",
      "Người Thực Hiện",
      "Vai Trò",
    ];
    const rows = filteredLogs.map((log) => {
      const actionMeta = ACTION_CONFIG[log.action] || { label: log.action };
      const catLabel = getMailCategoryMeta(log.category).label;
      return [
        formatTimestamp(log.createdAt || log.timestamp),
        actionMeta.label,
        log.mailId,
        csvEscape(log.title),
        catLabel,
        csvEscape(log.targetSummary),
        log.hasRewards ? "Có quà" : "Thông báo thuần",
        csvEscape(log.details),
        csvEscape(log.performedBy),
        log.performedByRole || "Admin",
      ];
    });

    downloadAuditLogsCsv("vov_mailbox_audit_logs", headers, rows);
  };

  return (
    <div className="space-y-6">
      <AuditLogKpiGrid
        items={[
          { label: "Tổng Bản Ghi", value: stats.total, cardClassName: "bg-[#0b102b]/80 border-white/10", labelClassName: "text-slate-400", valueClassName: "text-white" },
          { label: "Phát Toàn Server", value: stats.globalSent, cardClassName: "bg-[#3fe9d6]/5 border-[#3fe9d6]/20", labelClassName: "text-[#3fe9d6]/80", valueClassName: "text-[#3fe9d6]" },
          { label: "Gửi Cá Nhân / CSKH", value: stats.personalSent, cardClassName: "bg-emerald-500/5 border-emerald-500/20", labelClassName: "text-emerald-300/80", valueClassName: "text-emerald-300" },
          { label: "Có Đính Kèm Quà", value: stats.withRewards, cardClassName: "bg-[#f5c767]/5 border-[#f5c767]/25", labelClassName: "text-[#f5c767]/80", valueClassName: "text-[#f5c767]" },
          { label: "Thu Hồi / Xóa", value: stats.revokedOrDeleted, cardClassName: "bg-rose-500/5 border-rose-500/20", labelClassName: "text-rose-300/80", valueClassName: "text-rose-300" },
        ]}
      />

      <AuditLogFilterBar
        filters={[
          { id: "ALL" as ActionFilter, label: "Tất Cả" },
          { id: "SEND_GLOBAL_MAIL" as ActionFilter, label: "Toàn Server" },
          { id: "SEND_PERSONAL_MAIL" as ActionFilter, label: "Cá Nhân" },
          { id: "SEND_BULK_PERSONAL_MAIL" as ActionFilter, label: "Nhóm Cá Nhân" },
          { id: "REVOKE_MAIL" as ActionFilter, label: "Thu Hồi" },
          { id: "DELETE_MAIL" as ActionFilter, label: "Xóa Thư" },
        ]}
        activeFilter={actionFilter}
        onSelectFilter={setActionFilter}
        activeButtonClass="bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Tìm theo tiêu đề thư, người nhận, người gửi..."
        searchFocusClass="focus:border-emerald-400"
        onRefresh={reloadLogs}
        onExportCsv={handleExportCSV}
        exportDisabled={filteredLogs.length === 0}
      />

      {/* Table */}
      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-mono text-slate-400 uppercase tracking-widest">
              Đang tải nhật ký kiểm toán hòm thư hệ thống...
            </p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <p className="text-sm font-bold text-white font-[family-name:var(--font-rajdhani)] uppercase">
              Chưa Có Bản Ghi Nhật Ký Hòm Thư
            </p>
            <p className="text-xs text-slate-400 font-sans max-w-md mx-auto">
              Mọi thao tác gửi thư toàn server, gửi quà đền bù cá nhân, thu hồi hoặc xóa thư sẽ được ghi nhận tự động tại đây.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#060919]/90 border-b border-white/10 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  <th className="py-3.5 px-4">Thời Gian</th>
                  <th className="py-3.5 px-4">Hành Động</th>
                  <th className="py-3.5 px-4">Thư &amp; Đối Tượng</th>
                  <th className="py-3.5 px-4">Chi Tiết Kiểm Toán</th>
                  <th className="py-3.5 px-4 text-right">Người Thực Hiện</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {filteredLogs.map((log) => {
                  const actionMeta = ACTION_CONFIG[log.action] || {
                    label: log.action,
                    badgeBg: "bg-slate-500/15",
                    badgeText: "text-slate-300",
                    badgeBorder: "border-slate-500/30",
                    dotColor: "bg-slate-400",
                  };
                  const catMeta = getMailCategoryMeta(log.category);
                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                        {formatTimestamp(log.createdAt || log.timestamp)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border ${actionMeta.badgeBg} ${actionMeta.badgeText} ${actionMeta.badgeBorder}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${actionMeta.dotColor}`}
                          />
                          {actionMeta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9px] font-mono border ${catMeta.badgeClass}`}
                          >
                            {catMeta.shortLabel}
                          </span>
                          {log.hasRewards && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-[#f5c767]/15 text-[#f5c767] border border-[#f5c767]/30">
                              Kèm Quà
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-white font-sans">
                          {log.title}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {log.targetSummary}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <p className="text-slate-300 font-sans leading-relaxed">
                          {log.details}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="font-bold text-white font-sans">
                          {log.performedBy}
                        </div>
                        <div className="text-[10px] font-mono uppercase text-amber-300/80">
                          {log.performedByRole || "Admin"}
                        </div>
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

"use client";

import { useEffect, useState, useMemo } from "react";
import {
  GiftcodeActivityLog,
  GiftcodeLogAction,
  getCampaignCategoryMeta,
  giftcodesService,
} from "@/services/giftcodes.service";
import { soundEngine } from "@/services/audio.service";
import {
  AuditLogActorCell,
  type AuditLogColumn,
  AuditLogFilterBar,
  AuditLogKpiGrid,
  AuditLogTableShell,
  csvEscape,
  downloadAuditLogsCsv,
  formatAuditTimestamp,
} from "./AuditLogTableChrome";

type ActionFilter = "ALL" | GiftcodeLogAction;

const ACTION_CONFIG: Record<
  GiftcodeLogAction,
  {
    label: string;
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
    dotColor: string;
  }
> = {
  CREATE_GIFTCODE: {
    label: "TẠO MÃ ĐƠN",
    badgeBg: "bg-emerald-500/15",
    badgeText: "text-emerald-300",
    badgeBorder: "border-emerald-500/30",
    dotColor: "bg-emerald-400",
  },
  CREATE_BATCH_GIFTCODES: {
    label: "SINH LÔ MÃ",
    badgeBg: "bg-[#f5c767]/15",
    badgeText: "text-[#f5c767]",
    badgeBorder: "border-[#f5c767]/35",
    dotColor: "bg-[#f5c767]",
  },
  UPDATE_GIFTCODE: {
    label: "CẬP NHẬT MÃ",
    badgeBg: "bg-[#3fe9d6]/15",
    badgeText: "text-[#3fe9d6]",
    badgeBorder: "border-[#3fe9d6]/30",
    dotColor: "bg-[#3fe9d6]",
  },
  ACTIVATE_GIFTCODE: {
    label: "KÍCH HOẠT",
    badgeBg: "bg-sky-500/15",
    badgeText: "text-sky-300",
    badgeBorder: "border-sky-500/30",
    dotColor: "bg-sky-400",
  },
  DEACTIVATE_GIFTCODE: {
    label: "TẠM KHÓA",
    badgeBg: "bg-amber-500/15",
    badgeText: "text-amber-300",
    badgeBorder: "border-amber-500/30",
    dotColor: "bg-amber-400",
  },
  DELETE_GIFTCODE: {
    label: "XÓA MÃ",
    badgeBg: "bg-rose-500/15",
    badgeText: "text-rose-300",
    badgeBorder: "border-rose-500/30",
    dotColor: "bg-rose-400",
  },
};

const FILTER_OPTIONS: { id: ActionFilter; label: string }[] = [
  { id: "ALL", label: "Tất Cả" },
  { id: "CREATE_GIFTCODE", label: "Tạo Mã" },
  { id: "CREATE_BATCH_GIFTCODES", label: "Sinh Lô" },
  { id: "UPDATE_GIFTCODE", label: "Cập Nhật" },
  { id: "ACTIVATE_GIFTCODE", label: "Mở Khóa" },
  { id: "DEACTIVATE_GIFTCODE", label: "Tạm Khóa" },
  { id: "DELETE_GIFTCODE", label: "Xóa Mã" },
];

const TABLE_COLUMNS: AuditLogColumn[] = [
  { label: "Thời Gian" },
  { label: "Hành Động" },
  { label: "Mã / Chiến Dịch" },
  { label: "Loại Mã" },
  { label: "Chi Tiết Kiểm Toán" },
  { label: "Người Thực Hiện", alignRight: true },
];

export default function GiftcodeLogsTable() {
  const [logs, setLogs] = useState<GiftcodeActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionFilter, setActionFilter] = useState<ActionFilter>("ALL");

  const reloadLogs = () => {
    setLoading(true);
    giftcodesService
      .getGiftcodeLogs(200)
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
    giftcodesService
      .getGiftcodeLogs(200)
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
      created: logs.filter((l) => l.action === "CREATE_GIFTCODE").length,
      batches: logs.filter((l) => l.action === "CREATE_BATCH_GIFTCODES").length,
      updated: logs.filter(
        (l) =>
          l.action === "UPDATE_GIFTCODE" ||
          l.action === "ACTIVATE_GIFTCODE" ||
          l.action === "DEACTIVATE_GIFTCODE"
      ).length,
      deleted: logs.filter((l) => l.action === "DELETE_GIFTCODE").length,
    };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      const matchAction = actionFilter === "ALL" || log.action === actionFilter;
      const matchSearch =
        !q ||
        log.code.toLowerCase().includes(q) ||
        log.title.toLowerCase().includes(q) ||
        (log.campaignName || "").toLowerCase().includes(q) ||
        (log.batchId || "").toLowerCase().includes(q) ||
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
      "Mã / Lô Giftcode",
      "Chiến Dịch",
      "Loại Mã",
      "Chi Tiết Kiểm Toán",
      "Người Thực Hiện",
      "Vai Trò",
    ];
    const rows = filteredLogs.map((log) => {
      const actionMeta = ACTION_CONFIG[log.action] || { label: log.action };
      return [
        formatTimestamp(log.createdAt || log.timestamp),
        actionMeta.label,
        log.code,
        csvEscape(log.title),
        log.codeType === "SINGLE_USE" ? "Đơn lẻ" : "Dùng chung",
        csvEscape(log.details),
        csvEscape(log.performedBy),
        log.performedByRole || "Admin",
      ];
    });

    downloadAuditLogsCsv("vov_giftcode_audit_logs", headers, rows);
  };

  return (
    <div className="space-y-6">
      <AuditLogKpiGrid
        items={[
          { label: "Tổng Bản Ghi", value: stats.total, cardClassName: "bg-[#0b102b]/80 border-white/10", labelClassName: "text-slate-400", valueClassName: "text-white" },
          { label: "Tạo Mã Đơn", value: stats.created, cardClassName: "bg-emerald-500/5 border-emerald-500/20", labelClassName: "text-emerald-300/80", valueClassName: "text-emerald-300" },
          { label: "Sinh Hàng Loạt", value: stats.batches, cardClassName: "bg-[#f5c767]/5 border-[#f5c767]/25", labelClassName: "text-[#f5c767]/80", valueClassName: "text-[#f5c767]" },
          { label: "Sửa & Bật/Tắt", value: stats.updated, cardClassName: "bg-[#3fe9d6]/5 border-[#3fe9d6]/20", labelClassName: "text-[#3fe9d6]/80", valueClassName: "text-[#3fe9d6]" },
          { label: "Xóa Mã", value: stats.deleted, cardClassName: "bg-rose-500/5 border-rose-500/20", labelClassName: "text-rose-300/80", valueClassName: "text-rose-300" },
        ]}
      />

      <AuditLogFilterBar
        filters={FILTER_OPTIONS}
        activeFilter={actionFilter}
        onSelectFilter={setActionFilter}
        activeButtonClass="bg-[#f5c767]/20 text-[#f5c767] border-[#f5c767]/40"
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Tìm theo mã quà, chiến dịch, người thực hiện..."
        onRefresh={reloadLogs}
        onExportCsv={handleExportCSV}
        exportDisabled={filteredLogs.length === 0}
      />

      <AuditLogTableShell
        loading={loading}
        isEmpty={filteredLogs.length === 0}
        spinnerBorderClass="border-[#f5c767]"
        loadingText="Đang tải nhật ký kiểm toán mã quà tặng..."
        emptyTitle="Chưa Có Bản Ghi Nhật Ký Mã Quà Tặng"
        emptyDescription="Toàn bộ thao tác tạo mã, sinh lô hàng loạt, sửa gói thưởng, khóa khẩn cấp và xóa mã quà tặng sẽ được ghi nhận tự động tại đây."
        columns={TABLE_COLUMNS}
      >
        {filteredLogs.map((log) => {
                  const actionMeta = ACTION_CONFIG[log.action] || {
                    label: log.action,
                    badgeBg: "bg-slate-500/15",
                    badgeText: "text-slate-300",
                    badgeBorder: "border-slate-500/30",
                    dotColor: "bg-slate-400",
                  };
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
                        <div className="font-mono font-bold text-[#f5c767]">
                          {log.code}
                        </div>
                        <div className="text-[11px] text-slate-200 font-sans">
                          {log.title}
                        </div>
                        {(log.campaignName || log.campaignCategory) && (
                          <div className="flex items-center gap-1.5 mt-1">
                            {log.campaignCategory && (
                              <span
                                className={`px-1.5 py-0.2 rounded text-[9px] font-mono border ${
                                  getCampaignCategoryMeta(log.campaignCategory)
                                    .badgeClass
                                }`}
                              >
                                {
                                  getCampaignCategoryMeta(log.campaignCategory)
                                    .shortLabel
                                }
                              </span>
                            )}
                            {log.campaignName && (
                              <span className="text-[10px] font-mono text-slate-400">
                                {log.campaignName}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono border bg-white/5 text-slate-300 border-white/15">
                          {log.codeType === "SINGLE_USE"
                            ? "Đơn Lẻ"
                            : "Dùng Chung"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <p className="text-slate-300 font-sans leading-relaxed">
                          {log.details}
                        </p>
                      </td>
                      <AuditLogActorCell
                        performedBy={log.performedBy}
                        performedByRole={log.performedByRole}
                      />
                    </tr>
                  );
                })}
      </AuditLogTableShell>
    </div>
  );
}

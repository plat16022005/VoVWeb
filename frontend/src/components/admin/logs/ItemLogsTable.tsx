"use client";

import { useEffect, useState, useMemo } from "react";
import {
  itemConfigService,
  type ItemActivityLog,
  type ItemLogAction,
  getItemTypeMeta,
  getItemRarityMeta,
} from "@/services/itemConfig.service";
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

type ActionFilter = "ALL" | ItemLogAction;

const ACTION_CONFIG: Record<
  ItemLogAction,
  {
    label: string;
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
    dotColor: string;
  }
> = {
  CREATE_ITEM: {
    label: "KHỞI TẠO VẬT PHẨM",
    badgeBg: "bg-emerald-500/15",
    badgeText: "text-emerald-300",
    badgeBorder: "border-emerald-500/30",
    dotColor: "bg-emerald-400",
  },
  UPDATE_ITEM: {
    label: "CẬP NHẬT CẤU HÌNH",
    badgeBg: "bg-[#3fe9d6]/15",
    badgeText: "text-[#3fe9d6]",
    badgeBorder: "border-[#3fe9d6]/30",
    dotColor: "bg-[#3fe9d6]",
  },
  DELETE_ITEM: {
    label: "GỠ BỎ VẬT PHẨM",
    badgeBg: "bg-rose-500/15",
    badgeText: "text-rose-300",
    badgeBorder: "border-rose-500/30",
    dotColor: "bg-rose-400",
  },
  SEED_SAMPLE_ITEMS: {
    label: "KHỞI TẠO BỘ VẬT PHẨM MẪU",
    badgeBg: "bg-amber-500/15",
    badgeText: "text-amber-300",
    badgeBorder: "border-amber-500/30",
    dotColor: "bg-amber-400",
  },
};

const FILTER_OPTIONS: { id: ActionFilter; label: string }[] = [
  { id: "ALL", label: "Tất Cả Thao Tác" },
  { id: "CREATE_ITEM", label: "Khởi Tạo" },
  { id: "UPDATE_ITEM", label: "Cập Nhật" },
  { id: "SEED_SAMPLE_ITEMS", label: "Đồng Bộ Mẫu" },
  { id: "DELETE_ITEM", label: "Gỡ Bỏ" },
];

const TABLE_COLUMNS: AuditLogColumn[] = [
  { label: "Thời Gian" },
  { label: "Hành Động" },
  { label: "Vật Phẩm Tác Động" },
  { label: "Phân Loại & Phẩm Chất" },
  { label: "Chi Tiết Kiểm Toán" },
  { label: "Người Thực Hiện", alignRight: true },
];

export default function ItemLogsTable() {
  const [logs, setLogs] = useState<ItemActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionFilter, setActionFilter] = useState<ActionFilter>("ALL");

  const reloadLogs = () => {
    setLoading(true);
    itemConfigService
      .getItemLogs(200)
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
    itemConfigService
      .getItemLogs(200)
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
      created: logs.filter((l) => l.action === "CREATE_ITEM").length,
      updated: logs.filter((l) => l.action === "UPDATE_ITEM").length,
      deleted: logs.filter((l) => l.action === "DELETE_ITEM").length,
      seeded: logs.filter((l) => l.action === "SEED_SAMPLE_ITEMS").length,
    };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      const matchAction = actionFilter === "ALL" || log.action === actionFilter;
      const matchSearch =
        !q ||
        log.itemId.toLowerCase().includes(q) ||
        log.itemName.toLowerCase().includes(q) ||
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
      "Mã Vật Phẩm",
      "Tên Vật Phẩm",
      "Phân Loại",
      "Phẩm Chất",
      "Chi Tiết",
      "Người Thực Hiện",
      "Vai Trò",
    ];
    const rows = filteredLogs.map((log) => {
      const actionMeta = ACTION_CONFIG[log.action] || { label: log.action };
      const typeLabel =
        log.itemType !== undefined ? getItemTypeMeta(log.itemType).label : "Hệ thống";
      const rarityLabel =
        log.rarity !== undefined ? getItemRarityMeta(log.rarity).label : "-";
      return [
        formatTimestamp(log.createdAt || log.timestamp),
        actionMeta.label,
        log.itemId,
        csvEscape(log.itemName),
        typeLabel,
        rarityLabel,
        csvEscape(log.details),
        csvEscape(log.performedBy),
        log.performedByRole || "Admin",
      ];
    });

    downloadAuditLogsCsv("vov_item_audit_logs", headers, rows);
  };

  return (
    <div className="space-y-6">
      <AuditLogKpiGrid
        items={[
          { label: "Tổng Bản Ghi", value: stats.total, cardClassName: "bg-[#0b102b]/80 border-white/10", labelClassName: "text-slate-400", valueClassName: "text-white" },
          { label: "Khởi Tạo Vật Phẩm", value: stats.created, cardClassName: "bg-emerald-500/5 border-emerald-500/20", labelClassName: "text-emerald-300/80", valueClassName: "text-emerald-300" },
          { label: "Cập Nhật Chỉ Số", value: stats.updated, cardClassName: "bg-[#3fe9d6]/5 border-[#3fe9d6]/20", labelClassName: "text-[#3fe9d6]/80", valueClassName: "text-[#3fe9d6]" },
          { label: "Đồng Bộ Mẫu", value: stats.seeded, cardClassName: "bg-amber-500/5 border-amber-500/20", labelClassName: "text-amber-300/80", valueClassName: "text-amber-300" },
          { label: "Gỡ Bỏ Vật Phẩm", value: stats.deleted, cardClassName: "bg-rose-500/5 border-rose-500/20", labelClassName: "text-rose-300/80", valueClassName: "text-rose-300" },
        ]}
      />

      <AuditLogFilterBar
        filters={FILTER_OPTIONS}
        activeFilter={actionFilter}
        onSelectFilter={setActionFilter}
        activeButtonClass="bg-[#3fe9d6]/20 text-[#3fe9d6] border-[#3fe9d6]/40"
        buttonGapClass="gap-2"
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Tìm theo mã vật phẩm, tên, người thực hiện..."
        searchFocusClass="focus:border-[#3fe9d6]/50"
        onRefresh={reloadLogs}
        onExportCsv={handleExportCSV}
        exportDisabled={filteredLogs.length === 0}
      />

      <AuditLogTableShell
        loading={loading}
        isEmpty={filteredLogs.length === 0}
        loadingText="Đang tải nhật ký kiểm toán vật phẩm..."
        emptyTitle="Chưa Có Bản Ghi Nhật Ký Vật Phẩm"
        emptyDescription="Mọi thao tác thêm mới, chỉnh sửa chỉ số trang bị, đồng bộ mẫu hoặc xóa vật phẩm sẽ được hệ thống ghi nhận tự động tại đây."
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
                  const typeMeta =
                    log.itemType !== undefined ? getItemTypeMeta(log.itemType) : null;
                  const rarityMeta =
                    log.rarity !== undefined ? getItemRarityMeta(log.rarity) : null;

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
                        <div className="font-bold text-white font-sans">
                          {log.itemName}
                        </div>
                        <div className="text-[11px] font-mono text-[#3fe9d6]">
                          {log.itemId}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {typeMeta && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono border bg-white/5 text-slate-200 border-white/15">
                              {typeMeta.shortLabel}
                            </span>
                          )}
                          {rarityMeta && (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${rarityMeta.badgeClass}`}
                            >
                              {rarityMeta.tier} • {rarityMeta.label}
                            </span>
                          )}
                          {!typeMeta && !rarityMeta && (
                            <span className="text-slate-500 font-mono text-[11px]">
                              Đa vật phẩm
                            </span>
                          )}
                        </div>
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

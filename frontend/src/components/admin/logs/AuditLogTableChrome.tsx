"use client";

import React from "react";
import { soundEngine } from "@/services/audio.service";

export function formatAuditTimestamp(tsOrIso: number | string): string {
  if (!tsOrIso) return "N/A";
  const d = new Date(tsOrIso);
  if (Number.isNaN(d.getTime())) return String(tsOrIso);
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function csvEscape(value: string | number | undefined | null): string {
  const s = String(value ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export function downloadAuditLogsCsv(
  filenamePrefix: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const csvContent =
    "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute(
    "download",
    `${filenamePrefix}_${new Date().toISOString().slice(0, 10)}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface AuditKpiCardItem {
  label: string;
  value: number | string;
  cardClassName: string;
  labelClassName: string;
  valueClassName: string;
}

export function AuditLogKpiGrid({
  items,
  columnsClass = "grid-cols-2 md:grid-cols-5",
}: {
  items: AuditKpiCardItem[];
  columnsClass?: string;
}) {
  return (
    <div className={`grid ${columnsClass} gap-3`}>
      {items.map((item) => (
        <div key={item.label} className={`p-4 rounded-2xl border ${item.cardClassName}`}>
          <p
            className={`text-[10px] font-mono uppercase tracking-wider ${item.labelClassName}`}
          >
            {item.label}
          </p>
          <p
            className={`text-2xl font-bold font-[family-name:var(--font-rajdhani)] mt-1 ${item.valueClassName}`}
          >
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}

export function AuditLogFilterBar<T extends string>({
  filters,
  activeFilter,
  onSelectFilter,
  activeButtonClass,
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  searchFocusClass = "focus:border-[#3fe9d6]",
  onRefresh,
  onExportCsv,
  exportDisabled,
  buttonGapClass = "gap-1.5",
}: {
  filters: { id: T; label: string }[];
  activeFilter: T;
  onSelectFilter: (id: T) => void;
  activeButtonClass: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  searchFocusClass?: string;
  onRefresh: () => void;
  onExportCsv?: () => void;
  exportDisabled?: boolean;
  buttonGapClass?: string;
}) {
  return (
    <div className="p-4 rounded-2xl bg-[#0b102b]/80 border border-white/10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
      <div className={`flex flex-wrap items-center ${buttonGapClass}`}>
        {filters.map((btn) => (
          <button
            key={btn.id}
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onSelectFilter(btn.id);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer border ${
              activeFilter === btn.id
                ? activeButtonClass
                : "bg-white/5 text-slate-400 border-white/10 hover:text-white"
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className={`w-full sm:w-64 px-3.5 py-2 rounded-xl bg-[#060919] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none ${searchFocusClass} font-sans`}
        />
        <button
          type="button"
          onClick={onRefresh}
          className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-slate-300 cursor-pointer"
        >
          Làm Mới
        </button>
        {onExportCsv && (
          <button
            type="button"
            onClick={onExportCsv}
            disabled={exportDisabled}
            className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-mono font-bold text-emerald-300 cursor-pointer disabled:opacity-40"
          >
            Xuất CSV
          </button>
        )}
      </div>
    </div>
  );
}

export function AuditLogActorCell({
  performedBy,
  performedByRole,
}: {
  performedBy: string;
  performedByRole?: string;
}) {
  return (
    <td className="py-3.5 px-4 text-right whitespace-nowrap">
      <div className="font-bold text-white font-sans">{performedBy}</div>
      <div className="text-[10px] font-mono uppercase text-amber-300/80">
        {performedByRole || "Admin"}
      </div>
    </td>
  );
}

export function parseFilterOptions<T extends string>(
  spec: string
): { id: T; label: string }[] {
  return spec.split("|").map((entry) => {
    const colonIdx = entry.indexOf(":");
    return {
      id: entry.slice(0, colonIdx) as T,
      label: entry.slice(colonIdx + 1),
    };
  });
}

export interface AuditLogColumn {
  label: string;
  alignRight?: boolean;
}

export function AuditLogTableShell({
  loading,
  isEmpty,
  spinnerBorderClass = "border-[#3fe9d6]",
  loadingText,
  emptyTitle,
  emptyDescription,
  columns,
  alignLastRight = false,
  children,
}: {
  loading: boolean;
  isEmpty: boolean;
  spinnerBorderClass?: string;
  loadingText: string;
  emptyTitle: string;
  emptyDescription: string;
  columns: readonly (string | AuditLogColumn)[];
  alignLastRight?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 overflow-hidden">
      {loading ? (
        <div className="py-16 text-center space-y-3">
          <div
            className={`w-8 h-8 border-2 ${spinnerBorderClass} border-t-transparent rounded-full animate-spin mx-auto`}
          />
          <p className="text-xs font-mono text-slate-400 uppercase tracking-widest">
            {loadingText}
          </p>
        </div>
      ) : isEmpty ? (
        <div className="py-16 text-center space-y-2">
          <p className="text-sm font-bold text-white font-[family-name:var(--font-rajdhani)] uppercase">
            {emptyTitle}
          </p>
          <p className="text-xs text-slate-400 font-sans max-w-md mx-auto">
            {emptyDescription}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#060919]/90 border-b border-white/10 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                {columns.map((col, idx) => {
                  const label = typeof col === "string" ? col : col.label;
                  const isRight =
                    typeof col === "string"
                      ? alignLastRight && idx === columns.length - 1
                      : Boolean(col.alignRight);
                  return (
                    <th
                      key={label}
                      className={`py-3.5 px-4${isRight ? " text-right" : ""}`}
                    >
                      {label}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs">{children}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

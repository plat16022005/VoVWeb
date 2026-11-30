"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ProcessTicketModal, {
  ProcessTicketPermissions,
} from "./ProcessTicketModal";
import {
  StaffTicket,
  TICKET_STATUS_META,
  TicketStats,
  TicketStatus,
  formatTicketTime,
  getTicketCategoryLabel,
  getTicketPriorityMeta,
  getTicketSenderLabel,
  getTicketStatusMeta,
  ticketService,
} from "@/services/ticket.service";

interface TicketSupportManagerProps {
  permissions: ProcessTicketPermissions;
  onNotify: (msg: string) => void;
}

const EMPTY_STATS: TicketStats = {
  total: 0,
  open: 0,
  assigned: 0,
  processing: 0,
  resolved: 0,
  rejected: 0,
  urgent: 0,
};

type Filter = "ACTIVE" | "ALL" | TicketStatus;

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "ACTIVE", label: "Cần Xử Lý" },
  { id: "ASSIGNED", label: TICKET_STATUS_META.ASSIGNED.label },
  { id: "PROCESSING", label: TICKET_STATUS_META.PROCESSING.label },
  { id: "RESOLVED", label: TICKET_STATUS_META.RESOLVED.label },
  { id: "REJECTED", label: TICKET_STATUS_META.REJECTED.label },
  { id: "ALL", label: "Tất Cả" },
];

export default function TicketSupportManager({
  permissions,
  onNotify,
}: TicketSupportManagerProps) {
  const [tickets, setTickets] = useState<StaffTicket[]>([]);
  const [stats, setStats] = useState<TicketStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("ACTIVE");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;
    ticketService
      .getManagerTickets()
      .then((res) => {
        if (!active) return;
        setTickets(res.tickets);
        setStats(res.stats);
        setError("");
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Không thể tải danh sách phiếu."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (filter === "ACTIVE") {
        if (t.status !== "ASSIGNED" && t.status !== "PROCESSING") return false;
      } else if (filter !== "ALL" && t.status !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        t.ticketId.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.playerName.toLowerCase().includes(q) ||
        t.characterName.toLowerCase().includes(q)
      );
    });
  }, [tickets, filter, search]);

  const kpis = [
    { label: "Chờ Nhận", value: stats.assigned, tone: "text-sky-300" },
    { label: "Đang Xử Lý", value: stats.processing, tone: "text-[#f5c767]" },
    { label: "Đã Xử Lý", value: stats.resolved, tone: "text-emerald-300" },
    { label: "Khẩn Cấp", value: stats.urgent, tone: "text-rose-300" },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="p-4 rounded-2xl bg-[#0b102b]/80 border border-white/10"
          >
            <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              {k.label}
            </p>
            <p
              className={`text-2xl font-bold font-[family-name:var(--font-rajdhani)] mt-1 ${k.tone}`}
            >
              {k.value}
            </p>
          </div>
        ))}
      </div>

      <div className="p-4 rounded-2xl bg-[#0b102b]/80 border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border cursor-pointer ${
                filter === f.id
                  ? "bg-[#f5c767]/20 text-[#f5c767] border-[#f5c767]/40"
                  : "bg-white/5 text-slate-400 border-white/10 hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo mã phiếu, tiêu đề, người chơi..."
            className="w-full sm:w-64 px-3.5 py-2 rounded-xl bg-[#060919] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#f5c767] font-sans"
          />
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              reload();
            }}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-slate-300 cursor-pointer"
          >
            Làm Mới
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 overflow-hidden">
        {loading ? (
          <p className="py-16 text-center text-xs font-mono text-slate-400 uppercase tracking-widest">
            Đang tải phiếu được giao...
          </p>
        ) : error ? (
          <p className="py-16 text-center text-xs text-rose-300">{error}</p>
        ) : filtered.length === 0 ? (
          <p className="py-16 text-center text-xs text-slate-400 font-sans">
            Không có phiếu nào trong mục này. Phiếu mới sẽ xuất hiện khi Quản
            Trị Viên chuyển giao cho bạn.
          </p>
        ) : (
          <ul className="divide-y divide-white/5">
            {filtered.map((t) => {
              const s = getTicketStatusMeta(t.status);
              const p = getTicketPriorityMeta(t.priority);
              return (
                <li key={t.ticketId}>
                  <button
                    type="button"
                    onClick={() => setOpenId(t.ticketId)}
                    className="w-full text-left px-4 py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 hover:bg-white/[0.03] cursor-pointer"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] font-mono text-slate-500">
                        {t.ticketId} · {getTicketCategoryLabel(t.category)}
                        {t.serverId ? ` · ${t.serverId.toUpperCase()}` : ""}
                      </div>
                      <div className="font-bold text-sm text-white font-sans truncate">
                        {t.title}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {getTicketSenderLabel(t)} · giao lúc {formatTicketTime(t.assignedAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border ${p.badgeClass}`}
                      >
                        {p.label}
                      </span>
                      <span
                        className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border ${s.badgeClass}`}
                      >
                        {s.label}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {openId && (
        <ProcessTicketModal
          key={openId}
          ticketId={openId}
          permissions={permissions}
          onClose={() => setOpenId(null)}
          onChanged={reload}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

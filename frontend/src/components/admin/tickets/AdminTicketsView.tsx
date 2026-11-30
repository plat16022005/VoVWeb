"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import StarCanvas from "@/components/common/StarCanvas";
import AdminSidebar from "../AdminSidebar";
import AdminAssignTicketModal from "./AdminAssignTicketModal";
import AdminTicketDetailModal from "./AdminTicketDetailModal";
import { soundEngine } from "@/services/audio.service";
import {
  StaffTicket,
  TICKET_PRIORITY_META,
  TICKET_PRIORITY_OPTIONS,
  TICKET_STATUS_META,
  TicketPriority,
  TicketStats,
  TicketStatus,
  formatTicketTime,
  getTicketCategoryLabel,
  getTicketPriorityMeta,
  getTicketSenderLabel,
  getTicketStatusMeta,
  isTicketClosed,
  ticketService,
} from "@/services/ticket.service";

const EMPTY_STATS: TicketStats = {
  total: 0,
  open: 0,
  assigned: 0,
  processing: 0,
  resolved: 0,
  rejected: 0,
  urgent: 0,
};

const STATUS_FILTERS: Array<{ id: "ALL" | TicketStatus; label: string }> = [
  { id: "ALL", label: "Tất Cả" },
  { id: "OPEN", label: TICKET_STATUS_META.OPEN.label },
  { id: "ASSIGNED", label: TICKET_STATUS_META.ASSIGNED.label },
  { id: "PROCESSING", label: TICKET_STATUS_META.PROCESSING.label },
  { id: "RESOLVED", label: TICKET_STATUS_META.RESOLVED.label },
  { id: "REJECTED", label: TICKET_STATUS_META.REJECTED.label },
];

export default function AdminTicketsView() {
  const [tickets, setTickets] = useState<StaffTicket[]>([]);
  const [stats, setStats] = useState<TicketStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | TicketStatus>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<"ALL" | TicketPriority>(
    "ALL"
  );
  const [search, setSearch] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<StaffTicket | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;
    ticketService
      .getAdminTickets()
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
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (priorityFilter !== "ALL" && t.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        t.ticketId.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.playerName.toLowerCase().includes(q) ||
        t.characterName.toLowerCase().includes(q) ||
        t.assignedToName.toLowerCase().includes(q)
      );
    });
  }, [tickets, statusFilter, priorityFilter, search]);

  const handlePriorityChange = async (
    ticket: StaffTicket,
    priority: TicketPriority
  ) => {
    try {
      await ticketService.setPriority(ticket.ticketId, priority);
      showToast("Đã cập nhật mức độ ưu tiên.");
      reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể đổi ưu tiên.");
    }
  };

  const kpis: Array<{ label: string; value: number; tone: string }> = [
    { label: "Tổng Phiếu", value: stats.total, tone: "text-white" },
    { label: "Chờ Tiếp Nhận", value: stats.open, tone: "text-slate-200" },
    {
      label: "Đã Giao / Đang Xử Lý",
      value: stats.assigned + stats.processing,
      tone: "text-[#f5c767]",
    },
    { label: "Đã Đóng", value: stats.resolved + stats.rejected, tone: "text-emerald-300" },
    { label: "Khẩn Cấp Chưa Đóng", value: stats.urgent, tone: "text-rose-300" },
  ];

  return (
    <div className="relative min-h-screen bg-[#060814] text-white flex flex-col selection:bg-[#3fe9d6]/30 selection:text-white">
      <div className="fixed inset-0 z-0 pointer-events-none opacity-40">
        <StarCanvas />
      </div>

      <AdminSidebar
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {toast && (
        <div className="fixed bottom-6 right-6 z-[70] px-5 py-3.5 rounded-xl bg-[#090d24] border-l-2 border-emerald-400 border-t border-r border-b border-white/15 text-white text-xs font-mono font-semibold shadow-2xl">
          {toast}
        </div>
      )}

      <div className="flex-1 flex flex-col lg:pl-72 z-10">
        <header className="sticky top-0 z-30 w-full h-20 bg-[#070919]/80 backdrop-blur-xl border-b border-[#3fe9d6]/20 px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-white/5 border border-white/10 text-slate-300 hover:text-white"
              aria-label="Mở menu quản trị"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                <span>VOV CORE</span>
                <span>/</span>
                <span className="text-[#3fe9d6]">HỖ TRỢ</span>
              </div>
              <h1 className="text-lg sm:text-xl font-bold font-[family-name:var(--font-rajdhani)] uppercase tracking-wide">
                Điều Phối Phiếu Báo Lỗi
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              reload();
            }}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-slate-300 cursor-pointer"
          >
            Làm Mới
          </button>
        </header>

        <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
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

          <div className="p-4 rounded-2xl bg-[#0b102b]/80 border border-white/10 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border cursor-pointer ${
                    statusFilter === f.id
                      ? "bg-[#3fe9d6]/20 text-[#3fe9d6] border-[#3fe9d6]/40"
                      : "bg-white/5 text-slate-400 border-white/10 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo mã phiếu, tiêu đề, người gửi, Quản Lý..."
                className="flex-1 px-3.5 py-2 rounded-xl bg-[#060919] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#3fe9d6] font-sans"
              />
              <select
                value={priorityFilter}
                onChange={(e) =>
                  setPriorityFilter(e.target.value as "ALL" | TicketPriority)
                }
                className="px-3.5 py-2 rounded-xl bg-[#060919] border border-white/10 text-xs text-white focus:outline-none font-sans"
              >
                <option value="ALL">Mọi mức ưu tiên</option>
                {TICKET_PRIORITY_OPTIONS.map((p) => (
                  <option key={p} value={p} className="bg-[#0b0e24]">
                    {TICKET_PRIORITY_META[p].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 overflow-hidden">
            {loading ? (
              <p className="py-16 text-center text-xs font-mono text-slate-400 uppercase tracking-widest">
                Đang tải danh sách phiếu...
              </p>
            ) : error ? (
              <p className="py-16 text-center text-xs text-rose-300">{error}</p>
            ) : filtered.length === 0 ? (
              <p className="py-16 text-center text-xs text-slate-400 font-sans">
                Không có phiếu hỗ trợ phù hợp.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#060919]/90 border-b border-white/10 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                      <th className="py-3.5 px-4">Phiếu</th>
                      <th className="py-3.5 px-4">Trạng Thái</th>
                      <th className="py-3.5 px-4">Ưu Tiên</th>
                      <th className="py-3.5 px-4">Phụ Trách</th>
                      <th className="py-3.5 px-4 text-right">Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {filtered.map((t) => {
                      const closed = isTicketClosed(t.status);
                      const sMeta = getTicketStatusMeta(t.status);
                      return (
                        <tr key={t.ticketId} className="hover:bg-white/[0.02]">
                          <td className="py-3.5 px-4 max-w-xs">
                            <div className="text-[10px] font-mono text-slate-500">
                              {t.ticketId} · {getTicketCategoryLabel(t.category)}
                            </div>
                            <div className="font-bold text-white font-sans truncate">
                              {t.title}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {getTicketSenderLabel(t)} · {formatTicketTime(t.createdAt)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border ${sMeta.badgeClass}`}
                            >
                              {sMeta.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {closed ? (
                              <span
                                className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border ${getTicketPriorityMeta(t.priority).badgeClass}`}
                              >
                                {getTicketPriorityMeta(t.priority).label}
                              </span>
                            ) : (
                              <select
                                value={t.priority}
                                onChange={(e) =>
                                  void handlePriorityChange(
                                    t,
                                    e.target.value as TicketPriority
                                  )
                                }
                                className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border bg-transparent cursor-pointer ${getTicketPriorityMeta(t.priority).badgeClass}`}
                              >
                                {TICKET_PRIORITY_OPTIONS.map((p) => (
                                  <option key={p} value={p} className="bg-[#0b0e24] text-white">
                                    {TICKET_PRIORITY_META[p].label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-slate-300 font-sans">
                            {t.assignedToName || (
                              <span className="text-slate-500">Chưa giao</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                            {!closed && (
                              <button
                                type="button"
                                onClick={() => setAssigning(t)}
                                className="px-3 py-1.5 rounded-lg bg-[#3fe9d6]/15 hover:bg-[#3fe9d6]/25 border border-[#3fe9d6]/40 text-[11px] font-mono font-bold text-[#3fe9d6] cursor-pointer"
                              >
                                {t.assignedToUid ? "Giao Lại" : "Chuyển Giao"}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailId(t.ticketId)}
                              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono text-slate-200 cursor-pointer"
                            >
                              Chi Tiết
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </main>
      </div>

      {detailId && (
        <AdminTicketDetailModal
          key={detailId}
          ticketId={detailId}
          onClose={() => setDetailId(null)}
          onAssign={(t) => setAssigning(t)}
          onChanged={reload}
        />
      )}
      {assigning && (
        <AdminAssignTicketModal
          ticket={assigning}
          onClose={() => setAssigning(null)}
          onAssigned={(t) => {
            setAssigning(null);
            setDetailId(null);
            showToast(`Đã chuyển phiếu ${t.ticketId} cho ${t.assignedToName}.`);
            reload();
          }}
        />
      )}
    </div>
  );
}

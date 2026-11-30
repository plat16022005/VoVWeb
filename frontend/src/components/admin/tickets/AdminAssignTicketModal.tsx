"use client";

import { useEffect, useState } from "react";
import {
  StaffTicket,
  TICKET_PRIORITY_META,
  TICKET_PRIORITY_OPTIONS,
  TicketManagerOption,
  TicketPriority,
  ticketService,
} from "@/services/ticket.service";

interface AdminAssignTicketModalProps {
  ticket: StaffTicket;
  onClose: () => void;
  onAssigned: (ticket: StaffTicket) => void;
}

export default function AdminAssignTicketModal({
  ticket,
  onClose,
  onAssigned,
}: AdminAssignTicketModalProps) {
  const [managers, setManagers] = useState<TicketManagerOption[] | null>(null);
  const [managerUid, setManagerUid] = useState(ticket.assignedToUid || "");
  const [priority, setPriority] = useState<TicketPriority>(ticket.priority);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    ticketService
      .getAssignableManagers()
      .then((list) => {
        if (active) setManagers(list);
      })
      .catch((err) => {
        if (active) {
          setManagers([]);
          setLoadError(
            err instanceof Error ? err.message : "Không thể tải danh sách Quản Lý."
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async () => {
    if (!managerUid || saving) return;
    setSaving(true);
    setError("");
    try {
      const updated = await ticketService.assignTicket(
        ticket.ticketId,
        managerUid,
        priority
      );
      onAssigned(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể chuyển giao phiếu.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-[#0b102b] border border-[#3fe9d6]/30 p-5 space-y-4 shadow-2xl">
        <div>
          <h3 className="text-lg font-bold font-[family-name:var(--font-rajdhani)] uppercase text-white">
            Chuyển Giao Phiếu Cho Quản Lý
          </h3>
          <p className="text-xs text-slate-400 font-sans mt-1 line-clamp-2">
            {ticket.ticketId} · {ticket.title}
          </p>
        </div>

        <div className="space-y-1.5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Mức độ ưu tiên
          </span>
          <div className="flex flex-wrap gap-1.5">
            {TICKET_PRIORITY_OPTIONS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border cursor-pointer ${
                  priority === p
                    ? TICKET_PRIORITY_META[p].badgeClass
                    : "bg-white/5 text-slate-400 border-white/10 hover:text-white"
                }`}
              >
                {TICKET_PRIORITY_META[p].label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Quản Lý phụ trách
          </span>
          {managers === null ? (
            <p className="text-xs text-slate-400 font-mono">Đang tải...</p>
          ) : managers.length === 0 ? (
            <p className="text-xs text-amber-300 font-sans">
              {loadError ||
                "Chưa có Quản Lý nào được cấp quyền xử lý phiếu hỗ trợ. Vào Phân Quyền Quản Trị để cấp quyền."}
            </p>
          ) : (
            <ul className="max-h-56 overflow-y-auto space-y-1.5">
              {managers.map((m) => (
                <li key={m.uid}>
                  <label
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border cursor-pointer ${
                      managerUid === m.uid
                        ? "bg-[#3fe9d6]/10 border-[#3fe9d6]/40"
                        : "bg-white/[0.03] border-white/10 hover:border-white/20"
                    }`}
                  >
                    <input
                      type="radio"
                      name="manager"
                      checked={managerUid === m.uid}
                      onChange={() => setManagerUid(m.uid)}
                      className="accent-[#3fe9d6]"
                    />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-bold text-white truncate">
                        {m.username}
                      </span>
                      <span className="block text-[11px] text-slate-400 truncate">
                        {m.email}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-300 shrink-0">
                      {m.activeTickets} phiếu đang xử lý
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        {error && <p className="text-xs text-rose-300">{error}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-slate-300 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!managerUid || saving}
            className="px-5 py-2 rounded-xl bg-[#3fe9d6]/15 hover:bg-[#3fe9d6]/25 border border-[#3fe9d6]/40 text-xs font-mono font-bold text-[#3fe9d6] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving ? "Đang chuyển..." : "Chuyển Giao"}
          </button>
        </div>
      </div>
    </div>
  );
}

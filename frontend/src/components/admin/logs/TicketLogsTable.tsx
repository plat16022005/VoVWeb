"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  TicketActivityLog,
  TicketLogAction,
  formatTicketTime,
  ticketService,
} from "@/services/ticket.service";

type ActionFilter = "ALL" | TicketLogAction;

const ACTION_BADGE: Record<TicketLogAction, { label: string; cls: string }> = {
  CREATE_TICKET: {
    label: "TIẾP NHẬN PHIẾU",
    cls: "bg-slate-500/15 text-slate-300 border-slate-500/35",
  },
  SET_PRIORITY: {
    label: "ĐỔI ƯU TIÊN",
    cls: "bg-amber-500/15 text-amber-300 border-amber-500/35",
  },
  ASSIGN_TICKET: {
    label: "CHUYỂN GIAO",
    cls: "bg-sky-500/15 text-sky-300 border-sky-500/35",
  },
  ACCEPT_TICKET: {
    label: "NHẬN XỬ LÝ",
    cls: "bg-[#f5c767]/15 text-[#f5c767] border-[#f5c767]/35",
  },
  CLOSE_TICKET: {
    label: "ĐÃ XỬ LÝ",
    cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  },
  REJECT_TICKET: {
    label: "ĐÓNG KHÔNG GHI NHẬN",
    cls: "bg-rose-500/15 text-rose-300 border-rose-500/35",
  },
};

const FILTERS: Array<{ id: ActionFilter; label: string }> = [
  { id: "ALL", label: "Tất Cả" },
  { id: "ASSIGN_TICKET", label: "Chuyển Giao" },
  { id: "CLOSE_TICKET", label: "Đã Xử Lý" },
  { id: "REJECT_TICKET", label: "Không Ghi Nhận" },
];

export default function TicketLogsTable() {
  const [logs, setLogs] = useState<TicketActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<ActionFilter>("ALL");
  const [search, setSearch] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    ticketService
      .getTicketLogs(200)
      .then((data) => {
        if (active) {
          setLogs(data);
          setError("");
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Không thể tải nhật ký phiếu."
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
    return logs.filter((l) => {
      if (filter !== "ALL" && l.action !== filter) return false;
      if (!q) return true;
      return (
        l.ticketId.toLowerCase().includes(q) ||
        l.title.toLowerCase().includes(q) ||
        l.performedBy.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
      );
    });
  }, [logs, filter, search]);

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-2xl bg-[#0b102b]/80 border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border cursor-pointer ${
                filter === f.id
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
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
            placeholder="Tìm theo mã phiếu, tiêu đề, người thực hiện..."
            className="w-full sm:w-72 px-3.5 py-2 rounded-xl bg-[#060919] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 font-sans"
          />
          <button
            type="button"
            onClick={reload}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-slate-300 cursor-pointer"
          >
            Làm Mới
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-[#090d24]/90 border border-white/10 overflow-hidden">
        {loading ? (
          <p className="py-16 text-center text-xs font-mono text-slate-400 uppercase tracking-widest">
            Đang tải nhật ký phiếu hỗ trợ...
          </p>
        ) : error ? (
          <p className="py-16 text-center text-xs text-rose-300">{error}</p>
        ) : filtered.length === 0 ? (
          <p className="py-16 text-center text-xs text-slate-400 font-sans">
            Chưa có bản ghi nhật ký phiếu hỗ trợ.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#060919]/90 border-b border-white/10 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  <th className="py-3.5 px-4">Thời Gian</th>
                  <th className="py-3.5 px-4">Hành Động</th>
                  <th className="py-3.5 px-4">Phiếu</th>
                  <th className="py-3.5 px-4">Chi Tiết</th>
                  <th className="py-3.5 px-4 text-right">Người Thực Hiện</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {filtered.map((l) => {
                  const badge = ACTION_BADGE[l.action];
                  return (
                    <tr key={l.id} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                        {formatTicketTime(l.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="font-bold text-white font-sans truncate">
                          {l.title}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {l.ticketId}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-md text-slate-300 font-sans leading-relaxed">
                        {l.details}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="font-bold text-white font-sans">
                          {l.performedBy}
                        </div>
                        <div className="text-[10px] font-mono uppercase text-amber-300/80">
                          {l.performedByRole === "Player"
                            ? "Người chơi"
                            : l.performedByRole === "Manager"
                              ? "Quản Lý"
                              : "Quản Trị Viên"}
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

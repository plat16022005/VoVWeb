"use client";

import { useEffect, useState } from "react";
import TicketThread from "@/components/support/TicketThread";
import { TicketAttachmentGallery } from "@/components/support/TicketAttachments";
import {
  StaffTicket,
  TicketDetail,
  formatTicketTime,
  getTicketCategoryLabel,
  getTicketSenderLabel,
  getTicketPriorityMeta,
  getTicketResolutionLabel,
  getTicketStatusMeta,
  isTicketClosed,
  ticketService,
} from "@/services/ticket.service";

interface AdminTicketDetailModalProps {
  ticketId: string;
  onClose: () => void;
  onAssign: (ticket: StaffTicket) => void;
  /** Gọi khi phiếu thay đổi để danh sách bên ngoài tải lại. */
  onChanged: () => void;
}

export default function AdminTicketDetailModal({
  ticketId,
  onClose,
  onAssign,
  onChanged,
}: AdminTicketDetailModalProps) {
  const [detail, setDetail] = useState<TicketDetail<StaffTicket> | null>(null);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    ticketService
      .getAdminTicket(ticketId)
      .then((d) => {
        if (active) setDetail(d);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Không thể tải chi tiết phiếu."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [ticketId]);

  const handleReply = async (content: string, isInternal: boolean) => {
    const next = await ticketService.replyAsAdmin(ticketId, content, isInternal);
    setDetail(next);
    onChanged();
  };

  const handleReject = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await ticketService.rejectTicketAsAdmin(ticketId, reason);
      setDetail(await ticketService.getAdminTicket(ticketId));
      setClosing(false);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể đóng phiếu.");
    } finally {
      setBusy(false);
    }
  };

  const ticket = detail?.ticket;
  const closed = ticket ? isTicketClosed(ticket.status) : false;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0b102b] border border-white/15 p-5 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold font-[family-name:var(--font-rajdhani)] uppercase text-white">
            Chi Tiết Phiếu Hỗ Trợ
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white text-xl leading-none cursor-pointer"
            aria-label="Đóng"
          >
            ×
          </button>
        </div>

        {error && <p className="text-xs text-rose-300">{error}</p>}
        {!ticket ? (
          !error && (
            <p className="text-xs text-slate-400 font-mono">Đang tải...</p>
          )
        ) : (
          <>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono text-slate-500">
                  {ticket.ticketId}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${getTicketStatusMeta(ticket.status).badgeClass}`}
                >
                  {getTicketStatusMeta(ticket.status).label}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${getTicketPriorityMeta(ticket.priority).badgeClass}`}
                >
                  Ưu tiên: {getTicketPriorityMeta(ticket.priority).label}
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  {getTicketCategoryLabel(ticket.category)}
                </span>
              </div>
              <h4 className="text-base font-bold text-white font-sans">
                {ticket.title}
              </h4>
              <p className="text-[11px] font-mono text-slate-400">
                Người gửi: {getTicketSenderLabel(ticket)}
                {ticket.characterName ? ` (tài khoản ${ticket.playerName})` : ""}
                {ticket.serverId ? ` · Máy chủ: ${ticket.serverId.toUpperCase()}` : ""}
                {" · "}
                {formatTicketTime(ticket.createdAt)}
              </p>
              <p className="text-sm text-slate-300 font-sans whitespace-pre-wrap break-words leading-relaxed">
                {ticket.description}
              </p>
              <TicketAttachmentGallery urls={ticket.attachmentUrls} />
              <p className="text-[11px] font-mono text-slate-400">
                Quản Lý phụ trách:{" "}
                <span className="text-white">
                  {ticket.assignedToName || "Chưa chuyển giao"}
                </span>
                {ticket.assignedAt
                  ? ` (từ ${formatTicketTime(ticket.assignedAt)})`
                  : ""}
              </p>
            </div>

            {closed && (
              <div className="p-4 rounded-xl border bg-white/[0.03] border-white/10 space-y-1.5">
                <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Kết quả · {getTicketResolutionLabel(ticket.resolutionType)} ·{" "}
                  {ticket.closedByName} · {formatTicketTime(ticket.closedAt)}
                </p>
                <p className="text-sm text-white font-sans whitespace-pre-wrap">
                  {ticket.resolutionNote}
                </p>
                {ticket.actionSummary && (
                  <p className="text-xs text-slate-400 font-sans whitespace-pre-wrap">
                    Thao tác đã thực hiện: {ticket.actionSummary}
                  </p>
                )}
              </div>
            )}

            {!closed && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onAssign(ticket)}
                  className="px-4 py-2 rounded-xl bg-[#3fe9d6]/15 hover:bg-[#3fe9d6]/25 border border-[#3fe9d6]/40 text-xs font-mono font-bold text-[#3fe9d6] cursor-pointer"
                >
                  {ticket.assignedToUid ? "Chuyển Cho Quản Lý Khác" : "Chuyển Giao Quản Lý"}
                </button>
                <button
                  type="button"
                  onClick={() => setClosing((v) => !v)}
                  className="px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-mono font-bold text-rose-300 cursor-pointer"
                >
                  Đóng Phiếu (Không Ghi Nhận)
                </button>
              </div>
            )}

            {closing && !closed && (
              <div className="space-y-2 p-3 rounded-xl bg-rose-500/5 border border-rose-500/20">
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={2}
                  maxLength={1000}
                  placeholder="Lý do đóng phiếu (người chơi sẽ nhìn thấy)..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#060919] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-400 font-sans"
                />
                <button
                  type="button"
                  onClick={handleReject}
                  disabled={busy || reason.trim().length < 5}
                  className="px-4 py-2 rounded-xl bg-rose-500/20 border border-rose-500/40 text-xs font-mono font-bold text-rose-200 cursor-pointer disabled:opacity-40"
                >
                  {busy ? "Đang đóng..." : "Xác Nhận Đóng Phiếu"}
                </button>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-mono uppercase tracking-wider text-slate-300">
                Trao Đổi & Ghi Chú
              </h4>
              <TicketThread
                replies={detail.replies}
                canReply={!closed}
                allowInternal
                onSend={handleReply}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

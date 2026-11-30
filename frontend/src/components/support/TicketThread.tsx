"use client";

import { useState } from "react";
import { TicketReply, formatTicketTime } from "@/services/ticket.service";
import {
  TicketAttachmentGallery,
  TicketAttachmentPicker,
} from "./TicketAttachments";

interface TicketThreadProps {
  replies: TicketReply[];
  /** Cho phép gửi trả lời mới. */
  canReply: boolean;
  /** Hiện công tắc "ghi chú nội bộ" (chỉ nhân sự). */
  allowInternal?: boolean;
  /** Cho phép đính kèm ảnh khi trả lời (người chơi). */
  allowAttachments?: boolean;
  onSend: (
    content: string,
    isInternal: boolean,
    attachmentUrls: string[]
  ) => Promise<void>;
}

const ROLE_LABEL: Record<TicketReply["authorRole"], string> = {
  Player: "Người chơi",
  Manager: "Bộ phận hỗ trợ",
  Admin: "Quản trị",
};

export default function TicketThread({
  replies,
  canReply,
  allowInternal = false,
  allowAttachments = false,
  onSend,
}: TicketThreadProps) {
  const [content, setContent] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const handleSend = async () => {
    const text = content.trim();
    if ((!text && attachments.length === 0) || sending) return;
    setSending(true);
    setError("");
    try {
      await onSend(text, allowInternal && isInternal, attachments);
      setContent("");
      setIsInternal(false);
      setAttachments([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể gửi phản hồi.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-3">
      {replies.length === 0 ? (
        <p className="text-xs text-slate-500 font-sans">
          Chưa có trao đổi nào.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {replies.map((r) => {
            const mine = r.authorRole === "Player";
            return (
              <li
                key={r.id}
                className={`p-3 rounded-xl border text-xs font-sans ${
                  r.isInternal
                    ? "bg-amber-500/5 border-dashed border-amber-500/40"
                    : mine
                      ? "bg-[#3fe9d6]/5 border-[#3fe9d6]/20"
                      : "bg-[#f5c767]/5 border-[#f5c767]/20"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 mb-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  <span className="font-bold text-white normal-case tracking-normal text-xs">
                    {r.authorName}
                  </span>
                  <span>{ROLE_LABEL[r.authorRole]}</span>
                  {r.isInternal && (
                    <span className="px-1.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      Ghi chú nội bộ
                    </span>
                  )}
                  <span className="ml-auto">{formatTicketTime(r.createdAt)}</span>
                </div>
                <p className="text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                  {r.content}
                </p>
                <TicketAttachmentGallery urls={r.attachmentUrls} />
              </li>
            );
          })}
        </ul>
      )}

      {canReply ? (
        <div className="space-y-2 pt-1">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Nhập nội dung trao đổi..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#060919] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#3fe9d6] font-sans resize-y"
          />
          {error && <p className="text-[11px] text-rose-300">{error}</p>}
          {allowAttachments && (
            <TicketAttachmentPicker
              urls={attachments}
              onChange={setAttachments}
              disabled={sending}
            />
          )}
          <div className="flex items-center justify-between gap-3">
            {allowInternal ? (
              <label className="flex items-center gap-2 text-[11px] text-amber-300 font-mono cursor-pointer">
                <input
                  type="checkbox"
                  checked={isInternal}
                  onChange={(e) => setIsInternal(e.target.checked)}
                  className="accent-amber-400"
                />
                Ghi chú nội bộ (người chơi không thấy)
              </label>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={handleSend}
              disabled={sending || (!content.trim() && attachments.length === 0)}
              className="px-4 py-2 rounded-xl bg-[#3fe9d6]/15 hover:bg-[#3fe9d6]/25 border border-[#3fe9d6]/40 text-xs font-mono font-bold text-[#3fe9d6] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {sending ? "Đang gửi..." : "Gửi Phản Hồi"}
            </button>
          </div>
        </div>
      ) : (
        <p className="text-[11px] font-mono text-slate-500 pt-1">
          Phiếu đã đóng, không thể gửi thêm trao đổi.
        </p>
      )}
    </div>
  );
}

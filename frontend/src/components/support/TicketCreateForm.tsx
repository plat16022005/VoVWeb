"use client";

import { useEffect, useState } from "react";
import { TicketAttachmentPicker } from "./TicketAttachments";
import {
  CreateTicketPayload,
  PlayerTicket,
  TICKET_CATEGORY_OPTIONS,
  TicketCategory,
  TicketCharacterOption,
  formatCharacterOption,
  getCreateTicketFormHint,
  ticketService,
} from "@/services/ticket.service";

interface TicketCreateFormProps {
  onCreated: (ticket: PlayerTicket) => void;
  onCancel: () => void;
}

const inputClass =
  "w-full px-3.5 py-2.5 rounded-xl bg-[#060919] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#f5c767] font-sans";

export default function TicketCreateForm({
  onCreated,
  onCancel,
}: TicketCreateFormProps) {
  const [characters, setCharacters] = useState<TicketCharacterOption[] | null>(
    null
  );
  const [form, setForm] = useState<CreateTicketPayload>({
    title: "",
    category: "BUG",
    serverId: "",
    description: "",
    attachmentUrls: [],
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    ticketService
      .getMyCharacters()
      .then((list) => {
        if (active) setCharacters(list);
      })
      .catch(() => {
        if (active) setCharacters([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedCharacter = characters?.find((c) => c.serverId === form.serverId);

  const hint = getCreateTicketFormHint(form);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hint || submitting) {
      setError(hint);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const created = await ticketService.createTicket({
        ...form,
        title: form.title.trim(),
        description: form.description.trim(),
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể gửi phiếu.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <h2 className="text-lg font-bold font-[family-name:var(--font-rajdhani)] uppercase text-white">
          Gửi Phiếu Hỗ Trợ Mới
        </h2>
        <p className="text-xs text-slate-400 font-sans mt-1">
          Mô tả càng chi tiết (thời điểm, vật phẩm, thao tác trước khi lỗi), việc
          kiểm tra càng nhanh.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1.5 block">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Loại yêu cầu
          </span>
          <select
            value={form.category}
            onChange={(e) =>
              setForm({ ...form, category: e.target.value as TicketCategory })
            }
            className={inputClass}
          >
            {TICKET_CATEGORY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value} className="bg-[#0b0e24]">
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1.5 block">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Máy chủ gặp sự cố
          </span>
          <select
            value={form.serverId}
            onChange={(e) => setForm({ ...form, serverId: e.target.value })}
            className={inputClass}
          >
            <option value="" className="bg-[#0b0e24]">
              {characters === null
                ? "Đang tải nhân vật..."
                : characters.length === 0
                  ? "Chưa có nhân vật nào"
                  : "— Chọn máy chủ —"}
            </option>
            {(characters ?? []).map((c) => (
              <option key={c.serverId} value={c.serverId} className="bg-[#0b0e24]">
                {formatCharacterOption(c)}
              </option>
            ))}
          </select>
          {selectedCharacter && (
            <p className="text-[11px] text-[#3fe9d6] font-sans">
              Phiếu sẽ gửi với nhân vật{" "}
              <span className="font-bold">
                {selectedCharacter.characterName || "chưa đặt tên"}
              </span>{" "}
              trên {selectedCharacter.serverName}.
            </p>
          )}
        </label>
      </div>

      <label className="space-y-1.5 block">
        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
          Tiêu đề
        </span>
        <input
          type="text"
          value={form.title}
          maxLength={120}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="Ví dụ: Mất trang bị sau khi cường hóa"
          className={inputClass}
        />
      </label>

      <label className="space-y-1.5 block">
        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
          Mô tả chi tiết
        </span>
        <textarea
          value={form.description}
          maxLength={3000}
          rows={6}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="Điều gì đã xảy ra, vào lúc nào, bạn đã mất hoặc nhận sai thứ gì..."
          className={`${inputClass} resize-y`}
        />
      </label>

      {error && <p className="text-xs text-rose-300 font-sans">{error}</p>}

      <div className="space-y-1.5">
        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
          Ảnh minh họa (không bắt buộc)
        </span>
        <TicketAttachmentPicker
          urls={form.attachmentUrls ?? []}
          onChange={(urls) => setForm({ ...form, attachmentUrls: urls })}
          disabled={submitting}
        />
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono text-slate-300 cursor-pointer"
        >
          Hủy
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2 rounded-xl bg-[#f5c767]/15 hover:bg-[#f5c767]/25 border border-[#f5c767]/40 text-xs font-mono font-bold text-[#f5c767] cursor-pointer disabled:opacity-40"
        >
          {submitting ? "Đang gửi..." : "Gửi Phiếu"}
        </button>
      </div>
    </form>
  );
}

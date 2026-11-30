"use client";

import { useRef, useState } from "react";
import {
  TICKET_IMAGE_ACCEPT,
  TICKET_MAX_ATTACHMENTS,
  getTicketImageError,
  ticketService,
} from "@/services/ticket.service";

/** Hiển thị ảnh đính kèm; bấm vào để xem ảnh đầy đủ ở tab mới. */
export function TicketAttachmentGallery({ urls }: { urls: string[] }) {
  if (!urls || urls.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2 pt-2">
      {urls.map((url) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="block w-24 h-24 rounded-lg overflow-hidden border border-white/15 hover:border-[#f5c767]/60 transition-colors bg-black/30"
          title="Xem ảnh đầy đủ"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt="Ảnh đính kèm"
            loading="lazy"
            className="w-full h-full object-cover"
          />
        </a>
      ))}
    </div>
  );
}

interface TicketAttachmentPickerProps {
  urls: string[];
  onChange: (urls: string[]) => void;
  disabled?: boolean;
}

/** Chọn và tải ảnh lên ngay khi chọn; trả về danh sách địa chỉ ảnh đã tải. */
export function TicketAttachmentPicker({
  urls,
  onChange,
  disabled = false,
}: TicketAttachmentPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState("");

  const remaining = TICKET_MAX_ATTACHMENTS - urls.length;

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError("");
    const picked = Array.from(files).slice(0, Math.max(0, remaining));
    if (files.length > picked.length) {
      setError(`Chỉ được đính kèm tối đa ${TICKET_MAX_ATTACHMENTS} ảnh.`);
    }
    const uploaded: string[] = [];
    setUploading(picked.length);
    for (const file of picked) {
      const problem = getTicketImageError(file);
      if (problem) {
        setError(`${file.name}: ${problem}`);
        setUploading((n) => n - 1);
        continue;
      }
      try {
        uploaded.push(await ticketService.uploadImage(file));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Không thể tải ảnh lên."
        );
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (uploaded.length > 0) onChange([...urls, ...uploaded]);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {urls.map((url) => (
          <div
            key={url}
            className="relative w-16 h-16 rounded-lg overflow-hidden border border-white/15 bg-black/30"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="Ảnh đính kèm" className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={() => onChange(urls.filter((u) => u !== url))}
              disabled={disabled}
              className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white text-xs leading-none cursor-pointer hover:bg-rose-600"
              aria-label="Gỡ ảnh"
            >
              ×
            </button>
          </div>
        ))}
        {uploading > 0 && (
          <div className="w-16 h-16 rounded-lg border border-dashed border-white/20 flex items-center justify-center">
            <span className="w-5 h-5 border-2 border-[#3fe9d6] border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        {remaining > 0 && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={disabled || uploading > 0}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono text-slate-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            + Đính kèm ảnh ({urls.length}/{TICKET_MAX_ATTACHMENTS})
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={TICKET_IMAGE_ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
      </div>
      {error && <p className="text-[11px] text-rose-300">{error}</p>}
    </div>
  );
}

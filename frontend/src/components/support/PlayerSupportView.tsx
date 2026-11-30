"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import StarCanvas from "@/components/common/StarCanvas";
import TicketCreateForm from "./TicketCreateForm";
import TicketThread from "./TicketThread";
import { TicketAttachmentGallery } from "./TicketAttachments";
import { soundEngine } from "@/services/audio.service";
import { useAuth, useIsMounted } from "@/services/auth.service";
import {
  PlayerTicket,
  TicketReply,
  canPlayerReply,
  formatTicketTime,
  getTicketCategoryLabel,
  getTicketResolutionLabel,
  getTicketStatusMeta,
  ticketService,
} from "@/services/ticket.service";

type Mode = { type: "idle" } | { type: "create" } | { type: "detail"; id: string };

export default function PlayerSupportView() {
  const isMounted = useIsMounted();
  const currentUser = useAuth();
  const [tickets, setTickets] = useState<PlayerTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [mode, setMode] = useState<Mode>({ type: "idle" });
  const [detail, setDetail] = useState<{
    ticket: PlayerTicket;
    replies: TicketReply[];
  } | null>(null);
  const [detailError, setDetailError] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const reloadList = useCallback(async () => {
    try {
      setTickets(await ticketService.getMyTickets());
      setListError("");
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Không thể tải danh sách phiếu."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isMounted || !currentUser) return;
    let active = true;
    ticketService
      .getMyTickets()
      .then((list) => {
        if (active) {
          setTickets(list);
          setListError("");
        }
      })
      .catch((err) => {
        if (active) {
          setListError(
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
  }, [isMounted, currentUser]);

  const openDetail = async (id: string) => {
    soundEngine.playClick();
    setMode({ type: "detail", id });
    setDetail(null);
    setDetailError("");
    try {
      setDetail(await ticketService.getMyTicket(id));
    } catch (err) {
      setDetailError(
        err instanceof Error ? err.message : "Không thể tải chi tiết phiếu."
      );
    }
  };

  const handleReply = async (
    content: string,
    _isInternal: boolean,
    attachmentUrls: string[]
  ) => {
    if (mode.type !== "detail") return;
    const next = await ticketService.replyMyTicket(
      mode.id,
      content,
      attachmentUrls
    );
    setDetail(next);
    void reloadList();
  };

  const handleCreated = (ticket: PlayerTicket) => {
    showToast("Đã gửi phiếu hỗ trợ. Chúng tôi sẽ phản hồi sớm nhất.");
    void reloadList();
    void openDetail(ticket.ticketId);
  };

  return (
    <div className="relative min-h-screen w-full bg-[#04050d] text-[#eef2ff] flex flex-col selection:bg-[#f5c767]/30 selection:text-white">
      <div className="fixed inset-0 z-0 pointer-events-none opacity-35">
        <StarCanvas />
      </div>

      {toast && (
        <div className="fixed top-20 right-6 z-50 px-4 py-3 bg-[#090d22]/95 border-l-2 border-[#f5c767] border-t border-r border-b border-white/15 text-xs text-slate-100 shadow-2xl">
          {toast}
        </div>
      )}

      <header className="sticky top-0 z-30 w-full h-16 bg-[#060814]/90 backdrop-blur-xl border-b border-[#f5c767]/20">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              href="/"
              onClick={() => soundEngine.playClick()}
              className="text-xs font-semibold tracking-wider uppercase text-slate-400 hover:text-[#f5c767] transition-colors shrink-0 font-[family-name:var(--font-rajdhani)]"
            >
              Trang Chủ
            </Link>
            <span className="h-4 w-px bg-white/15 shrink-0" />
            <h1 className="text-base sm:text-lg font-bold font-[family-name:var(--font-chakra-petch)] uppercase tracking-wider text-white truncate">
              Hỗ Trợ Chỉ Huy
            </h1>
          </div>
          {currentUser && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setMode({ type: "create" });
              }}
              className="px-3.5 py-2 rounded-xl bg-[#f5c767]/15 hover:bg-[#f5c767]/25 border border-[#f5c767]/40 text-xs font-mono font-bold text-[#f5c767] cursor-pointer shrink-0"
            >
              + Gửi Phiếu Mới
            </button>
          )}
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {!isMounted ? null : !currentUser ? (
          <div className="max-w-md mx-auto mt-16 p-8 rounded-3xl bg-[#090d24]/90 border border-[#f5c767]/25 text-center space-y-4">
            <h2 className="text-lg font-bold font-[family-name:var(--font-rajdhani)] uppercase text-white">
              Cần Đăng Nhập
            </h2>
            <p className="text-xs text-slate-400 font-sans">
              Vui lòng đăng nhập để gửi và theo dõi phiếu báo lỗi, yêu cầu hỗ
              trợ của bạn.
            </p>
            <Link
              href="/login"
              className="inline-block px-5 py-2 rounded-xl bg-[#f5c767]/15 border border-[#f5c767]/40 text-xs font-mono font-bold text-[#f5c767]"
            >
              Đăng Nhập
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5 items-start">
            {/* Danh sách phiếu */}
            <section className="rounded-2xl bg-[#090d24]/90 border border-white/10 overflow-hidden">
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                <h2 className="text-xs font-mono uppercase tracking-wider text-slate-300">
                  Phiếu Của Tôi ({tickets.length})
                </h2>
                <button
                  type="button"
                  onClick={() => void reloadList()}
                  className="text-[11px] font-mono text-slate-400 hover:text-white cursor-pointer"
                >
                  Làm mới
                </button>
              </div>
              {loading ? (
                <p className="p-6 text-center text-xs text-slate-400 font-mono">
                  Đang tải...
                </p>
              ) : listError ? (
                <p className="p-6 text-center text-xs text-rose-300">
                  {listError}
                </p>
              ) : tickets.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400 font-sans">
                  Bạn chưa gửi phiếu hỗ trợ nào.
                </p>
              ) : (
                <ul className="divide-y divide-white/5 max-h-[70vh] overflow-y-auto">
                  {tickets.map((t) => {
                    const meta = getTicketStatusMeta(t.status);
                    const active =
                      mode.type === "detail" && mode.id === t.ticketId;
                    return (
                      <li key={t.ticketId}>
                        <button
                          type="button"
                          onClick={() => void openDetail(t.ticketId)}
                          className={`w-full text-left px-4 py-3 space-y-1.5 cursor-pointer transition-colors ${
                            active ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-mono text-slate-500">
                              {t.ticketId}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-white font-sans line-clamp-2">
                            {t.title}
                          </p>
                          <p className="text-[10px] font-mono text-slate-500">
                            {formatTicketTime(t.updatedAt)}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Khu vực chính */}
            <section className="rounded-2xl bg-[#090d24]/90 border border-white/10 p-5 min-h-[320px]">
              {mode.type === "create" ? (
                <TicketCreateForm
                  onCreated={handleCreated}
                  onCancel={() => setMode({ type: "idle" })}
                />
              ) : mode.type === "detail" ? (
                detailError ? (
                  <p className="text-xs text-rose-300">{detailError}</p>
                ) : !detail ? (
                  <p className="text-xs text-slate-400 font-mono">
                    Đang tải chi tiết phiếu...
                  </p>
                ) : (
                  <PlayerTicketDetail
                    ticket={detail.ticket}
                    replies={detail.replies}
                    onReply={handleReply}
                  />
                )
              ) : (
                <div className="py-16 text-center space-y-2">
                  <p className="text-sm font-bold text-white font-[family-name:var(--font-rajdhani)] uppercase">
                    Chọn Một Phiếu Để Xem Tiến Độ
                  </p>
                  <p className="text-xs text-slate-400 font-sans max-w-sm mx-auto">
                    Hoặc gửi phiếu mới nếu bạn gặp lỗi, mất vật phẩm hay cần
                    hỗ trợ tài khoản.
                  </p>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

function PlayerTicketDetail({
  ticket,
  replies,
  onReply,
}: {
  ticket: PlayerTicket;
  replies: TicketReply[];
  onReply: (
    content: string,
    isInternal: boolean,
    attachmentUrls: string[]
  ) => Promise<void>;
}) {
  const meta = getTicketStatusMeta(ticket.status);
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono text-slate-500">
            {ticket.ticketId}
          </span>
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
          <span className="text-[11px] font-mono text-slate-400">
            {getTicketCategoryLabel(ticket.category)}
          </span>
        </div>
        <h2 className="text-lg font-bold text-white font-sans">
          {ticket.title}
        </h2>
        <p className="text-[11px] font-mono text-slate-500">
          Gửi lúc {formatTicketTime(ticket.createdAt)}
          {ticket.characterName
            ? ` · Nhân vật: ${ticket.characterName}${ticket.serverId ? ` (${ticket.serverId.toUpperCase()})` : ""}`
            : ""}
        </p>
        <p className="text-sm text-slate-300 font-sans whitespace-pre-wrap break-words leading-relaxed">
          {ticket.description}
        </p>
        <TicketAttachmentGallery urls={ticket.attachmentUrls} />
      </div>

      {ticket.resolutionNote && (
        <div
          className={`p-4 rounded-xl border space-y-1 ${
            ticket.status === "RESOLVED"
              ? "bg-emerald-500/5 border-emerald-500/30"
              : "bg-rose-500/5 border-rose-500/30"
          }`}
        >
          <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Kết quả xử lý · {getTicketResolutionLabel(ticket.resolutionType)}
            {ticket.closedAt ? ` · ${formatTicketTime(ticket.closedAt)}` : ""}
          </p>
          <p className="text-sm text-white font-sans whitespace-pre-wrap break-words">
            {ticket.resolutionNote}
          </p>
        </div>
      )}

      <div className="space-y-2">
        <h3 className="text-xs font-mono uppercase tracking-wider text-slate-300">
          Trao Đổi
        </h3>
        <TicketThread
          replies={replies}
          canReply={canPlayerReply(ticket)}
          allowAttachments
          onSend={onReply}
        />
      </div>
    </div>
  );
}

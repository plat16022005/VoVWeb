"use client";

import { useEffect, useState } from "react";
import TicketThread from "@/components/support/TicketThread";
import { TicketAttachmentGallery } from "@/components/support/TicketAttachments";
import PlayerActivityLogsPanel from "./PlayerActivityLogsPanel";
import PlayerServerDetailModal from "./PlayerServerDetailModal";
import ComposeMailModal from "./ComposeMailModal";
import {
  MailReferenceItem,
  MailReferenceServer,
  mailService,
} from "@/services/mail.service";
import {
  PlayerFullServerDetailResponse,
  playerDataService,
} from "@/services/playerData.service";
import {
  StaffTicket,
  TICKET_RESOLUTION_OPTIONS,
  TicketDetail,
  TicketResolutionType,
  formatTicketTime,
  getTicketCategoryLabel,
  getTicketPriorityMeta,
  getTicketResolutionLabel,
  getTicketSenderLabel,
  getTicketStatusMeta,
  isTicketClosed,
  ticketService,
} from "@/services/ticket.service";

export interface ProcessTicketPermissions {
  canProcess: boolean;
  canViewPlayer: boolean;
  canViewLogs: boolean;
  canRevoke: boolean;
  canSendNotice: boolean;
  canSendPersonalReward: boolean;
  canForgeEquipment: boolean;
}

interface ProcessTicketModalProps {
  ticketId: string;
  permissions: ProcessTicketPermissions;
  onClose: () => void;
  onChanged: () => void;
  onNotify: (msg: string) => void;
}

const fieldClass =
  "w-full px-3.5 py-2.5 rounded-xl bg-[#060919] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#f5c767] font-sans";

export default function ProcessTicketModal({
  ticketId,
  permissions,
  onClose,
  onChanged,
  onNotify,
}: ProcessTicketModalProps) {
  const [detail, setDetail] = useState<TicketDetail<StaffTicket> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Xác minh dữ liệu
  const [showLogs, setShowLogs] = useState(false);
  const [playerDetail, setPlayerDetail] =
    useState<PlayerFullServerDetailResponse | null>(null);
  const [loadingPlayer, setLoadingPlayer] = useState(false);

  // Đền bù qua hòm thư
  const [composeOpen, setComposeOpen] = useState(false);
  const [mailRefs, setMailRefs] = useState<{
    items: MailReferenceItem[];
    servers: MailReferenceServer[];
  }>({ items: [], servers: [] });

  // Kết quả đóng phiếu
  const [outcome, setOutcome] = useState<"RESOLVED" | "REJECTED">("RESOLVED");
  const [resolutionType, setResolutionType] =
    useState<TicketResolutionType>("COMPENSATE");
  const [resolutionNote, setResolutionNote] = useState("");
  const [actionSummary, setActionSummary] = useState("");

  useEffect(() => {
    let active = true;
    ticketService
      .getManagerTicket(ticketId)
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

  const ticket = detail?.ticket;
  const closed = ticket ? isTicketClosed(ticket.status) : false;
  const hasServer = Boolean(ticket?.serverId);
  const canCompensate =
    permissions.canSendNotice ||
    permissions.canSendPersonalReward ||
    permissions.canForgeEquipment;

  const refresh = async () => {
    setDetail(await ticketService.getManagerTicket(ticketId));
    onChanged();
  };

  const appendActionSummary = (line: string) =>
    setActionSummary((prev) => (prev ? `${prev}\n${line}` : line));

  const handleAccept = async () => {
    setBusy(true);
    setError("");
    try {
      await ticketService.acceptTicket(ticketId);
      await refresh();
      onNotify("Đã nhận xử lý phiếu.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể nhận phiếu.");
    } finally {
      setBusy(false);
    }
  };

  const handleReply = async (content: string, isInternal: boolean) => {
    const next = await ticketService.replyAsManager(
      ticketId,
      content,
      isInternal
    );
    setDetail(next);
    onChanged();
  };

  const handleOpenPlayerData = async () => {
    if (!ticket) return;
    setLoadingPlayer(true);
    setError("");
    try {
      setPlayerDetail(
        await playerDataService.getPlayerFullDetail(
          ticket.serverId,
          ticket.playerUid
        )
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không tìm thấy dữ liệu nhân vật trên máy chủ này."
      );
    } finally {
      setLoadingPlayer(false);
    }
  };

  const handleOpenCompose = async () => {
    try {
      const refs = await mailService.getReferences();
      setMailRefs({ items: refs.items, servers: refs.servers });
    } catch {
      setMailRefs({ items: [], servers: [] });
    }
    setComposeOpen(true);
  };

  const handleClose = async () => {
    setBusy(true);
    setError("");
    try {
      await ticketService.closeTicket(ticketId, {
        outcome,
        resolutionType: outcome === "REJECTED" ? undefined : resolutionType,
        resolutionNote,
        actionSummary,
      });
      await refresh();
      onNotify("Đã cập nhật kết quả và đóng phiếu.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể đóng phiếu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#0b102b] border border-white/15 p-5 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold font-[family-name:var(--font-rajdhani)] uppercase text-white">
            Xử Lý Phiếu Hỗ Trợ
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
            {/* Thông tin phiếu */}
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
                Người chơi: {getTicketSenderLabel(ticket)}
                {ticket.characterName ? ` (tài khoản ${ticket.playerName})` : ""}
                {hasServer ? ` · Máy chủ: ${ticket.serverId.toUpperCase()}` : ""}
                {" · "}
                {formatTicketTime(ticket.createdAt)}
              </p>
              <p className="text-sm text-slate-300 font-sans whitespace-pre-wrap break-words leading-relaxed">
                {ticket.description}
              </p>
              <TicketAttachmentGallery urls={ticket.attachmentUrls} />
            </div>

            {ticket.status === "ASSIGNED" && permissions.canProcess && (
              <div className="p-4 rounded-xl bg-sky-500/5 border border-sky-500/30 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-sky-200 font-sans">
                  Phiếu được Quản Trị Viên chuyển cho bạn. Nhận xử lý để bắt đầu
                  kiểm tra và cập nhật kết quả.
                </p>
                <button
                  type="button"
                  onClick={handleAccept}
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-xs font-mono font-bold text-sky-200 cursor-pointer disabled:opacity-40"
                >
                  Nhận Xử Lý
                </button>
              </div>
            )}

            {/* Xác minh & xử lý */}
            {!closed && hasServer && (
              <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                <h4 className="text-xs font-mono uppercase tracking-wider text-slate-300">
                  Xác Minh & Xử Lý Lỗi
                </h4>
                <div className="flex flex-wrap gap-2">
                  {permissions.canViewLogs && (
                    <button
                      type="button"
                      onClick={() => setShowLogs((v) => !v)}
                      className="px-3.5 py-2 rounded-xl bg-[#3fe9d6]/10 hover:bg-[#3fe9d6]/20 border border-[#3fe9d6]/30 text-xs font-mono font-bold text-[#3fe9d6] cursor-pointer"
                    >
                      {showLogs ? "Ẩn Nhật Ký Hoạt Động" : "Xem Nhật Ký Hoạt Động"}
                    </button>
                  )}
                  {permissions.canViewPlayer && (
                    <button
                      type="button"
                      onClick={handleOpenPlayerData}
                      disabled={loadingPlayer}
                      className="px-3.5 py-2 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 text-xs font-mono font-bold text-purple-200 cursor-pointer disabled:opacity-40"
                    >
                      {loadingPlayer
                        ? "Đang tải..."
                        : permissions.canRevoke
                          ? "Kiểm Tra Dữ Liệu & Thu Hồi Vật Phẩm"
                          : "Kiểm Tra Dữ Liệu Nhân Vật"}
                    </button>
                  )}
                  {canCompensate && permissions.canProcess && (
                    <button
                      type="button"
                      onClick={handleOpenCompose}
                      className="px-3.5 py-2 rounded-xl bg-[#f5c767]/10 hover:bg-[#f5c767]/20 border border-[#f5c767]/30 text-xs font-mono font-bold text-[#f5c767] cursor-pointer"
                    >
                      Gửi Quà Đền Bù Qua Hòm Thư
                    </button>
                  )}
                </div>
                {!permissions.canViewLogs &&
                  !permissions.canViewPlayer &&
                  !canCompensate && (
                    <p className="text-[11px] text-slate-500 font-sans">
                      Tài khoản chưa được cấp quyền tra cứu dữ liệu hay gửi thư.
                      Chỉ có thể trao đổi và cập nhật kết quả.
                    </p>
                  )}
                {showLogs && permissions.canViewLogs && (
                  <PlayerActivityLogsPanel
                    serverId={ticket.serverId}
                    targetUid={ticket.playerUid}
                    targetInGameName={ticket.playerName}
                  />
                )}
              </div>
            )}

            {/* Kết quả đã đóng */}
            {closed && (
              <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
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

            {/* Trao đổi */}
            <div className="space-y-2">
              <h4 className="text-xs font-mono uppercase tracking-wider text-slate-300">
                Trao Đổi & Ghi Chú
              </h4>
              <TicketThread
                replies={detail.replies}
                canReply={
                  !closed && permissions.canProcess && ticket.status !== "OPEN"
                }
                allowInternal
                onSend={handleReply}
              />
            </div>

            {/* Cập nhật kết quả */}
            {ticket.status === "PROCESSING" && permissions.canProcess && (
              <div className="p-4 rounded-xl bg-[#f5c767]/5 border border-[#f5c767]/25 space-y-3">
                <h4 className="text-xs font-mono uppercase tracking-wider text-[#f5c767]">
                  Cập Nhật Kết Quả & Đóng Phiếu
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["RESOLVED", "Đã xử lý"],
                      ["REJECTED", "Không ghi nhận lỗi"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setOutcome(value)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border cursor-pointer ${
                        outcome === value
                          ? "bg-[#f5c767]/20 text-[#f5c767] border-[#f5c767]/40"
                          : "bg-white/5 text-slate-400 border-white/10 hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {outcome === "RESOLVED" && (
                  <select
                    value={resolutionType}
                    onChange={(e) =>
                      setResolutionType(e.target.value as TicketResolutionType)
                    }
                    className={fieldClass}
                  >
                    {TICKET_RESOLUTION_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value} className="bg-[#0b0e24]">
                        {o.label}
                      </option>
                    ))}
                  </select>
                )}
                <textarea
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  rows={3}
                  maxLength={1000}
                  placeholder="Phản hồi gửi người chơi (người chơi sẽ nhìn thấy nội dung này)..."
                  className={`${fieldClass} resize-y`}
                />
                <textarea
                  value={actionSummary}
                  onChange={(e) => setActionSummary(e.target.value)}
                  rows={2}
                  maxLength={1000}
                  placeholder="Tóm tắt thao tác đã thực hiện (chỉ nội bộ): thu hồi gì, đền bù gì..."
                  className={`${fieldClass} resize-y`}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={busy || resolutionNote.trim().length < 5}
                    className="px-5 py-2 rounded-xl bg-[#f5c767]/20 hover:bg-[#f5c767]/30 border border-[#f5c767]/45 text-xs font-mono font-bold text-[#f5c767] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {busy ? "Đang lưu..." : "Đóng Phiếu"}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {playerDetail && (
        <PlayerServerDetailModal
          detail={playerDetail}
          canRevoke={permissions.canRevoke}
          onClose={() => setPlayerDetail(null)}
          onUpdated={(next, toastMsg) => {
            setPlayerDetail(next);
            appendActionSummary(toastMsg);
            onNotify(toastMsg);
          }}
        />
      )}

      {ticket && (
        <ComposeMailModal
          isOpen={composeOpen}
          initialServerId={ticket.serverId || undefined}
          initialReferenceTicketId={ticket.ticketId}
          canSendNotice={permissions.canSendNotice}
          canSendPersonalReward={permissions.canSendPersonalReward}
          canSendGlobalReward={false}
          canForgeEquipment={permissions.canForgeEquipment}
          referenceItems={mailRefs.items}
          referenceServers={mailRefs.servers}
          onClose={() => setComposeOpen(false)}
          onSent={(mails, message) => {
            setComposeOpen(false);
            appendActionSummary(
              `Đã gửi thư đền bù (${mails.length} thư) theo phiếu ${ticket.ticketId}.`
            );
            onNotify(message);
          }}
        />
      )}
    </div>
  );
}

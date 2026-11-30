"use client";

import { auth } from "@/lib/firebase";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

export type TicketCategory =
  | "BUG"
  | "ITEM_LOSS"
  | "PAYMENT"
  | "ACCOUNT"
  | "OTHER";

export type TicketStatus =
  | "OPEN"
  | "ASSIGNED"
  | "PROCESSING"
  | "RESOLVED"
  | "REJECTED";

export type TicketPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export type TicketResolutionType =
  | "REVOKE_ITEM"
  | "RESTORE"
  | "COMPENSATE"
  | "NO_ACTION"
  | "OTHER";

export interface TicketReply {
  id: string;
  authorName: string;
  authorRole: "Player" | "Manager" | "Admin";
  content: string;
  attachmentUrls: string[];
  isInternal: boolean;
  createdAt: string;
}

/** Bản người chơi nhìn thấy: không có thông tin nội bộ. */
export interface PlayerTicket {
  ticketId: string;
  title: string;
  category: TicketCategory;
  description: string;
  attachmentUrls: string[];
  serverId: string;
  playerName: string;
  characterName: string;
  status: TicketStatus;
  resolutionType: TicketResolutionType | "";
  resolutionNote: string;
  closedAt: string;
  replyCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Bản dành cho Quản Trị Viên / Quản Lý. */
export interface StaffTicket extends PlayerTicket {
  playerUid: string;
  priority: TicketPriority;
  assignedToUid: string;
  assignedToName: string;
  assignedAt: string;
  actionSummary: string;
  closedByName: string;
}

export interface TicketStats {
  total: number;
  open: number;
  assigned: number;
  processing: number;
  resolved: number;
  rejected: number;
  urgent: number;
}

export interface TicketListResponse {
  tickets: StaffTicket[];
  stats: TicketStats;
}

export interface TicketDetail<T> {
  ticket: T;
  replies: TicketReply[];
}

export interface TicketManagerOption {
  uid: string;
  username: string;
  email: string;
  activeTickets: number;
}

export type TicketLogAction =
  | "CREATE_TICKET"
  | "SET_PRIORITY"
  | "ASSIGN_TICKET"
  | "ACCEPT_TICKET"
  | "CLOSE_TICKET"
  | "REJECT_TICKET";

export interface TicketActivityLog {
  id: string;
  action: TicketLogAction;
  actionTitle: string;
  ticketId: string;
  title: string;
  details: string;
  performedBy: string;
  performedByRole?: string;
  timestamp: number;
  createdAt: string;
}

export interface CreateTicketPayload {
  title: string;
  category: TicketCategory;
  serverId: string;
  description: string;
  attachmentUrls?: string[];
}

export interface TicketCharacterOption {
  serverId: string;
  serverName: string;
  characterName: string;
  level: number;
}

export interface TicketImagePresign {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  contentType: string;
}

export const TICKET_MAX_ATTACHMENTS = 4;
export const TICKET_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const TICKET_IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";

/** Kiểm tra nhanh ảnh trước khi tải để báo lỗi sớm; backend vẫn kiểm tra lại. */
export function getTicketImageError(file: {
  type: string;
  size: number;
}): string {
  if (!TICKET_IMAGE_ACCEPT.split(",").includes(file.type)) {
    return "Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.";
  }
  if (file.size > TICKET_MAX_IMAGE_BYTES) {
    return "Mỗi ảnh tối đa 5MB.";
  }
  if (file.size <= 0) return "Tệp ảnh trống.";
  return "";
}

/** Nhãn hiển thị khi chọn máy chủ: tên máy chủ kèm tên nhân vật của người chơi. */
export function formatCharacterOption(c: TicketCharacterOption): string {
  const name = c.characterName || "Chưa đặt tên";
  return `${c.serverName} — ${name} (Cấp ${c.level})`;
}

/** Tên hiển thị của người gửi cho nhân sự: ưu tiên tên nhân vật. */
export function getTicketSenderLabel(t: {
  characterName?: string;
  playerName: string;
}): string {
  return t.characterName?.trim() || t.playerName;
}

export interface CloseTicketPayload {
  outcome: "RESOLVED" | "REJECTED";
  resolutionType?: TicketResolutionType;
  resolutionNote: string;
  actionSummary?: string;
}

// ==================== HIỂN THỊ ====================

interface BadgeMeta {
  label: string;
  badgeClass: string;
}

export const TICKET_CATEGORY_OPTIONS: Array<{
  value: TicketCategory;
  label: string;
  needsServer: boolean;
}> = [
  { value: "BUG", label: "Lỗi Trong Game", needsServer: true },
  { value: "ITEM_LOSS", label: "Mất Vật Phẩm / Trang Bị", needsServer: true },
  { value: "PAYMENT", label: "Nạp Thẻ / Giao Dịch", needsServer: true },
  { value: "ACCOUNT", label: "Tài Khoản", needsServer: false },
  { value: "OTHER", label: "Vấn Đề Khác", needsServer: false },
];

export const TICKET_STATUS_META: Record<TicketStatus, BadgeMeta> = {
  OPEN: {
    label: "Chờ Tiếp Nhận",
    badgeClass: "bg-slate-500/15 text-slate-300 border-slate-500/40",
  },
  ASSIGNED: {
    label: "Đã Chuyển Xử Lý",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/40",
  },
  PROCESSING: {
    label: "Đang Xử Lý",
    badgeClass: "bg-[#f5c767]/15 text-[#f5c767] border-[#f5c767]/40",
  },
  RESOLVED: {
    label: "Đã Xử Lý",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
  },
  REJECTED: {
    label: "Không Ghi Nhận Lỗi",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/40",
  },
};

export const TICKET_PRIORITY_META: Record<TicketPriority, BadgeMeta> = {
  LOW: {
    label: "Thấp",
    badgeClass: "bg-slate-500/15 text-slate-300 border-slate-500/40",
  },
  NORMAL: {
    label: "Bình Thường",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/40",
  },
  HIGH: {
    label: "Cao",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/40",
  },
  URGENT: {
    label: "Khẩn Cấp",
    badgeClass: "bg-rose-500/20 text-rose-300 border-rose-500/50",
  },
};

export const TICKET_PRIORITY_OPTIONS: TicketPriority[] = [
  "LOW",
  "NORMAL",
  "HIGH",
  "URGENT",
];

export const TICKET_RESOLUTION_OPTIONS: Array<{
  value: TicketResolutionType;
  label: string;
}> = [
  { value: "REVOKE_ITEM", label: "Thu hồi vật phẩm / trang bị lỗi" },
  { value: "RESTORE", label: "Khôi phục vật phẩm / dữ liệu" },
  { value: "COMPENSATE", label: "Gửi quà đền bù qua hòm thư" },
  { value: "OTHER", label: "Phương án khác" },
];

export function getTicketCategoryLabel(category?: string): string {
  return (
    TICKET_CATEGORY_OPTIONS.find((c) => c.value === category)?.label ||
    "Vấn Đề Khác"
  );
}

export function getTicketStatusMeta(status?: string): BadgeMeta {
  return TICKET_STATUS_META[status as TicketStatus] || TICKET_STATUS_META.OPEN;
}

export function getTicketPriorityMeta(priority?: string): BadgeMeta {
  return (
    TICKET_PRIORITY_META[priority as TicketPriority] ||
    TICKET_PRIORITY_META.NORMAL
  );
}

export function getTicketResolutionLabel(type?: string): string {
  if (type === "NO_ACTION") return "Không cần can thiệp";
  return (
    TICKET_RESOLUTION_OPTIONS.find((o) => o.value === type)?.label || "Chưa có"
  );
}

export function isTicketClosed(status?: string): boolean {
  return status === "RESOLVED" || status === "REJECTED";
}

/** Người chơi chỉ được trả lời khi phiếu chưa đóng. */
export function canPlayerReply(ticket: Pick<PlayerTicket, "status">): boolean {
  return !isTicketClosed(ticket.status);
}

export function ticketNeedsServer(category: TicketCategory): boolean {
  return TICKET_CATEGORY_OPTIONS.find((c) => c.value === category)
    ?.needsServer === true;
}

export function formatTicketTime(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Kiểm tra dữ liệu trước khi gửi; trả về thông báo lỗi hoặc chuỗi rỗng. Backend vẫn là nơi kiểm tra chính thức. */
export function getCreateTicketFormHint(p: CreateTicketPayload): string {
  if (p.title.trim().length < 5) return "Tiêu đề cần ít nhất 5 ký tự.";
  if (ticketNeedsServer(p.category) && !p.serverId) {
    return "Vui lòng chọn máy chủ nơi bạn gặp sự cố.";
  }
  if (p.description.trim().length < 10) {
    return "Mô tả cần ít nhất 10 ký tự.";
  }
  return "";
}

// ==================== API ====================

class TicketService {
  private async getAuthToken(): Promise<string> {
    if (!auth) {
      throw new Error("Hệ thống xác thực chưa sẵn sàng.");
    }
    if (typeof auth.authStateReady === "function") {
      await auth.authStateReady();
    }
    const user = auth.currentUser;
    if (!user) {
      throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    }
    return user.getIdToken();
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const token = await this.getAuthToken();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    };
    const res = await fetch(`${API_BASE_URL}/tickets${path}`, {
      ...init,
      headers,
    });
    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as {
        message?: string | string[];
      } | null;
      const msg = Array.isArray(payload?.message)
        ? payload.message[0]
        : payload?.message || `Yêu cầu thất bại (Mã ${res.status}).`;
      throw new Error(msg);
    }
    return (await res.json()) as T;
  }

  private post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, {
      method: "POST",
      body: JSON.stringify(body ?? {}),
    });
  }

  // Người chơi
  createTicket(payload: CreateTicketPayload) {
    return this.post<PlayerTicket>("", payload);
  }
  getMyTickets() {
    return this.request<PlayerTicket[]>("/mine");
  }
  getMyCharacters() {
    return this.request<TicketCharacterOption[]>("/mine/characters");
  }

  /** Tải một ảnh lên kho lưu trữ qua link do backend cấp, trả về địa chỉ công khai của ảnh. */
  async uploadImage(file: File): Promise<string> {
    const problem = getTicketImageError(file);
    if (problem) throw new Error(problem);
    const presign = await this.post<TicketImagePresign>(
      "/mine/attachments/presign",
      { fileName: file.name, contentType: file.type, fileSize: file.size }
    );
    const res = await fetch(presign.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": presign.contentType },
      body: file,
    });
    if (!res.ok) {
      throw new Error(`Không thể tải ảnh lên (Mã ${res.status}). Vui lòng thử lại.`);
    }
    return presign.publicUrl;
  }
  getMyTicket(ticketId: string) {
    return this.request<TicketDetail<PlayerTicket>>(`/mine/${ticketId}`);
  }
  replyMyTicket(ticketId: string, content: string, attachmentUrls: string[] = []) {
    return this.post<TicketDetail<PlayerTicket>>(
      `/mine/${ticketId}/replies`,
      { content, attachmentUrls }
    );
  }

  // Quản Trị Viên
  getAdminTickets(filters: { status?: string; priority?: string } = {}) {
    const qs = new URLSearchParams();
    if (filters.status) qs.set("status", filters.status);
    if (filters.priority) qs.set("priority", filters.priority);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<TicketListResponse>(`/admin${suffix}`);
  }
  getAdminTicket(ticketId: string) {
    return this.request<TicketDetail<StaffTicket>>(`/admin/${ticketId}`);
  }
  getAssignableManagers() {
    return this.request<TicketManagerOption[]>("/admin/managers");
  }
  setPriority(ticketId: string, priority: TicketPriority) {
    return this.request<StaffTicket>(`/admin/${ticketId}/priority`, {
      method: "PATCH",
      body: JSON.stringify({ priority }),
    });
  }
  assignTicket(
    ticketId: string,
    managerUid: string,
    priority?: TicketPriority
  ) {
    return this.post<StaffTicket>(`/admin/${ticketId}/assign`, {
      managerUid,
      priority,
    });
  }
  rejectTicketAsAdmin(ticketId: string, reason: string) {
    return this.post<StaffTicket>(`/admin/${ticketId}/reject`, { reason });
  }
  replyAsAdmin(ticketId: string, content: string, isInternal: boolean) {
    return this.post<TicketDetail<StaffTicket>>(`/admin/${ticketId}/replies`, {
      content,
      isInternal,
    });
  }
  getTicketLogs(limit = 100) {
    return this.request<TicketActivityLog[]>(
      `/admin/logs/activities?limit=${limit}`
    );
  }

  // Quản Lý
  getManagerTickets() {
    return this.request<TicketListResponse>("/manager");
  }
  getManagerTicket(ticketId: string) {
    return this.request<TicketDetail<StaffTicket>>(`/manager/${ticketId}`);
  }
  acceptTicket(ticketId: string) {
    return this.post<StaffTicket>(`/manager/${ticketId}/accept`);
  }
  replyAsManager(ticketId: string, content: string, isInternal: boolean) {
    return this.post<TicketDetail<StaffTicket>>(
      `/manager/${ticketId}/replies`,
      { content, isInternal }
    );
  }
  closeTicket(ticketId: string, payload: CloseTicketPayload) {
    return this.post<StaffTicket>(`/manager/${ticketId}/close`, payload);
  }
}

export const ticketService = new TicketService();

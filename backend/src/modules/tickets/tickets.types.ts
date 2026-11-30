export type TicketCategory =
  | 'BUG'
  | 'ITEM_LOSS'
  | 'PAYMENT'
  | 'ACCOUNT'
  | 'OTHER';

export type TicketStatus =
  | 'OPEN'
  | 'ASSIGNED'
  | 'PROCESSING'
  | 'RESOLVED'
  | 'REJECTED';

export type TicketPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export type TicketResolutionType =
  | 'REVOKE_ITEM'
  | 'RESTORE'
  | 'COMPENSATE'
  | 'NO_ACTION'
  | 'OTHER';

export type TicketAuthorRole = 'Player' | 'Manager' | 'Admin';

export interface TicketReply {
  id: string;
  authorName: string;
  authorRole: TicketAuthorRole;
  content: string;
  attachmentUrls: string[];
  isInternal: boolean;
  createdAt: string;
}

export interface TicketDocument {
  ticketId: string;
  title: string;
  category: TicketCategory;
  description: string;
  attachmentUrls: string[];
  serverId: string;
  playerUid: string;
  playerName: string;
  /** Tên nhân vật của người chơi trên máy chủ đã chọn (rỗng nếu không gắn máy chủ). */
  characterName: string;
  status: TicketStatus;
  priority: TicketPriority;
  assignedToUid: string;
  assignedToName: string;
  assignedAt: string;
  resolutionType: TicketResolutionType | '';
  resolutionNote: string;
  actionSummary: string;
  closedByName: string;
  closedAt: string;
  replyCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Bản trả về cho người chơi: không có thông tin nội bộ (mã người xử lý, ghi chú thao tác). */
export type PlayerTicketView = Omit<
  TicketDocument,
  | 'playerUid'
  | 'assignedToUid'
  | 'assignedToName'
  | 'assignedAt'
  | 'closedByName'
  | 'actionSummary'
  | 'priority'
>;

export interface TicketDetailResponse<T> {
  ticket: T;
  replies: TicketReply[];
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
  tickets: TicketDocument[];
  stats: TicketStats;
}

export interface TicketManagerOption {
  uid: string;
  username: string;
  email: string;
  activeTickets: number;
}

export interface TicketCharacterOption {
  serverId: string;
  serverName: string;
  characterName: string;
  level: number;
}

export type TicketLogAction =
  | 'CREATE_TICKET'
  | 'SET_PRIORITY'
  | 'ASSIGN_TICKET'
  | 'ACCEPT_TICKET'
  | 'CLOSE_TICKET'
  | 'REJECT_TICKET';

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

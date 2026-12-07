import crypto from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { GachaFirebaseService } from '../gacha/gacha-firebase.service.js';
import { GachaR2Service } from '../gacha/gacha-r2.service.js';
import { AuthenticatedOperator } from '../gacha/gacha.types.js';
import { PlayerDataService } from '../player-data/player-data.service.js';
import {
  PlayerTicketView,
  TicketActivityLog,
  TicketAuthorRole,
  TicketCategory,
  TicketCharacterOption,
  TicketDetailResponse,
  TicketDocument,
  TicketListResponse,
  TicketLogAction,
  TicketManagerOption,
  TicketPriority,
  TicketReply,
  TicketResolutionType,
  TicketStats,
  TicketStatus,
} from './tickets.types.js';

const TICKETS_COLLECTION = 'Tickets';
const TICKET_LOGS_PARENT_PATH = 'Logs/Tickets';
const TICKET_LOGS_COLLECTION_PATH = 'Logs/Tickets/Activities';

export const TICKET_PROCESS_PERMISSION = 'support.ticket.process';
export const TICKET_VIEW_PERMISSION = 'support.ticket.view';

const CATEGORIES: readonly TicketCategory[] = [
  'BUG',
  'ITEM_LOSS',
  'PAYMENT',
  'ACCOUNT',
  'OTHER',
];
const PRIORITIES: readonly TicketPriority[] = [
  'LOW',
  'NORMAL',
  'HIGH',
  'URGENT',
];
const RESOLUTION_TYPES: readonly TicketResolutionType[] = [
  'REVOKE_ITEM',
  'RESTORE',
  'COMPENSATE',
  'NO_ACTION',
  'OTHER',
];
const STATUSES: readonly TicketStatus[] = [
  'OPEN',
  'ASSIGNED',
  'PROCESSING',
  'RESOLVED',
  'REJECTED',
];
const TERMINAL_STATUSES: readonly TicketStatus[] = ['RESOLVED', 'REJECTED'];
const CATEGORIES_REQUIRING_SERVER: readonly TicketCategory[] = [
  'BUG',
  'ITEM_LOSS',
  'PAYMENT',
];

const MAX_ACTIVE_TICKETS_PER_PLAYER = 5;
const MAX_REPLIES_PER_TICKET = 60;
const MAX_ATTACHMENTS = 4;
const SERVER_ID_REGEX = /^[a-z0-9_-]{1,40}$/;
const TICKET_ID_REGEX = /^TK-[A-Z0-9]{8}$/;
const UID_REGEX = /^[A-Za-z0-9_-]{6,128}$/;
const TICKET_ID_CHARSET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const TICKET_LOG_TITLES: Record<TicketLogAction, string> = {
  CREATE_TICKET: 'Tiếp nhận phiếu hỗ trợ mới',
  SET_PRIORITY: 'Đổi mức độ ưu tiên phiếu',
  ASSIGN_TICKET: 'Chuyển giao phiếu cho Quản Lý',
  ACCEPT_TICKET: 'Quản Lý nhận xử lý phiếu',
  CLOSE_TICKET: 'Đóng phiếu - đã xử lý',
  REJECT_TICKET: 'Đóng phiếu - không ghi nhận',
};

function generateTicketId(): string {
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += TICKET_ID_CHARSET[bytes[i] % TICKET_ID_CHARSET.length];
  }
  return `TK-${out}`;
}

function lowerFirst(key: string): string {
  return key.charAt(0).toLowerCase() + key.slice(1);
}

function upperFirst(key: string): string {
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function toStoredFields(data: object): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(data)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [upperFirst(k), v]),
  );
}

function fromStoredFields(raw: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [lowerFirst(k), v]),
  );
}

function str(val: unknown): string {
  return typeof val === 'string' ? val : '';
}

function strList(val: unknown): string[] {
  return Array.isArray(val)
    ? val.filter((v): v is string => typeof v === 'string')
    : [];
}

function cleanText(
  raw: unknown,
  label: string,
  min: number,
  max: number,
): string {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (text.length < min) {
    throw new BadRequestException(
      min <= 1
        ? `${label} không được để trống.`
        : `${label} phải có ít nhất ${min} ký tự.`,
    );
  }
  if (text.length > max) {
    throw new BadRequestException(`${label} tối đa ${max} ký tự.`);
  }
  return text;
}

function operatorLabel(operator: AuthenticatedOperator): string {
  return operator.username?.trim() || operator.email || 'system';
}

export function toPlayerTicketView(ticket: TicketDocument): PlayerTicketView {
  const {
    playerUid: _playerUid,
    assignedToUid: _assignedToUid,
    assignedToName: _assignedToName,
    assignedAt: _assignedAt,
    closedByName: _closedByName,
    actionSummary: _actionSummary,
    priority: _priority,
    ...rest
  } = ticket;
  return rest;
}

export function computeTicketStats(tickets: TicketDocument[]): TicketStats {
  const stats: TicketStats = {
    total: tickets.length,
    open: 0,
    assigned: 0,
    processing: 0,
    resolved: 0,
    rejected: 0,
    urgent: 0,
  };
  for (const t of tickets) {
    if (t.status === 'OPEN') stats.open++;
    else if (t.status === 'ASSIGNED') stats.assigned++;
    else if (t.status === 'PROCESSING') stats.processing++;
    else if (t.status === 'RESOLVED') stats.resolved++;
    else if (t.status === 'REJECTED') stats.rejected++;
    if (t.priority === 'URGENT' && !TERMINAL_STATUSES.includes(t.status)) {
      stats.urgent++;
    }
  }
  return stats;
}

const PRIORITY_WEIGHT: Record<TicketPriority, number> = {
  URGENT: 4,
  HIGH: 3,
  NORMAL: 2,
  LOW: 1,
};

/** Phiếu đang xử lý lên trước, theo mức ưu tiên giảm dần rồi theo thời gian tạo cũ nhất. */
export function sortTicketsForStaff(tickets: TicketDocument[]): TicketDocument[] {
  return [...tickets].sort((a, b) => {
    const aDone = TERMINAL_STATUSES.includes(a.status) ? 1 : 0;
    const bDone = TERMINAL_STATUSES.includes(b.status) ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    if (!aDone) {
      const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (diff !== 0) return diff;
      return a.createdAt.localeCompare(b.createdAt);
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    private readonly firebase: GachaFirebaseService,
    private readonly r2: GachaR2Service,
    private readonly playerData: PlayerDataService,
  ) {}

  // ==================== HELPERS ====================

  /** Chỉ nhận ảnh nằm trong thư mục tải lên riêng của người gửi. */
  private cleanAttachments(uid: string, raw: unknown): string[] {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw)) {
      throw new BadRequestException('Danh sách ảnh đính kèm không hợp lệ.');
    }
    const urls = Array.from(
      new Set(raw.map((u) => (typeof u === 'string' ? u.trim() : ''))),
    );
    if (urls.length > MAX_ATTACHMENTS) {
      throw new BadRequestException(
        `Mỗi lần gửi tối đa ${MAX_ATTACHMENTS} ảnh.`,
      );
    }
    for (const url of urls) {
      if (!this.r2.isOwnTicketImageUrl(uid, url)) {
        throw new BadRequestException('Ảnh đính kèm không hợp lệ.');
      }
    }
    return urls;
  }

  /** Tên nhân vật và cấp độ của người chơi trên một máy chủ, hoặc null nếu chưa có nhân vật. */
  private async resolveCharacter(
    uid: string,
    serverId: string,
    token: string,
  ): Promise<{ name: string; level: number } | null> {
    const profileDoc = await this.firebase
      .getDocument(`Users/${uid}/UserData/Profile`, token, serverId)
      .catch(() => null);
    if (!profileDoc) return null;
    const profile = this.firebase.docToObject(profileDoc);
    const name = str(profile.InGameName).trim();
    const level = Number(profile.Level);
    return {
      name,
      level: Number.isFinite(level) && level > 0 ? Math.trunc(level) : 1,
    };
  }

  createAttachmentPresign(
    user: { uid: string },
    body: Record<string, unknown>,
  ) {
    return this.r2.createTicketImagePresignUrl(user.uid, {
      fileName: typeof body.fileName === 'string' ? body.fileName : undefined,
      contentType: typeof body.contentType === 'string' ? body.contentType : '',
      fileSize: typeof body.fileSize === 'number' ? body.fileSize : undefined,
    });
  }

  async getMyCharacters(user: {
    uid: string;
    authTokenForFirestore: string;
  }): Promise<TicketCharacterOption[]> {
    const token = user.authTokenForFirestore;
    const servers = await this.playerData.getRegisteredServers(token);
    const found = await Promise.all(
      servers.map(async (s) => {
        const ch = await this.resolveCharacter(user.uid, s.ServerId, token);
        return ch
          ? {
              serverId: s.ServerId,
              serverName: s.Name,
              characterName: ch.name,
              level: ch.level,
            }
          : null;
      }),
    );
    return found.filter((c): c is TicketCharacterOption => c !== null);
  }

  private assertValidTicketId(raw: unknown): string {
    const id = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
    if (!TICKET_ID_REGEX.test(id)) {
      throw new BadRequestException('Mã phiếu hỗ trợ không hợp lệ.');
    }
    return id;
  }

  normalizeTicket(id: string, raw: Record<string, unknown>): TicketDocument {
    const obj = fromStoredFields(raw);
    const category = CATEGORIES.includes(obj.category as TicketCategory)
      ? (obj.category as TicketCategory)
      : 'OTHER';
    const status = STATUSES.includes(obj.status as TicketStatus)
      ? (obj.status as TicketStatus)
      : 'OPEN';
    const priority = PRIORITIES.includes(obj.priority as TicketPriority)
      ? (obj.priority as TicketPriority)
      : 'NORMAL';
    const resolutionType = RESOLUTION_TYPES.includes(
      obj.resolutionType as TicketResolutionType,
    )
      ? (obj.resolutionType as TicketResolutionType)
      : '';
    const replyCount = Number(obj.replyCount);
    return {
      ticketId: id,
      title: str(obj.title),
      category,
      description: str(obj.description),
      attachmentUrls: strList(obj.attachmentUrls),
      serverId: str(obj.serverId),
      playerUid: str(obj.playerUid),
      playerName: str(obj.playerName),
      characterName: str(obj.characterName),
      status,
      priority,
      assignedToUid: str(obj.assignedToUid),
      assignedToName: str(obj.assignedToName),
      assignedAt: str(obj.assignedAt),
      resolutionType,
      resolutionNote: str(obj.resolutionNote),
      actionSummary: str(obj.actionSummary),
      closedByName: str(obj.closedByName),
      closedAt: str(obj.closedAt),
      replyCount: Number.isFinite(replyCount) ? replyCount : 0,
      createdAt: str(obj.createdAt),
      updatedAt: str(obj.updatedAt),
    };
  }

  private async loadTicket(
    ticketId: string,
    token: string,
  ): Promise<TicketDocument> {
    const doc = await this.firebase.getDocument(
      `${TICKETS_COLLECTION}/${ticketId}`,
      token,
    );
    if (!doc) {
      throw new NotFoundException('Không tìm thấy phiếu hỗ trợ.');
    }
    return this.normalizeTicket(ticketId, this.firebase.docToObject(doc));
  }

  private async saveTicket(
    ticket: TicketDocument,
    token: string,
  ): Promise<void> {
    await this.firebase.commitWrites(
      [
        {
          update: {
            name: this.firebase.fullDocumentName(
              `${TICKETS_COLLECTION}/${ticket.ticketId}`,
            ),
            fields: this.firebase.objectToFields(
              toStoredFields({ ...ticket, ticketId: undefined }),
            ),
          },
        },
      ],
      token,
    );
  }

  private async loadReplies(
    ticketId: string,
    token: string,
    includeInternal: boolean,
  ): Promise<TicketReply[]> {
    // Người chơi phải truy vấn kèm điều kiện IsInternal == false: Firestore Rules không cho
    // liệt kê cả collection khi quy tắc đọc phụ thuộc vào giá trị của từng bản ghi.
    const docs = includeInternal
      ? await this.firebase.listDocuments(
          `${TICKETS_COLLECTION}/${ticketId}/Replies`,
          token,
        )
      : await this.firebase.runQuery(
          `${TICKETS_COLLECTION}/${ticketId}`,
          {
            from: [{ collectionId: 'Replies' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'IsInternal' },
                op: 'EQUAL',
                value: { booleanValue: false },
              },
            },
          },
          token,
        );
    const replies = docs.map((doc): TicketReply => {
      const obj = fromStoredFields(this.firebase.docToObject(doc));
      const role = str(obj.authorRole);
      return {
        id: this.firebase.extractDocId(doc.name),
        authorName: str(obj.authorName) || 'Hệ Thống',
        authorRole: (['Player', 'Manager', 'Admin'].includes(role)
          ? role
          : 'Manager') as TicketAuthorRole,
        content: str(obj.content),
        attachmentUrls: strList(obj.attachmentUrls),
        isInternal: obj.isInternal === true,
        createdAt: str(obj.createdAt),
      };
    });
    return replies
      .filter((r) => includeInternal || !r.isInternal)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  private async appendReply(
    ticket: TicketDocument,
    reply: {
      authorName: string;
      authorRole: TicketAuthorRole;
      content: string;
      attachmentUrls?: string[];
      isInternal: boolean;
    },
    token: string,
  ): Promise<void> {
    if (ticket.replyCount >= MAX_REPLIES_PER_TICKET) {
      throw new BadRequestException(
        'Phiếu đã đạt giới hạn số lượt trao đổi. Vui lòng tạo phiếu mới nếu cần hỗ trợ thêm.',
      );
    }
    await this.firebase.createDocument(
      `${TICKETS_COLLECTION}/${ticket.ticketId}/Replies`,
      null,
      toStoredFields({
        ...reply,
        attachmentUrls: reply.attachmentUrls ?? [],
        createdAt: new Date().toISOString(),
      }),
      token,
    );
    ticket.replyCount += 1;
    ticket.updatedAt = new Date().toISOString();
  }

  private async logActivity(
    operator: { username?: string; email?: string; role?: string },
    token: string,
    payload: {
      action: TicketLogAction;
      ticketId: string;
      title: string;
      details: string;
    },
  ): Promise<void> {
    const now = Date.now();
    const record: Record<string, unknown> = {
      action: payload.action,
      actionTitle: TICKET_LOG_TITLES[payload.action],
      ticketId: payload.ticketId,
      title: payload.title,
      details: payload.details,
      performedBy: operator.username?.trim() || operator.email || 'system',
      performedByRole: operator.role || 'Player',
      timestamp: now,
      createdAt: new Date(now).toISOString(),
    };
    try {
      await this.firebase.createDocument(
        TICKET_LOGS_COLLECTION_PATH,
        null,
        record,
        token,
      );
    } catch (err) {
      this.logger.warn(
        `Không thể ghi nhật ký phiếu hỗ trợ (${payload.action}): ${err instanceof Error ? err.message : 'unknown'}`,
      );
    }
  }

  private assertNotTerminal(ticket: TicketDocument): void {
    if (TERMINAL_STATUSES.includes(ticket.status)) {
      throw new BadRequestException('Phiếu hỗ trợ này đã được đóng.');
    }
  }

  private async queryTicketsByField(
    field: string,
    value: string,
    token: string,
  ): Promise<TicketDocument[]> {
    const docs = await this.firebase.runQuery(
      '',
      {
        from: [{ collectionId: TICKETS_COLLECTION }],
        where: {
          fieldFilter: {
            field: { fieldPath: field },
            op: 'EQUAL',
            value: { stringValue: value },
          },
        },
      },
      token,
    );
    return docs.map((doc) =>
      this.normalizeTicket(
        this.firebase.extractDocId(doc.name),
        this.firebase.docToObject(doc),
      ),
    );
  }

  // ==================== PLAYER ====================

  async createTicket(
    user: { uid: string; username: string; authTokenForFirestore: string },
    body: Record<string, unknown>,
  ): Promise<PlayerTicketView> {
    const token = user.authTokenForFirestore;
    const title = cleanText(body.title, 'Tiêu đề', 5, 120);
    const description = cleanText(body.description, 'Nội dung mô tả', 10, 3000);
    const attachmentUrls = this.cleanAttachments(
      user.uid,
      body.attachmentUrls,
    );
    const category = body.category as TicketCategory;
    if (!CATEGORIES.includes(category)) {
      throw new BadRequestException('Loại yêu cầu hỗ trợ không hợp lệ.');
    }
    const serverId =
      typeof body.serverId === 'string' ? body.serverId.trim().toLowerCase() : '';
    if (serverId && !SERVER_ID_REGEX.test(serverId)) {
      throw new BadRequestException('Máy chủ không hợp lệ.');
    }
    if (!serverId && CATEGORIES_REQUIRING_SERVER.includes(category)) {
      throw new BadRequestException(
        'Vui lòng chọn máy chủ nơi bạn gặp sự cố.',
      );
    }

    const mine = await this.queryTicketsByField('PlayerUid', user.uid, token);
    const active = mine.filter((t) => !TERMINAL_STATUSES.includes(t.status));
    if (active.length >= MAX_ACTIVE_TICKETS_PER_PLAYER) {
      throw new BadRequestException(
        `Bạn đang có ${MAX_ACTIVE_TICKETS_PER_PLAYER} phiếu chưa được xử lý xong. Vui lòng chờ phản hồi trước khi gửi thêm.`,
      );
    }

    const now = new Date().toISOString();
    let characterName = '';
    if (serverId) {
      const character = await this.resolveCharacter(user.uid, serverId, token);
      if (!character && CATEGORIES_REQUIRING_SERVER.includes(category)) {
        throw new BadRequestException(
          'Bạn chưa có nhân vật trên máy chủ này. Vui lòng chọn máy chủ khác.',
        );
      }
      characterName = character?.name || '';
    }
    const ticket: TicketDocument = {
      ticketId: generateTicketId(),
      title,
      category,
      description,
      attachmentUrls,
      serverId,
      playerUid: user.uid,
      playerName: user.username,
      characterName,
      status: 'OPEN',
      priority: 'NORMAL',
      assignedToUid: '',
      assignedToName: '',
      assignedAt: '',
      resolutionType: '',
      resolutionNote: '',
      actionSummary: '',
      closedByName: '',
      closedAt: '',
      replyCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    await this.firebase.createDocument(
      TICKETS_COLLECTION,
      ticket.ticketId,
      toStoredFields({ ...ticket, ticketId: undefined }),
      token,
    );
    await this.logActivity({ username: user.username, role: 'Player' }, token, {
      action: 'CREATE_TICKET',
      ticketId: ticket.ticketId,
      title,
      details: `Người chơi ${user.username} gửi phiếu hỗ trợ mới.`,
    });
    return toPlayerTicketView(ticket);
  }

  async getMyTickets(user: {
    uid: string;
    authTokenForFirestore: string;
  }): Promise<PlayerTicketView[]> {
    const mine = await this.queryTicketsByField(
      'PlayerUid',
      user.uid,
      user.authTokenForFirestore,
    );
    return mine
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(toPlayerTicketView);
  }

  private async loadOwnTicket(
    user: { uid: string; authTokenForFirestore: string },
    rawId: unknown,
  ): Promise<TicketDocument> {
    const ticket = await this.loadTicket(
      this.assertValidTicketId(rawId),
      user.authTokenForFirestore,
    );
    // Trả 404 thay vì 403 để không lộ sự tồn tại phiếu của người khác.
    if (ticket.playerUid !== user.uid) {
      throw new NotFoundException('Không tìm thấy phiếu hỗ trợ.');
    }
    return ticket;
  }

  async getMyTicketDetail(
    user: { uid: string; authTokenForFirestore: string },
    rawId: unknown,
  ): Promise<TicketDetailResponse<PlayerTicketView>> {
    const ticket = await this.loadOwnTicket(user, rawId);
    const replies = await this.loadReplies(
      ticket.ticketId,
      user.authTokenForFirestore,
      false,
    );
    return { ticket: toPlayerTicketView(ticket), replies };
  }

  async replyAsPlayer(
    user: { uid: string; username: string; authTokenForFirestore: string },
    rawId: unknown,
    body: Record<string, unknown>,
  ): Promise<TicketDetailResponse<PlayerTicketView>> {
    const ticket = await this.loadOwnTicket(user, rawId);
    this.assertNotTerminal(ticket);
    const attachmentUrls = this.cleanAttachments(
      user.uid,
      body.attachmentUrls,
    );
    const content =
      attachmentUrls.length > 0 &&
      (typeof body.content !== 'string' || !body.content.trim())
        ? ''
        : cleanText(body.content, 'Nội dung phản hồi', 1, 2000);
    await this.appendReply(
      ticket,
      {
        authorName: user.username,
        authorRole: 'Player',
        content,
        attachmentUrls,
        isInternal: false,
      },
      user.authTokenForFirestore,
    );
    await this.saveTicket(ticket, user.authTokenForFirestore);
    return this.getMyTicketDetail(user, ticket.ticketId);
  }

  // ==================== ADMIN ====================

  async getAdminTickets(
    operator: AuthenticatedOperator,
    filters: { status?: string; priority?: string } = {},
  ): Promise<TicketListResponse> {
    const docs = await this.firebase.listDocuments(
      TICKETS_COLLECTION,
      operator.authTokenForFirestore,
    );
    const all = docs.map((doc) =>
      this.normalizeTicket(
        this.firebase.extractDocId(doc.name),
        this.firebase.docToObject(doc),
      ),
    );
    let list = all;
    if (filters.status && STATUSES.includes(filters.status as TicketStatus)) {
      list = list.filter((t) => t.status === filters.status);
    }
    if (
      filters.priority &&
      PRIORITIES.includes(filters.priority as TicketPriority)
    ) {
      list = list.filter((t) => t.priority === filters.priority);
    }
    return {
      tickets: sortTicketsForStaff(list),
      stats: computeTicketStats(all),
    };
  }

  async getAdminTicketDetail(
    operator: AuthenticatedOperator,
    rawId: unknown,
  ): Promise<TicketDetailResponse<TicketDocument>> {
    const ticket = await this.loadTicket(
      this.assertValidTicketId(rawId),
      operator.authTokenForFirestore,
    );
    const replies = await this.loadReplies(
      ticket.ticketId,
      operator.authTokenForFirestore,
      true,
    );
    return { ticket, replies };
  }

  async getAssignableManagers(
    operator: AuthenticatedOperator,
  ): Promise<TicketManagerOption[]> {
    const token = operator.authTokenForFirestore;
    const [userDocs, ticketDocs] = await Promise.all([
      this.firebase.runQuery(
        '',
        {
          from: [{ collectionId: 'Users' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'Role' },
              op: 'IN',
              value: {
                arrayValue: {
                  values: [
                    { stringValue: 'Manager' },
                    { stringValue: 'manager' },
                    { stringValue: 'MANAGER' },
                  ],
                },
              },
            },
          },
        },
        token,
      ),
      this.firebase.listDocuments(TICKETS_COLLECTION, token),
    ]);
    const activeByManager = new Map<string, number>();
    for (const doc of ticketDocs) {
      const t = this.normalizeTicket(
        this.firebase.extractDocId(doc.name),
        this.firebase.docToObject(doc),
      );
      if (t.assignedToUid && !TERMINAL_STATUSES.includes(t.status)) {
        activeByManager.set(
          t.assignedToUid,
          (activeByManager.get(t.assignedToUid) || 0) + 1,
        );
      }
    }

    const candidates = userDocs
      .map((doc) => ({
        uid: this.firebase.extractDocId(doc.name),
        data: this.firebase.docToObject(doc),
      }))
      .filter(
        ({ data }) => data.IsBanned !== true && data.Status !== 'banned',
      );

    const eligible = await Promise.all(
      candidates.map(async ({ uid, data }) =>
        (await this.managerCanProcess(uid, token))
          ? {
              uid,
              username: str(data.Username) || str(data.Email) || 'Quản Lý',
              email: str(data.Email),
              activeTickets: activeByManager.get(uid) || 0,
            }
          : null,
      ),
    );

    return eligible
      .filter((item): item is TicketManagerOption => item !== null)
      .sort((a, b) => a.activeTickets - b.activeTickets);
  }

  private async managerCanProcess(
    uid: string,
    token: string,
  ): Promise<boolean> {
    if (!UID_REGEX.test(uid)) return false;
    const permDoc = await this.firebase.getDocument(
      `Users/${uid}/Permissions/player_support`,
      token,
    );
    if (!permDoc) return false;
    const perm = this.firebase.docToObject(permDoc);
    if (perm.IsEnabled === false) return false;
    return (
      Array.isArray(perm.SubPermissions) &&
      perm.SubPermissions.map(String).includes(TICKET_PROCESS_PERMISSION)
    );
  }

  async setPriority(
    operator: AuthenticatedOperator,
    rawId: unknown,
    rawPriority: unknown,
  ): Promise<TicketDocument> {
    if (!PRIORITIES.includes(rawPriority as TicketPriority)) {
      throw new BadRequestException('Mức độ ưu tiên không hợp lệ.');
    }
    const token = operator.authTokenForFirestore;
    const ticket = await this.loadTicket(this.assertValidTicketId(rawId), token);
    this.assertNotTerminal(ticket);
    const previous = ticket.priority;
    ticket.priority = rawPriority as TicketPriority;
    ticket.updatedAt = new Date().toISOString();
    await this.saveTicket(ticket, token);
    await this.logActivity(operator, token, {
      action: 'SET_PRIORITY',
      ticketId: ticket.ticketId,
      title: ticket.title,
      details: `Đổi mức ưu tiên từ ${previous} sang ${ticket.priority}.`,
    });
    return ticket;
  }

  async assignTicket(
    operator: AuthenticatedOperator,
    rawId: unknown,
    body: Record<string, unknown>,
  ): Promise<TicketDocument> {
    const token = operator.authTokenForFirestore;
    const ticket = await this.loadTicket(this.assertValidTicketId(rawId), token);
    this.assertNotTerminal(ticket);

    const managerUid =
      typeof body.managerUid === 'string' ? body.managerUid.trim() : '';
    if (!UID_REGEX.test(managerUid)) {
      throw new BadRequestException('Vui lòng chọn Quản Lý phụ trách.');
    }
    const managerDoc = await this.firebase.getDocument(
      `Users/${managerUid}`,
      token,
    );
    const manager = managerDoc ? this.firebase.docToObject(managerDoc) : null;
    if (!manager || str(manager.Role).toLowerCase() !== 'manager') {
      throw new BadRequestException('Tài khoản được chọn không phải Quản Lý.');
    }
    if (!(await this.managerCanProcess(managerUid, token))) {
      throw new BadRequestException(
        'Quản Lý này chưa được cấp quyền xử lý phiếu hỗ trợ.',
      );
    }

    if (body.priority !== undefined) {
      if (!PRIORITIES.includes(body.priority as TicketPriority)) {
        throw new BadRequestException('Mức độ ưu tiên không hợp lệ.');
      }
      ticket.priority = body.priority as TicketPriority;
    }
    const managerName = str(manager.Username) || str(manager.Email) || 'Quản Lý';
    const now = new Date().toISOString();
    ticket.assignedToUid = managerUid;
    ticket.assignedToName = managerName;
    ticket.assignedAt = now;
    ticket.status = 'ASSIGNED';
    ticket.updatedAt = now;
    await this.saveTicket(ticket, token);
    await this.logActivity(operator, token, {
      action: 'ASSIGN_TICKET',
      ticketId: ticket.ticketId,
      title: ticket.title,
      details: `Chuyển giao cho Quản Lý ${managerName}, mức ưu tiên ${ticket.priority}.`,
    });
    return ticket;
  }

  async rejectAsAdmin(
    operator: AuthenticatedOperator,
    rawId: unknown,
    body: Record<string, unknown>,
  ): Promise<TicketDocument> {
    const token = operator.authTokenForFirestore;
    const ticket = await this.loadTicket(this.assertValidTicketId(rawId), token);
    this.assertNotTerminal(ticket);
    const reason = cleanText(body.reason, 'Lý do đóng phiếu', 5, 1000);
    const now = new Date().toISOString();
    ticket.status = 'REJECTED';
    ticket.resolutionType = 'NO_ACTION';
    ticket.resolutionNote = reason;
    ticket.closedByName = operatorLabel(operator);
    ticket.closedAt = now;
    ticket.updatedAt = now;
    await this.saveTicket(ticket, token);
    await this.logActivity(operator, token, {
      action: 'REJECT_TICKET',
      ticketId: ticket.ticketId,
      title: ticket.title,
      details: `Quản Trị Viên đóng phiếu không ghi nhận. Lý do: ${reason}`,
    });
    return ticket;
  }

  async replyAsStaff(
    operator: AuthenticatedOperator,
    rawId: unknown,
    body: Record<string, unknown>,
  ): Promise<TicketDetailResponse<TicketDocument>> {
    const token = operator.authTokenForFirestore;
    const ticket = await this.loadTicket(this.assertValidTicketId(rawId), token);
    this.assertNotTerminal(ticket);
    if (operator.role === 'Manager') {
      this.assertAssignedTo(ticket, operator);
    }
    const content = cleanText(body.content, 'Nội dung phản hồi', 1, 2000);
    await this.appendReply(
      ticket,
      {
        authorName: operatorLabel(operator),
        authorRole: operator.role,
        content,
        isInternal: body.isInternal === true,
      },
      token,
    );
    await this.saveTicket(ticket, token);
    return this.getStaffDetail(operator, ticket.ticketId);
  }

  private getStaffDetail(
    operator: AuthenticatedOperator,
    ticketId: string,
  ): Promise<TicketDetailResponse<TicketDocument>> {
    return operator.role === 'Admin'
      ? this.getAdminTicketDetail(operator, ticketId)
      : this.getManagerTicketDetail(operator, ticketId);
  }

  async getTicketLogs(
    operator: AuthenticatedOperator,
    limitCount = 100,
  ): Promise<TicketActivityLog[]> {
    const safeLimit = Math.min(Math.max(1, Math.trunc(limitCount) || 100), 200);
    let docs;
    try {
      docs = await this.firebase.runQuery(
        TICKET_LOGS_PARENT_PATH,
        {
          from: [{ collectionId: 'Activities' }],
          orderBy: [
            { field: { fieldPath: 'timestamp' }, direction: 'DESCENDING' },
          ],
          limit: safeLimit,
        },
        operator.authTokenForFirestore,
      );
    } catch {
      docs = await this.firebase.listDocuments(
        TICKET_LOGS_COLLECTION_PATH,
        operator.authTokenForFirestore,
      );
    }
    return docs
      .map((doc): TicketActivityLog => {
        const obj = this.firebase.docToObject(doc);
        const action = (
          str(obj.action) in TICKET_LOG_TITLES ? obj.action : 'CREATE_TICKET'
        ) as TicketLogAction;
        return {
          id: this.firebase.extractDocId(doc.name),
          action,
          actionTitle: str(obj.actionTitle) || TICKET_LOG_TITLES[action],
          ticketId: str(obj.ticketId),
          title: str(obj.title),
          details: str(obj.details),
          performedBy: str(obj.performedBy) || 'system',
          performedByRole: str(obj.performedByRole) || undefined,
          timestamp: Number(obj.timestamp) || 0,
          createdAt: str(obj.createdAt),
        };
      })
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, safeLimit);
  }

  // ==================== MANAGER ====================

  private assertAssignedTo(
    ticket: TicketDocument,
    operator: AuthenticatedOperator,
  ): void {
    if (ticket.assignedToUid !== operator.uid) {
      throw new ForbiddenException(
        'Phiếu hỗ trợ này không được chuyển giao cho bạn.',
      );
    }
  }

  async getManagerTickets(
    operator: AuthenticatedOperator,
  ): Promise<TicketListResponse> {
    const mine = await this.queryTicketsByField(
      'AssignedToUid',
      operator.uid,
      operator.authTokenForFirestore,
    );
    return { tickets: sortTicketsForStaff(mine), stats: computeTicketStats(mine) };
  }

  async getManagerTicketDetail(
    operator: AuthenticatedOperator,
    rawId: unknown,
  ): Promise<TicketDetailResponse<TicketDocument>> {
    const token = operator.authTokenForFirestore;
    const ticket = await this.loadTicket(this.assertValidTicketId(rawId), token);
    this.assertAssignedTo(ticket, operator);
    const replies = await this.loadReplies(ticket.ticketId, token, true);
    return { ticket, replies };
  }

  async acceptTicket(
    operator: AuthenticatedOperator,
    rawId: unknown,
  ): Promise<TicketDocument> {
    const token = operator.authTokenForFirestore;
    const ticket = await this.loadTicket(this.assertValidTicketId(rawId), token);
    this.assertAssignedTo(ticket, operator);
    if (ticket.status !== 'ASSIGNED') {
      throw new BadRequestException(
        'Chỉ có thể nhận xử lý phiếu đang ở trạng thái chờ tiếp nhận.',
      );
    }
    ticket.status = 'PROCESSING';
    ticket.updatedAt = new Date().toISOString();
    await this.saveTicket(ticket, token);
    await this.logActivity(operator, token, {
      action: 'ACCEPT_TICKET',
      ticketId: ticket.ticketId,
      title: ticket.title,
      details: `Quản Lý ${operatorLabel(operator)} nhận xử lý phiếu.`,
    });
    return ticket;
  }

  async closeTicket(
    operator: AuthenticatedOperator,
    rawId: unknown,
    body: Record<string, unknown>,
  ): Promise<TicketDocument> {
    const token = operator.authTokenForFirestore;
    const ticket = await this.loadTicket(this.assertValidTicketId(rawId), token);
    this.assertAssignedTo(ticket, operator);
    this.assertNotTerminal(ticket);
    if (ticket.status !== 'PROCESSING') {
      throw new BadRequestException(
        'Vui lòng nhận xử lý phiếu trước khi cập nhật kết quả.',
      );
    }

    const outcome = body.outcome === 'REJECTED' ? 'REJECTED' : 'RESOLVED';
    const resolutionType: TicketResolutionType =
      outcome === 'REJECTED'
        ? 'NO_ACTION'
        : (body.resolutionType as TicketResolutionType);
    if (!RESOLUTION_TYPES.includes(resolutionType)) {
      throw new BadRequestException('Phương án giải quyết không hợp lệ.');
    }
    if (outcome === 'RESOLVED' && resolutionType === 'NO_ACTION') {
      throw new BadRequestException(
        'Phiếu đã xử lý cần có phương án giải quyết cụ thể. Dùng "không ghi nhận lỗi" nếu không cần can thiệp.',
      );
    }
    const resolutionNote = cleanText(
      body.resolutionNote,
      'Phản hồi gửi người chơi',
      5,
      1000,
    );
    const actionSummary =
      typeof body.actionSummary === 'string' && body.actionSummary.trim()
        ? cleanText(body.actionSummary, 'Tóm tắt thao tác xử lý', 1, 1000)
        : '';

    const now = new Date().toISOString();
    ticket.status = outcome;
    ticket.resolutionType = resolutionType;
    ticket.resolutionNote = resolutionNote;
    ticket.actionSummary = actionSummary;
    ticket.closedByName = operatorLabel(operator);
    ticket.closedAt = now;
    ticket.updatedAt = now;
    await this.saveTicket(ticket, token);
    await this.logActivity(operator, token, {
      action: outcome === 'RESOLVED' ? 'CLOSE_TICKET' : 'REJECT_TICKET',
      ticketId: ticket.ticketId,
      title: ticket.title,
      details: `Phương án: ${resolutionType}. ${actionSummary || 'Không ghi chú thao tác.'}`,
    });
    return ticket;
  }
}

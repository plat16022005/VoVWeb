import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { GachaFirebaseService } from '../gacha/gacha-firebase.service.js';
import { GachaR2Service } from '../gacha/gacha-r2.service.js';
import { AuthenticatedOperator } from '../gacha/gacha.types.js';
import { PlayerDataService } from '../player-data/player-data.service.js';
import {
  TicketsService,
  computeTicketStats,
  sortTicketsForStaff,
  toPlayerTicketView,
} from './tickets.service.js';
import { TicketDocument } from './tickets.types.js';

type Doc = { name: string; data: Record<string, unknown> };

describe('TicketsService', () => {
  let service: TicketsService;
  let store: Map<string, Record<string, unknown>>;
  let autoId = 0;

  const player = {
    uid: 'player_uid_1',
    username: 'ChiHuy01',
    authTokenForFirestore: 'tok',
  };
  const otherPlayer = { ...player, uid: 'player_uid_2', username: 'Khac' };

  const admin: AuthenticatedOperator = {
    uid: 'admin_uid_1',
    email: 'admin@veyra.game',
    username: 'AdminVeyra',
    role: 'Admin',
    permissions: [],
    authTokenForFirestore: 'tok',
  };
  const manager: AuthenticatedOperator = {
    uid: 'manager_uid_1',
    email: 'm1@veyra.game',
    username: 'QuanLy1',
    role: 'Manager',
    permissions: ['support.ticket.process'],
    authTokenForFirestore: 'tok',
  };
  const otherManager: AuthenticatedOperator = {
    ...manager,
    uid: 'manager_uid_2',
    username: 'QuanLy2',
  };

  const docsUnder = (prefix: string): Doc[] =>
    [...store.entries()]
      .filter(
        ([path]) =>
          path.startsWith(`${prefix}/`) &&
          !path.slice(prefix.length + 1).includes('/'),
      )
      .map(([name, data]) => ({ name, data }));

  const firebaseMock = {
    getDocument: vi.fn(async (path: string, _token?: string, db?: string) => {
      const key = db && db !== '(default)' ? `${db}|${path}` : path;
      return store.has(key) ? { name: key, data: store.get(key)! } : null;
    }),
    listDocuments: vi.fn(async (path: string) => docsUnder(path)),
    createDocument: vi.fn(
      async (
        coll: string,
        id: string | null,
        data: Record<string, unknown>,
      ) => {
        const path = `${coll}/${id ?? `auto${++autoId}`}`;
        store.set(path, data);
        return { name: path, data };
      },
    ),
    commitWrites: vi.fn(
      async (
        writes: Array<{ update?: { name: string; fields: Record<string, unknown> } }>,
      ) => {
        for (const w of writes) {
          if (w.update) store.set(w.update.name, w.update.fields);
        }
      },
    ),
    runQuery: vi.fn(
      async (
        parent: string,
        q: {
          from: Array<{ collectionId: string }>;
          where?: {
            fieldFilter: {
              field: { fieldPath: string };
              op?: string;
              value: {
                stringValue?: string;
                booleanValue?: boolean;
                arrayValue?: { values?: Array<{ stringValue?: string }> };
              };
            };
          };
        },
      ) => {
        const coll = q.from[0].collectionId;
        return docsUnder(parent ? `${parent}/${coll}` : coll).filter((d) => {
          if (!q.where) return true;
          const f = q.where.fieldFilter;
          if (f.op === 'IN') {
            return (f.value.arrayValue?.values ?? []).some(
              (v) => v.stringValue === d.data[f.field.fieldPath],
            );
          }
          return (
            d.data[f.field.fieldPath] ===
            (f.value.stringValue ?? f.value.booleanValue)
          );
        });
      },
    ),
    extractDocId: vi.fn((name: string) => name.split('/').pop() || ''),
    docToObject: vi.fn((doc: Doc) => doc.data),
    fullDocumentName: vi.fn((path: string) => path),
    objectToFields: vi.fn((obj: Record<string, unknown>) => obj),
  };

  const validBody = {
    title: 'Mất vật phẩm sau khi cường hóa',
    category: 'ITEM_LOSS',
    serverId: 'sv1',
    description: 'Sau khi cường hóa trang bị, vật phẩm biến mất khỏi túi đồ.',
  };

  const seedManager = (
    uid: string,
    subs: string[] = ['support.ticket.process'],
    role = 'Manager',
  ) => {
    store.set(`Users/${uid}`, { Role: role, Username: `User_${uid}` });
    store.set(`Users/${uid}/Permissions/player_support`, {
      IsEnabled: true,
      SubPermissions: subs,
    });
  };

  const IMG_PREFIX = 'https://cdn.test/tickets';
  const r2Mock = {
    isOwnTicketImageUrl: vi.fn(
      (uid: string, url: string) =>
        typeof url === 'string' && url.startsWith(`${IMG_PREFIX}/${uid}/`),
    ),
    createTicketImagePresignUrl: vi.fn(() => ({
      uploadUrl: 'https://r2.test/upload',
      publicUrl: `${IMG_PREFIX}/x/a.png`,
      key: 'tickets/x/a.png',
      contentType: 'image/png',
      expiresInSeconds: 300,
    })),
  };
  const playerDataMock = {
    getRegisteredServers: vi.fn(async () => [
      { ServerId: 'sv1', Name: 'Máy Chủ 1', Status: 'Normal' },
      { ServerId: 'sv2', Name: 'Máy Chủ 2', Status: 'Normal' },
    ]),
  };

  beforeEach(() => {
    store = new Map();
    autoId = 0;
    vi.clearAllMocks();
    store.set(`sv1|Users/${player.uid}/UserData/Profile`, {
      InGameName: 'Brynhildr',
      Level: 42,
    });
    store.set(`sv1|Users/${otherPlayer.uid}/UserData/Profile`, {
      InGameName: 'Sigrun',
      Level: 7,
    });
    service = new TicketsService(
      firebaseMock as unknown as GachaFirebaseService,
      r2Mock as unknown as GachaR2Service,
      playerDataMock as unknown as PlayerDataService,
    );
  });

  describe('nhân vật theo máy chủ', () => {
    it('liệt kê tên nhân vật của người chơi trên từng máy chủ đã có nhân vật', async () => {
      const list = await service.getMyCharacters(player);
      expect(list).toEqual([
        {
          serverId: 'sv1',
          serverName: 'Máy Chủ 1',
          characterName: 'Brynhildr',
          level: 42,
        },
      ]);
    });

    it('phiếu lưu tên nhân vật trên máy chủ đã chọn', async () => {
      const view = await service.createTicket(player, validBody);
      expect(view.characterName).toBe('Brynhildr');
      expect(store.get(`Tickets/${view.ticketId}`)!.CharacterName).toBe(
        'Brynhildr',
      );
    });

    it('từ chối lỗi game khi chưa có nhân vật trên máy chủ, nhưng cho phép loại tài khoản', async () => {
      await expect(
        service.createTicket(player, { ...validBody, serverId: 'sv2' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      const ok = await service.createTicket(player, {
        ...validBody,
        category: 'ACCOUNT',
        serverId: 'sv2',
      });
      expect(ok.characterName).toBe('');
    });
  });

  describe('ảnh đính kèm', () => {
    const own = `${IMG_PREFIX}/${player.uid}/1_ab.png`;

    it('lưu ảnh của chính người gửi vào phiếu và phản hồi', async () => {
      const view = await service.createTicket(player, {
        ...validBody,
        attachmentUrls: [own],
      });
      expect(view.attachmentUrls).toEqual([own]);

      const detail = await service.replyAsPlayer(player, view.ticketId, {
        content: '',
        attachmentUrls: [own],
      });
      expect(detail.replies[0].attachmentUrls).toEqual([own]);
      expect(detail.replies[0].content).toBe('');
    });

    it('từ chối ảnh của người khác, quá 4 ảnh hoặc dữ liệu sai kiểu', async () => {
      const foreign = `${IMG_PREFIX}/${otherPlayer.uid}/1_ab.png`;
      await expect(
        service.createTicket(player, { ...validBody, attachmentUrls: [foreign] }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.createTicket(player, {
          ...validBody,
          attachmentUrls: [1, 2, 3, 4, 5].map(
            (n) => `${IMG_PREFIX}/${player.uid}/${n}.png`,
          ),
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.createTicket(player, { ...validBody, attachmentUrls: 'x' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('phản hồi không có chữ và không có ảnh bị từ chối', async () => {
      const view = await service.createTicket(player, validBody);
      await expect(
        service.replyAsPlayer(player, view.ticketId, { content: ' ' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('cấp link tải ảnh theo đúng tài khoản người chơi', () => {
      const res = service.createAttachmentPresign(player, {
        fileName: 'a.png',
        contentType: 'image/png',
        fileSize: 1000,
      });
      expect(res.uploadUrl).toContain('r2.test');
      expect(r2Mock.createTicketImagePresignUrl).toHaveBeenCalledWith(
        player.uid,
        { fileName: 'a.png', contentType: 'image/png', fileSize: 1000 },
      );
    });
  });

  describe('createTicket', () => {
    it('tạo phiếu OPEN, ưu tiên NORMAL và không lộ thông tin nội bộ cho người chơi', async () => {
      const view = await service.createTicket(player, validBody);
      expect(view.ticketId).toMatch(/^TK-[A-Z0-9]{8}$/);
      expect(view.status).toBe('OPEN');
      expect(view).not.toHaveProperty('playerUid');
      expect(view).not.toHaveProperty('priority');
      const stored = store.get(`Tickets/${view.ticketId}`)!;
      expect(stored.PlayerUid).toBe(player.uid);
      expect(stored.Priority).toBe('NORMAL');
      expect(stored).not.toHaveProperty('TicketId');
    });

    it('từ chối tiêu đề/mô tả quá ngắn và loại yêu cầu sai', async () => {
      await expect(
        service.createTicket(player, { ...validBody, title: 'abc' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.createTicket(player, { ...validBody, description: 'ngắn' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.createTicket(player, { ...validBody, category: 'HACK' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('bắt buộc chọn máy chủ với lỗi game và từ chối mã máy chủ bất thường', async () => {
      await expect(
        service.createTicket(player, { ...validBody, serverId: '' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.createTicket(player, { ...validBody, serverId: '../Users' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.createTicket(player, {
          ...validBody,
          category: 'ACCOUNT',
          serverId: '',
        }),
      ).resolves.toBeDefined();
    });

    it('giới hạn 5 phiếu chưa xử lý xong cho mỗi người chơi', async () => {
      for (let i = 0; i < 5; i++) {
        await service.createTicket(player, validBody);
      }
      await expect(
        service.createTicket(player, validBody),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.createTicket(otherPlayer, validBody),
      ).resolves.toBeDefined();
    });
  });

  describe('tương thích quy tắc Firestore khi dùng token người dùng', () => {
    it('phiếu mới có PlayerUid, Status=OPEN, Priority=NORMAL', async () => {
      const view = await service.createTicket(player, validBody);
      const stored = store.get(`Tickets/${view.ticketId}`)!;
      expect(stored).toMatchObject({
        PlayerUid: player.uid,
        Status: 'OPEN',
        Priority: 'NORMAL',
      });
    });

    it('người chơi trả lời chỉ làm đổi ReplyCount và UpdatedAt của phiếu', async () => {
      const view = await service.createTicket(player, validBody);
      const before = { ...store.get(`Tickets/${view.ticketId}`)! };
      await service.replyAsPlayer(player, view.ticketId, { content: 'Xin chào' });
      const after = store.get(`Tickets/${view.ticketId}`)!;

      const changed = Object.keys({ ...before, ...after }).filter(
        (k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]),
      );
      expect(changed).toContain('ReplyCount');
      expect(changed.every((k) => ['ReplyCount', 'UpdatedAt'].includes(k))).toBe(
        true,
      );
    });

    it('thư trả lời của người chơi có AuthorRole=Player và IsInternal=false', async () => {
      const view = await service.createTicket(player, validBody);
      await service.replyAsPlayer(player, view.ticketId, { content: 'Xin chào' });
      const reply = [...store.entries()].find(([path]) =>
        path.startsWith(`Tickets/${view.ticketId}/Replies/`),
      )![1];
      expect(reply).toMatchObject({ AuthorRole: 'Player', IsInternal: false });
    });
  });

  describe('truy cập phiếu của người chơi', () => {
    it('người chơi đọc phản hồi bằng truy vấn lọc IsInternal=false, nhân sự liệt kê toàn bộ', async () => {
      const t = await service.createTicket(player, validBody);
      await service.replyAsPlayer(player, t.ticketId, { content: 'Xin chào' });

      firebaseMock.listDocuments.mockClear();
      firebaseMock.runQuery.mockClear();
      await service.getMyTicketDetail(player, t.ticketId);
      const repliesQuery = firebaseMock.runQuery.mock.calls.find(
        (c) => c[0] === `Tickets/${t.ticketId}`,
      );
      expect(repliesQuery).toBeDefined();
      expect(JSON.stringify(repliesQuery![1])).toContain('"IsInternal"');
      expect(firebaseMock.listDocuments).not.toHaveBeenCalledWith(
        `Tickets/${t.ticketId}/Replies`,
        expect.anything(),
      );
    });

    it('người chơi chỉ thấy phiếu của mình', async () => {
      await service.createTicket(player, validBody);
      await service.createTicket(otherPlayer, validBody);
      expect(await service.getMyTickets(player)).toHaveLength(1);
    });

    it('trả 404 khi xem phiếu của người khác', async () => {
      const t = await service.createTicket(player, validBody);
      await expect(
        service.getMyTicketDetail(otherPlayer, t.ticketId),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        service.replyAsPlayer(otherPlayer, t.ticketId, { content: 'hi' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('từ chối mã phiếu sai định dạng', async () => {
      await expect(
        service.getMyTicketDetail(player, '../Users/abc'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('Admin điều phối', () => {
    it('chỉ chuyển giao cho Quản Lý có quyền xử lý phiếu', async () => {
      const t = await service.createTicket(player, validBody);
      seedManager(manager.uid);
      seedManager(otherManager.uid, ['support.mail.view']);

      await expect(
        service.assignTicket(admin, t.ticketId, { managerUid: otherManager.uid }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.assignTicket(admin, t.ticketId, { managerUid: 'nobody_uid' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.assignTicket(admin, t.ticketId, {}),
      ).rejects.toBeInstanceOf(BadRequestException);

      const assigned = await service.assignTicket(admin, t.ticketId, {
        managerUid: manager.uid,
        priority: 'URGENT',
      });
      expect(assigned.status).toBe('ASSIGNED');
      expect(assigned.priority).toBe('URGENT');
      expect(assigned.assignedToUid).toBe(manager.uid);
    });

    it('không chuyển giao tài khoản không phải Quản Lý', async () => {
      const t = await service.createTicket(player, validBody);
      store.set('Users/player_uid_2', { Role: 'Player' });
      await expect(
        service.assignTicket(admin, t.ticketId, { managerUid: 'player_uid_2' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('đổi ưu tiên, từ chối giá trị sai và không sửa phiếu đã đóng', async () => {
      const t = await service.createTicket(player, validBody);
      await expect(
        service.setPriority(admin, t.ticketId, 'MEGA'),
      ).rejects.toBeInstanceOf(BadRequestException);
      const updated = await service.setPriority(admin, t.ticketId, 'HIGH');
      expect(updated.priority).toBe('HIGH');

      await service.rejectAsAdmin(admin, t.ticketId, { reason: 'Phiếu spam' });
      await expect(
        service.setPriority(admin, t.ticketId, 'LOW'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('đóng phiếu spam cần lý do', async () => {
      const t = await service.createTicket(player, validBody);
      await expect(
        service.rejectAsAdmin(admin, t.ticketId, { reason: '' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      const closed = await service.rejectAsAdmin(admin, t.ticketId, {
        reason: 'Nội dung trùng lặp',
      });
      expect(closed.status).toBe('REJECTED');
    });

    it('liệt kê Quản Lý khả dụng kèm số phiếu đang xử lý', async () => {
      const t = await service.createTicket(player, validBody);
      seedManager(manager.uid);
      seedManager(otherManager.uid, ['support.mail.view']);
      await service.assignTicket(admin, t.ticketId, { managerUid: manager.uid });

      const list = await service.getAssignableManagers(admin);
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ uid: manager.uid, activeTickets: 1 });
    });

    it('nạp đủ Quản Lý lưu Role chữ thường lẫn chữ hoa, loại tài khoản bị khóa và sắp theo số phiếu đang xử lý', async () => {
      const t = await service.createTicket(player, validBody);
      seedManager(manager.uid, ['support.ticket.process'], 'Manager');
      seedManager(otherManager.uid, ['support.ticket.process'], 'manager');
      seedManager('manager_uid_3', ['support.ticket.process'], 'MANAGER');
      seedManager('manager_banned_1', ['support.ticket.process'], 'manager');
      store.set('Users/manager_banned_1', {
        Role: 'manager',
        Username: 'Banned1',
        IsBanned: true,
      });
      seedManager('manager_banned_2', ['support.ticket.process'], 'Manager');
      store.set('Users/manager_banned_2', {
        Role: 'Manager',
        Username: 'Banned2',
        Status: 'banned',
      });
      seedManager('manager_no_perm', ['support.mail.view'], 'manager');

      await service.assignTicket(admin, t.ticketId, { managerUid: manager.uid });

      const list = await service.getAssignableManagers(admin);
      expect(list.map((m) => m.uid)).toEqual([
        otherManager.uid,
        'manager_uid_3',
        manager.uid,
      ]);
      expect(list[0].activeTickets).toBe(0);
      expect(list[1].activeTickets).toBe(0);
      expect(list[2].activeTickets).toBe(1);
    });

    it('lọc danh sách theo trạng thái và trả thống kê toàn bộ', async () => {
      const a = await service.createTicket(player, validBody);
      await service.createTicket(otherPlayer, validBody);
      await service.rejectAsAdmin(admin, a.ticketId, { reason: 'Không hợp lệ' });

      const res = await service.getAdminTickets(admin, { status: 'OPEN' });
      expect(res.tickets).toHaveLength(1);
      expect(res.stats).toMatchObject({ total: 2, open: 1, rejected: 1 });
    });
  });

  describe('Quản Lý xử lý phiếu', () => {
    let ticketId: string;

    beforeEach(async () => {
      seedManager(manager.uid);
      const t = await service.createTicket(player, validBody);
      ticketId = t.ticketId;
      await service.assignTicket(admin, ticketId, { managerUid: manager.uid });
    });

    it('chỉ Quản Lý được giao mới xem/nhận phiếu', async () => {
      await expect(
        service.getManagerTicketDetail(otherManager, ticketId),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.acceptTicket(otherManager, ticketId),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect((await service.getManagerTickets(otherManager)).tickets).toHaveLength(0);
      expect((await service.getManagerTickets(manager)).tickets).toHaveLength(1);
    });

    it('phải nhận xử lý trước khi đóng phiếu', async () => {
      await expect(
        service.closeTicket(manager, ticketId, {
          resolutionType: 'COMPENSATE',
          resolutionNote: 'Đã đền bù qua thư',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('nhận phiếu rồi đóng với kết quả; người chơi thấy phản hồi nhưng không thấy ghi chú thao tác', async () => {
      await service.acceptTicket(manager, ticketId);
      await expect(
        service.acceptTicket(manager, ticketId),
      ).rejects.toBeInstanceOf(BadRequestException);

      const closed = await service.closeTicket(manager, ticketId, {
        outcome: 'RESOLVED',
        resolutionType: 'COMPENSATE',
        resolutionNote: 'Chúng tôi đã gửi quà đền bù qua hòm thư.',
        actionSummary: 'Gửi 500 Ngọc qua thư cá nhân',
      });
      expect(closed.status).toBe('RESOLVED');
      expect(closed.closedByName).toBe('QuanLy1');

      const { ticket } = await service.getMyTicketDetail(player, ticketId);
      expect(ticket.status).toBe('RESOLVED');
      expect(ticket.resolutionNote).toContain('đền bù');
      expect(ticket).not.toHaveProperty('actionSummary');
      expect(ticket).not.toHaveProperty('assignedToName');
    });

    it('phiếu đã xử lý cần phương án cụ thể, "không ghi nhận" dùng outcome REJECTED', async () => {
      await service.acceptTicket(manager, ticketId);
      await expect(
        service.closeTicket(manager, ticketId, {
          outcome: 'RESOLVED',
          resolutionType: 'NO_ACTION',
          resolutionNote: 'Không có gì',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.closeTicket(manager, ticketId, {
          resolutionType: 'COMPENSATE',
          resolutionNote: '',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      const rejected = await service.closeTicket(manager, ticketId, {
        outcome: 'REJECTED',
        resolutionNote: 'Kiểm tra nhật ký không thấy lỗi.',
      });
      expect(rejected.status).toBe('REJECTED');
      expect(rejected.resolutionType).toBe('NO_ACTION');
    });

    it('không đóng hoặc phản hồi lại phiếu đã đóng', async () => {
      await service.acceptTicket(manager, ticketId);
      await service.closeTicket(manager, ticketId, {
        resolutionType: 'RESTORE',
        resolutionNote: 'Đã khôi phục vật phẩm.',
      });
      await expect(
        service.closeTicket(manager, ticketId, {
          resolutionType: 'RESTORE',
          resolutionNote: 'Đóng lần hai',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.replyAsPlayer(player, ticketId, { content: 'Cảm ơn' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('ghi chú nội bộ chỉ hiển thị cho nhân sự, phản hồi công khai hiển thị cho người chơi', async () => {
      await service.acceptTicket(manager, ticketId);
      await service.replyAsStaff(manager, ticketId, {
        content: 'Ghi chú: nghi ngờ lỗi cường hóa',
        isInternal: true,
      });
      await service.replyAsStaff(manager, ticketId, {
        content: 'Chúng tôi đang kiểm tra giúp bạn.',
      });
      await service.replyAsPlayer(player, ticketId, { content: 'Cảm ơn nhé' });

      const mine = await service.getMyTicketDetail(player, ticketId);
      expect(mine.replies.map((r) => r.content)).toEqual([
        'Chúng tôi đang kiểm tra giúp bạn.',
        'Cảm ơn nhé',
      ]);
      const staff = await service.getManagerTicketDetail(manager, ticketId);
      expect(staff.replies).toHaveLength(3);
      expect(staff.ticket.replyCount).toBe(3);
    });

    it('Quản Lý không được phản hồi phiếu của người khác', async () => {
      await expect(
        service.replyAsStaff(otherManager, ticketId, { content: 'xin chào' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('nhật ký', () => {
    it('ghi nhật ký khi tạo và chuyển giao phiếu, Admin tra cứu được', async () => {
      seedManager(manager.uid);
      const t = await service.createTicket(player, validBody);
      await service.assignTicket(admin, t.ticketId, { managerUid: manager.uid });

      const logs = await service.getTicketLogs(admin, 50);
      expect(logs.map((l) => l.action).sort()).toEqual([
        'ASSIGN_TICKET',
        'CREATE_TICKET',
      ]);
      expect(logs[0].ticketId).toBe(t.ticketId);
    });

    it('không làm hỏng nghiệp vụ khi ghi nhật ký thất bại', async () => {
      firebaseMock.createDocument.mockImplementationOnce(async (coll: string, id: string | null, data: Record<string, unknown>) => {
        const path = `${coll}/${id}`;
        store.set(path, data);
        return { name: path, data };
      });
      firebaseMock.createDocument.mockRejectedValueOnce(new Error('rules'));
      await expect(
        service.createTicket(player, validBody),
      ).resolves.toBeDefined();
    });
  });

  describe('helper', () => {
    const base = (over: Partial<TicketDocument>): TicketDocument => ({
      ticketId: 'TK-AAAAAAAA',
      title: 't',
      category: 'BUG',
      description: 'd',
      attachmentUrls: [],
      serverId: 'sv1',
      playerUid: 'u',
      playerName: 'n',
      characterName: '',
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
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      ...over,
    });

    it('sắp xếp: phiếu đang mở theo ưu tiên rồi cũ nhất, phiếu đã đóng xuống cuối', () => {
      const list = sortTicketsForStaff([
        base({ ticketId: 'TK-CLOSED00', status: 'RESOLVED' }),
        base({ ticketId: 'TK-NORMALNEW', createdAt: '2026-02-01T00:00:00.000Z' }),
        base({ ticketId: 'TK-NORMALOLD' }),
        base({ ticketId: 'TK-URGENT00', priority: 'URGENT' }),
      ]);
      expect(list.map((t) => t.ticketId)).toEqual([
        'TK-URGENT00',
        'TK-NORMALOLD',
        'TK-NORMALNEW',
        'TK-CLOSED00',
      ]);
    });

    it('thống kê chỉ đếm khẩn cấp với phiếu chưa đóng', () => {
      const stats = computeTicketStats([
        base({ priority: 'URGENT' }),
        base({ priority: 'URGENT', status: 'RESOLVED' }),
        base({ status: 'PROCESSING' }),
      ]);
      expect(stats).toMatchObject({
        total: 3,
        open: 1,
        processing: 1,
        resolved: 1,
        urgent: 1,
      });
    });

    it('toPlayerTicketView loại bỏ trường nội bộ', () => {
      const view = toPlayerTicketView(
        base({ actionSummary: 'x', assignedToUid: 'm', priority: 'HIGH' }),
      );
      expect(Object.keys(view)).not.toEqual(
        expect.arrayContaining(['playerUid', 'assignedToUid', 'actionSummary', 'priority']),
      );
    });
  });
});

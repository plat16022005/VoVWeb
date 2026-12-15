import { ForbiddenException } from '@nestjs/common';
import { GachaFirebaseService } from '../gacha/gacha-firebase.service.js';
import { GachaR2Service } from '../gacha/gacha-r2.service.js';
import type { AuthenticatedOperator } from '../gacha/gacha.types.js';
import { WebGameController } from './web-game.controller.js';
import { WebGameService } from './web-game.service.js';

describe('WebGameService & WebGameController', () => {
  const adminOperator: AuthenticatedOperator = {
    uid: 'admin-1',
    email: 'admin@veyra.io',
    username: 'AdminVeyra',
    role: 'Admin',
    permissions: [],
    authTokenForFirestore: 'admin-token',
  };

  function createMocks() {
    const r2 = {
      createWebGameUploadBatch: vi.fn().mockReturnValue({
        buildId: '1797000000000_abcdef123456',
        indexUrl: 'https://cdn.test/web-game/1797000000000_abcdef123456/index.html',
        files: [],
      }),
      activateWebGameBuild: vi.fn().mockResolvedValue({
        buildId: '1797000000000_abcdef123456',
        indexUrl: 'https://cdn.test/web-game/1797000000000_abcdef123456/index.html',
        uploadedAt: '2026-12-15T03:00:00.000Z',
        fileCount: 6,
        totalSizeBytes: 2048,
        updatedBy: 'AdminVeyra',
      }),
      getActiveWebGameBuild: vi.fn().mockResolvedValue(null),
      listWebGameBuilds: vi.fn().mockResolvedValue([]),
    };

    const firebase = {
      authorizeOperator: vi.fn().mockResolvedValue(adminOperator),
      createDocument: vi.fn().mockResolvedValue({ name: 'Logs/WebGame/Activities/log_1' }),
      runQuery: vi.fn().mockResolvedValue([]),
      extractDocId: vi.fn((name: string) => name.split('/').pop() || ''),
      docToObject: vi.fn((doc: { data?: Record<string, unknown> }) => doc.data ?? {}),
    };

    const service = new WebGameService(
      r2 as unknown as GachaR2Service,
      firebase as unknown as GachaFirebaseService,
    );
    const controller = new WebGameController(
      firebase as unknown as GachaFirebaseService,
      service,
    );

    return { r2, firebase, service, controller };
  }

  it('tạo phiên tải lên qua R2 và ghi Audit Log CREATE_UPLOAD_SESSION', async () => {
    const { r2, firebase, service } = createMocks();
    const files = [
      { path: 'index.html', size: 1200 },
      { path: 'Build/game.data.br', size: 8000 },
    ];

    const result = await service.createUploadSession(adminOperator, files);

    expect(result.buildId).toBe('1797000000000_abcdef123456');
    expect(r2.createWebGameUploadBatch).toHaveBeenCalledWith(files);
    expect(firebase.createDocument).toHaveBeenCalledWith(
      'Logs/WebGame/Activities',
      null,
      expect.objectContaining({
        action: 'CREATE_UPLOAD_SESSION',
        buildId: '1797000000000_abcdef123456',
        fileCount: 2,
        totalSizeBytes: 9200,
        performedBy: 'admin@veyra.io',
      }),
      'admin-token',
    );
  });

  it('vẫn tạo phiên tải lên thành công ngay cả khi ghi Firestore log thất bại', async () => {
    const { firebase, service } = createMocks();
    firebase.createDocument.mockRejectedValueOnce(new Error('Rules denied'));

    const res = await service.createUploadSession(adminOperator, [
      { path: 'index.html', size: 512 },
    ]);

    expect(res.buildId).toBe('1797000000000_abcdef123456');
  });

  it('kích hoạt bản build mới kèm previousBuildId và ghi Audit Log ACTIVATE_BUILD', async () => {
    const { r2, firebase, service } = createMocks();
    r2.getActiveWebGameBuild.mockResolvedValueOnce({
      buildId: '1796000000000_000000000001',
    });

    const manifest = await service.activateBuild(adminOperator, {
      buildId: '1797000000000_abcdef123456',
      indexUrl: 'https://cdn.test/web-game/1797000000000_abcdef123456/index.html',
      fileCount: 6,
      totalSizeBytes: 2048,
    });

    expect(manifest.buildId).toBe('1797000000000_abcdef123456');
    expect(r2.activateWebGameBuild).toHaveBeenCalledWith({
      buildId: '1797000000000_abcdef123456',
      indexUrl: 'https://cdn.test/web-game/1797000000000_abcdef123456/index.html',
      fileCount: 6,
      totalSizeBytes: 2048,
      updatedBy: 'AdminVeyra',
    });
    expect(firebase.createDocument).toHaveBeenCalledWith(
      'Logs/WebGame/Activities',
      null,
      expect.objectContaining({
        action: 'ACTIVATE_BUILD',
        buildId: '1797000000000_abcdef123456',
        previousBuildId: '1796000000000_000000000001',
        fileCount: 6,
        totalSizeBytes: 2048,
        performedBy: 'admin@veyra.io',
      }),
      'admin-token',
    );
  });

  it('gộp Audit Log mới với các bản build lịch sử từ các tuần trước, khử trùng lặp và đánh dấu bản đang phát hành', async () => {
    const { r2, firebase, service } = createMocks();

    firebase.runQuery.mockResolvedValueOnce([
      {
        name: 'projects/vov/databases/(default)/documents/Logs/WebGame/Activities/log_new',
        data: {
          action: 'ACTIVATE_BUILD',
          actionTitle: 'Phát hành bản build WebGL mới',
          buildId: '1797000000000_abcdef123456',
          fileCount: 6,
          totalSizeBytes: 2048,
          details: 'Phát hành bản mới',
          performedBy: 'admin@veyra.io',
          timestamp: 1797000000500,
          createdAt: '2026-12-15T03:00:00.500Z',
        },
      },
    ]);

    r2.getActiveWebGameBuild.mockResolvedValueOnce({
      buildId: '1796000000000_111111111111',
      updatedBy: 'AdminCu',
    });

    r2.listWebGameBuilds.mockResolvedValueOnce([
      {
        buildId: '1797000000000_abcdef123456',
        uploadedAt: '2026-12-15T03:00:00.000Z',
        timestamp: 1797000000000,
        fileCount: 6,
        totalSizeBytes: 2048,
        hasIndexHtml: true,
      },
      {
        buildId: '1796000000000_111111111111',
        uploadedAt: '2026-12-03T10:00:00.000Z',
        timestamp: 1796000000000,
        fileCount: 12,
        totalSizeBytes: 5_242_880,
        hasIndexHtml: true,
      },
      {
        buildId: '1795000000000_222222222222',
        uploadedAt: '2026-11-22T09:00:00.000Z',
        timestamp: 1795000000000,
        fileCount: 4,
        totalSizeBytes: 1024,
        hasIndexHtml: false,
      },
    ]);

    const logs = await service.getLogs(adminOperator, { limit: 50 });

    // Khử trùng lặp buildId '1797000000000_abcdef123456' -> còn 1 audit log + 2 historical logs
    expect(logs).toHaveLength(3);
    expect(logs[0]).toMatchObject({
      id: 'log_new',
      action: 'ACTIVATE_BUILD',
      source: 'audit',
      isActive: false,
    });
    expect(logs[1]).toMatchObject({
      id: 'hist_1796000000000_111111111111',
      action: 'HISTORICAL_BUILD',
      source: 'history',
      isActive: true,
      hasIndexHtml: true,
      performedBy: 'AdminCu',
      fileCount: 12,
    });
    expect(logs[2]).toMatchObject({
      id: 'hist_1795000000000_222222222222',
      action: 'HISTORICAL_BUILD',
      actionTitle: 'Phiên tải chưa hoàn tất (trước đây)',
      source: 'history',
      isActive: false,
      hasIndexHtml: false,
    });
  });

  it('vẫn trả về Audit Log nếu quét danh sách lưu trữ thất bại', async () => {
    const { r2, firebase, service } = createMocks();
    r2.listWebGameBuilds.mockRejectedValueOnce(new Error('Storage timeout'));
    firebase.runQuery.mockResolvedValueOnce([
      {
        name: 'Logs/WebGame/Activities/l1',
        data: {
          action: 'ACTIVATE_BUILD',
          actionTitle: 'Phát hành bản build WebGL mới',
          buildId: '1797000000000_abcdef123456',
          fileCount: 6,
          totalSizeBytes: 2048,
          performedBy: 'admin@veyra.io',
          timestamp: 1797000000500,
        },
      },
    ]);

    const logs = await service.getLogs(adminOperator, { forceRefresh: true });
    expect(logs).toHaveLength(1);
    expect(logs[0].action).toBe('ACTIVATE_BUILD');
  });

  it('WebGameController ép quyền adminOnly trên upload-session, activate và logs', async () => {
    const { firebase, controller } = createMocks();
    firebase.authorizeOperator.mockRejectedValue(new ForbiddenException('Denied'));

    await expect(
      controller.createUploadSession('Bearer t', { files: [] }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      controller.activateBuild('Bearer t', {}),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      controller.getLogs('Bearer t', '50', 'true'),
    ).rejects.toThrow(ForbiddenException);

    expect(firebase.authorizeOperator).toHaveBeenCalledTimes(3);
    for (const call of firebase.authorizeOperator.mock.calls) {
      expect(call[1]).toEqual({ adminOnly: true });
    }
  });
});

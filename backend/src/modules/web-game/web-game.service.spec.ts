import { BadRequestException, ForbiddenException } from '@nestjs/common';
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
      createTrailerVideoPresignUrl: vi.fn().mockReturnValue({
        uploadUrl: 'https://r2.test/put-trailer',
        publicUrl: 'https://cdn.test/trailers/trailer_1.mp4',
        key: 'trailers/trailer_1.mp4',
        contentType: 'video/mp4',
        expiresInSeconds: 900,
      }),
      deleteTrailerObjectByUrl: vi.fn().mockResolvedValue(true),
    };

    const firebase = {
      authorizeOperator: vi.fn().mockResolvedValue(adminOperator),
      getDocument: vi.fn().mockResolvedValue(null),
      commitWrites: vi.fn().mockResolvedValue(undefined),
      fullDocumentName: vi.fn(
        (docPath: string) =>
          `projects/valkyria-of-verya/databases/(default)/documents/${docPath}`,
      ),
      objectToFields: vi.fn((obj: Record<string, unknown>) => obj),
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

  it('WebGameController ép quyền adminOnly trên upload-session, activate, logs, release-config và trailer-upload-url', async () => {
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
    await expect(
      controller.updateReleaseConfig('Bearer t', {}),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      controller.createTrailerUploadUrl('Bearer t', {}),
    ).rejects.toThrow(ForbiddenException);

    expect(firebase.authorizeOperator).toHaveBeenCalledTimes(5);
    for (const call of firebase.authorizeOperator.mock.calls) {
      expect(call[1]).toEqual({ adminOnly: true });
    }
  });

  it('đọc và cập nhật link tải PC/Android & Trailer từ SystemConfig/gameInfo, xóa video cũ khi thay mới và ghi Audit Log', async () => {
    const { r2, firebase, service } = createMocks();

    // 1. Trả về mặc định nếu SystemConfig/gameInfo chưa tồn tại
    const defaults = await service.getReleaseConfig();
    expect(defaults.gameTitle).toBe('Valkyria of Veyra');
    expect(defaults.downloadPcUrl).toBe('');

    // 2. Đọc config đã lưu có sẵn trailer cũ
    firebase.getDocument.mockResolvedValueOnce({
      name: 'SystemConfig/gameInfo',
      data: {
        currentVersion: 'v1.0.5',
        downloadPcUrl: 'https://cdn.test/pc-v1.exe',
        trailerUrl: 'https://cdn.test/trailers/old.mp4',
      },
    });
    const loaded = await service.getReleaseConfig(true);
    expect(loaded.currentVersion).toBe('v1.0.5');
    expect(loaded.downloadPcUrl).toBe('https://cdn.test/pc-v1.exe');

    // 3. Từ chối URL độc hại
    await expect(
      service.updateReleaseConfig(adminOperator, {
        downloadPcUrl: 'javascript:alert(1)',
      }),
    ).rejects.toThrow(BadRequestException);

    // 4. Cập nhật link tải PC, Android & Trailer mới
    firebase.getDocument.mockResolvedValueOnce({
      name: 'SystemConfig/gameInfo',
      data: {
        trailerUrl: 'https://cdn.test/trailers/old.mp4',
      },
    });
    const updated = await service.updateReleaseConfig(adminOperator, {
      currentVersion: 'v1.0.6',
      downloadPcUrl: 'https://cdn.test/VoV-PC-v1.0.6.exe',
      downloadAndroidUrl: 'https://cdn.test/VoV-Android-v1.0.6.apk',
      trailerUrl: 'https://cdn.test/trailers/new.mp4',
      trailerTitle: 'Trailer Phiên Bản 1.0.6',
    });

    expect(updated.downloadPcUrl).toBe('https://cdn.test/VoV-PC-v1.0.6.exe');
    expect(updated.downloadAndroidUrl).toBe(
      'https://cdn.test/VoV-Android-v1.0.6.apk',
    );
    expect(updated.trailerUrl).toBe('https://cdn.test/trailers/new.mp4');
    expect(firebase.commitWrites).toHaveBeenCalledTimes(1);
    expect(r2.deleteTrailerObjectByUrl).toHaveBeenCalledWith(
      'https://cdn.test/trailers/old.mp4',
    );
    expect(firebase.createDocument).toHaveBeenCalledWith(
      'Logs/WebGame/Activities',
      null,
      expect.objectContaining({
        action: 'UPDATE_RELEASE_CONFIG',
        performedBy: 'admin@veyra.io',
      }),
      'admin-token',
    );
  });

  it('cấp link upload video trailer qua R2', () => {
    const { r2, service } = createMocks();
    const res = service.createTrailerUploadUrl({
      fileName: 'pv.mp4',
      contentType: 'video/mp4',
      fileSize: 2048000,
    });
    expect(r2.createTrailerVideoPresignUrl).toHaveBeenCalledWith({
      fileName: 'pv.mp4',
      contentType: 'video/mp4',
      fileSize: 2048000,
    });
    expect(res.publicUrl).toBe('https://cdn.test/trailers/trailer_1.mp4');
  });

  it('đồng bộ Version và MinSupportedVersion sang GameInfo/Information khi bật forceUpdate, và giữ nguyên phần còn lại với updateMask', async () => {
    const { firebase, service } = createMocks();
    firebase.getDocument.mockResolvedValueOnce({
      name: 'SystemConfig/gameInfo',
      data: {
        currentVersion: 'v1.0.0',
        forceUpdate: false,
      },
    });

    const updated = await service.updateReleaseConfig(adminOperator, {
      currentVersion: 'v1.0.6',
      forceUpdate: true,
    });

    expect(updated.forceUpdate).toBe(true);
    expect(firebase.commitWrites).toHaveBeenCalledTimes(1);
    const writes = firebase.commitWrites.mock.calls[0][0];
    expect(writes).toHaveLength(2);
    expect(writes[0].update.name).toContain('/SystemConfig/gameInfo');
    expect(writes[1]).toEqual({
      update: {
        name: 'projects/valkyria-of-verya/databases/(default)/documents/GameInfo/Information',
        fields: {
          Version: '1.0.6',
          MinSupportedVersion: '1.0.6',
        },
      },
      updateMask: {
        fieldPaths: ['Version', 'MinSupportedVersion'],
      },
    });
  });

  it('mở khóa MinSupportedVersion về 1.0.0 khi tắt forceUpdate, và chỉ cập nhật Version khi forceUpdate vốn đang tắt', async () => {
    const { firebase, service } = createMocks();

    // Tắt forceUpdate từ trạng thái đang bật
    firebase.getDocument.mockResolvedValueOnce({
      name: 'SystemConfig/gameInfo',
      data: {
        currentVersion: 'v1.0.6',
        forceUpdate: true,
      },
    });
    await service.updateReleaseConfig(adminOperator, {
      currentVersion: 'v1.0.6',
      forceUpdate: false,
    });

    const disableWrites = firebase.commitWrites.mock.calls[0][0];
    expect(disableWrites[1]).toEqual({
      update: {
        name: 'projects/valkyria-of-verya/databases/(default)/documents/GameInfo/Information',
        fields: {
          Version: '1.0.6',
          MinSupportedVersion: '1.0.0',
        },
      },
      updateMask: {
        fieldPaths: ['Version', 'MinSupportedVersion'],
      },
    });

    // Lưu bình thường khi forceUpdate vốn đang tắt -> chỉ cập nhật Version
    firebase.getDocument.mockResolvedValueOnce({
      name: 'SystemConfig/gameInfo',
      data: {
        currentVersion: 'v1.0.6',
        forceUpdate: false,
      },
    });
    await service.updateReleaseConfig(adminOperator, {
      currentVersion: 'v1.0.7',
      forceUpdate: false,
    });

    const normalWrites = firebase.commitWrites.mock.calls[1][0];
    expect(normalWrites[1]).toEqual({
      update: {
        name: 'projects/valkyria-of-verya/databases/(default)/documents/GameInfo/Information',
        fields: {
          Version: '1.0.7',
        },
      },
      updateMask: {
        fieldPaths: ['Version'],
      },
    });
  });

  it('từ chối bật forceUpdate nếu phiên bản không đúng định dạng số và không ghi Firestore', async () => {
    const { firebase, service } = createMocks();
    firebase.getDocument.mockResolvedValueOnce({
      name: 'SystemConfig/gameInfo',
      data: {
        currentVersion: 'v1.0.0',
        forceUpdate: false,
      },
    });

    await expect(
      service.updateReleaseConfig(adminOperator, {
        currentVersion: 'invalid-ver',
        forceUpdate: true,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(firebase.commitWrites).not.toHaveBeenCalled();
  });
});

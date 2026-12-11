import { WebGameService } from './web-game.service.js';

describe('WebGameService', () => {
  it('creates an upload session through the R2 uploader', () => {
    const r2 = {
      createWebGameUploadBatch: vi.fn().mockReturnValue({ buildId: 'build' }),
      activateWebGameBuild: vi.fn(),
      getActiveWebGameBuild: vi.fn(),
    };
    const service = new WebGameService(r2 as never);
    const files = [{ path: 'index.html', size: 10 }];

    expect(service.createUploadSession(files)).toEqual({ buildId: 'build' });
    expect(r2.createWebGameUploadBatch).toHaveBeenCalledWith(files);
  });

  it('attributes an activated build to the authenticated admin', () => {
    const r2 = {
      createWebGameUploadBatch: vi.fn(),
      activateWebGameBuild: vi.fn().mockResolvedValue({ buildId: 'build' }),
      getActiveWebGameBuild: vi.fn(),
    };
    const service = new WebGameService(r2 as never);
    const operator = { username: 'admin-name' } as never;

    void service.activateBuild(operator, {
      buildId: 'build',
      indexUrl: 'https://cdn.test/index.html',
      fileCount: 6,
      totalSizeBytes: 100,
    });

    expect(r2.activateWebGameBuild).toHaveBeenCalledWith({
      buildId: 'build',
      indexUrl: 'https://cdn.test/index.html',
      fileCount: 6,
      totalSizeBytes: 100,
      updatedBy: 'admin-name',
    });
  });
});

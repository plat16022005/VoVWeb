import { Injectable } from '@nestjs/common';
import { GachaR2Service } from '../gacha/gacha-r2.service.js';
import type { AuthenticatedOperator } from '../gacha/gacha.types.js';

@Injectable()
export class WebGameService {
  constructor(
    private readonly r2: GachaR2Service,
  ) {}

  createUploadSession(
    files: Array<{ path: string; size: number }>,
  ) {
    return this.r2.createWebGameUploadBatch(files);
  }

  activateBuild(
    operator: AuthenticatedOperator,
    body: Record<string, unknown>,
  ) {
    const buildId = typeof body.buildId === 'string' ? body.buildId : '';
    const indexUrl = typeof body.indexUrl === 'string' ? body.indexUrl : '';
    const fileCount = typeof body.fileCount === 'number' ? body.fileCount : Number.NaN;
    const totalSizeBytes = typeof body.totalSizeBytes === 'number' ? body.totalSizeBytes : Number.NaN;
    return this.r2.activateWebGameBuild({
      buildId,
      indexUrl,
      fileCount,
      totalSizeBytes,
      updatedBy: operator.username,
    });
  }

  getActiveBuild() {
    return this.r2.getActiveWebGameBuild();
  }
}

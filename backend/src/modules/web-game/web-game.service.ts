import { Injectable, Logger } from '@nestjs/common';
import { GachaFirebaseService } from '../gacha/gacha-firebase.service.js';
import {
  GachaR2Service,
  WebGameStoredBuildSummary,
} from '../gacha/gacha-r2.service.js';
import type { AuthenticatedOperator } from '../gacha/gacha.types.js';
import type {
  WebGameActivityLog,
  WebGameLogAction,
} from './web-game.types.js';

const LOGS_PARENT_PATH = 'Logs/WebGame';
const LOGS_COLLECTION_PATH = 'Logs/WebGame/Activities';
const STORED_BUILDS_CACHE_TTL_MS = 60_000;

function formatOperatorLabel(operator: AuthenticatedOperator): string {
  return operator.email || operator.username || 'Admin';
}

function formatBytesReadable(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function toTimestampMs(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    const asNum = Number(val);
    if (Number.isFinite(asNum) && asNum > 0) return asNum;
    const parsed = Date.parse(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function asString(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function asNonNegativeInt(val: unknown, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

function normalizeLogAction(val: unknown): WebGameLogAction {
  if (
    val === 'CREATE_UPLOAD_SESSION' ||
    val === 'ACTIVATE_BUILD' ||
    val === 'HISTORICAL_BUILD'
  ) {
    return val;
  }
  return 'ACTIVATE_BUILD';
}

@Injectable()
export class WebGameService {
  private readonly logger = new Logger(WebGameService.name);
  private cachedStoredBuilds: {
    expiresAt: number;
    items: WebGameStoredBuildSummary[];
  } | null = null;

  constructor(
    private readonly r2: GachaR2Service,
    private readonly firebase: GachaFirebaseService,
  ) {}

  private async writeActivityLog(
    operator: AuthenticatedOperator,
    payload: {
      action: WebGameLogAction;
      actionTitle: string;
      buildId: string;
      fileCount: number;
      totalSizeBytes: number;
      previousBuildId?: string;
      details: string;
    },
  ): Promise<void> {
    const now = new Date();
    const record: Record<string, unknown> = {
      action: payload.action,
      actionTitle: payload.actionTitle,
      buildId: payload.buildId,
      fileCount: payload.fileCount,
      totalSizeBytes: payload.totalSizeBytes,
      details: payload.details,
      performedBy: formatOperatorLabel(operator),
      performedByName: operator.username || formatOperatorLabel(operator),
      timestamp: now.getTime(),
      createdAt: now.toISOString(),
    };
    if (payload.previousBuildId) {
      record.previousBuildId = payload.previousBuildId;
    }

    try {
      await this.firebase.createDocument(
        LOGS_COLLECTION_PATH,
        null,
        record,
        operator.authTokenForFirestore,
      );
    } catch (err) {
      this.logger.warn(
        `Không thể ghi nhật ký WebGL (${payload.action}): ${
          err instanceof Error ? err.message : 'unknown error'
        }`,
      );
    }
  }

  async createUploadSession(
    operator: AuthenticatedOperator,
    files: Array<{ path: string; size: number }>,
  ) {
    const batch = this.r2.createWebGameUploadBatch(files);
    this.cachedStoredBuilds = null;

    const totalSizeBytes = Array.isArray(files)
      ? files.reduce((sum, file) => {
          const size = Number(file?.size ?? 0);
          return sum + (Number.isFinite(size) && size > 0 ? Math.round(size) : 0);
        }, 0)
      : 0;

    await this.writeActivityLog(operator, {
      action: 'CREATE_UPLOAD_SESSION',
      actionTitle: 'Khởi tạo phiên tải bản build WebGL',
      buildId: batch.buildId,
      fileCount: files.length,
      totalSizeBytes,
      details: `Chuẩn bị tải lên ${files.length.toLocaleString('vi-VN')} tệp (${formatBytesReadable(totalSizeBytes)}).`,
    });

    return batch;
  }

  async activateBuild(
    operator: AuthenticatedOperator,
    body: Record<string, unknown>,
  ) {
    const buildId = typeof body.buildId === 'string' ? body.buildId : '';
    const indexUrl = typeof body.indexUrl === 'string' ? body.indexUrl : '';
    const fileCount =
      typeof body.fileCount === 'number' ? body.fileCount : Number.NaN;
    const totalSizeBytes =
      typeof body.totalSizeBytes === 'number' ? body.totalSizeBytes : Number.NaN;

    let previousBuildId: string | undefined;
    try {
      const currentActive = await this.r2.getActiveWebGameBuild();
      if (currentActive && typeof currentActive.buildId === 'string') {
        previousBuildId = currentActive.buildId;
      }
    } catch {
      previousBuildId = undefined;
    }

    const manifest = await this.r2.activateWebGameBuild({
      buildId,
      indexUrl,
      fileCount,
      totalSizeBytes,
      updatedBy: operator.username,
    });
    this.cachedStoredBuilds = null;

    await this.writeActivityLog(operator, {
      action: 'ACTIVATE_BUILD',
      actionTitle: 'Phát hành bản build WebGL mới',
      buildId: manifest.buildId,
      fileCount: manifest.fileCount,
      totalSizeBytes: manifest.totalSizeBytes,
      previousBuildId,
      details: `Phát hành bản build mới gồm ${manifest.fileCount.toLocaleString('vi-VN')} tệp (${formatBytesReadable(manifest.totalSizeBytes)})${
        previousBuildId && previousBuildId !== manifest.buildId
          ? ', thay thế bản đang chạy trước đó'
          : ''
      }.`,
    });

    return manifest;
  }

  getActiveBuild() {
    return this.r2.getActiveWebGameBuild();
  }

  private async getStoredBuildsCached(
    forceRefresh: boolean,
  ): Promise<WebGameStoredBuildSummary[]> {
    const now = Date.now();
    if (
      !forceRefresh &&
      this.cachedStoredBuilds &&
      this.cachedStoredBuilds.expiresAt > now
    ) {
      return this.cachedStoredBuilds.items;
    }

    const items = await this.r2.listWebGameBuilds();
    this.cachedStoredBuilds = {
      expiresAt: now + STORED_BUILDS_CACHE_TTL_MS,
      items,
    };
    return items;
  }

  async getLogs(
    operator: AuthenticatedOperator,
    options?: { limit?: number; forceRefresh?: boolean },
  ): Promise<WebGameActivityLog[]> {
    const safeLimit = Math.min(
      Math.max(1, Math.trunc(options?.limit ?? 100) || 100),
      200,
    );
    const forceRefresh = Boolean(options?.forceRefresh);

    const [auditDocs, activeBuild, storedBuilds] = await Promise.all([
      this.firebase
        .runQuery(
          LOGS_PARENT_PATH,
          {
            from: [{ collectionId: 'Activities' }],
            orderBy: [
              {
                field: { fieldPath: 'timestamp' },
                direction: 'DESCENDING',
              },
            ],
            limit: safeLimit,
          },
          operator.authTokenForFirestore,
        )
        .catch((err) => {
          this.logger.warn(
            `Không thể đọc nhật ký Firestore WebGL: ${
              err instanceof Error ? err.message : 'unknown error'
            }`,
          );
          return [];
        }),
      this.r2.getActiveWebGameBuild().catch(() => null),
      this.getStoredBuildsCached(forceRefresh).catch((err) => {
        this.logger.warn(
          `Không thể quét lịch sử bản build WebGL từ kho lưu trữ: ${
            err instanceof Error ? err.message : 'unknown error'
          }`,
        );
        return [];
      }),
    ]);

    const activeBuildId =
      activeBuild && typeof activeBuild.buildId === 'string'
        ? activeBuild.buildId
        : '';
    const activeUpdatedBy =
      activeBuild && typeof activeBuild.updatedBy === 'string'
        ? activeBuild.updatedBy.trim()
        : '';

    const storedById = new Map(storedBuilds.map((b) => [b.buildId, b]));
    let activeMarkedInAudit = false;

    const auditLogs: WebGameActivityLog[] = auditDocs.map((doc) => {
      const id = this.firebase.extractDocId(doc.name);
      const data = this.firebase.docToObject(doc);
      const ts = toTimestampMs(data.timestamp);
      const action = normalizeLogAction(data.action);
      const buildId = asString(data.buildId);
      const storedMatch = buildId ? storedById.get(buildId) : undefined;
      let isActive = false;
      if (
        !activeMarkedInAudit &&
        action === 'ACTIVATE_BUILD' &&
        activeBuildId &&
        buildId === activeBuildId
      ) {
        isActive = true;
        activeMarkedInAudit = true;
      }

      return {
        id,
        action,
        actionTitle: asString(
          data.actionTitle,
          action === 'CREATE_UPLOAD_SESSION'
            ? 'Khởi tạo phiên tải bản build WebGL'
            : 'Phát hành bản build WebGL mới',
        ),
        buildId,
        fileCount: asNonNegativeInt(
          data.fileCount,
          storedMatch?.fileCount ?? 0,
        ),
        totalSizeBytes: asNonNegativeInt(
          data.totalSizeBytes,
          storedMatch?.totalSizeBytes ?? 0,
        ),
        isActive,
        hasIndexHtml: storedMatch ? storedMatch.hasIndexHtml : true,
        previousBuildId: asString(data.previousBuildId) || undefined,
        source: 'audit',
        details: asString(data.details),
        performedBy: asString(data.performedBy, 'Hệ thống'),
        performedByName: asString(data.performedByName) || undefined,
        timestamp: ts,
        createdAt:
          asString(data.createdAt) || (ts ? new Date(ts).toISOString() : ''),
      };
    });

    const loggedBuildIds = new Set(
      auditLogs.map((item) => item.buildId).filter((id) => Boolean(id)),
    );

    const historicalLogs: WebGameActivityLog[] = storedBuilds
      .filter((stored) => !loggedBuildIds.has(stored.buildId))
      .map((stored) => {
        const isActive = Boolean(
          activeBuildId && stored.buildId === activeBuildId,
        );
        const statusNote = isActive
          ? ' — Hiện đang phát hành'
          : stored.hasIndexHtml
            ? ''
            : ' — Thiếu trang khởi chạy';

        return {
          id: `hist_${stored.buildId}`,
          action: 'HISTORICAL_BUILD',
          actionTitle: stored.hasIndexHtml
            ? 'Bản build đã tải lên trước đây'
            : 'Phiên tải chưa hoàn tất (trước đây)',
          buildId: stored.buildId,
          fileCount: stored.fileCount,
          totalSizeBytes: stored.totalSizeBytes,
          isActive,
          hasIndexHtml: stored.hasIndexHtml,
          source: 'history',
          details: `Khôi phục tự động từ kho lưu trữ bản build (${stored.fileCount.toLocaleString('vi-VN')} tệp · ${formatBytesReadable(stored.totalSizeBytes)})${statusNote}.`,
          performedBy:
            isActive && activeUpdatedBy
              ? activeUpdatedBy
              : 'Quản Trị Viên (Lịch sử trước khi bật nhật ký)',
          timestamp: stored.timestamp,
          createdAt: stored.uploadedAt,
        };
      });

    return [...auditLogs, ...historicalLogs]
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
      .slice(0, safeLimit);
  }
}

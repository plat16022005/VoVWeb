import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  type FirestoreBatchWrite,
  GachaFirebaseService,
} from '../gacha/gacha-firebase.service.js';
import {
  GachaR2Service,
  WebGameStoredBuildSummary,
} from '../gacha/gacha-r2.service.js';
import type { AuthenticatedOperator } from '../gacha/gacha.types.js';
import type {
  GameReleaseConfig,
  WebGameActivityLog,
  WebGameLogAction,
} from './web-game.types.js';

const LOGS_PARENT_PATH = 'Logs/WebGame';
const LOGS_COLLECTION_PATH = 'Logs/WebGame/Activities';
const GAME_INFO_DOC_PATH = 'SystemConfig/gameInfo';
const UNITY_GAME_INFO_DOC_PATH = 'GameInfo/Information';
const DEFAULT_MIN_SUPPORTED_VERSION = '1.0.0';
const STORED_BUILDS_CACHE_TTL_MS = 60_000;
const RELEASE_CONFIG_CACHE_TTL_MS = 30_000;

const DEFAULT_RELEASE_CONFIG: GameReleaseConfig = {
  gameTitle: 'Valkyria of Veyra',
  slogan:
    'Khám phá đại lục Veyra huyền bí, sát cánh chiến đấu cùng các Valkyria kiêu hùng.',
  currentVersion: 'v1.0.4',
  unityBuild: 'v1.0.4 - Build #142',
  forceUpdate: false,
  downloadPcUrl: '',
  downloadAndroidUrl: '',
  downloadIosUrl: '',
  trailerUrl: '',
  trailerTitle: 'TRAILER CHÍNH THỨC: VALKYRIA OF VEYRA',
  trailerDescription:
    'Sát cánh cùng các nữ chiến binh Valkyria trong các trận chiến chiến thuật theo lượt (Turn-Based RPG) đỉnh cao.',
  discordUrl: '',
  facebookUrl: '',
  youtubeUrl: '',
  updatedBy: '',
  updatedAt: '',
};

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
    val === 'HISTORICAL_BUILD' ||
    val === 'UPDATE_RELEASE_CONFIG'
  ) {
    return val;
  }
  return 'ACTIVATE_BUILD';
}

function validateOptionalHttpUrl(raw: unknown, fieldLabel: string): string {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') {
    throw new BadRequestException(`${fieldLabel} không đúng định dạng.`);
  }
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 2048) {
    throw new BadRequestException(`${fieldLabel} quá dài (tối đa 2048 ký tự).`);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Unsupported protocol');
    }
    return trimmed;
  } catch {
    throw new BadRequestException(
      `${fieldLabel} không hợp lệ. Vui lòng nhập đường dẫn bắt đầu bằng https:// hoặc http://.`,
    );
  }
}

function normalizeShortText(
  raw: unknown,
  fallback: string,
  maxLength: number,
): string {
  if (typeof raw !== 'string') return fallback;
  return raw.trim().slice(0, maxLength);
}

/**
 * Chuẩn hóa chuỗi phiên bản sang định dạng số tương thích System.Version trong Unity C# (VD: "v1.0.4" -> "1.0.4").
 */
export function normalizeUnityVersion(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^v/i, '').trim();
  if (!cleaned) return null;
  const match = /^(\d+)\.(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[\s\-+].*)?$/.exec(
    cleaned,
  );
  if (!match) return null;
  const major = String(Number(match[1]));
  const minor = String(Number(match[2]));
  const patch = match[3] !== undefined ? String(Number(match[3])) : '0';
  if (match[4] !== undefined) {
    return `${major}.${minor}.${patch}.${String(Number(match[4]))}`;
  }
  return `${major}.${minor}.${patch}`;
}

@Injectable()
export class WebGameService {
  private readonly logger = new Logger(WebGameService.name);
  private cachedStoredBuilds: {
    expiresAt: number;
    items: WebGameStoredBuildSummary[];
  } | null = null;
  private cachedReleaseConfig: {
    expiresAt: number;
    data: GameReleaseConfig;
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

  async getReleaseConfig(forceRefresh = false): Promise<GameReleaseConfig> {
    const now = Date.now();
    if (
      !forceRefresh &&
      this.cachedReleaseConfig &&
      this.cachedReleaseConfig.expiresAt > now
    ) {
      return this.cachedReleaseConfig.data;
    }

    try {
      const doc = await this.firebase.getDocument(GAME_INFO_DOC_PATH, '');
      if (!doc) {
        this.cachedReleaseConfig = {
          expiresAt: now + RELEASE_CONFIG_CACHE_TTL_MS,
          data: { ...DEFAULT_RELEASE_CONFIG },
        };
        return this.cachedReleaseConfig.data;
      }
      const raw = this.firebase.docToObject(doc);
      const data: GameReleaseConfig = {
        gameTitle: asString(raw.gameTitle, DEFAULT_RELEASE_CONFIG.gameTitle),
        slogan: asString(raw.slogan, DEFAULT_RELEASE_CONFIG.slogan),
        currentVersion: asString(
          raw.currentVersion,
          DEFAULT_RELEASE_CONFIG.currentVersion,
        ),
        unityBuild: asString(raw.unityBuild, DEFAULT_RELEASE_CONFIG.unityBuild),
        forceUpdate:
          typeof raw.forceUpdate === 'boolean'
            ? raw.forceUpdate
            : DEFAULT_RELEASE_CONFIG.forceUpdate,
        downloadPcUrl: asString(raw.downloadPcUrl, ''),
        downloadAndroidUrl: asString(raw.downloadAndroidUrl, ''),
        downloadIosUrl: asString(raw.downloadIosUrl, ''),
        trailerUrl: asString(raw.trailerUrl, ''),
        trailerTitle: asString(
          raw.trailerTitle,
          DEFAULT_RELEASE_CONFIG.trailerTitle,
        ),
        trailerDescription: asString(
          raw.trailerDescription,
          DEFAULT_RELEASE_CONFIG.trailerDescription,
        ),
        discordUrl: asString(raw.discordUrl, ''),
        facebookUrl: asString(raw.facebookUrl, ''),
        youtubeUrl: asString(raw.youtubeUrl, ''),
        updatedBy: asString(raw.updatedBy, ''),
        updatedAt: asString(raw.updatedAt, ''),
      };
      this.cachedReleaseConfig = {
        expiresAt: now + RELEASE_CONFIG_CACHE_TTL_MS,
        data,
      };
      return data;
    } catch (err) {
      this.logger.warn(
        `Không thể đọc cấu hình phát hành game: ${
          err instanceof Error ? err.message : 'unknown error'
        }`,
      );
      return { ...DEFAULT_RELEASE_CONFIG };
    }
  }

  createTrailerUploadUrl(body: Record<string, unknown>) {
    const fileName = typeof body.fileName === 'string' ? body.fileName : '';
    const contentType =
      typeof body.contentType === 'string' ? body.contentType : '';
    const fileSize =
      typeof body.fileSize === 'number'
        ? body.fileSize
        : Number(body.fileSize);
    return this.r2.createTrailerVideoPresignUrl({
      fileName,
      contentType,
      fileSize,
    });
  }

  async updateReleaseConfig(
    operator: AuthenticatedOperator,
    body: Record<string, unknown>,
  ): Promise<GameReleaseConfig> {
    const existing = await this.getReleaseConfig(true);
    const nowIso = new Date().toISOString();
    const opLabel = formatOperatorLabel(operator);

    const nextConfig: GameReleaseConfig = {
      gameTitle: normalizeShortText(
        body.gameTitle,
        existing.gameTitle,
        120,
      ) || DEFAULT_RELEASE_CONFIG.gameTitle,
      slogan: normalizeShortText(body.slogan, existing.slogan, 300),
      currentVersion: normalizeShortText(
        body.currentVersion,
        existing.currentVersion,
        60,
      ),
      unityBuild: normalizeShortText(body.unityBuild, existing.unityBuild, 100),
      forceUpdate:
        typeof body.forceUpdate === 'boolean'
          ? body.forceUpdate
          : existing.forceUpdate,
      downloadPcUrl:
        'downloadPcUrl' in body
          ? validateOptionalHttpUrl(body.downloadPcUrl, 'Link tải bản PC')
          : existing.downloadPcUrl,
      downloadAndroidUrl:
        'downloadAndroidUrl' in body
          ? validateOptionalHttpUrl(
              body.downloadAndroidUrl,
              'Link tải bản Android',
            )
          : existing.downloadAndroidUrl,
      downloadIosUrl:
        'downloadIosUrl' in body
          ? validateOptionalHttpUrl(body.downloadIosUrl, 'Link tải bản iOS')
          : existing.downloadIosUrl,
      trailerUrl:
        'trailerUrl' in body
          ? validateOptionalHttpUrl(body.trailerUrl, 'Đường dẫn Trailer')
          : existing.trailerUrl,
      trailerTitle: normalizeShortText(
        body.trailerTitle,
        existing.trailerTitle,
        160,
      ),
      trailerDescription: normalizeShortText(
        body.trailerDescription,
        existing.trailerDescription,
        400,
      ),
      discordUrl:
        'discordUrl' in body
          ? validateOptionalHttpUrl(body.discordUrl, 'Đường dẫn Discord')
          : existing.discordUrl,
      facebookUrl:
        'facebookUrl' in body
          ? validateOptionalHttpUrl(body.facebookUrl, 'Đường dẫn Facebook')
          : existing.facebookUrl,
      youtubeUrl:
        'youtubeUrl' in body
          ? validateOptionalHttpUrl(body.youtubeUrl, 'Đường dẫn YouTube')
          : existing.youtubeUrl,
      updatedBy: opLabel,
      updatedAt: nowIso,
    };

    const normalizedVersion = normalizeUnityVersion(nextConfig.currentVersion);
    if (nextConfig.forceUpdate && !normalizedVersion) {
      throw new BadRequestException(
        'Phiên bản game không hợp lệ (ví dụ: 1.0.4 hoặc v1.0.4) để bật Bắt Buộc Cập Nhật.',
      );
    }

    const docFields: Record<string, unknown> = { ...nextConfig };
    const writes: FirestoreBatchWrite[] = [
      {
        update: {
          name: this.firebase.fullDocumentName(GAME_INFO_DOC_PATH),
          fields: this.firebase.objectToFields(docFields),
        },
      },
    ];

    const unityFields: Record<string, unknown> = {};
    const unityFieldPaths: string[] = [];
    if (normalizedVersion) {
      unityFields.Version = normalizedVersion;
      unityFieldPaths.push('Version');
    }
    if (nextConfig.forceUpdate && normalizedVersion) {
      unityFields.MinSupportedVersion = normalizedVersion;
      unityFieldPaths.push('MinSupportedVersion');
    } else if (existing.forceUpdate && !nextConfig.forceUpdate) {
      unityFields.MinSupportedVersion = DEFAULT_MIN_SUPPORTED_VERSION;
      unityFieldPaths.push('MinSupportedVersion');
    }

    if (unityFieldPaths.length > 0) {
      writes.push({
        update: {
          name: this.firebase.fullDocumentName(UNITY_GAME_INFO_DOC_PATH),
          fields: this.firebase.objectToFields(unityFields),
        },
        updateMask: { fieldPaths: unityFieldPaths },
      });
    }

    await this.firebase.commitWrites(writes, operator.authTokenForFirestore);
    this.cachedReleaseConfig = {
      expiresAt: Date.now() + RELEASE_CONFIG_CACHE_TTL_MS,
      data: nextConfig,
    };

    if (
      existing.trailerUrl &&
      existing.trailerUrl !== nextConfig.trailerUrl
    ) {
      await this.r2.deleteTrailerObjectByUrl(existing.trailerUrl);
    }

    const activeChannels: string[] = [];
    if (nextConfig.downloadPcUrl) activeChannels.push('PC');
    if (nextConfig.downloadAndroidUrl) activeChannels.push('Android');
    if (nextConfig.trailerUrl) activeChannels.push('Trailer');
    const summaryText =
      activeChannels.length > 0
        ? `Đã cấu hình: ${activeChannels.join(', ')}`
        : 'Chưa gắn link tải hoặc trailer';
    const forceNote = nextConfig.forceUpdate
      ? ` · Bắt buộc cập nhật từ ${normalizedVersion}`
      : existing.forceUpdate && !nextConfig.forceUpdate
        ? ' · Đã tắt bắt buộc cập nhật'
        : '';

    await this.writeActivityLog(operator, {
      action: 'UPDATE_RELEASE_CONFIG',
      actionTitle: 'Cập nhật link tải game & trailer',
      buildId: nextConfig.currentVersion || 'release-config',
      fileCount: 0,
      totalSizeBytes: 0,
      details: `${summaryText} (Phiên bản ${nextConfig.currentVersion || 'mặc định'}${forceNote}).`,
    });

    return nextConfig;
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

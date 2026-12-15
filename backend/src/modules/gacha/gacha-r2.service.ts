import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { VALID_ID_REGEX } from './gacha.validation.js';

export type GachaMediaVariant = 'main' | 'tab';

export interface CreateGachaBannerPresignInput {
  seasonId: string;
  bannerId: string;
  variant?: GachaMediaVariant;
  fileName?: string;
  contentType: string;
  fileSize?: number;
}

export interface GachaPresignResult {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  contentType: 'image/png' | 'image/jpeg';
  expiresInSeconds: number;
}

export interface CreateItemIconPresignInput {
  itemId?: string;
  fileName?: string;
  contentType: string;
  fileSize?: number;
}

export interface ItemIconPresignResult {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  contentType: 'image/png' | 'image/jpeg' | 'image/webp';
  expiresInSeconds: number;
}

export interface TicketImagePresignResult {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  contentType: string;
  expiresInSeconds: number;
}

export interface TrailerVideoPresignResult {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  contentType: string;
  expiresInSeconds: number;
}

export interface WebGameUploadFileInput {
  path: string;
  size: number;
}

export interface WebGameUploadFileResult {
  path: string;
  uploadUrl: string;
  publicUrl: string;
  contentType: string;
  contentEncoding?: 'br' | 'gzip';
}

export interface WebGameStoredBuildSummary {
  buildId: string;
  uploadedAt: string;
  timestamp: number;
  fileCount: number;
  totalSizeBytes: number;
  hasIndexHtml: boolean;
}

export interface DeleteR2ObjectsResult {
  deletedKeys: string[];
  failedKeys: string[];
}

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

const MAX_BANNER_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_ITEM_ICON_BYTES = 5 * 1024 * 1024;
const MAX_TICKET_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_TRAILER_VIDEO_BYTES = 300 * 1024 * 1024;
const TRAILER_PRESIGN_EXPIRES_SECONDS = 900;
const TICKET_IMAGE_TYPES: Record<string, 'jpg' | 'png' | 'webp'> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const TRAILER_VIDEO_TYPES: Record<string, 'mp4' | 'webm' | 'mov'> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};
const SAFE_UID_SEGMENT_REGEX = /^[A-Za-z0-9_-]{6,128}$/;
const PRESIGN_EXPIRES_SECONDS = 300;
const EMPTY_SHA256_HEX =
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const SAFE_KEY_REGEX = /^banners\/[a-z0-9_]+\/[a-zA-Z0-9_.-]+$/;
const SAFE_ITEM_KEY_REGEX = /^items\/[a-zA-Z0-9_.-]+$/;
const SAFE_TRAILER_KEY_REGEX = /^trailers\/[a-zA-Z0-9_.-]+$/;

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeObjectPath(key: string): string {
  return key
    .split('/')
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeRfc3986(segment))
    .join('/');
}

function sha256Hex(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

function deriveSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string,
  service: string,
): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, 'aws4_request');
}

function formatAmzTimestamps(date: Date): {
  amzDate: string;
  dateStamp: string;
} {
  const iso = date.toISOString();
  const dateStamp = iso.slice(0, 10).replace(/-/g, '');
  const timePart = iso.slice(11, 19).replace(/:/g, '');
  return {
    amzDate: `${dateStamp}T${timePart}Z`,
    dateStamp,
  };
}

function isSafeBannerObjectKey(key: string): boolean {
  if (!key || key.includes('..') || key.startsWith('/')) {
    return false;
  }
  return SAFE_KEY_REGEX.test(key);
}

function isSafeItemObjectKey(key: string): boolean {
  if (!key || key.includes('..') || key.startsWith('/')) {
    return false;
  }
  return SAFE_ITEM_KEY_REGEX.test(key);
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractXmlTag(block: string, tagName: string): string {
  const match = block.match(new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`));
  return match ? decodeXmlEntities(match[1].trim()) : '';
}

function parseListObjectsV2Xml(xml: string): {
  items: Array<{ key: string; size: number; lastModifiedMs: number }>;
  isTruncated: boolean;
  nextContinuationToken: string;
} {
  const items: Array<{ key: string; size: number; lastModifiedMs: number }> = [];
  const contentsRegex = /<Contents>([\s\S]*?)<\/Contents>/g;
  let match: RegExpExecArray | null = contentsRegex.exec(xml);
  while (match !== null) {
    const block = match[1];
    const key = extractXmlTag(block, 'Key');
    const size = Number(extractXmlTag(block, 'Size') || 0);
    const lastModifiedStr = extractXmlTag(block, 'LastModified');
    const parsedMs = lastModifiedStr ? Date.parse(lastModifiedStr) : Number.NaN;
    if (key) {
      items.push({
        key,
        size: Number.isFinite(size) && size >= 0 ? size : 0,
        lastModifiedMs: Number.isFinite(parsedMs) ? parsedMs : 0,
      });
    }
    match = contentsRegex.exec(xml);
  }
  const isTruncated = extractXmlTag(xml, 'IsTruncated').toLowerCase() === 'true';
  const nextContinuationToken = extractXmlTag(xml, 'NextContinuationToken');
  return { items, isTruncated, nextContinuationToken };
}

@Injectable()
export class GachaR2Service {
  private getConfig(): R2Config {
    const accountId = (process.env.R2_ACCOUNT_ID ?? '').trim();
    const accessKeyId = (process.env.R2_ACCESS_KEY_ID ?? '').trim();
    const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY ?? '').trim();
    const bucketName = (process.env.R2_BUCKET_NAME ?? '').trim();
    const rawPublicUrl = (
      process.env.R2_PUBLIC_DOMAIN ||
      process.env.R2_PUBLIC_URL ||
      process.env.NEXT_PUBLIC_R2_PUBLIC_DOMAIN ||
      ''
    )
      .trim()
      .replace(/\/+$/, '');

    if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
      throw new InternalServerErrorException(
        'Dịch vụ lưu trữ hình ảnh chưa được cấu hình đầy đủ trên máy chủ.',
      );
    }

    const publicUrl = rawPublicUrl || `https://${bucketName}.${accountId}.r2.dev`;

    return {
      accountId,
      accessKeyId,
      secretAccessKey,
      bucketName,
      publicUrl,
    };
  }

  createWebGameUploadBatch(
    rawFiles: WebGameUploadFileInput[],
  ): { buildId: string; files: WebGameUploadFileResult[]; indexUrl: string } {
    if (!Array.isArray(rawFiles) || rawFiles.length < 4 || rawFiles.length > 1500) {
      throw new BadRequestException('Bản build cần có từ 4 đến 1.500 tệp.');
    }
    const files = rawFiles.map((file) => {
      if (!file || typeof file !== 'object') {
        throw new BadRequestException('Thông tin tệp trong bản build không hợp lệ.');
      }
      return {
        path: this.validateWebGamePath(file.path),
        size: Number(file.size),
      };
    });
    if (files.some((file) => !Number.isFinite(file.size) || file.size <= 0 || file.size > 2_000_000_000)) {
      throw new BadRequestException('Kích thước tệp trong bản build không hợp lệ.');
    }
    if (files.reduce((sum, file) => sum + file.size, 0) > 3_000_000_000) {
      throw new BadRequestException('Tổng dung lượng bản build vượt quá 3 GB.');
    }
    if (!files.some((file) => file.path === 'index.html')) {
      throw new BadRequestException('Thư mục build phải chứa index.html ở thư mục gốc.');
    }
    const hasLoader = files.some((file) => /\.loader\.js$/i.test(file.path));
    const hasFramework = files.some((file) => /\.framework\.js(?:\.(?:br|gz|unityweb))?$/i.test(file.path));
    const hasData = files.some((file) => /\.data(?:\.(?:br|gz|unityweb))?$/i.test(file.path));
    const hasWasm = files.some((file) => /\.wasm(?:\.(?:br|gz|unityweb))?$/i.test(file.path));
    if (!hasLoader || !hasFramework || !hasData || !hasWasm) {
      throw new BadRequestException('Không tìm đủ loader.js, framework.js, data và wasm trong bản build Unity.');
    }
    if (new Set(files.map((file) => file.path.toLowerCase())).size !== files.length) {
      throw new BadRequestException('Thư mục build có đường dẫn tệp trùng nhau.');
    }

    const buildId = `${Date.now()}_${randomBytes(6).toString('hex')}`;
    const config = this.getConfig();
    const signedFiles = files.map((file) => {
      const contentType = this.getWebGameContentType(file.path);
      const lowerPath = file.path.toLowerCase();
      const contentEncoding: 'br' | 'gzip' | undefined = lowerPath.endsWith('.br')
        ? 'br'
        : lowerPath.endsWith('.gz')
          ? 'gzip'
          : undefined;
      const key = `web-game/${buildId}/${file.path}`;
      const host = `${config.accountId}.r2.cloudflarestorage.com`;
      const canonicalUri = `/${encodeRfc3986(config.bucketName)}/${encodeObjectPath(key)}`;
      const { amzDate, dateStamp } = formatAmzTimestamps(new Date());
      const region = 'auto';
      const service = 's3';
      const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
      const signedHeaders = contentEncoding ? 'content-encoding;content-type;host' : 'content-type;host';
      const queryEntries: [string, string][] = [
        ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
        ['X-Amz-Credential', `${config.accessKeyId}/${credentialScope}`],
        ['X-Amz-Date', amzDate],
        ['X-Amz-Expires', String(3600)],
        ['X-Amz-SignedHeaders', signedHeaders],
      ];
      queryEntries.sort(([a], [b]) => a.localeCompare(b));
      const canonicalQueryString = queryEntries
        .map(([keyName, value]) => `${encodeRfc3986(keyName)}=${encodeRfc3986(value)}`)
        .join('&');
      const canonicalHeaders =
        (contentEncoding ? `content-encoding:${contentEncoding}\n` : '') +
        `content-type:${contentType}\n` +
        `host:${host}\n`;
      const canonicalRequest = [
        'PUT', canonicalUri, canonicalQueryString, canonicalHeaders,
        signedHeaders, 'UNSIGNED-PAYLOAD',
      ].join('\n');
      const stringToSign = [
        'AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest),
      ].join('\n');
      const signature = createHmac(
        'sha256',
        deriveSigningKey(config.secretAccessKey, dateStamp, region, service),
      ).update(stringToSign).digest('hex');
      return {
        path: file.path,
        uploadUrl: `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`,
        publicUrl: `${config.publicUrl}/${key}`,
        contentType,
        ...(contentEncoding ? { contentEncoding } : {}),
      };
    });
    const indexUrl = signedFiles.find((file) => file.path === 'index.html')!.publicUrl;
    return { buildId, files: signedFiles, indexUrl };
  }

  async activateWebGameBuild(input: {
    buildId: string;
    indexUrl: string;
    fileCount: number;
    totalSizeBytes: number;
    updatedBy: string;
  }): Promise<{ buildId: string; indexUrl: string; uploadedAt: string; fileCount: number; totalSizeBytes: number }> {
    if (!/^\d{13}_[a-f0-9]{12}$/.test(input.buildId)) {
      throw new BadRequestException('Mã bản build không hợp lệ.');
    }
    if (
      !Number.isSafeInteger(input.fileCount) || input.fileCount < 4 || input.fileCount > 1500 ||
      !Number.isSafeInteger(input.totalSizeBytes) || input.totalSizeBytes <= 0 || input.totalSizeBytes > 3_000_000_000
    ) {
      throw new BadRequestException('Thông tin dung lượng bản build không hợp lệ.');
    }
    const config = this.getConfig();
    const expectedIndexUrl = `${config.publicUrl}/web-game/${input.buildId}/index.html`;
    if (input.indexUrl !== expectedIndexUrl) {
      throw new BadRequestException('Đường dẫn trang game không hợp lệ.');
    }
    const manifest = {
      buildId: input.buildId,
      indexUrl: expectedIndexUrl,
      uploadedAt: new Date().toISOString(),
      fileCount: Math.max(0, Math.round(input.fileCount)),
      totalSizeBytes: Math.max(0, Math.round(input.totalSizeBytes)),
      updatedBy: String(input.updatedBy || 'Admin').slice(0, 100),
    };
    const body = Buffer.from(JSON.stringify(manifest));
    const key = 'web-game/active.json';
    const host = `${config.accountId}.r2.cloudflarestorage.com`;
    const canonicalUri = `/${encodeRfc3986(config.bucketName)}/${encodeObjectPath(key)}`;
    const { amzDate, dateStamp } = formatAmzTimestamps(new Date());
    const region = 'auto';
    const service = 's3';
    const scope = `${dateStamp}/${region}/${service}/aws4_request`;
    const payloadHash = sha256Hex(body);
    const canonicalHeaders =
      `content-type:application/json\n` +
      `host:${host}\n` +
      `x-amz-content-sha256:${payloadHash}\n` +
      `x-amz-date:${amzDate}\n`;
    const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';
    const canonicalRequest = [
      'PUT', canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash,
    ].join('\n');
    const stringToSign = [
      'AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest),
    ].join('\n');
    const signature = createHmac(
      'sha256', deriveSigningKey(config.secretAccessKey, dateStamp, region, service),
    ).update(stringToSign).digest('hex');
    const authorization =
      `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`;
    const response = await fetch(`https://${host}${canonicalUri}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-amz-content-sha256': payloadHash,
        'x-amz-date': amzDate,
        Authorization: authorization,
      },
      body,
    });
    if (!response.ok) throw new InternalServerErrorException(`Không thể kích hoạt bản build (R2 ${response.status}).`);
    return manifest;
  }

  async getActiveWebGameBuild(): Promise<Record<string, unknown> | null> {
    const config = this.getConfig();
    const response = await fetch(`${config.publicUrl}/web-game/active.json`, { cache: 'no-store' });
    if (response.status === 404) return null;
    if (!response.ok) throw new InternalServerErrorException('Không thể tải cấu hình bản build game.');
    return (await response.json()) as Record<string, unknown>;
  }

  async listWebGameBuilds(): Promise<WebGameStoredBuildSummary[]> {
    const config = this.getConfig();
    const host = `${config.accountId}.r2.cloudflarestorage.com`;
    const canonicalUri = `/${encodeRfc3986(config.bucketName)}`;
    const region = 'auto';
    const service = 's3';

    const byBuildId = new Map<
      string,
      {
        fileCount: number;
        totalSizeBytes: number;
        hasIndexHtml: boolean;
        lastModifiedMs: number;
      }
    >();

    let continuationToken = '';
    const maxPages = 30;
    for (let page = 0; page < maxPages; page++) {
      const { amzDate, dateStamp } = formatAmzTimestamps(new Date());
      const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

      const queryEntries: [string, string][] = [
        ['list-type', '2'],
        ['max-keys', '1000'],
        ['prefix', 'web-game/'],
      ];
      if (continuationToken) {
        queryEntries.push(['continuation-token', continuationToken]);
      }

      const encodedPairs = queryEntries
        .map(([k, v]) => [encodeRfc3986(k), encodeRfc3986(v)] as [string, string])
        .sort(([a], [b]) => a.localeCompare(b));
      const canonicalQueryString = encodedPairs
        .map(([k, v]) => `${k}=${v}`)
        .join('&');

      const canonicalHeaders =
        `host:${host}\n` +
        `x-amz-content-sha256:${EMPTY_SHA256_HEX}\n` +
        `x-amz-date:${amzDate}\n`;
      const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
      const canonicalRequest = [
        'GET',
        canonicalUri,
        canonicalQueryString,
        canonicalHeaders,
        signedHeaders,
        EMPTY_SHA256_HEX,
      ].join('\n');
      const stringToSign = [
        'AWS4-HMAC-SHA256',
        amzDate,
        credentialScope,
        sha256Hex(canonicalRequest),
      ].join('\n');
      const signature = createHmac(
        'sha256',
        deriveSigningKey(config.secretAccessKey, dateStamp, region, service),
      )
        .update(stringToSign)
        .digest('hex');
      const authorization =
        `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, ` +
        `SignedHeaders=${signedHeaders}, Signature=${signature}`;

      const response = await fetch(
        `https://${host}${canonicalUri}?${canonicalQueryString}`,
        {
          method: 'GET',
          headers: {
            'x-amz-content-sha256': EMPTY_SHA256_HEX,
            'x-amz-date': amzDate,
            Authorization: authorization,
          },
        },
      );
      if (!response.ok) {
        throw new InternalServerErrorException(
          `Không thể đọc danh sách bản build (R2 ${response.status}).`,
        );
      }

      const xml = await response.text();
      const parsed = parseListObjectsV2Xml(xml);
      for (const item of parsed.items) {
        const match = item.key.match(/^web-game\/(\d{13}_[a-f0-9]{12})\/(.+)$/);
        if (!match) continue;
        const buildId = match[1];
        const relPath = match[2];
        const existing = byBuildId.get(buildId) ?? {
          fileCount: 0,
          totalSizeBytes: 0,
          hasIndexHtml: false,
          lastModifiedMs: 0,
        };
        existing.fileCount += 1;
        existing.totalSizeBytes += item.size;
        if (relPath === 'index.html') {
          existing.hasIndexHtml = true;
        }
        if (item.lastModifiedMs > existing.lastModifiedMs) {
          existing.lastModifiedMs = item.lastModifiedMs;
        }
        byBuildId.set(buildId, existing);
      }

      if (!parsed.isTruncated || !parsed.nextContinuationToken) {
        break;
      }
      continuationToken = parsed.nextContinuationToken;
    }

    const builds: WebGameStoredBuildSummary[] = [];
    for (const [buildId, stats] of byBuildId.entries()) {
      const parsedBuildTs = Number(buildId.slice(0, 13));
      const timestamp =
        Number.isFinite(parsedBuildTs) && parsedBuildTs > 0
          ? parsedBuildTs
          : stats.lastModifiedMs;
      builds.push({
        buildId,
        uploadedAt: timestamp > 0 ? new Date(timestamp).toISOString() : '',
        timestamp,
        fileCount: stats.fileCount,
        totalSizeBytes: stats.totalSizeBytes,
        hasIndexHtml: stats.hasIndexHtml,
      });
    }

    builds.sort((a, b) => b.timestamp - a.timestamp);
    return builds;
  }

  private validateWebGamePath(rawPath: string): string {
    if (typeof rawPath !== 'string') throw new BadRequestException('Đường dẫn tệp không hợp lệ.');
    const path = rawPath.replace(/\\/g, '/').replace(/^\/+/, '').trim();
    const segments = path.split('/');
    if (!path || path.length > 400 || segments.some((segment) =>
      !segment || segment === '.' || segment === '..' ||
      /[<>:"|?*%]/.test(segment) || Array.from(segment).some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)
    )) {
      throw new BadRequestException('Đường dẫn trong thư mục build có ký tự không được hỗ trợ.');
    }
    return segments.join('/');
  }

  private getWebGameContentType(path: string): string {
    const base = path.toLowerCase().replace(/\.(br|gz|unityweb)$/i, '');
    if (base.endsWith('.html')) return 'text/html; charset=utf-8';
    if (base.endsWith('.js')) return 'application/javascript; charset=utf-8';
    if (base.endsWith('.wasm')) return 'application/wasm';
    if (base.endsWith('.css')) return 'text/css; charset=utf-8';
    if (base.endsWith('.json')) return 'application/json';
    if (base.endsWith('.svg')) return 'image/svg+xml';
    if (base.endsWith('.png')) return 'image/png';
    if (base.endsWith('.jpg') || base.endsWith('.jpeg')) return 'image/jpeg';
    if (base.endsWith('.webp')) return 'image/webp';
    if (base.endsWith('.mp3')) return 'audio/mpeg';
    if (base.endsWith('.ogg')) return 'audio/ogg';
    if (base.endsWith('.mp4')) return 'video/mp4';
    if (base.endsWith('.txt')) return 'text/plain; charset=utf-8';
    return 'application/octet-stream';
  }

  validateGachaBannerUploadInput(input: CreateGachaBannerPresignInput): {
    seasonId: string;
    bannerId: string;
    variant: GachaMediaVariant;
    contentType: 'image/png' | 'image/jpeg';
    extension: 'png' | 'jpg';
  } {
    const seasonId = (input.seasonId ?? '').trim();
    const bannerId = (input.bannerId ?? '').trim();
    const variant: GachaMediaVariant = input.variant === 'tab' ? 'tab' : 'main';
    const rawContentType = (input.contentType ?? '').trim().toLowerCase();
    const lowerFileName = (input.fileName ?? '').trim().toLowerCase();

    if (!VALID_ID_REGEX.test(seasonId)) {
      throw new BadRequestException(
        'Mã mùa (SeasonId) không hợp lệ. Chỉ dùng chữ thường, số và dấu gạch dưới.',
      );
    }
    if (!VALID_ID_REGEX.test(bannerId)) {
      throw new BadRequestException(
        'Mã banner (BannerId) không hợp lệ. Chỉ dùng chữ thường, số và dấu gạch dưới.',
      );
    }

    if (
      rawContentType === 'image/webp' ||
      lowerFileName.endsWith('.webp')
    ) {
      throw new BadRequestException(
        'Banner Gacha KHÔNG chấp nhận định dạng .webp. Vui lòng chọn ảnh PNG hoặc JPG/JPEG.',
      );
    }

    let contentType: 'image/png' | 'image/jpeg';
    let extension: 'png' | 'jpg';
    if (rawContentType === 'image/png') {
      contentType = 'image/png';
      extension = 'png';
    } else if (
      rawContentType === 'image/jpeg' ||
      rawContentType === 'image/jpg'
    ) {
      contentType = 'image/jpeg';
      extension = 'jpg';
    } else {
      throw new BadRequestException(
        'Định dạng ảnh banner Gacha không hợp lệ. Chỉ hỗ trợ image/png hoặc image/jpeg.',
      );
    }

    if (lowerFileName) {
      const hasMatchingExt =
        (contentType === 'image/png' && lowerFileName.endsWith('.png')) ||
        (contentType === 'image/jpeg' &&
          (lowerFileName.endsWith('.jpg') || lowerFileName.endsWith('.jpeg')));
      if (!hasMatchingExt) {
        throw new BadRequestException(
          'Phần mở rộng tệp ảnh không khớp với định dạng PNG/JPEG được chọn.',
        );
      }
    }

    if (input.fileSize !== undefined) {
      if (
        typeof input.fileSize !== 'number' ||
        !Number.isFinite(input.fileSize) ||
        input.fileSize <= 0
      ) {
        throw new BadRequestException('Kích thước tệp ảnh không hợp lệ.');
      }
      if (input.fileSize > MAX_BANNER_IMAGE_BYTES) {
        throw new BadRequestException(
          'Dung lượng ảnh banner vượt quá giới hạn 10MB.',
        );
      }
    }

    return { seasonId, bannerId, variant, contentType, extension };
  }

  createGachaBannerPresignUrl(
    input: CreateGachaBannerPresignInput,
  ): GachaPresignResult {
    const validated = this.validateGachaBannerUploadInput(input);
    const config = this.getConfig();

    const suffix = validated.variant === 'tab' ? '_tab' : '';
    const key = `banners/${validated.seasonId}/${validated.bannerId}${suffix}_${Date.now()}.${validated.extension}`;
    const host = `${config.accountId}.r2.cloudflarestorage.com`;
    const canonicalUri = `/${encodeRfc3986(config.bucketName)}/${encodeObjectPath(key)}`;

    const { amzDate, dateStamp } = formatAmzTimestamps(new Date());
    const region = 'auto';
    const service = 's3';
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

    const queryEntries: [string, string][] = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${config.accessKeyId}/${credentialScope}`],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', String(PRESIGN_EXPIRES_SECONDS)],
      ['X-Amz-SignedHeaders', 'content-type;host'],
    ];
    queryEntries.sort(([a], [b]) => a.localeCompare(b));

    const canonicalQueryString = queryEntries
      .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
      .join('&');

    const canonicalHeaders =
      `content-type:${validated.contentType}\n` + `host:${host}\n`;
    const canonicalRequest = [
      'PUT',
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      'content-type;host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const signingKey = deriveSigningKey(
      config.secretAccessKey,
      dateStamp,
      region,
      service,
    );
    const signature = createHmac('sha256', signingKey)
      .update(stringToSign)
      .digest('hex');

    const uploadUrl = `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
    const publicUrl = `${config.publicUrl}/${key}`;

    return {
      uploadUrl,
      publicUrl,
      key,
      contentType: validated.contentType,
      expiresInSeconds: PRESIGN_EXPIRES_SECONDS,
    };
  }

  async deleteBannerObjects(keys: string[]): Promise<DeleteR2ObjectsResult> {
    const uniqueSafeKeys = Array.from(
      new Set(
        keys
          .map((k) => (typeof k === 'string' ? k.trim() : ''))
          .filter((k) => isSafeBannerObjectKey(k)),
      ),
    );

    if (uniqueSafeKeys.length === 0) {
      return { deletedKeys: [], failedKeys: [] };
    }

    const config = this.getConfig();
    const deletedKeys: string[] = [];
    const failedKeys: string[] = [];

    for (const key of uniqueSafeKeys) {
      try {
        await this.deleteSingleObject(config, key);
        deletedKeys.push(key);
      } catch {
        failedKeys.push(key);
      }
    }

    return { deletedKeys, failedKeys };
  }

  validateItemIconUploadInput(input: CreateItemIconPresignInput): {
    itemIdSlug: string;
    contentType: 'image/png' | 'image/jpeg' | 'image/webp';
    extension: 'png' | 'jpg' | 'webp';
  } {
    const rawItemId = (input.itemId ?? '').trim().toLowerCase();
    const itemIdSlug =
      rawItemId
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 64) || 'item_icon';

    const rawContentType = (input.contentType ?? '').trim().toLowerCase();
    const lowerFileName = (input.fileName ?? '').trim().toLowerCase();

    let contentType: 'image/png' | 'image/jpeg' | 'image/webp';
    let extension: 'png' | 'jpg' | 'webp';

    if (rawContentType === 'image/png' || lowerFileName.endsWith('.png')) {
      contentType = 'image/png';
      extension = 'png';
    } else if (
      rawContentType === 'image/jpeg' ||
      rawContentType === 'image/jpg' ||
      lowerFileName.endsWith('.jpg') ||
      lowerFileName.endsWith('.jpeg')
    ) {
      contentType = 'image/jpeg';
      extension = 'jpg';
    } else if (
      rawContentType === 'image/webp' ||
      lowerFileName.endsWith('.webp')
    ) {
      contentType = 'image/webp';
      extension = 'webp';
    } else {
      throw new BadRequestException(
        'Định dạng ảnh vật phẩm không hợp lệ. Chỉ hỗ trợ ảnh PNG, JPG/JPEG hoặc WebP.',
      );
    }

    if (input.fileSize !== undefined) {
      if (
        typeof input.fileSize !== 'number' ||
        !Number.isFinite(input.fileSize) ||
        input.fileSize <= 0
      ) {
        throw new BadRequestException('Kích thước tệp ảnh không hợp lệ.');
      }
      if (input.fileSize > MAX_ITEM_ICON_BYTES) {
        throw new BadRequestException(
          'Dung lượng ảnh biểu tượng vật phẩm vượt quá giới hạn 5MB.',
        );
      }
    }

    return { itemIdSlug, contentType, extension };
  }

  createItemIconPresignUrl(
    input: CreateItemIconPresignInput,
  ): ItemIconPresignResult {
    const validated = this.validateItemIconUploadInput(input);
    const config = this.getConfig();

    const key = `items/${validated.itemIdSlug}_${Date.now()}.${validated.extension}`;
    const host = `${config.accountId}.r2.cloudflarestorage.com`;
    const canonicalUri = `/${encodeRfc3986(config.bucketName)}/${encodeObjectPath(key)}`;

    const { amzDate, dateStamp } = formatAmzTimestamps(new Date());
    const region = 'auto';
    const service = 's3';
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

    const queryEntries: [string, string][] = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${config.accessKeyId}/${credentialScope}`],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', String(PRESIGN_EXPIRES_SECONDS)],
      ['X-Amz-SignedHeaders', 'content-type;host'],
    ];
    queryEntries.sort(([a], [b]) => a.localeCompare(b));

    const canonicalQueryString = queryEntries
      .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
      .join('&');

    const canonicalHeaders =
      `content-type:${validated.contentType}\n` + `host:${host}\n`;
    const canonicalRequest = [
      'PUT',
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      'content-type;host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const signingKey = deriveSigningKey(
      config.secretAccessKey,
      dateStamp,
      region,
      service,
    );
    const signature = createHmac('sha256', signingKey)
      .update(stringToSign)
      .digest('hex');

    const uploadUrl = `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
    const publicUrl = `${config.publicUrl}/${key}`;

    return {
      uploadUrl,
      publicUrl,
      key,
      contentType: validated.contentType,
      expiresInSeconds: PRESIGN_EXPIRES_SECONDS,
    };
  }

  async deleteItemIconObjects(keys: string[]): Promise<DeleteR2ObjectsResult> {
    const uniqueSafeKeys = Array.from(
      new Set(
        keys
          .map((k) => (typeof k === 'string' ? k.trim() : ''))
          .filter((k) => isSafeItemObjectKey(k)),
      ),
    );

    if (uniqueSafeKeys.length === 0) {
      return { deletedKeys: [], failedKeys: [] };
    }

    const config = this.getConfig();
    const deletedKeys: string[] = [];
    const failedKeys: string[] = [];

    for (const key of uniqueSafeKeys) {
      try {
        await this.deleteSingleObject(config, key);
        deletedKeys.push(key);
      } catch {
        failedKeys.push(key);
      }
    }

    return { deletedKeys, failedKeys };
  }

  private async deleteSingleObject(
    config: R2Config,
    key: string,
  ): Promise<void> {
    const host = `${config.accountId}.r2.cloudflarestorage.com`;
    const canonicalUri = `/${encodeRfc3986(config.bucketName)}/${encodeObjectPath(key)}`;
    const { amzDate, dateStamp } = formatAmzTimestamps(new Date());
    const region = 'auto';
    const service = 's3';
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

    const canonicalHeaders =
      `host:${host}\n` +
      `x-amz-content-sha256:${EMPTY_SHA256_HEX}\n` +
      `x-amz-date:${amzDate}\n`;
    const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

    const canonicalRequest = [
      'DELETE',
      canonicalUri,
      '',
      canonicalHeaders,
      signedHeaders,
      EMPTY_SHA256_HEX,
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const signingKey = deriveSigningKey(
      config.secretAccessKey,
      dateStamp,
      region,
      service,
    );
    const signature = createHmac('sha256', signingKey)
      .update(stringToSign)
      .digest('hex');

    const authorization =
      `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const response = await fetch(`https://${host}${canonicalUri}`, {
      method: 'DELETE',
      headers: {
        'x-amz-content-sha256': EMPTY_SHA256_HEX,
        'x-amz-date': amzDate,
        Authorization: authorization,
      },
    });

    if (!response.ok && response.status !== 404) {
      throw new Error(`R2 delete failed with HTTP ${response.status}`);
    }
  }

  /**
   * Link tải ảnh đính kèm phiếu hỗ trợ. Ảnh luôn nằm trong thư mục riêng của người chơi
   * (`tickets/{uid}/...`) để backend kiểm tra được ảnh đính kèm có đúng của người đó hay không.
   */
  createTicketImagePresignUrl(
    uid: string,
    input: { fileName?: string; contentType: string; fileSize?: number },
  ): TicketImagePresignResult {
    if (!SAFE_UID_SEGMENT_REGEX.test(uid)) {
      throw new BadRequestException('Tài khoản không hợp lệ.');
    }
    const rawType = (input.contentType ?? '').trim().toLowerCase();
    const extension = TICKET_IMAGE_TYPES[rawType];
    if (!extension) {
      throw new BadRequestException(
        'Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.',
      );
    }
    const lowerName = (input.fileName ?? '').trim().toLowerCase();
    if (lowerName) {
      const okExt =
        lowerName.endsWith(`.${extension}`) ||
        (extension === 'jpg' && lowerName.endsWith('.jpeg'));
      if (!okExt) {
        throw new BadRequestException(
          'Phần mở rộng tệp không khớp với định dạng ảnh đã chọn.',
        );
      }
    }
    if (
      typeof input.fileSize !== 'number' ||
      !Number.isFinite(input.fileSize) ||
      input.fileSize <= 0
    ) {
      throw new BadRequestException('Kích thước ảnh không hợp lệ.');
    }
    if (input.fileSize > MAX_TICKET_IMAGE_BYTES) {
      throw new BadRequestException('Mỗi ảnh tối đa 5MB.');
    }

    const config = this.getConfig();
    const key = `tickets/${uid}/${Date.now()}_${randomBytes(4).toString('hex')}.${extension}`;
    const host = `${config.accountId}.r2.cloudflarestorage.com`;
    const canonicalUri = `/${encodeRfc3986(config.bucketName)}/${encodeObjectPath(key)}`;

    const { amzDate, dateStamp } = formatAmzTimestamps(new Date());
    const region = 'auto';
    const service = 's3';
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

    const queryEntries: [string, string][] = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${config.accessKeyId}/${credentialScope}`],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', String(PRESIGN_EXPIRES_SECONDS)],
      ['X-Amz-SignedHeaders', 'content-type;host'],
    ];
    queryEntries.sort(([a], [b]) => a.localeCompare(b));
    const canonicalQueryString = queryEntries
      .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
      .join('&');

    const canonicalRequest = [
      'PUT',
      canonicalUri,
      canonicalQueryString,
      `content-type:${rawType}\nhost:${host}\n`,
      'content-type;host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');
    const signature = createHmac(
      'sha256',
      deriveSigningKey(config.secretAccessKey, dateStamp, region, service),
    )
      .update(stringToSign)
      .digest('hex');

    return {
      uploadUrl: `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`,
      publicUrl: `${config.publicUrl}/${key}`,
      key,
      contentType: rawType,
      expiresInSeconds: PRESIGN_EXPIRES_SECONDS,
    };
  }

  /** Ảnh đính kèm hợp lệ phải nằm trong thư mục `tickets/{uid}/` của đúng người gửi. */
  isOwnTicketImageUrl(uid: string, url: string): boolean {
    if (!SAFE_UID_SEGMENT_REGEX.test(uid) || typeof url !== 'string') {
      return false;
    }
    const prefix = `${this.getConfig().publicUrl}/tickets/${uid}/`;
    if (!url.startsWith(prefix)) return false;
    return /^[a-zA-Z0-9_.-]+$/.test(url.slice(prefix.length));
  }

  /** Cấp link tải lên trực tiếp cho video trailer trang chủ (MP4 / WebM / MOV, tối đa 300MB). */
  createTrailerVideoPresignUrl(input: {
    fileName?: string;
    contentType: string;
    fileSize?: number;
  }): TrailerVideoPresignResult {
    const rawType = (input.contentType ?? '').trim().toLowerCase();
    const extension = TRAILER_VIDEO_TYPES[rawType];
    if (!extension) {
      throw new BadRequestException(
        'Chỉ chấp nhận video định dạng MP4, WebM hoặc MOV.',
      );
    }

    const lowerName = (input.fileName ?? '').trim().toLowerCase();
    if (lowerName) {
      const okExt =
        lowerName.endsWith(`.${extension}`) ||
        (extension === 'mov' && lowerName.endsWith('.qt'));
      if (!okExt) {
        throw new BadRequestException(
          'Phần mở rộng tệp video không khớp với định dạng đã chọn.',
        );
      }
    }

    if (
      typeof input.fileSize !== 'number' ||
      !Number.isFinite(input.fileSize) ||
      input.fileSize <= 0
    ) {
      throw new BadRequestException('Kích thước video trailer không hợp lệ.');
    }
    if (input.fileSize > MAX_TRAILER_VIDEO_BYTES) {
      throw new BadRequestException('Video trailer tối đa 300 MB.');
    }

    const config = this.getConfig();
    const key = `trailers/trailer_${Date.now()}_${randomBytes(4).toString('hex')}.${extension}`;
    const host = `${config.accountId}.r2.cloudflarestorage.com`;
    const canonicalUri = `/${encodeRfc3986(config.bucketName)}/${encodeObjectPath(key)}`;

    const { amzDate, dateStamp } = formatAmzTimestamps(new Date());
    const region = 'auto';
    const service = 's3';
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

    const queryEntries: [string, string][] = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${config.accessKeyId}/${credentialScope}`],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', String(TRAILER_PRESIGN_EXPIRES_SECONDS)],
      ['X-Amz-SignedHeaders', 'content-type;host'],
    ];
    queryEntries.sort(([a], [b]) => a.localeCompare(b));
    const canonicalQueryString = queryEntries
      .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
      .join('&');

    const canonicalRequest = [
      'PUT',
      canonicalUri,
      canonicalQueryString,
      `content-type:${rawType}\nhost:${host}\n`,
      'content-type;host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');
    const signature = createHmac(
      'sha256',
      deriveSigningKey(config.secretAccessKey, dateStamp, region, service),
    )
      .update(stringToSign)
      .digest('hex');

    return {
      uploadUrl: `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`,
      publicUrl: `${config.publicUrl}/${key}`,
      key,
      contentType: rawType,
      expiresInSeconds: TRAILER_PRESIGN_EXPIRES_SECONDS,
    };
  }

  /** Xóa video trailer cũ khi Admin thay bằng video mới (bỏ qua link ngoài như YouTube). */
  async deleteTrailerObjectByUrl(url: string): Promise<boolean> {
    if (typeof url !== 'string' || !url.trim()) return false;
    try {
      const config = this.getConfig();
      const prefix = `${config.publicUrl}/`;
      if (!url.startsWith(prefix)) return false;
      const key = url.slice(prefix.length).trim();
      if (!SAFE_TRAILER_KEY_REGEX.test(key)) return false;
      await this.deleteSingleObject(config, key);
      return true;
    } catch {
      return false;
    }
  }
}


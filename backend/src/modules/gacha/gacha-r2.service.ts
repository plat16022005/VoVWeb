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
const TICKET_IMAGE_TYPES: Record<string, 'jpg' | 'png' | 'webp'> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const SAFE_UID_SEGMENT_REGEX = /^[A-Za-z0-9_-]{6,128}$/;
const PRESIGN_EXPIRES_SECONDS = 300;
const EMPTY_SHA256_HEX =
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const SAFE_KEY_REGEX = /^banners\/[a-z0-9_]+\/[a-zA-Z0-9_.-]+$/;
const SAFE_ITEM_KEY_REGEX = /^items\/[a-zA-Z0-9_.-]+$/;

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
}


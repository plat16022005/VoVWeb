import { createHash, createHmac } from 'node:crypto';

export interface R2SigV4Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

export const EMPTY_SHA256_HEX =
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

export function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export function encodeObjectPath(key: string): string {
  return key
    .split('/')
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeRfc3986(segment))
    .join('/');
}

export function sha256Hex(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

export function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

export function deriveSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region = 'auto',
  service = 's3',
): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, 'aws4_request');
}

export function formatAmzTimestamps(date: Date): {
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

export function createR2PresignedPutUrl(
  config: R2SigV4Config,
  params: {
    key: string;
    contentType: string;
    contentEncoding?: string;
    expiresInSeconds: number;
  },
): {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  contentType: string;
  contentEncoding?: string;
  expiresInSeconds: number;
} {
  const { key, contentType, contentEncoding, expiresInSeconds } = params;
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeRfc3986(config.bucketName)}/${encodeObjectPath(key)}`;
  const { amzDate, dateStamp } = formatAmzTimestamps(new Date());
  const region = 'auto';
  const service = 's3';
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const signedHeaders = contentEncoding
    ? 'content-encoding;content-type;host'
    : 'content-type;host';

  const queryEntries: [string, string][] = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${config.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expiresInSeconds)],
    ['X-Amz-SignedHeaders', signedHeaders],
  ];
  queryEntries.sort(([a], [b]) => a.localeCompare(b));

  const canonicalQueryString = queryEntries
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&');

  const canonicalHeaders =
    (contentEncoding ? `content-encoding:${contentEncoding}\n` : '') +
    `content-type:${contentType}\n` +
    `host:${host}\n`;

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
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

  return {
    uploadUrl: `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`,
    publicUrl: `${config.publicUrl}/${key}`,
    key,
    contentType,
    ...(contentEncoding ? { contentEncoding } : {}),
    expiresInSeconds,
  };
}

export async function putR2SignedObject(
  config: R2SigV4Config,
  params: { key: string; bodyBuffer: Buffer; contentType: string },
): Promise<Response> {
  const { key, bodyBuffer, contentType } = params;
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeRfc3986(config.bucketName)}/${encodeObjectPath(key)}`;
  const { amzDate, dateStamp } = formatAmzTimestamps(new Date());
  const region = 'auto';
  const service = 's3';
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const payloadHash = sha256Hex(bodyBuffer);

  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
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

  return fetch(`https://${host}${canonicalUri}`, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: new Uint8Array(bodyBuffer),
  });
}

export async function deleteR2SingleObject(
  config: R2SigV4Config,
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

export async function deleteR2ObjectsBatch(
  config: R2SigV4Config,
  keys: string[],
  isSafeKey: (key: string) => boolean,
): Promise<{ deletedKeys: string[]; failedKeys: string[] }> {
  const uniqueSafeKeys = Array.from(
    new Set(
      keys
        .map((k) => (typeof k === 'string' ? k.trim() : ''))
        .filter((k) => isSafeKey(k)),
    ),
  );
  if (uniqueSafeKeys.length === 0) {
    return { deletedKeys: [], failedKeys: [] };
  }

  const deletedKeys: string[] = [];
  const failedKeys: string[] = [];
  for (const key of uniqueSafeKeys) {
    try {
      await deleteR2SingleObject(config, key);
      deletedKeys.push(key);
    } catch {
      failedKeys.push(key);
    }
  }
  return { deletedKeys, failedKeys };
}

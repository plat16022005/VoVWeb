import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventsR2Service } from './events-r2.service.js';

describe('EventsR2Service presigned Unity uploads', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('signs Brotli content encoding into the upload request', () => {
    vi.stubEnv('R2_ACCOUNT_ID', 'account');
    vi.stubEnv('R2_ACCESS_KEY_ID', 'access');
    vi.stubEnv('R2_SECRET_ACCESS_KEY', 'secret');
    vi.stubEnv('R2_BUCKET_NAME', 'bucket');
    vi.stubEnv('R2_PUBLIC_DOMAIN', 'https://cdn.example.com');

    const result = new EventsR2Service().createEventMediaPresignUrl({
      eventId: 'event_1',
      role: 'framework',
      fileName: 'game.framework.js.br',
      contentType: 'application/javascript',
    });

    expect(result.contentEncoding).toBe('br');
    expect(new URL(result.uploadUrl).searchParams.get('X-Amz-SignedHeaders'))
      .toBe('content-encoding;content-type;host');
  });

  it('signs gzip content encoding into the upload request', () => {
    vi.stubEnv('R2_ACCOUNT_ID', 'account');
    vi.stubEnv('R2_ACCESS_KEY_ID', 'access');
    vi.stubEnv('R2_SECRET_ACCESS_KEY', 'secret');
    vi.stubEnv('R2_BUCKET_NAME', 'bucket');
    vi.stubEnv('R2_PUBLIC_DOMAIN', 'https://cdn.example.com');

    const result = new EventsR2Service().createEventMediaPresignUrl({
      eventId: 'event_1',
      role: 'data',
      fileName: 'game.data.gz',
      contentType: 'application/octet-stream',
    });

    expect(result.contentEncoding).toBe('gzip');
    expect(new URL(result.uploadUrl).searchParams.get('X-Amz-SignedHeaders'))
      .toBe('content-encoding;content-type;host');
  });
});

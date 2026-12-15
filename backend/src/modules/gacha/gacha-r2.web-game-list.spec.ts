import {
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { GachaR2Service } from './gacha-r2.service.js';

describe('GachaR2Service.listWebGameBuilds', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.R2_ACCOUNT_ID = 'acc123';
    process.env.R2_ACCESS_KEY_ID = 'key123';
    process.env.R2_SECRET_ACCESS_KEY = 'secret123';
    process.env.R2_BUCKET_NAME = 'vov-bucket';
    process.env.R2_PUBLIC_DOMAIN = 'https://cdn.veyra.test';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('quét nhiều trang ListObjectsV2, bỏ qua active.json, gộp fileCount/dung lượng và sắp xếp mới nhất trước', async () => {
    const page1Xml = `<?xml version="1.0" encoding="UTF-8"?>
<ListBucketResult>
  <IsTruncated>true</IsTruncated>
  <NextContinuationToken>tok+page/2=</NextContinuationToken>
  <Contents>
    <Key>web-game/active.json</Key>
    <LastModified>2026-12-15T00:00:00.000Z</LastModified>
    <Size>250</Size>
  </Contents>
  <Contents>
    <Key>web-game/1795000000000_aaaaaaaaaaaa/index.html</Key>
    <LastModified>2026-11-22T09:00:00.000Z</LastModified>
    <Size>1500</Size>
  </Contents>
  <Contents>
    <Key>web-game/1795000000000_aaaaaaaaaaaa/Build/game.data.br</Key>
    <LastModified>2026-11-22T09:00:05.000Z</LastModified>
    <Size>4500</Size>
  </Contents>
</ListBucketResult>`;

    const page2Xml = `<?xml version="1.0" encoding="UTF-8"?>
<ListBucketResult>
  <IsTruncated>false</IsTruncated>
  <Contents>
    <Key>web-game/1796500000000_bbbbbbbbbbbb/Build/app&amp;game.wasm.br</Key>
    <LastModified>2026-12-09T11:30:00.000Z</LastModified>
    <Size>9000</Size>
  </Contents>
  <Contents>
    <Key>banners/season_1/main.png</Key>
    <LastModified>2026-12-09T11:30:00.000Z</LastModified>
    <Size>9999</Size>
  </Contents>
</ListBucketResult>`;

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        text: async () => page1Xml,
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () => page2Xml,
      });
    vi.stubGlobal('fetch', fetchMock);

    const service = new GachaR2Service();
    const builds = await service.listWebGameBuilds();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('list-type=2');
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('prefix=web-game%2F');
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      'continuation-token=tok%2Bpage%2F2%3D',
    );

    expect(builds).toHaveLength(2);
    // Mới hơn đứng trước
    expect(builds[0]).toEqual({
      buildId: '1796500000000_bbbbbbbbbbbb',
      uploadedAt: new Date(1796500000000).toISOString(),
      timestamp: 1796500000000,
      fileCount: 1,
      totalSizeBytes: 9000,
      hasIndexHtml: false,
    });
    expect(builds[1]).toEqual({
      buildId: '1795000000000_aaaaaaaaaaaa',
      uploadedAt: new Date(1795000000000).toISOString(),
      timestamp: 1795000000000,
      fileCount: 2,
      totalSizeBytes: 6000,
      hasIndexHtml: true,
    });
  });

  it('ném InternalServerErrorException khi ListObjectsV2 trả lỗi HTTP', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 403,
      }),
    );

    const service = new GachaR2Service();
    await expect(service.listWebGameBuilds()).rejects.toThrow(
      InternalServerErrorException,
    );
  });

  it('tạo presign URL cho video trailer (MP4/WebM/MOV), từ chối file sai định dạng/quá 300MB và xóa trailer cũ an toàn', async () => {
    const service = new GachaR2Service();

    const presign = service.createTrailerVideoPresignUrl({
      fileName: 'trailer.mp4',
      contentType: 'video/mp4',
      fileSize: 15_000_000,
    });
    expect(presign.key).toMatch(/^trailers\/trailer_\d+_[a-f0-9]{8}\.mp4$/);
    expect(presign.publicUrl).toBe(`https://cdn.veyra.test/${presign.key}`);
    expect(presign.contentType).toBe('video/mp4');

    expect(() =>
      service.createTrailerVideoPresignUrl({
        fileName: 'script.exe',
        contentType: 'application/octet-stream',
        fileSize: 1000,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      service.createTrailerVideoPresignUrl({
        fileName: 'huge.mp4',
        contentType: 'video/mp4',
        fileSize: 301 * 1024 * 1024,
      }),
    ).toThrow(BadRequestException);

    // Không xóa link YouTube bên ngoài
    expect(
      await service.deleteTrailerObjectByUrl('https://youtube.com/watch?v=abc'),
    ).toBe(false);

    // Xóa đúng file trailer nằm trong bucket R2
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, status: 204 });
    vi.stubGlobal('fetch', fetchMock);
    expect(
      await service.deleteTrailerObjectByUrl(
        'https://cdn.veyra.test/trailers/trailer_123_abcd.mp4',
      ),
    ).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/trailers/trailer_123_abcd.mp4'),
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});

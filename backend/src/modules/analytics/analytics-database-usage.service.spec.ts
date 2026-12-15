import { GachaFirebaseService } from '../gacha/gacha-firebase.service.js';
import type { AuthenticatedOperator } from '../gacha/gacha.types.js';
import {
  AnalyticsDatabaseUsageService,
  clampUsageDays,
  formatDayLabel,
  getVietnamHourBucket,
} from './analytics-database-usage.service.js';

describe('AnalyticsDatabaseUsageService', () => {
  const adminOperator: AuthenticatedOperator = {
    uid: 'admin-1',
    email: 'admin@veyra.io',
    username: 'AdminVeyra',
    role: 'Admin',
    permissions: [],
    authTokenForFirestore: 'admin-token',
  };

  function createService() {
    const firebaseMock = {
      projectId: 'valkyria-of-verya',
      getServiceAccountAccessTokenForScope: vi
        .fn()
        .mockResolvedValue('monitoring-oauth-token'),
      getDocument: vi.fn().mockResolvedValue({
        name: 'GameConfig/ServerList',
        data: {
          'server-1': { Name: 'Veyra 01' },
        },
      }),
      docToObject: vi.fn(
        (doc: { data?: Record<string, unknown> }) => doc.data ?? {},
      ),
    };

    const service = new AnalyticsDatabaseUsageService(
      firebaseMock as unknown as GachaFirebaseService,
    );

    return { service, firebaseMock };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('chuẩn hóa clampUsageDays, formatDayLabel và getVietnamHourBucket (UTC+7)', () => {
    expect(clampUsageDays(undefined)).toBe(7);
    expect(clampUsageDays(1)).toBe(1);
    expect(clampUsageDays(90)).toBe(42);
    expect(formatDayLabel('2026-12-15')).toBe('15/12');

    // 2026-12-15T03:30:00Z => 10:30 UTC+7
    const ms = Date.parse('2026-12-15T03:30:00.000Z');
    expect(getVietnamHourBucket(ms)).toEqual({
      key: '2026-12-15 10:00',
      label: '10:00',
    });
  });

  it('trả về trạng thái MISSING_CREDENTIALS an toàn khi thiếu Service Account', async () => {
    const { service, firebaseMock } = createService();
    firebaseMock.getServiceAccountAccessTokenForScope.mockResolvedValueOnce(null);

    const res = await service.getDatabaseUsage(adminOperator, { days: 7 });

    expect(res.available).toBe(false);
    expect(res.statusCode).toBe('MISSING_CREDENTIALS');
    expect(res.series).toEqual([]);
    expect(res.byDatabase).toEqual([]);
    expect(res.message).toBeTruthy();
  });

  it('trả về PERMISSION_DENIED khi Cloud Monitoring trả HTTP 403', async () => {
    const { service } = createService();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        text: async () => 'Caller does not have monitoring.timeSeries.list',
      }),
    );

    const res = await service.getDatabaseUsage(adminOperator, { days: 7 });

    expect(res.available).toBe(false);
    expect(res.statusCode).toBe('PERMISSION_DENIED');
    expect(res.message).toBeTruthy();
  });

  it('tổng hợp Đọc/Ghi/Xóa theo ngày UTC+7 và theo từng cụm dữ liệu, đồng thời dùng RAM cache 5 phút', async () => {
    const { service } = createService();
    const nowIso = new Date().toISOString();

    const fetchMock = vi.fn(async (rawUrl: unknown) => {
      const url = String(rawUrl);
      if (url.includes('document%2Fread_count') || url.includes('document/read_count')) {
        return {
          ok: true,
          json: async () => ({
            timeSeries: [
              {
                resource: { labels: { database_id: '(default)' } },
                points: [
                  {
                    interval: { endTime: nowIso },
                    value: { int64Value: '1500' },
                  },
                ],
              },
              {
                resource: { labels: { database_id: 'server-1' } },
                points: [
                  {
                    interval: { endTime: nowIso },
                    value: { int64Value: '3500' },
                  },
                ],
              },
            ],
          }),
        };
      }
      if (url.includes('document%2Fwrite_count') || url.includes('document/write_count')) {
        return {
          ok: true,
          json: async () => ({
            timeSeries: [
              {
                resource: { labels: { database_id: 'server-1' } },
                points: [
                  {
                    interval: { endTime: nowIso },
                    value: { doubleValue: 820 },
                  },
                ],
              },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          timeSeries: [
            {
              resource: { labels: { database_id: '(default)' } },
              points: [
                {
                  interval: { endTime: nowIso },
                  value: { int64Value: '45' },
                },
              ],
            },
          ],
        }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await service.getDatabaseUsage(adminOperator, { days: 7 });

    expect(first.available).toBe(true);
    expect(first.statusCode).toBe('OK');
    expect(first.granularity).toBe('day');
    expect(first.cached).toBe(false);
    expect(first.series).toHaveLength(7);
    expect(first.periodTotal).toEqual({
      Reads: 5000,
      Writes: 820,
      Deletes: 45,
      TotalOps: 5865,
    });
    expect(first.today).toEqual({
      Reads: 5000,
      Writes: 820,
      Deletes: 45,
      TotalOps: 5865,
    });
    expect(first.byDatabase[0]).toMatchObject({
      DatabaseId: 'server-1',
      DisplayName: 'Veyra 01',
      Reads: 3500,
      Writes: 820,
      TotalOps: 4320,
    });
    expect(first.byDatabase[1]).toMatchObject({
      DatabaseId: '(default)',
      DisplayName: 'Hệ Thống Chính',
      Reads: 1500,
      Deletes: 45,
      TotalOps: 1545,
    });

    // Lần 2 đọc từ cache, không gọi fetch lại
    const callsBefore = fetchMock.mock.calls.length;
    const second = await service.getDatabaseUsage(adminOperator, { days: 7 });
    expect(second.cached).toBe(true);
    expect(fetchMock.mock.calls.length).toBe(callsBefore);

    // forceRefresh gọi API mới
    const refreshed = await service.getDatabaseUsage(adminOperator, {
      days: 7,
      forceRefresh: true,
    });
    expect(refreshed.cached).toBe(false);
    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore);
  });

  it('hỗ trợ chế độ 24 giờ (days=1, granularity=hour)', async () => {
    const { service } = createService();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ timeSeries: [] }),
      }),
    );

    const res = await service.getDatabaseUsage(adminOperator, { days: 1 });
    expect(res.available).toBe(true);
    expect(res.granularity).toBe('hour');
    expect(res.series).toHaveLength(24);
  });
});

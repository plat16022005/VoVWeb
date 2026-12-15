import { Injectable, Logger } from '@nestjs/common';
import { GachaFirebaseService } from '../gacha/gacha-firebase.service.js';
import type { AuthenticatedOperator } from '../gacha/gacha.types.js';
import {
  DAY_MS,
  asRecord,
  getVietnamDateKey,
  shiftDateKey,
} from './analytics.helpers.js';
import type {
  AnalyticsDatabaseUsageResponse,
  DatabaseUsageClusterItem,
  DatabaseUsageGranularity,
  DatabaseUsageSeriesPoint,
  DatabaseUsageStatusCode,
  DatabaseUsageTotals,
} from './analytics.types.js';

const MONITORING_READ_SCOPE =
  'https://www.googleapis.com/auth/monitoring.read';
const METRICS = {
  reads: 'firestore.googleapis.com/document/read_count',
  writes: 'firestore.googleapis.com/document/write_count',
  deletes: 'firestore.googleapis.com/document/delete_count',
} as const;

const SERVER_LIST_DOC_PATH = 'GameConfig/ServerList';
const USAGE_CACHE_TTL_MS = 5 * 60_000;
const MAX_RETENTION_DAYS = 42;
const DAILY_QUOTA_REFERENCE = {
  Reads: 50_000,
  Writes: 20_000,
  Deletes: 20_000,
};

interface MonitoringPoint {
  interval?: {
    startTime?: string;
    endTime?: string;
  };
  value?: {
    int64Value?: string | number;
    doubleValue?: number;
  };
}

interface MonitoringTimeSeries {
  resource?: {
    type?: string;
    labels?: Record<string, string>;
  };
  points?: MonitoringPoint[];
}

interface MonitoringTimeSeriesResponse {
  timeSeries?: MonitoringTimeSeries[];
  nextPageToken?: string;
}

class MonitoringHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function clampUsageDays(raw?: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 7;
  return Math.min(MAX_RETENTION_DAYS, Math.max(1, Math.round(n)));
}

export function getVietnamHourBucket(ms: number): {
  key: string;
  label: string;
} {
  const shifted = new Date(ms + 7 * 3600_000);
  const datePart = shifted.toISOString().slice(0, 10);
  const hourPart = shifted.toISOString().slice(11, 13);
  return {
    key: `${datePart} ${hourPart}:00`,
    label: `${hourPart}:00`,
  };
}

export function formatDayLabel(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

function emptyTotals(): DatabaseUsageTotals {
  return { Reads: 0, Writes: 0, Deletes: 0, TotalOps: 0 };
}

function addOps(
  target: DatabaseUsageTotals,
  kind: 'reads' | 'writes' | 'deletes',
  amount: number,
): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  const rounded = Math.round(amount);
  if (kind === 'reads') target.Reads += rounded;
  else if (kind === 'writes') target.Writes += rounded;
  else target.Deletes += rounded;
  target.TotalOps = target.Reads + target.Writes + target.Deletes;
}

@Injectable()
export class AnalyticsDatabaseUsageService {
  private readonly logger = new Logger(AnalyticsDatabaseUsageService.name);
  private readonly cache = new Map<
    string,
    { expiresAt: number; data: AnalyticsDatabaseUsageResponse }
  >();

  constructor(private readonly firebase: GachaFirebaseService) {}

  clearCache(): void {
    this.cache.clear();
  }

  private buildUnavailableResponse(input: {
    statusCode: DatabaseUsageStatusCode;
    message: string;
    days: number;
    granularity: DatabaseUsageGranularity;
  }): AnalyticsDatabaseUsageResponse {
    return {
      available: false,
      statusCode: input.statusCode,
      message: input.message,
      days: input.days,
      granularity: input.granularity,
      today: emptyTotals(),
      periodTotal: emptyTotals(),
      dailyAverage: emptyTotals(),
      peakPoint: null,
      dailyQuotaReference: { ...DAILY_QUOTA_REFERENCE },
      series: [],
      byDatabase: [],
      fetchedAt: new Date().toISOString(),
      cached: false,
    };
  }

  private async getServerNameMap(
    token: string,
  ): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    try {
      const doc = await this.firebase.getDocument(SERVER_LIST_DOC_PATH, token);
      if (!doc) return map;
      const obj = this.firebase.docToObject(doc);
      for (const [serverId, rawVal] of Object.entries(obj)) {
        const rec = asRecord(rawVal);
        const name = typeof rec.Name === 'string' ? rec.Name.trim() : '';
        map.set(serverId, name || serverId);
      }
    } catch {
      // Fallback to raw serverId if ServerList lookup fails
    }
    return map;
  }

  private async fetchMetricTimeSeries(
    accessToken: string,
    projectId: string,
    metricType: string,
    startIso: string,
    endIso: string,
    alignmentSeconds: number,
  ): Promise<MonitoringTimeSeries[]> {
    const collected: MonitoringTimeSeries[] = [];
    let pageToken = '';

    for (let page = 0; page < 5; page++) {
      const params = new URLSearchParams({
        filter: `metric.type="${metricType}"`,
        'interval.startTime': startIso,
        'interval.endTime': endIso,
        'aggregation.alignmentPeriod': `${alignmentSeconds}s`,
        'aggregation.perSeriesAligner': 'ALIGN_SUM',
        view: 'FULL',
        pageSize: '1000',
      });
      if (pageToken) {
        params.set('pageToken', pageToken);
      }

      const url = `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(
        projectId,
      )}/timeSeries?${params.toString()}`;

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        const bodyText = await response.text().catch(() => '');
        throw new MonitoringHttpError(
          response.status,
          bodyText || `HTTP ${response.status}`,
        );
      }

      const json = (await response.json()) as MonitoringTimeSeriesResponse;
      if (Array.isArray(json.timeSeries)) {
        collected.push(...json.timeSeries);
      }
      if (!json.nextPageToken) {
        break;
      }
      pageToken = json.nextPageToken;
    }

    return collected;
  }

  async getDatabaseUsage(
    operator: AuthenticatedOperator,
    options?: { days?: number; forceRefresh?: boolean },
  ): Promise<AnalyticsDatabaseUsageResponse> {
    const days = clampUsageDays(options?.days);
    const granularity: DatabaseUsageGranularity = days === 1 ? 'hour' : 'day';
    const cacheKey = `${days}:${granularity}`;
    const nowMs = Date.now();

    if (!options?.forceRefresh) {
      const cached = this.cache.get(cacheKey);
      if (cached && cached.expiresAt > nowMs) {
        return { ...cached.data, cached: true };
      }
    }

    let accessToken: string | null = null;
    try {
      accessToken = await this.firebase.getServiceAccountAccessTokenForScope(
        MONITORING_READ_SCOPE,
      );
    } catch (err) {
      this.logger.warn(
        `Không thể cấp OAuth2 token cho Cloud Monitoring (kiểm tra FIREBASE_SERVICE_ACCOUNT_JSON): ${
          err instanceof Error ? err.message : 'unknown error'
        }`,
      );
      return this.buildUnavailableResponse({
        statusCode: 'MISSING_CREDENTIALS',
        message:
          'Hệ thống máy chủ chưa được cấu hình thông tin xác thực quản trị để đồng bộ số liệu lưu lượng dữ liệu.',
        days,
        granularity,
      });
    }

    if (!accessToken) {
      this.logger.warn(
        'Thiếu FIREBASE_SERVICE_ACCOUNT_JSON hoặc GOOGLE_APPLICATION_CREDENTIALS (cần quyền roles/monitoring.viewer) để đọc Cloud Monitoring API.',
      );
      return this.buildUnavailableResponse({
        statusCode: 'MISSING_CREDENTIALS',
        message:
          'Chưa kích hoạt cấu hình kết nối thống kê lưu lượng trên máy chủ. Vui lòng thiết lập chứng thư quản trị để thu thập dữ liệu.',
        days,
        granularity,
      });
    }

    const endMs = nowMs;
    const todayKey = getVietnamDateKey(endMs);
    let startMs = endMs - 24 * 3600_000;
    let alignmentSeconds = 3600;

    const bucketsMap = new Map<string, DatabaseUsageSeriesPoint>();
    if (granularity === 'hour') {
      const currentHourBucket = getVietnamHourBucket(endMs);
      const currentHourEndMs = Date.parse(
        `${currentHourBucket.key.replace(' ', 'T')}:00+07:00`,
      );
      const baseHourMs = Number.isFinite(currentHourEndMs)
        ? currentHourEndMs
        : endMs;
      startMs = baseHourMs - 23 * 3600_000;
      for (let i = 0; i < 24; i++) {
        const slot = getVietnamHourBucket(startMs + i * 3600_000);
        bucketsMap.set(slot.key, {
          Key: slot.key,
          Label: slot.label,
          Reads: 0,
          Writes: 0,
          Deletes: 0,
          TotalOps: 0,
        });
      }
      alignmentSeconds = 3600;
    } else {
      const startDateKey = shiftDateKey(todayKey, -(days - 1));
      const parsedStart = Date.parse(`${startDateKey}T00:00:00+07:00`);
      startMs = Number.isFinite(parsedStart)
        ? parsedStart
        : endMs - days * DAY_MS;
      for (let i = 0; i < days; i++) {
        const key = shiftDateKey(startDateKey, i);
        bucketsMap.set(key, {
          Key: key,
          Label: formatDayLabel(key),
          Reads: 0,
          Writes: 0,
          Deletes: 0,
          TotalOps: 0,
        });
      }
      alignmentSeconds = days <= 14 ? 3600 : 21600;
    }

    const startIso = new Date(startMs).toISOString();
    const endIso = new Date(endMs).toISOString();
    const projectId = this.firebase.projectId;

    let readSeries: MonitoringTimeSeries[];
    let writeSeries: MonitoringTimeSeries[];
    let deleteSeries: MonitoringTimeSeries[];
    let serverNameMap: Map<string, string>;

    try {
      [readSeries, writeSeries, deleteSeries, serverNameMap] =
        await Promise.all([
          this.fetchMetricTimeSeries(
            accessToken,
            projectId,
            METRICS.reads,
            startIso,
            endIso,
            alignmentSeconds,
          ),
          this.fetchMetricTimeSeries(
            accessToken,
            projectId,
            METRICS.writes,
            startIso,
            endIso,
            alignmentSeconds,
          ),
          this.fetchMetricTimeSeries(
            accessToken,
            projectId,
            METRICS.deletes,
            startIso,
            endIso,
            alignmentSeconds,
          ),
          this.getServerNameMap(operator.authTokenForFirestore),
        ]);
    } catch (err) {
      if (err instanceof MonitoringHttpError && err.status === 403) {
        this.logger.warn(
          `Cloud Monitoring trả về HTTP 403. Hãy cấp quyền IAM "Monitoring Viewer" (roles/monitoring.viewer) cho Service Account và bật Cloud Monitoring API: ${err.message}`,
        );
        return this.buildUnavailableResponse({
          statusCode: 'PERMISSION_DENIED',
          message:
            'Tài khoản dịch vụ chưa được cấp quyền xem số liệu giám sát. Vui lòng bổ sung quyền xem giám sát hệ thống và thử lại.',
          days,
          granularity,
        });
      }

      this.logger.warn(
        `Không thể đọc dữ liệu lưu lượng từ Cloud Monitoring API: ${
          err instanceof Error ? err.message : 'unknown error'
        }`,
      );
      return this.buildUnavailableResponse({
        statusCode: 'API_UNAVAILABLE',
        message:
          'Dịch vụ đo lưu lượng dữ liệu hiện tạm gián đoạn hoặc chưa phản hồi. Vui lòng thử lại sau ít phút.',
        days,
        granularity,
      });
    }

    const dbTotalsMap = new Map<string, DatabaseUsageTotals>();
    const periodTotal = emptyTotals();

    const ingestMetric = (
      kind: 'reads' | 'writes' | 'deletes',
      seriesList: MonitoringTimeSeries[],
    ) => {
      for (const ts of seriesList) {
        const databaseId =
          (typeof ts.resource?.labels?.database_id === 'string' &&
            ts.resource.labels.database_id.trim()) ||
          '(default)';
        const points = Array.isArray(ts.points) ? ts.points : [];

        for (const point of points) {
          const rawVal = point.value?.int64Value ?? point.value?.doubleValue ?? 0;
          const numVal = Number(rawVal);
          if (!Number.isFinite(numVal) || numVal <= 0) continue;

          const timeStr =
            point.interval?.endTime || point.interval?.startTime || '';
          const pointMs = timeStr ? Date.parse(timeStr) : Number.NaN;
          if (!Number.isFinite(pointMs)) continue;

          const bucketKey =
            granularity === 'hour'
              ? getVietnamHourBucket(pointMs).key
              : getVietnamDateKey(pointMs);
          const bucket = bucketsMap.get(bucketKey);
          if (bucket) {
            addOps(bucket, kind, numVal);
          }

          let dbTotals = dbTotalsMap.get(databaseId);
          if (!dbTotals) {
            dbTotals = emptyTotals();
            dbTotalsMap.set(databaseId, dbTotals);
          }
          addOps(dbTotals, kind, numVal);
          addOps(periodTotal, kind, numVal);
        }
      }
    };

    ingestMetric('reads', readSeries);
    ingestMetric('writes', writeSeries);
    ingestMetric('deletes', deleteSeries);

    const series = Array.from(bucketsMap.values());

    const today = emptyTotals();
    if (granularity === 'day') {
      const todayPoint = bucketsMap.get(todayKey);
      if (todayPoint) {
        today.Reads = todayPoint.Reads;
        today.Writes = todayPoint.Writes;
        today.Deletes = todayPoint.Deletes;
        today.TotalOps = todayPoint.TotalOps;
      }
    } else {
      for (const point of series) {
        if (point.Key.startsWith(todayKey)) {
          today.Reads += point.Reads;
          today.Writes += point.Writes;
          today.Deletes += point.Deletes;
          today.TotalOps += point.TotalOps;
        }
      }
    }

    const dailyAverage: DatabaseUsageTotals =
      granularity === 'day'
        ? {
            Reads: Math.round(periodTotal.Reads / days),
            Writes: Math.round(periodTotal.Writes / days),
            Deletes: Math.round(periodTotal.Deletes / days),
            TotalOps: Math.round(periodTotal.TotalOps / days),
          }
        : { ...periodTotal };

    let peakPoint: AnalyticsDatabaseUsageResponse['peakPoint'] = null;
    for (const point of series) {
      if (point.TotalOps > 0 && (!peakPoint || point.TotalOps > peakPoint.TotalOps)) {
        peakPoint = { ...point };
      }
    }

    const byDatabase: DatabaseUsageClusterItem[] = Array.from(
      dbTotalsMap.entries(),
    )
      .map(([databaseId, totals]) => {
        const displayName =
          databaseId === '(default)'
            ? 'Hệ Thống Chính'
            : serverNameMap.get(databaseId) || databaseId;
        const sharePct =
          periodTotal.TotalOps > 0
            ? Math.round((totals.TotalOps / periodTotal.TotalOps) * 1000) / 10
            : 0;
        return {
          DatabaseId: databaseId,
          DisplayName: displayName,
          Reads: totals.Reads,
          Writes: totals.Writes,
          Deletes: totals.Deletes,
          TotalOps: totals.TotalOps,
          SharePct: sharePct,
        };
      })
      .sort((a, b) => b.TotalOps - a.TotalOps);

    const result: AnalyticsDatabaseUsageResponse = {
      available: true,
      statusCode: 'OK',
      message: null,
      days,
      granularity,
      today,
      periodTotal,
      dailyAverage,
      peakPoint,
      dailyQuotaReference: { ...DAILY_QUOTA_REFERENCE },
      series,
      byDatabase,
      fetchedAt: new Date(nowMs).toISOString(),
      cached: false,
    };

    this.cache.set(cacheKey, {
      expiresAt: nowMs + USAGE_CACHE_TTL_MS,
      data: result,
    });

    return result;
  }
}

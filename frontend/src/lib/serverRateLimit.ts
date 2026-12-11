import { NextResponse } from "next/server";

interface BucketRecord {
  timestamps: number[];
}

const routeBuckets = new Map<string, BucketRecord>();
const MAX_BUCKETS = 5_000;

export function extractNextRequestIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff && xff.trim()) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp && realIp.trim()) return realIp.trim();
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp && cfIp.trim()) return cfIp.trim();
  return "unknown";
}

function formatWaitVi(seconds: number): string {
  const s = Math.max(1, Math.ceil(seconds));
  if (s < 60) return `${s} giây`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return rem === 0 ? `${mins} phút` : `${mins} phút ${rem} giây`;
}

function pruneRouteBuckets(now: number, windowMs: number): void {
  const cutoff = now - Math.max(windowMs, 10 * 60 * 1000);
  for (const [k, rec] of routeBuckets.entries()) {
    const active = rec.timestamps.filter((t) => t > cutoff);
    if (active.length === 0) {
      routeBuckets.delete(k);
    } else if (active.length !== rec.timestamps.length) {
      rec.timestamps = active;
    }
  }
  while (routeBuckets.size > MAX_BUCKETS) {
    const firstKey = routeBuckets.keys().next().value;
    if (firstKey === undefined) break;
    routeBuckets.delete(firstKey);
  }
}

export interface RouteRateLimitResult {
  allowed: boolean;
  response?: NextResponse;
  headers: Record<string, string>;
}

export function applyRouteRateLimit(
  req: Request,
  options: {
    name: string;
    limit: number;
    windowSeconds: number;
    message?: string;
    now?: number;
  }
): RouteRateLimitResult {
  const now = options.now ?? Date.now();
  const safeLimit = Math.max(1, Math.trunc(options.limit));
  const windowMs = Math.max(1_000, Math.trunc(options.windowSeconds * 1000));
  const cutoff = now - windowMs;
  const ip = extractNextRequestIp(req);
  const key = `${options.name}:${ip}`;

  const prev = routeBuckets.get(key)?.timestamps || [];
  const active = prev.filter((t) => t > cutoff);

  if (active.length >= safeLimit) {
    routeBuckets.set(key, { timestamps: active });
    const oldest = active[0] ?? now;
    const resetAtSec = Math.ceil((oldest + windowMs) / 1000);
    const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));

    const headers: Record<string, string> = {
      "X-RateLimit-Limit": String(safeLimit),
      "X-RateLimit-Remaining": "0",
      "X-RateLimit-Reset": String(resetAtSec),
      "Retry-After": String(retryAfter),
    };

    const baseMsg =
      options.message ||
      "Bạn gửi yêu cầu quá nhanh. Vui lòng thử lại sau ít phút.";
    const waitLabel = formatWaitVi(retryAfter);

    return {
      allowed: false,
      headers,
      response: NextResponse.json(
        {
          error: `${baseMsg} (Thử lại sau ${waitLabel})`,
          retryAfterSeconds: retryAfter,
        },
        { status: 429, headers }
      ),
    };
  }

  active.push(now);
  routeBuckets.set(key, { timestamps: active });
  if (routeBuckets.size > MAX_BUCKETS) {
    pruneRouteBuckets(now, windowMs);
  }

  const oldest = active[0] ?? now;
  const resetAtSec = Math.ceil((oldest + windowMs) / 1000);
  const remaining = Math.max(0, safeLimit - active.length);

  return {
    allowed: true,
    headers: {
      "X-RateLimit-Limit": String(safeLimit),
      "X-RateLimit-Remaining": String(remaining),
      "X-RateLimit-Reset": String(resetAtSec),
    },
  };
}

export function resetServerRouteRateLimits(): void {
  routeBuckets.clear();
}

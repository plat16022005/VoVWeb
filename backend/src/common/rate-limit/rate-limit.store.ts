import { createHash } from 'node:crypto';

export interface RateLimitConsumeResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

export interface RateLimitRequestLike {
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
  socket?: { remoteAddress?: string };
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxEntries: number;
  private pruneCounter = 0;

  constructor(maxEntries = 10_000) {
    this.maxEntries = Math.max(100, maxEntries);
  }

  consume(
    key: string,
    limit: number,
    windowMs: number,
    now = Date.now(),
  ): RateLimitConsumeResult {
    const safeLimit = Math.max(1, Math.trunc(limit));
    const safeWindowMs = Math.max(1_000, Math.trunc(windowMs));
    const cutoff = now - safeWindowMs;

    const prev = this.buckets.get(key) || [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= safeLimit) {
      this.buckets.set(key, active);
      const oldest = active[0] ?? now;
      const resetAtMs = oldest + safeWindowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - now) / 1000));
      return {
        allowed: false,
        limit: safeLimit,
        remaining: 0,
        resetAtMs,
        retryAfterSeconds,
      };
    }

    active.push(now);
    this.buckets.set(key, active);

    this.pruneCounter++;
    if (this.buckets.size > this.maxEntries || this.pruneCounter >= 500) {
      this.prune(now, safeWindowMs);
      this.pruneCounter = 0;
    }

    const oldest = active[0] ?? now;
    const resetAtMs = oldest + safeWindowMs;
    return {
      allowed: true,
      limit: safeLimit,
      remaining: Math.max(0, safeLimit - active.length),
      resetAtMs,
      retryAfterSeconds: 0,
    };
  }

  private prune(now: number, maxAgeMs: number): void {
    const cutoff = now - Math.max(maxAgeMs, 15 * 60 * 1000);
    for (const [k, timestamps] of this.buckets.entries()) {
      const alive = timestamps.filter((ts) => ts > cutoff);
      if (alive.length === 0) {
        this.buckets.delete(k);
      } else if (alive.length !== timestamps.length) {
        this.buckets.set(k, alive);
      }
    }

    while (this.buckets.size > this.maxEntries) {
      const firstKey = this.buckets.keys().next().value;
      if (firstKey === undefined) break;
      this.buckets.delete(firstKey);
    }
  }

  reset(): void {
    this.buckets.clear();
    this.pruneCounter = 0;
  }

  get size(): number {
    return this.buckets.size;
  }
}

export function extractClientIp(req?: RateLimitRequestLike): string {
  if (!req) return 'unknown';
  const headers = req.headers || {};
  const xff = headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  } else if (Array.isArray(xff) && xff.length > 0 && xff[0]?.trim()) {
    const first = xff[0].split(',')[0]?.trim();
    if (first) return first;
  }

  const xRealIp = headers['x-real-ip'];
  if (typeof xRealIp === 'string' && xRealIp.trim()) {
    return xRealIp.trim();
  }

  if (typeof req.ip === 'string' && req.ip.trim()) {
    return req.ip.trim();
  }

  const remote = req.socket?.remoteAddress;
  if (typeof remote === 'string' && remote.trim()) {
    return remote.trim();
  }

  return 'unknown';
}

export function extractActorKey(
  req: RateLimitRequestLike | undefined,
  keyBy: 'ip' | 'user-or-ip' = 'user-or-ip',
): string {
  const clientIp = extractClientIp(req);
  if (keyBy === 'ip' || !req?.headers) {
    return `ip:${clientIp}`;
  }

  const rawAuth = req.headers.authorization;
  const authStr = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  if (typeof authStr === 'string' && authStr.startsWith('Bearer ')) {
    const token = authStr.slice(7).trim();
    if (token) {
      const parts = token.split('.');
      if (parts.length === 3 && parts[1]) {
        try {
          const payload = JSON.parse(
            Buffer.from(parts[1], 'base64url').toString('utf-8'),
          ) as Record<string, unknown>;
          const sub =
            typeof payload.sub === 'string' && payload.sub.trim()
              ? payload.sub.trim()
              : typeof payload.user_id === 'string' && payload.user_id.trim()
                ? payload.user_id.trim()
                : '';
          if (sub) {
            return `uid:${sub}`;
          }
        } catch {
          // fallback to token hash
        }
      }
      const digest = createHash('sha256')
        .update(token)
        .digest('hex')
        .slice(0, 16);
      return `tok:${digest}`;
    }
  }

  return `ip:${clientIp}`;
}

export function formatRetryAfterVi(seconds: number): string {
  const s = Math.max(1, Math.ceil(seconds));
  if (s < 60) return `${s} giây`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (rem === 0) return `${mins} phút`;
  return `${mins} phút ${rem} giây`;
}

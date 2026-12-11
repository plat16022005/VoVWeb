import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_METADATA_KEY = 'vov:rate_limit_options';
export const SKIP_RATE_LIMIT_METADATA_KEY = 'vov:skip_rate_limit';

export interface RateLimitOptions {
  name?: string;
  limit: number;
  windowSeconds: number;
  keyBy?: 'ip' | 'user-or-ip';
  message?: string;
}

export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_METADATA_KEY, options);

export const SkipRateLimit = () =>
  SetMetadata(SKIP_RATE_LIMIT_METADATA_KEY, true);

import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  RATE_LIMIT_METADATA_KEY,
  RateLimitOptions,
  SKIP_RATE_LIMIT_METADATA_KEY,
} from './rate-limit.decorator.js';
import {
  RateLimitConsumeResult,
  RateLimitRequestLike,
  SlidingWindowRateLimiter,
  extractActorKey,
  formatRetryAfterVi,
} from './rate-limit.store.js';

interface ResponseLike {
  setHeader?: (name: string, value: string | number) => void;
}

interface HttpRequestLike extends RateLimitRequestLike {
  method?: string;
  route?: { path?: string };
  path?: string;
}

const DEFAULT_GLOBAL_RATE_LIMIT: RateLimitOptions = {
  name: 'global-default',
  limit: 120,
  windowSeconds: 60,
  keyBy: 'user-or-ip',
  message: 'Bạn đang gửi yêu cầu quá nhanh. Vui lòng chờ ít giây rồi thử lại.',
};

@Injectable()
export class RateLimitService {
  private readonly limiter = new SlidingWindowRateLimiter(15_000);

  consume(
    key: string,
    limit: number,
    windowSeconds: number,
    now = Date.now(),
  ): RateLimitConsumeResult {
    return this.limiter.consume(key, limit, windowSeconds * 1000, now);
  }

  reset(): void {
    this.limiter.reset();
  }
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimitService: RateLimitService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }

    const skip = this.reflector.getAllAndOverride<boolean>(
      SKIP_RATE_LIMIT_METADATA_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (skip) {
      return true;
    }

    const routeOptions = this.reflector.getAllAndOverride<
      RateLimitOptions | undefined
    >(RATE_LIMIT_METADATA_KEY, [context.getHandler(), context.getClass()]);

    const options = routeOptions || DEFAULT_GLOBAL_RATE_LIMIT;
    const req = context.switchToHttp().getRequest<HttpRequestLike>();
    const res = context.switchToHttp().getResponse<ResponseLike>();

    const actorKey = extractActorKey(req, options.keyBy || 'user-or-ip');
    const bucketName =
      options.name ||
      (routeOptions
        ? `${req?.method || 'REQ'}:${req?.route?.path || req?.path || 'route'}`
        : 'global-default');
    const fullKey = `${bucketName}:${actorKey}`;

    const result = this.rateLimitService.consume(
      fullKey,
      options.limit,
      options.windowSeconds,
    );

    if (res?.setHeader) {
      res.setHeader('X-RateLimit-Limit', String(result.limit));
      res.setHeader('X-RateLimit-Remaining', String(result.remaining));
      res.setHeader(
        'X-RateLimit-Reset',
        String(Math.ceil(result.resetAtMs / 1000)),
      );
    }

    if (!result.allowed) {
      if (res?.setHeader) {
        res.setHeader('Retry-After', String(result.retryAfterSeconds));
      }
      const waitLabel = formatRetryAfterVi(result.retryAfterSeconds);
      const baseMessage =
        options.message ||
        'Thao tác quá nhanh. Vui lòng thử lại sau ít phút.';
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          message: `${baseMessage} (Thử lại sau ${waitLabel})`,
          retryAfterSeconds: result.retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}

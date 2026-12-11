import {
  BadRequestException,
  ExecutionContext,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { AuthController } from '../../modules/auth/auth.controller.js';
import { AuthService } from '../../modules/auth/auth.service.js';
import {
  RATE_LIMIT_METADATA_KEY,
  SKIP_RATE_LIMIT_METADATA_KEY,
} from './rate-limit.decorator.js';
import { RateLimitGuard, RateLimitService } from './rate-limit.guard.js';
import {
  SlidingWindowRateLimiter,
  extractActorKey,
  extractClientIp,
  formatRetryAfterVi,
} from './rate-limit.store.js';

describe('RateLimit System', () => {
  describe('SlidingWindowRateLimiter & helpers', () => {
    it('cho phép tới đúng limit, chặn ở lượt tiếp theo và mở lại khi hết cửa sổ', () => {
      const limiter = new SlidingWindowRateLimiter(500);
      const now = 1_700_000_000_000;

      const r1 = limiter.consume('k1', 3, 60_000, now);
      const r2 = limiter.consume('k1', 3, 60_000, now + 10_000);
      const r3 = limiter.consume('k1', 3, 60_000, now + 20_000);
      const r4 = limiter.consume('k1', 3, 60_000, now + 30_000);

      expect(r1.allowed).toBe(true);
      expect(r1.remaining).toBe(2);
      expect(r2.remaining).toBe(1);
      expect(r3.remaining).toBe(0);

      expect(r4.allowed).toBe(false);
      expect(r4.remaining).toBe(0);
      expect(r4.retryAfterSeconds).toBe(30);

      // Sau khi qua 61s, lượt đầu tiên hết hạn -> cho phép trở lại
      const r5 = limiter.consume('k1', 3, 60_000, now + 61_000);
      expect(r5.allowed).toBe(true);
    });

    it('giới hạn kích thước bộ nhớ khi có nhiều key vượt maxEntries', () => {
      const limiter = new SlidingWindowRateLimiter(100);
      const now = 1_700_000_000_000;
      for (let i = 0; i < 150; i++) {
        limiter.consume(`ip:${i}`, 5, 60_000, now);
      }
      expect(limiter.size).toBeLessThanOrEqual(100);
    });

    it('trích xuất chính xác IP, JWT sub và định dạng thời gian chờ tiếng Việt', () => {
      expect(
        extractClientIp({
          headers: { 'x-forwarded-for': '203.0.113.5, 10.0.0.1' },
          ip: '127.0.0.1',
        }),
      ).toBe('203.0.113.5');
      expect(
        extractClientIp({ headers: { 'x-real-ip': '198.51.100.2' } }),
      ).toBe('198.51.100.2');
      expect(extractClientIp(undefined)).toBe('unknown');

      const headerPart = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString(
        'base64url',
      );
      const payloadPart = Buffer.from(
        JSON.stringify({ sub: 'user_abc_123' }),
      ).toString('base64url');
      const fakeJwt = `${headerPart}.${payloadPart}.sig`;

      expect(
        extractActorKey(
          {
            headers: {
              authorization: `Bearer ${fakeJwt}`,
              'x-forwarded-for': '203.0.113.5',
            },
          },
          'user-or-ip',
        ),
      ).toBe('uid:user_abc_123');

      expect(
        extractActorKey(
          {
            headers: {
              authorization: `Bearer ${fakeJwt}`,
              'x-forwarded-for': '203.0.113.5',
            },
          },
          'ip',
        ),
      ).toBe('ip:203.0.113.5');

      expect(
        extractActorKey(
          { headers: { authorization: 'Bearer opaque-token-xyz' } },
          'user-or-ip',
        ),
      ).toMatch(/^tok:[a-f0-9]{16}$/);

      expect(formatRetryAfterVi(45)).toBe('45 giây');
      expect(formatRetryAfterVi(120)).toBe('2 phút');
      expect(formatRetryAfterVi(135)).toBe('2 phút 15 giây');
    });
  });

  describe('RateLimitGuard', () => {
    let rateLimitService: RateLimitService;
    let reflector: Reflector;
    let guard: RateLimitGuard;

    const createHttpContext = (
      ip: string,
      opts?: { skip?: boolean; routeLimit?: { limit: number; windowSeconds: number; name?: string } },
    ) => {
      const headersSent: Record<string, string> = {};
      const handler = () => undefined;
      class DummyCtrl {}

      vi.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) => {
        if (key === SKIP_RATE_LIMIT_METADATA_KEY) return Boolean(opts?.skip);
        if (key === RATE_LIMIT_METADATA_KEY) return opts?.routeLimit;
        return undefined;
      });

      const ctx = {
        getType: () => 'http',
        getHandler: () => handler,
        getClass: () => DummyCtrl,
        switchToHttp: () => ({
          getRequest: () => ({
            method: 'POST',
            path: '/api/test',
            headers: { 'x-forwarded-for': ip },
          }),
          getResponse: () => ({
            setHeader: (name: string, value: string | number) => {
              headersSent[name] = String(value);
            },
          }),
        }),
      } as unknown as ExecutionContext;

      return { ctx, headersSent };
    };

    beforeEach(() => {
      rateLimitService = new RateLimitService();
      reflector = new Reflector();
      guard = new RateLimitGuard(reflector, rateLimitService);
    });

    it('bỏ qua route có @SkipRateLimit()', () => {
      const { ctx } = createHttpContext('1.2.3.4', { skip: true });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('gắn headers X-RateLimit-* và ném HTTP 429 kèm Retry-After khi vượt ngưỡng', () => {
      const rule = {
        name: 'custom-test',
        limit: 2,
        windowSeconds: 60,
      };
      const first = createHttpContext('10.0.0.5', { routeLimit: rule });
      expect(guard.canActivate(first.ctx)).toBe(true);
      expect(first.headersSent['X-RateLimit-Limit']).toBe('2');
      expect(first.headersSent['X-RateLimit-Remaining']).toBe('1');

      const second = createHttpContext('10.0.0.5', { routeLimit: rule });
      expect(guard.canActivate(second.ctx)).toBe(true);
      expect(second.headersSent['X-RateLimit-Remaining']).toBe('0');

      const third = createHttpContext('10.0.0.5', { routeLimit: rule });
      try {
        guard.canActivate(third.ctx);
        expect.unreachable('Phải ném HttpException 429');
      } catch (err) {
        expect(err).toBeInstanceOf(HttpException);
        expect((err as HttpException).getStatus()).toBe(
          HttpStatus.TOO_MANY_REQUESTS,
        );
        expect(third.headersSent['Retry-After']).toBeTruthy();
      }
    });
  });

  describe('AuthController.guardAuthAction (/api/auth/guard)', () => {
    let authController: AuthController;
    let rateLimitService: RateLimitService;

    beforeEach(() => {
      rateLimitService = new RateLimitService();
      const authService = new AuthService();
      authController = new AuthController(authService, rateLimitService);
    });

    const mockReq = (ip: string) =>
      ({
        headers: { 'x-forwarded-for': ip },
      }) as unknown as Request;

    const mockRes = () => {
      const headers: Record<string, string> = {};
      return {
        headers,
        res: {
          setHeader: (k: string, v: string) => {
            headers[k] = v;
          },
        } as unknown as Response,
      };
    };

    it('chặn spam tạo tài khoản (register) sau 3 lần từ cùng IP', () => {
      for (let i = 0; i < 3; i++) {
        const { res } = mockRes();
        expect(
          authController.guardAuthAction(
            { action: 'register', identifier: `u${i}@veyra.io` },
            mockReq('203.0.113.10'),
            res,
          ),
        ).toEqual({ allowed: true, remaining: 2 - i });
      }

      const fourth = mockRes();
      expect(() =>
        authController.guardAuthAction(
          { action: 'register', identifier: 'u4@veyra.io' },
          mockReq('203.0.113.10'),
          fourth.res,
        ),
      ).toThrow(HttpException);
      expect(fourth.headers['Retry-After']).toBeTruthy();
    });

    it('chặn spam tài khoản Khách (guest) sau 3 lần và spam quên mật khẩu theo email sau 2 lần', () => {
      for (let i = 0; i < 3; i++) {
        const { res } = mockRes();
        authController.guardAuthAction(
          { action: 'guest' },
          mockReq('203.0.113.20'),
          res,
        );
      }
      expect(() =>
        authController.guardAuthAction(
          { action: 'guest' },
          mockReq('203.0.113.20'),
          mockRes().res,
        ),
      ).toThrow(HttpException);

      // Forgot password: tối đa 2 lần cho cùng email (dù đổi IP)
      authController.guardAuthAction(
        { action: 'forgot_password', identifier: 'victim@veyra.io' },
        mockReq('198.51.100.1'),
        mockRes().res,
      );
      authController.guardAuthAction(
        { action: 'forgot_password', identifier: 'victim@veyra.io' },
        mockReq('198.51.100.2'),
        mockRes().res,
      );
      expect(() =>
        authController.guardAuthAction(
          { action: 'forgot_password', identifier: 'victim@veyra.io' },
          mockReq('198.51.100.3'),
          mockRes().res,
        ),
      ).toThrow(HttpException);
    });

    it('ném BadRequestException nếu action không hợp lệ', () => {
      expect(() =>
        authController.guardAuthAction(
          { action: 'unknown' },
          mockReq('127.0.0.1'),
          mockRes().res,
        ),
      ).toThrow(BadRequestException);
    });
  });
});

import { HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { RateLimitService } from '../../common/rate-limit/rate-limit.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

describe('AuthController (guardAuthAction)', () => {
  let controller: AuthController;
  let rateLimitService: RateLimitService;

  const mockReq = {
    ip: '127.0.0.1',
    headers: {},
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as Request;

  const mockRes = {
    setHeader: vi.fn(),
  } as unknown as Response;

  beforeEach(() => {
    rateLimitService = new RateLimitService();
    controller = new AuthController(new AuthService(), rateLimitService);
  });

  it('cho phép change_password tối đa 5 lần trong cửa sổ và chặn lần thứ 6 với mã 429', () => {
    for (let i = 0; i < 5; i++) {
      const result = controller.guardAuthAction(
        { action: 'change_password', identifier: 'Player@Veyra.game' },
        mockReq,
        mockRes,
      );
      expect(result.allowed).toBe(true);
    }

    try {
      controller.guardAuthAction(
        { action: 'change_password', identifier: 'Player@Veyra.game' },
        mockReq,
        mockRes,
      );
      expect.unreachable('Phải ném HttpException 429 ở lần thứ 6');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  });
});

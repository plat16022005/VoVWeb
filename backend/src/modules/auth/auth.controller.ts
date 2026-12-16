import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  RateLimit,
  SkipRateLimit,
} from '../../common/rate-limit/rate-limit.decorator.js';
import { RateLimitService } from '../../common/rate-limit/rate-limit.guard.js';
import {
  extractClientIp,
  formatRetryAfterVi,
} from '../../common/rate-limit/rate-limit.store.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

export type AuthGuardAction =
  | 'register'
  | 'guest'
  | 'login'
  | 'forgot_password'
  | 'change_password';

interface AuthGuardBody {
  action?: string;
  identifier?: string;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly rateLimitService: RateLimitService,
  ) {}

  // POST /api/auth/guard — Chống spam tạo tài khoản / brute-force đăng nhập / quên mật khẩu
  @Post('guard')
  @HttpCode(HttpStatus.OK)
  @SkipRateLimit()
  guardAuthAction(
    @Body() body: AuthGuardBody | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const action = String(body?.action || '').trim().toLowerCase();
    const validActions: readonly AuthGuardAction[] = [
      'register',
      'guest',
      'login',
      'forgot_password',
      'change_password',
    ];
    if (!validActions.includes(action as AuthGuardAction)) {
      throw new BadRequestException('Hành động xác thực không hợp lệ.');
    }

    const clientIp = extractClientIp(req);
    const identifier = String(body?.identifier || '')
      .trim()
      .toLowerCase()
      .slice(0, 200);

    const checks: Array<{
      key: string;
      limit: number;
      windowSeconds: number;
      baseMessage: string;
    }> = [];

    if (action === 'register') {
      checks.push({
        key: `auth-guard:register:ip:${clientIp}`,
        limit: 3,
        windowSeconds: 900,
        baseMessage:
          'Bạn đã tạo tài khoản quá nhiều lần liên tiếp. Vui lòng thử lại sau ít phút.',
      });
    } else if (action === 'guest') {
      checks.push({
        key: `auth-guard:guest:ip:${clientIp}`,
        limit: 3,
        windowSeconds: 900,
        baseMessage:
          'Bạn đã khởi tạo tài khoản Khách quá nhiều lần liên tiếp. Vui lòng chờ ít phút hoặc đăng nhập bằng tài khoản sẵn có.',
      });
    } else if (action === 'login') {
      checks.push({
        key: `auth-guard:login:ip:${clientIp}`,
        limit: 10,
        windowSeconds: 900,
        baseMessage:
          'Bạn đã thử đăng nhập quá nhiều lần liên tiếp. Vui lòng chờ ít phút rồi thử lại.',
      });
      if (identifier) {
        checks.push({
          key: `auth-guard:login:id:${clientIp}:${identifier}`,
          limit: 6,
          windowSeconds: 900,
          baseMessage:
            'Tài khoản này đang được thử đăng nhập quá nhiều lần. Vui lòng chờ ít phút rồi thử lại.',
        });
      }
    } else if (action === 'forgot_password') {
      checks.push({
        key: `auth-guard:forgot:ip:${clientIp}`,
        limit: 3,
        windowSeconds: 900,
        baseMessage:
          'Bạn đã yêu cầu khôi phục mật khẩu quá nhiều lần. Vui lòng chờ ít phút rồi thử lại.',
      });
      if (identifier) {
        checks.push({
          key: `auth-guard:forgot:email:${identifier}`,
          limit: 2,
          windowSeconds: 900,
          baseMessage:
            'Email này vừa yêu cầu khôi phục mật khẩu quá nhiều lần. Vui lòng kiểm tra hộp thư hoặc thử lại sau ít phút.',
        });
      }
    } else if (action === 'change_password') {
      checks.push({
        key: `auth-guard:change-password:ip:${clientIp}`,
        limit: 5,
        windowSeconds: 900,
        baseMessage:
          'Bạn đã thử đổi mật khẩu quá nhiều lần liên tiếp. Vui lòng chờ ít phút rồi thử lại.',
      });
      if (identifier) {
        checks.push({
          key: `auth-guard:change-password:email:${identifier}`,
          limit: 5,
          windowSeconds: 900,
          baseMessage:
            'Bạn đã thử đổi mật khẩu quá nhiều lần liên tiếp. Vui lòng chờ ít phút rồi thử lại.',
        });
      }
    }

    let primaryResult = {
      limit: 10,
      remaining: 9,
      resetAtMs: Date.now() + 900_000,
    };

    for (const check of checks) {
      const result = this.rateLimitService.consume(
        check.key,
        check.limit,
        check.windowSeconds,
      );
      primaryResult = result;
      if (!result.allowed) {
        res?.setHeader?.('Retry-After', String(result.retryAfterSeconds));
        res?.setHeader?.('X-RateLimit-Limit', String(result.limit));
        res?.setHeader?.('X-RateLimit-Remaining', '0');
        res?.setHeader?.(
          'X-RateLimit-Reset',
          String(Math.ceil(result.resetAtMs / 1000)),
        );
        const waitLabel = formatRetryAfterVi(result.retryAfterSeconds);
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            error: 'Too Many Requests',
            message: `${check.baseMessage} (Thử lại sau ${waitLabel})`,
            retryAfterSeconds: result.retryAfterSeconds,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    res?.setHeader?.('X-RateLimit-Limit', String(primaryResult.limit));
    res?.setHeader?.('X-RateLimit-Remaining', String(primaryResult.remaining));
    res?.setHeader?.(
      'X-RateLimit-Reset',
      String(Math.ceil(primaryResult.resetAtMs / 1000)),
    );

    return {
      allowed: true,
      remaining: primaryResult.remaining,
    };
  }

  // POST /api/auth/register
  @Post('register')
  @RateLimit({
    name: 'auth-register',
    limit: 3,
    windowSeconds: 900,
    keyBy: 'ip',
    message:
      'Bạn đã tạo tài khoản quá nhiều lần liên tiếp. Vui lòng thử lại sau ít phút.',
  })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  // POST /api/auth/login
  @Post('login')
  @RateLimit({
    name: 'auth-login',
    limit: 10,
    windowSeconds: 900,
    keyBy: 'ip',
    message:
      'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng chờ ít phút rồi thử lại.',
  })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  // GET /api/auth/me
  @Get('me')
  async getMe(@Headers('authorization') authHeader?: string) {
    const token = authHeader?.replace(/^Bearer\s+/i, '');
    if (!token) {
      throw new UnauthorizedException('Chưa đăng nhập');
    }
    const user = await this.authService.verifyToken(token);
    if (!user) {
      throw new UnauthorizedException(
        'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
      );
    }
    return { user };
  }
}

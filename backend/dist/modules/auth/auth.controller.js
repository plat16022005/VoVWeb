var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { BadRequestException, Body, Controller, Get, Headers, HttpCode, HttpException, HttpStatus, Post, Req, Res, UnauthorizedException, } from '@nestjs/common';
import { RateLimit, SkipRateLimit, } from '../../common/rate-limit/rate-limit.decorator.js';
import { RateLimitService } from '../../common/rate-limit/rate-limit.guard.js';
import { extractClientIp, formatRetryAfterVi, } from '../../common/rate-limit/rate-limit.store.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
let AuthController = class AuthController {
    authService;
    rateLimitService;
    constructor(authService, rateLimitService) {
        this.authService = authService;
        this.rateLimitService = rateLimitService;
    }
    guardAuthAction(body, req, res) {
        const action = String(body?.action || '').trim().toLowerCase();
        const validActions = [
            'register',
            'guest',
            'login',
            'forgot_password',
            'change_password',
        ];
        if (!validActions.includes(action)) {
            throw new BadRequestException('Hành động xác thực không hợp lệ.');
        }
        const clientIp = extractClientIp(req);
        const identifier = String(body?.identifier || '')
            .trim()
            .toLowerCase()
            .slice(0, 200);
        const checks = [];
        if (action === 'register') {
            checks.push({
                key: `auth-guard:register:ip:${clientIp}`,
                limit: 3,
                windowSeconds: 900,
                baseMessage: 'Bạn đã tạo tài khoản quá nhiều lần liên tiếp. Vui lòng thử lại sau ít phút.',
            });
        }
        else if (action === 'guest') {
            checks.push({
                key: `auth-guard:guest:ip:${clientIp}`,
                limit: 3,
                windowSeconds: 900,
                baseMessage: 'Bạn đã khởi tạo tài khoản Khách quá nhiều lần liên tiếp. Vui lòng chờ ít phút hoặc đăng nhập bằng tài khoản sẵn có.',
            });
        }
        else if (action === 'login') {
            checks.push({
                key: `auth-guard:login:ip:${clientIp}`,
                limit: 10,
                windowSeconds: 900,
                baseMessage: 'Bạn đã thử đăng nhập quá nhiều lần liên tiếp. Vui lòng chờ ít phút rồi thử lại.',
            });
            if (identifier) {
                checks.push({
                    key: `auth-guard:login:id:${clientIp}:${identifier}`,
                    limit: 6,
                    windowSeconds: 900,
                    baseMessage: 'Tài khoản này đang được thử đăng nhập quá nhiều lần. Vui lòng chờ ít phút rồi thử lại.',
                });
            }
        }
        else if (action === 'forgot_password') {
            checks.push({
                key: `auth-guard:forgot:ip:${clientIp}`,
                limit: 3,
                windowSeconds: 900,
                baseMessage: 'Bạn đã yêu cầu khôi phục mật khẩu quá nhiều lần. Vui lòng chờ ít phút rồi thử lại.',
            });
            if (identifier) {
                checks.push({
                    key: `auth-guard:forgot:email:${identifier}`,
                    limit: 2,
                    windowSeconds: 900,
                    baseMessage: 'Email này vừa yêu cầu khôi phục mật khẩu quá nhiều lần. Vui lòng kiểm tra hộp thư hoặc thử lại sau ít phút.',
                });
            }
        }
        else if (action === 'change_password') {
            checks.push({
                key: `auth-guard:change-password:ip:${clientIp}`,
                limit: 5,
                windowSeconds: 900,
                baseMessage: 'Bạn đã thử đổi mật khẩu quá nhiều lần liên tiếp. Vui lòng chờ ít phút rồi thử lại.',
            });
            if (identifier) {
                checks.push({
                    key: `auth-guard:change-password:email:${identifier}`,
                    limit: 5,
                    windowSeconds: 900,
                    baseMessage: 'Bạn đã thử đổi mật khẩu quá nhiều lần liên tiếp. Vui lòng chờ ít phút rồi thử lại.',
                });
            }
        }
        let primaryResult = {
            limit: 10,
            remaining: 9,
            resetAtMs: Date.now() + 900_000,
        };
        for (const check of checks) {
            const result = this.rateLimitService.consume(check.key, check.limit, check.windowSeconds);
            primaryResult = result;
            if (!result.allowed) {
                res?.setHeader?.('Retry-After', String(result.retryAfterSeconds));
                res?.setHeader?.('X-RateLimit-Limit', String(result.limit));
                res?.setHeader?.('X-RateLimit-Remaining', '0');
                res?.setHeader?.('X-RateLimit-Reset', String(Math.ceil(result.resetAtMs / 1000)));
                const waitLabel = formatRetryAfterVi(result.retryAfterSeconds);
                throw new HttpException({
                    statusCode: HttpStatus.TOO_MANY_REQUESTS,
                    error: 'Too Many Requests',
                    message: `${check.baseMessage} (Thử lại sau ${waitLabel})`,
                    retryAfterSeconds: result.retryAfterSeconds,
                }, HttpStatus.TOO_MANY_REQUESTS);
            }
        }
        res?.setHeader?.('X-RateLimit-Limit', String(primaryResult.limit));
        res?.setHeader?.('X-RateLimit-Remaining', String(primaryResult.remaining));
        res?.setHeader?.('X-RateLimit-Reset', String(Math.ceil(primaryResult.resetAtMs / 1000)));
        return {
            allowed: true,
            remaining: primaryResult.remaining,
        };
    }
    register(dto) {
        return this.authService.register(dto);
    }
    login(dto) {
        return this.authService.login(dto);
    }
    async getMe(authHeader) {
        const token = authHeader?.replace(/^Bearer\s+/i, '');
        if (!token) {
            throw new UnauthorizedException('Chưa đăng nhập');
        }
        const user = await this.authService.verifyToken(token);
        if (!user) {
            throw new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn');
        }
        return { user };
    }
};
__decorate([
    Post('guard'),
    HttpCode(HttpStatus.OK),
    SkipRateLimit(),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "guardAuthAction", null);
__decorate([
    Post('register'),
    RateLimit({
        name: 'auth-register',
        limit: 3,
        windowSeconds: 900,
        keyBy: 'ip',
        message: 'Bạn đã tạo tài khoản quá nhiều lần liên tiếp. Vui lòng thử lại sau ít phút.',
    }),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [RegisterDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "register", null);
__decorate([
    Post('login'),
    RateLimit({
        name: 'auth-login',
        limit: 10,
        windowSeconds: 900,
        keyBy: 'ip',
        message: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng chờ ít phút rồi thử lại.',
    }),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [LoginDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "login", null);
__decorate([
    Get('me'),
    __param(0, Headers('authorization')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "getMe", null);
AuthController = __decorate([
    Controller('auth'),
    __metadata("design:paramtypes", [AuthService,
        RateLimitService])
], AuthController);
export { AuthController };
//# sourceMappingURL=auth.controller.js.map
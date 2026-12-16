import type { Request, Response } from 'express';
import { RateLimitService } from '../../common/rate-limit/rate-limit.guard.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
export type AuthGuardAction = 'register' | 'guest' | 'login' | 'forgot_password' | 'change_password';
interface AuthGuardBody {
    action?: string;
    identifier?: string;
}
export declare class AuthController {
    private readonly authService;
    private readonly rateLimitService;
    constructor(authService: AuthService, rateLimitService: RateLimitService);
    guardAuthAction(body: AuthGuardBody | undefined, req: Request, res: Response): {
        allowed: boolean;
        remaining: number;
    };
    register(dto: RegisterDto): Promise<import("./auth.interface.js").AuthResponse>;
    login(dto: LoginDto): Promise<import("./auth.interface.js").AuthResponse>;
    getMe(authHeader?: string): Promise<{
        user: import("./auth.interface.js").AuthUser;
    }>;
}
export {};

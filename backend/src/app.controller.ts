import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';
import { SkipRateLimit } from './common/rate-limit/rate-limit.decorator.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @SkipRateLimit()
  getStatus() {
    return this.appService.getStatus();
  }

  @Get('health')
  @SkipRateLimit()
  healthCheck() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV ?? 'development',
    };
  }
}

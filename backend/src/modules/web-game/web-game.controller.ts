import { Body, Controller, Get, Headers, Post, Query } from '@nestjs/common';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator.js';
import { GachaFirebaseService } from '../gacha/gacha-firebase.service.js';
import { WebGameService } from './web-game.service.js';

@Controller('web-game')
export class WebGameController {
  constructor(
    private readonly firebase: GachaFirebaseService,
    private readonly webGame: WebGameService,
  ) {}

  @Get('active')
  async getActiveBuild() {
    return (await this.webGame.getActiveBuild()) ?? { available: false };
  }

  @Post('admin/upload-session')
  @RateLimit({
    name: 'web-game-upload-session',
    limit: 5,
    windowSeconds: 600,
    keyBy: 'user-or-ip',
  })
  async createUploadSession(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    const operator = await this.firebase.authorizeOperator(authHeader, {
      adminOnly: true,
    });
    const files = Array.isArray(body.files)
      ? (body.files as Array<{ path: string; size: number }>)
      : [];
    return this.webGame.createUploadSession(operator, files);
  }

  @Post('admin/activate')
  async activateBuild(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    const operator = await this.firebase.authorizeOperator(authHeader, {
      adminOnly: true,
    });
    return this.webGame.activateBuild(operator, body ?? {});
  }

  @Get('admin/logs')
  async getLogs(
    @Headers('authorization') authHeader: string | undefined,
    @Query('limit') limit?: string,
    @Query('refresh') refresh?: string,
  ) {
    const operator = await this.firebase.authorizeOperator(authHeader, {
      adminOnly: true,
    });
    return this.webGame.getLogs(operator, {
      limit: limit ? Number(limit) : 100,
      forceRefresh: refresh === 'true' || refresh === '1',
    });
  }
}

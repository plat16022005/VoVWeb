import { Controller, Get, Headers, Query } from '@nestjs/common';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator.js';
import { LeaderboardService } from './leaderboard.service.js';

@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly leaderboardService: LeaderboardService) {}

  @Get('servers')
  @RateLimit({
    name: 'leaderboard-servers',
    limit: 30,
    windowSeconds: 60,
    keyBy: 'ip',
  })
  async getServers(@Headers('authorization') authHeader?: string) {
    return this.leaderboardService.getServers(authHeader);
  }

  @Get()
  @RateLimit({
    name: 'leaderboard-list',
    limit: 30,
    windowSeconds: 60,
    keyBy: 'ip',
    message: 'Bạn tải bảng xếp hạng quá liên tục. Vui lòng chờ giây lát.',
  })
  async getLeaderboard(
    @Headers('authorization') authHeader?: string,
    @Query('serverId') serverId?: string,
    @Query('category') category?: string,
    @Query('limit') limit?: string,
  ) {
    return this.leaderboardService.getLeaderboard(authHeader, {
      serverId,
      category,
      limit,
    });
  }
}

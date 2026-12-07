import { Controller, Get, Headers, Query } from '@nestjs/common';
import { LeaderboardService } from './leaderboard.service.js';

@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly leaderboardService: LeaderboardService) {}

  @Get('servers')
  async getServers(@Headers('authorization') authHeader?: string) {
    return this.leaderboardService.getServers(authHeader);
  }

  @Get()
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

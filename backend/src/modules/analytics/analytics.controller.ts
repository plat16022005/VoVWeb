import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator.js';
import { GachaFirebaseService } from '../gacha/gacha-firebase.service.js';
import { AnalyticsDatabaseUsageService } from './analytics-database-usage.service.js';
import { AnalyticsService } from './analytics.service.js';

const ANALYTICS_GROUP_ID = 'analytics_reports';
const ANALYTICS_GROUP_LABEL = 'Thống Kê & Báo Cáo';

const ANALYTICS_DASHBOARD_PERMISSIONS = [
  'analytics.overview.view',
  'analytics.gameplay.view',
  'analytics.retention.view',
];

@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly firebase: GachaFirebaseService,
    private readonly databaseUsageService: AnalyticsDatabaseUsageService,
  ) {}

  private extractBearerToken(authHeader?: string): string {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return '';
    return authHeader.slice(7).trim();
  }

  @Get('dashboard')
  async getDashboard(
    @Headers('authorization') authHeader: string | undefined,
    @Query('days') daysParam?: string,
    @Query('serverId') serverId?: string,
    @Query('refresh') refreshParam?: string,
    @Query('autoRebuild') autoRebuildParam?: string,
  ) {
    const operator = await this.firebase.authorizeOperator(authHeader, {
      permissionGroupId: ANALYTICS_GROUP_ID,
      permissionGroupLabel: ANALYTICS_GROUP_LABEL,
      requiredAnyPermissions: ANALYTICS_DASHBOARD_PERMISSIONS,
    });
    const rawUserIdToken = this.extractBearerToken(authHeader);

    return this.analyticsService.getDashboard(operator, rawUserIdToken, {
      days: daysParam ? Number(daysParam) : 30,
      serverId: serverId || '',
      forceRefresh: refreshParam === '1' || refreshParam === 'true',
      autoRebuildIfMissing:
        autoRebuildParam !== '0' && autoRebuildParam !== 'false',
    });
  }

  @Post('rebuild')
  @RateLimit({
    name: 'analytics-rebuild',
    limit: 2,
    windowSeconds: 300,
    keyBy: 'user-or-ip',
    message:
      'Tác vụ tổng hợp thống kê đang trong thời gian chờ. Vui lòng thử lại sau ít phút.',
  })
  async rebuildAnalytics(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body?: { serverId?: string },
  ) {
    const operator = await this.firebase.authorizeOperator(authHeader, {
      permissionGroupId: ANALYTICS_GROUP_ID,
      permissionGroupLabel: ANALYTICS_GROUP_LABEL,
      requiredAnyPermissions: ['analytics.rebuild'],
    });
    const rawUserIdToken = this.extractBearerToken(authHeader);

    return this.analyticsService.rebuildAnalytics(
      operator,
      rawUserIdToken,
      body?.serverId || '',
    );
  }

  @Get('players/:uid')
  async getPlayerAnalyticsDetail(
    @Headers('authorization') authHeader: string | undefined,
    @Param('uid') uid: string,
    @Query('serverId') serverId?: string,
  ) {
    const operator = await this.firebase.authorizeOperator(authHeader, {
      permissionGroupId: ANALYTICS_GROUP_ID,
      permissionGroupLabel: ANALYTICS_GROUP_LABEL,
      requiredAnyPermissions: ['analytics.player.detail'],
    });

    return this.analyticsService.getPlayerAnalyticsDetail(
      operator,
      uid,
      serverId || '',
    );
  }

  @Get('database-usage')
  async getDatabaseUsage(
    @Headers('authorization') authHeader: string | undefined,
    @Query('days') daysParam?: string,
    @Query('refresh') refreshParam?: string,
  ) {
    const operator = await this.firebase.authorizeOperator(authHeader, {
      adminOnly: true,
    });

    return this.databaseUsageService.getDatabaseUsage(operator, {
      days: daysParam ? Number(daysParam) : 7,
      forceRefresh: refreshParam === '1' || refreshParam === 'true',
    });
  }
}

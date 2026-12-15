import { Module } from '@nestjs/common';
import { GachaModule } from '../gacha/gacha.module.js';
import { AnalyticsDatabaseUsageService } from './analytics-database-usage.service.js';
import { AnalyticsController } from './analytics.controller.js';
import { AnalyticsService } from './analytics.service.js';

@Module({
  imports: [GachaModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService, AnalyticsDatabaseUsageService],
  exports: [AnalyticsService, AnalyticsDatabaseUsageService],
})
export class AnalyticsModule {}

import { Module } from '@nestjs/common';
import { GachaModule } from '../gacha/gacha.module.js';
import { PlayerDataModule } from '../player-data/player-data.module.js';
import { LeaderboardController } from './leaderboard.controller.js';
import { LeaderboardService } from './leaderboard.service.js';

@Module({
  imports: [GachaModule, PlayerDataModule],
  controllers: [LeaderboardController],
  providers: [LeaderboardService],
  exports: [LeaderboardService],
})
export class LeaderboardModule {}

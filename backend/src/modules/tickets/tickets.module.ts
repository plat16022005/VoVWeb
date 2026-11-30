import { Module } from '@nestjs/common';
import { GachaModule } from '../gacha/gacha.module.js';
import { PlayerDataModule } from '../player-data/player-data.module.js';
import { TicketsController } from './tickets.controller.js';
import { TicketsService } from './tickets.service.js';

@Module({
  imports: [GachaModule, PlayerDataModule],
  controllers: [TicketsController],
  providers: [TicketsService],
  exports: [TicketsService],
})
export class TicketsModule {}

import { Module } from '@nestjs/common';
import { GachaModule } from '../gacha/gacha.module.js';
import { WebGameController } from './web-game.controller.js';
import { WebGameService } from './web-game.service.js';

@Module({
  imports: [GachaModule],
  controllers: [WebGameController],
  providers: [WebGameService],
})
export class WebGameModule {}

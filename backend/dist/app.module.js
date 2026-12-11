var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { RateLimitGuard } from './common/rate-limit/rate-limit.guard.js';
import { RateLimitModule } from './common/rate-limit/rate-limit.module.js';
import { PlayersModule } from './modules/players/players.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ServersModule } from './modules/servers/servers.module.js';
import { GachaModule } from './modules/gacha/gacha.module.js';
import { EventsModule } from './modules/events/events.module.js';
import { ItemsModule } from './modules/items/items.module.js';
import { GiftcodesModule } from './modules/giftcodes/giftcodes.module.js';
import { MailModule } from './modules/mail/mail.module.js';
import { PlayerDataModule } from './modules/player-data/player-data.module.js';
import { TicketsModule } from './modules/tickets/tickets.module.js';
import { LeaderboardModule } from './modules/leaderboard/leaderboard.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { WebGameModule } from './modules/web-game/web-game.module.js';
let AppModule = class AppModule {
};
AppModule = __decorate([
    Module({
        imports: [
            RateLimitModule,
            PlayersModule,
            AuthModule,
            ServersModule,
            GachaModule,
            EventsModule,
            ItemsModule,
            GiftcodesModule,
            MailModule,
            PlayerDataModule,
            TicketsModule,
            LeaderboardModule,
            AnalyticsModule,
            WebGameModule,
        ],
        controllers: [AppController],
        providers: [
            AppService,
            {
                provide: APP_GUARD,
                useClass: RateLimitGuard,
            },
        ],
    })
], AppModule);
export { AppModule };
//# sourceMappingURL=app.module.js.map
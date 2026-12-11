import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Headers,
} from '@nestjs/common';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator.js';
import { ServersService } from './servers.service.js';
import { CreateServerDto } from './dto/create-server.dto.js';

@Controller('servers')
export class ServersController {
  constructor(private readonly serversService: ServersService) {}

  @Get()
  @RateLimit({
    name: 'servers-list',
    limit: 30,
    windowSeconds: 60,
    keyBy: 'ip',
  })
  async getAllServers(@Query('refresh') refresh?: string) {
    const forceRefresh = refresh === 'true' || refresh === '1';
    return this.serversService.getAllServers(forceRefresh);
  }

  @Get('global-maintenance')
  @RateLimit({
    name: 'servers-maintenance',
    limit: 30,
    windowSeconds: 60,
    keyBy: 'ip',
  })
  async getGlobalMaintenance() {
    return this.serversService.getGlobalMaintenance();
  }

  @Post('create')
  @RateLimit({
    name: 'servers-create',
    limit: 3,
    windowSeconds: 600,
    keyBy: 'user-or-ip',
    message: 'Thao tác tạo cụm máy chủ quá nhanh. Vui lòng thử lại sau ít phút.',
  })
  async createServer(
    @Body() dto: CreateServerDto,
    @Headers('authorization') authHeader?: string,
  ) {
    return this.serversService.createServer(dto, authHeader);
  }

  @Post(':id/rules')
  @RateLimit({
    name: 'servers-apply-rules',
    limit: 3,
    windowSeconds: 600,
    keyBy: 'user-or-ip',
    message: 'Áp dụng quy tắc máy chủ quá liên tục. Vui lòng chờ ít phút.',
  })
  async applyRules(
    @Param('id') serverId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    return this.serversService.applyRules(serverId, authHeader);
  }
}

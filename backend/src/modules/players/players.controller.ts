import { Controller, Get, Post, Delete, Param, Body } from '@nestjs/common';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator.js';
import { PlayersService } from './players.service.js';
import { CreatePlayerDto } from './dto/create-player.dto.js';

// Layer 1: Nhận HTTP request, trả response
@Controller('players')
export class PlayersController {
  constructor(private readonly playersService: PlayersService) {}

  // GET /api/players
  @Get()
  findAll() {
    return this.playersService.findAll();
  }

  // GET /api/players/:id
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.playersService.findOne(id);
  }

  // POST /api/players
  @Post()
  @RateLimit({
    name: 'players-create',
    limit: 5,
    windowSeconds: 600,
    keyBy: 'ip',
    message: 'Tạo hồ sơ người chơi quá nhanh. Vui lòng thử lại sau ít phút.',
  })
  create(@Body() dto: CreatePlayerDto) {
    return this.playersService.create(dto);
  }

  // DELETE /api/players/:id
  @Delete(':id')
  @RateLimit({
    name: 'players-delete',
    limit: 5,
    windowSeconds: 600,
    keyBy: 'ip',
    message: 'Thao tác xóa quá nhanh. Vui lòng thử lại sau.',
  })
  remove(@Param('id') id: string) {
    return this.playersService.remove(id);
  }
}

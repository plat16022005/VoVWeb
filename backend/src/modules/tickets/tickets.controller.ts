import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator.js';
import { GachaFirebaseService } from '../gacha/gacha-firebase.service.js';
import {
  TICKET_PROCESS_PERMISSION,
  TICKET_VIEW_PERMISSION,
  TicketsService,
} from './tickets.service.js';

const MANAGER_GROUP = {
  permissionGroupId: 'player_support',
  permissionGroupLabel: 'Hỗ Trợ Người Chơi',
};

@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly ticketsService: TicketsService,
    private readonly firebase: GachaFirebaseService,
  ) {}

  private viewer(authHeader?: string) {
    return this.firebase.authorizeOperator(authHeader, {
      ...MANAGER_GROUP,
      requiredAnyPermissions: [TICKET_VIEW_PERMISSION, TICKET_PROCESS_PERMISSION],
    });
  }

  private processor(authHeader?: string) {
    return this.firebase.authorizeOperator(authHeader, {
      ...MANAGER_GROUP,
      requiredAnyPermissions: [TICKET_PROCESS_PERMISSION],
    });
  }

  private admin(authHeader?: string) {
    return this.firebase.authorizeOperator(authHeader, { adminOnly: true });
  }

  // ---------- Người chơi ----------

  @Post()
  @RateLimit({
    name: 'tickets-create',
    limit: 3,
    windowSeconds: 600,
    keyBy: 'user-or-ip',
    message:
      'Bạn đã gửi quá nhiều phiếu hỗ trợ trong thời gian ngắn. Vui lòng chờ trước khi gửi tiếp.',
  })
  async createTicket(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    const user = await this.firebase.authorizeAuthenticatedUser(authHeader);
    return this.ticketsService.createTicket(user, body ?? {});
  }

  @Get('mine')
  async getMyTickets(@Headers('authorization') authHeader?: string) {
    const user = await this.firebase.authorizeAuthenticatedUser(authHeader);
    return this.ticketsService.getMyTickets(user);
  }

  @Get('mine/characters')
  async getMyCharacters(@Headers('authorization') authHeader?: string) {
    const user = await this.firebase.authorizeAuthenticatedUser(authHeader);
    return this.ticketsService.getMyCharacters(user);
  }

  @Post('mine/attachments/presign')
  @RateLimit({
    name: 'tickets-presign',
    limit: 10,
    windowSeconds: 600,
    keyBy: 'user-or-ip',
    message: 'Bạn tải lên tệp đính kèm quá nhanh. Vui lòng thử lại sau ít phút.',
  })
  async createAttachmentPresign(
    @Headers('authorization') authHeader: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    const user = await this.firebase.authorizeAuthenticatedUser(authHeader);
    return this.ticketsService.createAttachmentPresign(user, body ?? {});
  }

  @Get('mine/:ticketId')
  async getMyTicket(
    @Headers('authorization') authHeader: string | undefined,
    @Param('ticketId') ticketId: string,
  ) {
    const user = await this.firebase.authorizeAuthenticatedUser(authHeader);
    return this.ticketsService.getMyTicketDetail(user, ticketId);
  }

  @Post('mine/:ticketId/replies')
  @RateLimit({
    name: 'tickets-reply',
    limit: 10,
    windowSeconds: 300,
    keyBy: 'user-or-ip',
    message: 'Bạn phản hồi phiếu quá liên tục. Vui lòng chờ giây lát.',
  })
  async replyMyTicket(
    @Headers('authorization') authHeader: string | undefined,
    @Param('ticketId') ticketId: string,
    @Body() body: Record<string, unknown>,
  ) {
    const user = await this.firebase.authorizeAuthenticatedUser(authHeader);
    return this.ticketsService.replyAsPlayer(user, ticketId, body ?? {});
  }

  // ---------- Quản Trị Viên ----------

  @Get('admin')
  async getAdminTickets(
    @Headers('authorization') authHeader: string | undefined,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
  ) {
    const operator = await this.admin(authHeader);
    return this.ticketsService.getAdminTickets(operator, { status, priority });
  }

  @Get('admin/managers')
  async getAssignableManagers(@Headers('authorization') authHeader?: string) {
    const operator = await this.admin(authHeader);
    return this.ticketsService.getAssignableManagers(operator);
  }

  @Get('admin/logs/activities')
  async getTicketLogs(
    @Headers('authorization') authHeader: string | undefined,
    @Query('limit') limitParam?: string,
  ) {
    const operator = await this.admin(authHeader);
    return this.ticketsService.getTicketLogs(
      operator,
      limitParam ? Number(limitParam) : 100,
    );
  }

  @Get('admin/:ticketId')
  async getAdminTicket(
    @Headers('authorization') authHeader: string | undefined,
    @Param('ticketId') ticketId: string,
  ) {
    const operator = await this.admin(authHeader);
    return this.ticketsService.getAdminTicketDetail(operator, ticketId);
  }

  @Patch('admin/:ticketId/priority')
  async setPriority(
    @Headers('authorization') authHeader: string | undefined,
    @Param('ticketId') ticketId: string,
    @Body() body: { priority?: string },
  ) {
    const operator = await this.admin(authHeader);
    return this.ticketsService.setPriority(operator, ticketId, body?.priority);
  }

  @Post('admin/:ticketId/assign')
  async assignTicket(
    @Headers('authorization') authHeader: string | undefined,
    @Param('ticketId') ticketId: string,
    @Body() body: Record<string, unknown>,
  ) {
    const operator = await this.admin(authHeader);
    return this.ticketsService.assignTicket(operator, ticketId, body ?? {});
  }

  @Post('admin/:ticketId/reject')
  async rejectTicket(
    @Headers('authorization') authHeader: string | undefined,
    @Param('ticketId') ticketId: string,
    @Body() body: Record<string, unknown>,
  ) {
    const operator = await this.admin(authHeader);
    return this.ticketsService.rejectAsAdmin(operator, ticketId, body ?? {});
  }

  @Post('admin/:ticketId/replies')
  async adminReply(
    @Headers('authorization') authHeader: string | undefined,
    @Param('ticketId') ticketId: string,
    @Body() body: Record<string, unknown>,
  ) {
    const operator = await this.admin(authHeader);
    return this.ticketsService.replyAsStaff(operator, ticketId, body ?? {});
  }

  // ---------- Quản Lý ----------

  @Get('manager')
  async getManagerTickets(@Headers('authorization') authHeader?: string) {
    const operator = await this.viewer(authHeader);
    return this.ticketsService.getManagerTickets(operator);
  }

  @Get('manager/:ticketId')
  async getManagerTicket(
    @Headers('authorization') authHeader: string | undefined,
    @Param('ticketId') ticketId: string,
  ) {
    const operator = await this.viewer(authHeader);
    return this.ticketsService.getManagerTicketDetail(operator, ticketId);
  }

  @Post('manager/:ticketId/accept')
  async acceptTicket(
    @Headers('authorization') authHeader: string | undefined,
    @Param('ticketId') ticketId: string,
  ) {
    const operator = await this.processor(authHeader);
    return this.ticketsService.acceptTicket(operator, ticketId);
  }

  @Post('manager/:ticketId/replies')
  async managerReply(
    @Headers('authorization') authHeader: string | undefined,
    @Param('ticketId') ticketId: string,
    @Body() body: Record<string, unknown>,
  ) {
    const operator = await this.processor(authHeader);
    return this.ticketsService.replyAsStaff(operator, ticketId, body ?? {});
  }

  @Post('manager/:ticketId/close')
  async closeTicket(
    @Headers('authorization') authHeader: string | undefined,
    @Param('ticketId') ticketId: string,
    @Body() body: Record<string, unknown>,
  ) {
    const operator = await this.processor(authHeader);
    return this.ticketsService.closeTicket(operator, ticketId, body ?? {});
  }
}

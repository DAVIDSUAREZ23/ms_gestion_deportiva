import { Controller, Get, Param, ParseIntPipe, Patch } from '@nestjs/common';
import { CurrentUserId } from '../common/decorators/current-user-id.decorator';
import { ConversationsService } from './conversations.service';

@Controller('fans/me/conversations')
export class ConversationsController {
  constructor(private readonly conversationsService: ConversationsService) {}

  @Get()
  findMine(@CurrentUserId() userId: number) {
    return this.conversationsService.findMyConversations(userId);
  }

  @Get('requests')
  findRequests(@CurrentUserId() userId: number) {
    return this.conversationsService.findRequests(userId);
  }

  @Patch(':id/accept')
  accept(@CurrentUserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.conversationsService.accept(userId, id);
  }

  @Patch(':id/decline')
  decline(@CurrentUserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.conversationsService.decline(userId, id);
  }
}

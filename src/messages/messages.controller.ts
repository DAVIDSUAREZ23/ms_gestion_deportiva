import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUserId } from '../common/decorators/current-user-id.decorator';
import { FindMessagesQueryDto } from './dto/find-messages-query.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { MessagesService } from './messages.service';

@Controller()
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Post('fans/me/messages')
  send(@CurrentUserId() userId: number, @Body() dto: SendMessageDto) {
    return this.messagesService.send(userId, dto);
  }

  @Get('fans/me/conversations/:id/messages')
  findMessages(
    @CurrentUserId() userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: FindMessagesQueryDto,
  ) {
    return this.messagesService.findMessages(userId, id, query);
  }

  @Patch('fans/me/conversations/:id/read')
  markRead(@CurrentUserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.messagesService.markRead(userId, id);
  }
}

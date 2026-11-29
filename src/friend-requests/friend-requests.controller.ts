import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUserId } from '../common/decorators/current-user-id.decorator';
import { CreateFriendRequestDto } from './dto/create-friend-request.dto';
import { FindFriendRequestsQueryDto } from './dto/find-friend-requests-query.dto';
import { FriendRequestsService } from './friend-requests.service';

@Controller()
export class FriendRequestsController {
  constructor(private readonly friendRequestsService: FriendRequestsService) {}

  @Post('fans/me/friend-requests')
  send(@CurrentUserId() userId: number, @Body() dto: CreateFriendRequestDto) {
    return this.friendRequestsService.send(userId, dto);
  }

  @Get('fans/me/friend-requests/received')
  findReceived(@CurrentUserId() userId: number, @Query() query: FindFriendRequestsQueryDto) {
    return this.friendRequestsService.findReceived(userId, query);
  }

  @Get('fans/me/friend-requests/sent')
  findSent(@CurrentUserId() userId: number, @Query() query: FindFriendRequestsQueryDto) {
    return this.friendRequestsService.findSent(userId, query);
  }

  @Patch('fans/me/friend-requests/:id/accept')
  accept(@CurrentUserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.friendRequestsService.accept(userId, id);
  }

  @Patch('fans/me/friend-requests/:id/reject')
  reject(@CurrentUserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.friendRequestsService.reject(userId, id);
  }

  @Patch('fans/me/friend-requests/:id/cancel')
  cancel(@CurrentUserId() userId: number, @Param('id', ParseIntPipe) id: number) {
    return this.friendRequestsService.cancel(userId, id);
  }

  @Get('fans/me/friends')
  findFriends(@CurrentUserId() userId: number) {
    return this.friendRequestsService.findFriends(userId);
  }
}

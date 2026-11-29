import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { CurrentUserId } from '../common/decorators/current-user-id.decorator';
import { CreateFanBlockDto } from './dto/create-fan-block.dto';
import { FanBlocksService } from './fan-blocks.service';

@Controller('fans/me/blocks')
export class FanBlocksController {
  constructor(private readonly fanBlocksService: FanBlocksService) {}

  @Post()
  block(@CurrentUserId() userId: number, @Body() dto: CreateFanBlockDto) {
    return this.fanBlocksService.block(userId, dto);
  }

  @Get()
  findMine(@CurrentUserId() userId: number) {
    return this.fanBlocksService.findMine(userId);
  }

  @Delete(':blockedFanId')
  unblock(@CurrentUserId() userId: number, @Param('blockedFanId', ParseIntPipe) blockedFanId: number) {
    return this.fanBlocksService.unblock(userId, blockedFanId);
  }
}

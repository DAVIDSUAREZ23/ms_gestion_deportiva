import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { RecordPositionsDto } from './dto/record-positions.dto';
import { StartTrackingDto } from './dto/start-tracking.dto';
import { MatchTrackingService } from './match-tracking.service';

@Controller('matches/:matchId')
export class MatchTrackingController {
  constructor(private readonly trackingService: MatchTrackingService) {}

  @Get('tracking')
  getBoard(@Param('matchId', ParseIntPipe) matchId: number) {
    return this.trackingService.getBoard(matchId);
  }

  @Post('tracking')
  start(@Param('matchId', ParseIntPipe) matchId: number, @Body() dto: StartTrackingDto) {
    return this.trackingService.start(matchId, dto);
  }

  @Patch('tracking/finish')
  finish(@Param('matchId', ParseIntPipe) matchId: number) {
    return this.trackingService.finish(matchId);
  }

  @Post('positions')
  record(@Param('matchId', ParseIntPipe) matchId: number, @Body() dto: RecordPositionsDto) {
    return this.trackingService.record(matchId, dto);
  }

  // ?limit= cuántos registros recientes devolver (300 por defecto, máximo 2000)
  @Get('positions')
  history(@Param('matchId', ParseIntPipe) matchId: number, @Query('limit') limit?: string) {
    return this.trackingService.history(matchId, limit ? Number(limit) : undefined);
  }
}

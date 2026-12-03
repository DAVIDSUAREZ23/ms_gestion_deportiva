import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { UpdateStatusDto } from '../common/dto/update-status.dto';
import { BallsService } from './balls.service';
import { CreateBallDto } from './dto/create-ball.dto';
import { UpdateBallDto } from './dto/update-ball.dto';

@Controller('balls')
export class BallsController {
  constructor(private readonly ballsService: BallsService) {}

  @Post()
  create(@Body() dto: CreateBallDto) {
    return this.ballsService.create(dto);
  }

  // ?sportId= filtra las pelotas de un deporte
  @Get()
  findAll(@Query('sportId') sportId?: string) {
    return this.ballsService.findAll(sportId ? Number(sportId) || undefined : undefined);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.ballsService.findOne(id);
  }

  @Patch(':id/status')
  updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateStatusDto) {
    return this.ballsService.updateStatus(id, dto);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBallDto) {
    return this.ballsService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.ballsService.remove(id);
  }
}

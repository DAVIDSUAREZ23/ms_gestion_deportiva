import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MatchTracking } from '../match-tracking/entities/match-tracking.entity';
import { SportsModule } from '../sports/sports.module';
import { BallsController } from './balls.controller';
import { BallsService } from './balls.service';
import { Ball } from './entities/ball.entity';
import { BallMapper } from './mappers/ball.mapper';

@Module({
  imports: [TypeOrmModule.forFeature([Ball, MatchTracking]), SportsModule],
  controllers: [BallsController],
  providers: [BallsService, BallMapper],
  exports: [BallsService, BallMapper],
})
export class BallsModule {}

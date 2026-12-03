import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BallsModule } from '../balls/balls.module';
import { SecurityPermissionsClient } from '../common/security/security-permissions.client';
import { LiveEventsModule } from '../gateways/live-events/live-events.module';
import { Match } from '../matches/entities/match.entity';
import { PlayerContract } from '../player-contracts/entities/player-contract.entity';
import { TeamsModule } from '../teams/teams.module';
import { MatchTracking } from './entities/match-tracking.entity';
import { TrackedPosition } from './entities/tracked-position.entity';
import { TrackingMapper } from './mappers/tracking.mapper';
import { MatchTrackingController } from './match-tracking.controller';
import { MatchTrackingService } from './match-tracking.service';
import { TrackedPositionsRepository } from './repositories/tracked-positions.repository';
import { TrackingGateway } from './tracking.gateway';

@Module({
  imports: [
    TypeOrmModule.forFeature([Match, MatchTracking, TrackedPosition, PlayerContract]),
    BallsModule,
    TeamsModule,
    LiveEventsModule,
  ],
  controllers: [MatchTrackingController],
  providers: [MatchTrackingService, TrackingMapper, TrackedPositionsRepository, TrackingGateway, SecurityPermissionsClient],
})
export class MatchTrackingModule {}

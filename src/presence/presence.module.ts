import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FanPresence } from './entities/fan-presence.entity';
import { PresenceService } from './presence.service';
import { FanPresencesRepository } from './repositories/fan-presences.repository';

@Module({
  imports: [TypeOrmModule.forFeature([FanPresence])],
  providers: [FanPresencesRepository, PresenceService],
  exports: [PresenceService],
})
export class PresenceModule {}

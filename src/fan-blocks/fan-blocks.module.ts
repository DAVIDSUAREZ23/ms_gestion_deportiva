import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FansModule } from '../fans/fans.module';
import { PresenceModule } from '../presence/presence.module';
import { FanBlock } from './entities/fan-block.entity';
import { FanBlocksController } from './fan-blocks.controller';
import { FanBlocksService } from './fan-blocks.service';
import { FanBlockMapper } from './mappers/fan-block.mapper';
import { FanBlocksRepository } from './repositories/fan-blocks.repository';

@Module({
  imports: [TypeOrmModule.forFeature([FanBlock]), FansModule, PresenceModule],
  controllers: [FanBlocksController],
  providers: [FanBlocksRepository, FanBlocksService, FanBlockMapper],
  exports: [FanBlocksService],
})
export class FanBlocksModule {}

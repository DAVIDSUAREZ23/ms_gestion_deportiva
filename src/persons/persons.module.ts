import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Fan } from '../fans/entities/fan.entity';
import { FansModule } from '../fans/fans.module';
import { Player } from '../players/entities/player.entity';
import { PlayersModule } from '../players/players.module';
import { Person } from './entities/person.entity';
import { PersonMapper } from './mappers/person.mapper';
import { PersonsController } from './persons.controller';
import { PersonsService } from './persons.service';

@Module({
  imports: [TypeOrmModule.forFeature([Person, Fan, Player]), FansModule, PlayersModule],
  controllers: [PersonsController],
  providers: [PersonsService, PersonMapper],
})
export class PersonsModule {}

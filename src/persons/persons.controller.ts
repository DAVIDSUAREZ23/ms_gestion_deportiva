import { Body, Controller, Get, Post, Put } from '@nestjs/common';
import { CurrentUserId } from '../common/decorators/current-user-id.decorator';
import { CreateFanProfileDto } from '../fans/dto/create-fan-profile.dto';
import { BecomePlayerDto } from './dto/become-player.dto';
import { UpsertPersonDto } from './dto/upsert-person.dto';
import { PersonsService } from './persons.service';

// Perfil de quien inició sesión: datos personales (Persona) y sus perfiles Hincha / Jugador
@Controller('persons/me')
export class PersonsController {
  constructor(private readonly personsService: PersonsService) {}

  @Get()
  getMine(@CurrentUserId() userId: number) {
    return this.personsService.getMine(userId);
  }

  @Put()
  upsertMine(@CurrentUserId() userId: number, @Body() dto: UpsertPersonDto) {
    return this.personsService.upsertMine(userId, dto);
  }

  @Post('fan')
  becomeFan(@CurrentUserId() userId: number, @Body() dto: CreateFanProfileDto) {
    return this.personsService.becomeFan(userId, dto);
  }

  @Post('player')
  becomePlayer(@CurrentUserId() userId: number, @Body() dto: BecomePlayerDto) {
    return this.personsService.becomePlayer(userId, dto);
  }
}

import { Injectable } from '@nestjs/common';
import { Fan } from '../../fans/entities/fan.entity';
import { FanMapper } from '../../fans/mappers/fan.mapper';
import { Player } from '../../players/entities/player.entity';
import { PlayerMapper } from '../../players/mappers/player.mapper';
import { MyProfileResponseDto, PersonResponseDto } from '../dto/person-response.dto';
import { UpsertPersonDto } from '../dto/upsert-person.dto';
import { fullNameOf, Person } from '../entities/person.entity';

@Injectable()
export class PersonMapper {
  constructor(
    private readonly fanMapper: FanMapper,
    private readonly playerMapper: PlayerMapper,
  ) {}

  // Copia los datos personales enviados sobre la persona (nueva o existente)
  apply(person: Person, dto: UpsertPersonDto): Person {
    person.firstName = dto.firstName;
    person.lastName = dto.lastName;
    person.email = dto.email;
    if (dto.phone !== undefined) person.phone = dto.phone;
    if (dto.documentNumber !== undefined) person.documentNumber = dto.documentNumber;
    if (dto.birthDate !== undefined) person.birthDate = dto.birthDate;
    return person;
  }

  toResponseDto(person: Person): PersonResponseDto {
    return {
      id: person.id,
      userId: person.userId,
      documentNumber: person.documentNumber,
      firstName: person.firstName,
      lastName: person.lastName,
      fullName: fullNameOf(person),
      birthDate: person.birthDate,
      email: person.email,
      phone: person.phone,
    };
  }

  // Los perfiles hijos se cargan con su persona para poder mapearlos
  toMyProfileDto(person: Person, fan: Fan | null, player: Player | null): MyProfileResponseDto {
    return {
      person: this.toResponseDto(person),
      fan: fan ? this.fanMapper.toResponseDto(fan, fan.followedTeams?.length ?? 0) : null,
      player: player ? this.playerMapper.toResponseDto(player) : null,
      roles: [...(fan ? (['HINCHA'] as const) : []), ...(player ? (['JUGADOR'] as const) : [])],
    };
  }
}

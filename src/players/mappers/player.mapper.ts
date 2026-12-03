import { Injectable } from '@nestjs/common';
import { fullNameOf, Person } from '../../persons/entities/person.entity';
import { CreatePlayerDto } from '../dto/create-player.dto';
import { PlayerResponseDto, PlayerSummaryDto } from '../dto/player-response.dto';
import { UpdatePlayerDto } from '../dto/update-player.dto';
import { Player } from '../entities/player.entity';

@Injectable()
export class PlayerMapper {
  // Datos de la persona (clase padre) a partir del formulario del jugador
  toPerson(dto: CreatePlayerDto): Person {
    return Object.assign(new Person(), {
      userId: null,
      documentNumber: dto.documentNumber,
      firstName: dto.firstName,
      lastName: dto.lastName,
      birthDate: dto.birthDate,
      email: dto.email ?? null,
      phone: dto.phone ?? null,
    });
  }

  toEntity(dto: Pick<CreatePlayerDto, 'position' | 'nationality'>, person: Person): Player {
    const player = new Player();
    player.person = person;
    player.position = dto.position ?? null;
    player.nationality = dto.nationality ?? null;
    return player;
  }

  // Aplica solo los campos enviados: los comunes van a la persona y los propios al jugador
  mergeEntity(player: Player, dto: UpdatePlayerDto): Player {
    const { person } = player;
    if (dto.documentNumber !== undefined) person.documentNumber = dto.documentNumber;
    if (dto.firstName !== undefined) person.firstName = dto.firstName;
    if (dto.lastName !== undefined) person.lastName = dto.lastName;
    if (dto.birthDate !== undefined) person.birthDate = dto.birthDate;
    if (dto.email !== undefined) person.email = dto.email;
    if (dto.phone !== undefined) person.phone = dto.phone;
    if (dto.position !== undefined) player.position = dto.position;
    if (dto.nationality !== undefined) player.nationality = dto.nationality;
    return player;
  }

  toSummaryDto(player: Player): PlayerSummaryDto {
    return {
      id: player.id,
      documentNumber: player.person.documentNumber ?? '',
      fullName: fullNameOf(player.person),
      position: player.position,
      active: player.active,
    };
  }

  toResponseDto(player: Player): PlayerResponseDto {
    return {
      ...this.toSummaryDto(player),
      personId: player.person.id,
      // true cuando el jugador ya tiene cuenta en la plataforma (puede ser también hincha)
      hasAccount: player.person.userId !== null && player.person.userId !== undefined,
      firstName: player.person.firstName,
      lastName: player.person.lastName,
      birthDate: player.person.birthDate ?? '',
      nationality: player.nationality,
      email: player.person.email,
      phone: player.person.phone,
    };
  }

  toResponseDtoList(players: Player[]): PlayerResponseDto[] {
    return players.map((player) => this.toResponseDto(player));
  }
}

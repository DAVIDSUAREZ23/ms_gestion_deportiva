import { Injectable } from '@nestjs/common';
import { Person } from '../../persons/entities/person.entity';
import { TeamMapper } from '../../teams/mappers/team.mapper';
import { CreateFanProfileDto } from '../dto/create-fan-profile.dto';
import { FanPublicDto } from '../dto/fan-public.dto';
import { FanDetailResponseDto, FanResponseDto, FanSummaryDto, FollowedTeamDto, TeamFollowerDto } from '../dto/fan-response.dto';
import { UpdateFanProfileDto } from '../dto/update-fan-profile.dto';
import { FanTeam } from '../entities/fan-team.entity';
import { Fan } from '../entities/fan.entity';

@Injectable()
export class FanMapper {
  constructor(private readonly teamMapper: TeamMapper) {}

  // Persona mínima para quien se registra directamente como hincha (sin haber completado sus datos personales)
  toPerson(userId: number, dto: CreateFanProfileDto): Person {
    return Object.assign(new Person(), {
      userId,
      documentNumber: null,
      firstName: dto.displayName,
      lastName: '',
      birthDate: null,
      email: dto.email ?? null,
      phone: dto.phone ?? null,
    });
  }

  toEntity(person: Person, dto: CreateFanProfileDto): Fan {
    const fan = new Fan();
    fan.person = person;
    fan.displayName = dto.displayName;
    fan.city = dto.city ?? null;
    fan.allowStrangerMessages = dto.allowStrangerMessages ?? true;
    return fan;
  }

  // Aplica solo los campos enviados en la actualización parcial
  mergeEntity(fan: Fan, dto: UpdateFanProfileDto): Fan {
    if (dto.displayName !== undefined) fan.displayName = dto.displayName;
    // Correo y teléfono son datos de la persona (clase padre)
    if (dto.email !== undefined) fan.person.email = dto.email;
    if (dto.phone !== undefined) fan.person.phone = dto.phone;
    if (dto.city !== undefined) fan.city = dto.city;
    if (dto.allowStrangerMessages !== undefined) fan.allowStrangerMessages = dto.allowStrangerMessages;
    return fan;
  }

  toSummaryDto(fan: Fan): FanSummaryDto {
    return { id: fan.id, displayName: fan.displayName, email: fan.person?.email ?? '', active: fan.active };
  }

  toResponseDto(fan: Fan, followedTeamsCount: number): FanResponseDto {
    return {
      ...this.toSummaryDto(fan),
      userId: fan.person?.userId ?? 0,
      personId: fan.person?.id ?? 0,
      phone: fan.person?.phone ?? null,
      city: fan.city,
      allowStrangerMessages: fan.allowStrangerMessages,
      createdAt: (fan.createdAt ?? new Date()).toISOString(),
      followedTeamsCount,
    };
  }

  // Datos que puede ver otro aficionado (sin correo ni teléfono)
  toPublicDto(fan: Fan, online: boolean, lastSeenAt: string | null): FanPublicDto {
    return {
      id: fan.id,
      displayName: fan.displayName,
      city: fan.city,
      online,
      lastSeenAt,
    };
  }

  // Requiere el aficionado con sus equipos seguidos cargados
  toDetailResponseDto(fan: Fan): FanDetailResponseDto {
    const followedTeams = (fan.followedTeams ?? []).map((fanTeam) => this.toFollowedTeamDto(fanTeam));
    return { ...this.toResponseDto(fan, followedTeams.length), followedTeams };
  }

  toFollowedTeamDto(fanTeam: FanTeam): FollowedTeamDto {
    return { team: this.teamMapper.toSummaryDto(fanTeam.team), followedAt: isoOrNow(fanTeam.followedAt) };
  }

  toTeamFollowerDto(fanTeam: FanTeam): TeamFollowerDto {
    return { fan: this.toSummaryDto(fanTeam.fan), followedAt: isoOrNow(fanTeam.followedAt) };
  }
}

// Fecha ISO; si la base aún no devolvió la fecha generada, se usa el momento actual
function isoOrNow(date: Date | undefined): string {
  return (date ?? new Date()).toISOString();
}

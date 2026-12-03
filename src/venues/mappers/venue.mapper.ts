import { Injectable } from '@nestjs/common';
import { CreateVenueDto } from '../dto/create-venue.dto';
import { UpdateVenueDto } from '../dto/update-venue.dto';
import { VenueDetailResponseDto, VenueResponseDto, VenueSummaryDto } from '../dto/venue-response.dto';
import { Venue } from '../entities/venue.entity';

export type VenueUsage = { sectionsCount: number; tournamentsCount: number; matchesCount: number };

@Injectable()
export class VenueMapper {
  toEntity(dto: CreateVenueDto, parent: Venue | null): Venue {
    const venue = new Venue();
    venue.name = dto.name;
    venue.city = dto.city ?? null;
    venue.address = dto.address ?? null;
    venue.description = dto.description ?? null;
    venue.capacity = dto.capacity ?? null;
    this.setParent(venue, parent);
    return venue;
  }

  // Aplica solo los campos enviados en la actualización parcial; el padre lo resuelve el servicio
  mergeEntity(venue: Venue, dto: UpdateVenueDto): Venue {
    if (dto.name !== undefined) venue.name = dto.name;
    if (dto.city !== undefined) venue.city = dto.city;
    if (dto.address !== undefined) venue.address = dto.address;
    if (dto.description !== undefined) venue.description = dto.description;
    if (dto.capacity !== undefined) venue.capacity = dto.capacity;
    return venue;
  }

  setParent(venue: Venue, parent: Venue | null): void {
    venue.parent = parent;
    venue.parentId = parent?.id ?? null;
  }

  toSummaryDto(venue: Venue): VenueSummaryDto {
    return { id: venue.id, name: venue.name, city: venue.city };
  }

  toResponseDto(venue: Venue): VenueResponseDto {
    return {
      ...this.toSummaryDto(venue),
      address: venue.address ?? null,
      description: venue.description ?? null,
      capacity: venue.capacity,
      active: venue.active,
      parentId: venue.parentId ?? null,
      parentName: venue.parent?.name ?? null,
    };
  }

  toResponseDtoList(venues: Venue[]): VenueResponseDto[] {
    return venues.map((venue) => this.toResponseDto(venue));
  }

  toDetailDto(venue: Venue, usage: VenueUsage): VenueDetailResponseDto {
    return {
      ...this.toResponseDto(venue),
      subVenues: this.toResponseDtoList(venue.subVenues ?? []),
      ...usage,
    };
  }
}

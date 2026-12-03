import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { UpdateStatusDto } from '../common/dto/update-status.dto';
import { Match } from '../matches/entities/match.entity';
import { TournamentVenue } from '../tournament-venues/entities/tournament-venue.entity';
import { VenueSection } from '../venue-sections/entities/venue-section.entity';
import { CreateVenueDto } from './dto/create-venue.dto';
import { UpdateVenueDto } from './dto/update-venue.dto';
import { VenueDetailResponseDto, VenueResponseDto } from './dto/venue-response.dto';
import { Venue } from './entities/venue.entity';
import { VenueMapper, VenueUsage } from './mappers/venue.mapper';

// Escenarios deportivos (HU-GE-01): catálogo con escenarios principales y los escenarios que contienen
@Injectable()
export class VenuesService {
  constructor(
    @InjectRepository(Venue) private readonly venuesRepository: Repository<Venue>,
    @InjectRepository(Match) private readonly matchesRepository: Repository<Match>,
    @InjectRepository(TournamentVenue) private readonly tournamentVenuesRepository: Repository<TournamentVenue>,
    @InjectRepository(VenueSection) private readonly sectionsRepository: Repository<VenueSection>,
    private readonly venueMapper: VenueMapper,
  ) {}

  async create(dto: CreateVenueDto): Promise<VenueResponseDto> {
    await this.ensureNameIsAvailable(dto.name);
    const parent = await this.resolveParent(dto.parentId);
    this.ensureFitsParentCapacity(dto.capacity ?? null, parent);
    const saved = await this.venuesRepository.save(this.venueMapper.toEntity(dto, parent));
    return this.venueMapper.toResponseDto(saved);
  }

  async findAll(): Promise<VenueResponseDto[]> {
    const venues = await this.venuesRepository.find({ relations: { parent: true }, order: { name: 'ASC' } });
    return this.venueMapper.toResponseDtoList(venues);
  }

  async findOne(id: number): Promise<VenueDetailResponseDto> {
    const venue = await this.venuesRepository.findOne({
      where: { id },
      relations: { parent: true, subVenues: true },
      order: { subVenues: { name: 'ASC' } },
    });
    if (!venue) {
      throw new NotFoundException(`Escenario con id ${id} no encontrado`);
    }
    return this.venueMapper.toDetailDto(venue, await this.usageOf(id));
  }

  async update(id: number, dto: UpdateVenueDto): Promise<VenueResponseDto> {
    const venue = await this.findWithFamilyOrFail(id);
    if (dto.name !== undefined) {
      await this.ensureNameIsAvailable(dto.name, id);
    }
    if (dto.parentId !== undefined) {
      const parent = await this.resolveParent(dto.parentId, venue);
      this.venueMapper.setParent(venue, parent);
    }
    this.venueMapper.mergeEntity(venue, dto);
    this.ensureFitsParentCapacity(venue.capacity, venue.parent);
    this.ensureContainsSubVenues(venue);
    const saved = await this.venuesRepository.save(venue);
    return this.venueMapper.toResponseDto(saved);
  }

  async updateStatus(id: number, dto: UpdateStatusDto): Promise<VenueResponseDto> {
    const venue = await this.findOrFail(id);
    venue.active = dto.active;
    return this.venueMapper.toResponseDto(await this.venuesRepository.save(venue));
  }

  // Solo se elimina un escenario sin información asociada; si la tiene, se informa y se sugiere desactivarlo
  async remove(id: number): Promise<{ message: string }> {
    const venue = await this.findOrFail(id);
    const [usage, hasSubVenues] = await Promise.all([
      this.usageOf(id),
      this.venuesRepository.existsBy({ parentId: id }),
    ]);
    const blockers = [
      hasSubVenues && 'escenarios internos',
      usage.tournamentsCount > 0 && 'torneos',
      usage.matchesCount > 0 && 'partidos',
      usage.sectionsCount > 0 && 'localidades',
    ].filter(Boolean);
    if (blockers.length > 0) {
      throw new ConflictException(
        `No se puede eliminar "${venue.name}" porque tiene ${blockers.join(', ')} asociados. Puedes desactivarlo.`,
      );
    }
    await this.venuesRepository.remove(venue);
    return { message: `Escenario "${venue.name}" eliminado correctamente` };
  }

  async findOrFail(id: number): Promise<Venue> {
    const venue = await this.venuesRepository.findOneBy({ id });
    if (!venue) {
      throw new NotFoundException(`Escenario con id ${id} no encontrado`);
    }
    return venue;
  }

  // Usado por los partidos y los torneos: el escenario debe existir y estar activo
  async findActiveOrFail(id: number): Promise<Venue> {
    const venue = await this.findOrFail(id);
    if (!venue.active) {
      throw new BadRequestException(`El escenario "${venue.name}" está inactivo`);
    }
    return venue;
  }

  private async findWithFamilyOrFail(id: number): Promise<Venue> {
    const venue = await this.venuesRepository.findOne({ where: { id }, relations: { parent: true, subVenues: true } });
    if (!venue) {
      throw new NotFoundException(`Escenario con id ${id} no encontrado`);
    }
    return venue;
  }

  private async usageOf(id: number): Promise<VenueUsage> {
    const [sectionsCount, tournamentsCount, matchesCount] = await Promise.all([
      this.sectionsRepository.countBy({ venue: { id } }),
      this.tournamentVenuesRepository.countBy({ venue: { id } }),
      this.matchesRepository.countBy({ venue: { id } }),
    ]);
    return { sectionsCount, tournamentsCount, matchesCount };
  }

  // El escenario principal debe existir, estar activo y ser de primer nivel (no se anidan más de dos niveles)
  private async resolveParent(parentId: number | null | undefined, venue?: Venue): Promise<Venue | null> {
    if (parentId === undefined || parentId === null) return null;
    if (venue && parentId === venue.id) {
      throw new BadRequestException('Un escenario no puede estar dentro de sí mismo');
    }
    const parent = await this.findActiveOrFail(parentId);
    if (parent.parentId !== null) {
      throw new BadRequestException(`"${parent.name}" ya está dentro de otro escenario: elige un escenario principal`);
    }
    if (venue && (venue.subVenues ?? []).length > 0) {
      throw new BadRequestException(`"${venue.name}" tiene escenarios internos: no puede quedar dentro de otro`);
    }
    return parent;
  }

  private ensureFitsParentCapacity(capacity: number | null, parent: Venue | null): void {
    if (capacity !== null && parent?.capacity != null && capacity > parent.capacity) {
      throw new BadRequestException(
        `La capacidad (${capacity}) no puede superar la del escenario principal "${parent.name}" (${parent.capacity})`,
      );
    }
  }

  // Al reducir la capacidad de un escenario principal, sus escenarios internos deben seguir cabiendo
  private ensureContainsSubVenues(venue: Venue): void {
    if (venue.capacity === null) return;
    const larger = (venue.subVenues ?? []).find((sub) => sub.capacity !== null && sub.capacity > venue.capacity!);
    if (larger) {
      throw new BadRequestException(
        `La capacidad no puede ser menor que la de su escenario interno "${larger.name}" (${larger.capacity})`,
      );
    }
  }

  private async ensureNameIsAvailable(name: string, excludeId?: number): Promise<void> {
    const taken = await this.venuesRepository.existsBy({
      name,
      ...(excludeId !== undefined && { id: Not(excludeId) }),
    });
    if (taken) {
      throw new ConflictException(`Ya existe un escenario llamado "${name}"`);
    }
  }
}

import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { UpdateStatusDto } from '../common/dto/update-status.dto';
import { escapeLikePattern } from '../common/utils/sql.utils';
import { PresenceService } from '../presence/presence.service';
import { Person } from '../persons/entities/person.entity';
import { WalletsService } from '../wallets/services/wallets.service';
import { CreateFanProfileDto } from './dto/create-fan-profile.dto';
import { FanPublicDto, FanSearchResultDto } from './dto/fan-public.dto';
import { FanDetailResponseDto, FanResponseDto } from './dto/fan-response.dto';
import { SearchFansQueryDto, FAN_SEARCH_PAGE_DEFAULT } from './dto/search-fans-query.dto';
import { UpdateFanPrivacyDto } from './dto/update-fan-privacy.dto';
import { UpdateFanProfileDto } from './dto/update-fan-profile.dto';
import { Fan } from './entities/fan.entity';
import { FanMapper } from './mappers/fan.mapper';

const WITH_FOLLOWED_TEAMS = { followedTeams: { team: true } } as const;

// Aficionado: el usuario gestiona su propio perfil ("me") y el administrador los consulta y modera
@Injectable()
export class FansService {
  constructor(
    @InjectRepository(Fan) private readonly fansRepository: Repository<Fan>,
    @InjectRepository(Person) private readonly personsRepository: Repository<Person>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly fanMapper: FanMapper,
    private readonly walletsService: WalletsService,
    private readonly presenceService: PresenceService,
  ) {}

  async getMyProfile(userId: number): Promise<FanDetailResponseDto> {
    return this.fanMapper.toDetailResponseDto(await this.findByUserOrFail(userId));
  }

  // Cada persona tiene un solo perfil de hincha. Si el usuario aún no es persona, se crea con los datos mínimos.
  async createMyProfile(userId: number, dto: CreateFanProfileDto): Promise<FanDetailResponseDto> {
    const person = await this.personsRepository.findOne({ where: { userId }, relations: { fan: true } });
    if (person?.fan) {
      throw new ConflictException('Ya tienes un perfil de aficionado');
    }
    if (!person && !dto.email) {
      throw new BadRequestException('El correo es obligatorio para crear tu perfil');
    }
    await this.createForPerson(person ?? (await this.personsRepository.save(this.fanMapper.toPerson(userId, dto))), dto);
    return this.getMyProfile(userId);
  }

  // Agrega el perfil hijo "hincha" a una persona existente (usado también al completar el registro)
  async createForPerson(person: Person, dto: CreateFanProfileDto): Promise<Fan> {
    if (dto.email !== undefined && dto.email !== person.email) {
      person.email = dto.email;
      await this.personsRepository.save(person);
    }
    const saved = await this.fansRepository.save(this.fanMapper.toEntity(person, dto));
    // El monedero se crea junto con el perfil para que el aficionado pueda recargar y apostar
    await this.walletsService.createForFan(saved.id);
    return saved;
  }

  async updateMyProfile(userId: number, dto: UpdateFanProfileDto): Promise<FanDetailResponseDto> {
    const fan = await this.findByUserOrFail(userId);
    this.fanMapper.mergeEntity(fan, dto);
    await this.personsRepository.save(fan.person);
    await this.fansRepository.save(fan);
    return this.getMyProfile(userId);
  }

  async updateMyPrivacy(userId: number, dto: UpdateFanPrivacyDto): Promise<FanDetailResponseDto> {
    const fan = await this.findByUserOrFail(userId);
    fan.allowStrangerMessages = dto.allowStrangerMessages;
    await this.fansRepository.save(fan);
    return this.getMyProfile(userId);
  }

  // Búsqueda de perfiles activos por nombre (coincidencia parcial) o por correo (coincidencia exacta),
  // excluyendo bloqueos en cualquier dirección.
  async search(userId: number, query: SearchFansQueryDto): Promise<FanSearchResultDto[]> {
    const current = await this.findActiveByUserOrFail(userId);
    const limit = query.limit ?? FAN_SEARCH_PAGE_DEFAULT;
    const offset = query.offset ?? 0;
    const term = `%${escapeLikePattern(query.q)}%`;

    const rows = (await this.dataSource.query(
      `SELECT f.id,
              f.display_name AS displayName,
              f.city,
              EXISTS(
                SELECT 1 FROM friend_requests fr
                WHERE fr.status = 'ACCEPTED'
                  AND ((fr.requester_fan_id = ? AND fr.addressee_fan_id = f.id)
                    OR (fr.addressee_fan_id = ? AND fr.requester_fan_id = f.id))
              ) AS isFriend,
              EXISTS(
                SELECT 1 FROM friend_requests fr
                WHERE fr.status = 'PENDING'
                  AND ((fr.requester_fan_id = ? AND fr.addressee_fan_id = f.id)
                    OR (fr.addressee_fan_id = ? AND fr.requester_fan_id = f.id))
              ) AS friendRequestPending
       FROM fans f
       INNER JOIN persons p ON p.id = f.person_id
       WHERE f.active = 1
         AND f.id <> ?
         AND (f.display_name LIKE ? OR LOWER(p.email) = ?)
         AND NOT EXISTS(
           SELECT 1 FROM fan_blocks b
           WHERE (b.blocker_fan_id = ? AND b.blocked_fan_id = f.id)
              OR (b.blocker_fan_id = f.id AND b.blocked_fan_id = ?)
         )
       ORDER BY f.display_name ASC
       LIMIT ? OFFSET ?`,
      [
        current.id,
        current.id,
        current.id,
        current.id,
        current.id,
        term,
        query.q.trim().toLowerCase(),
        current.id,
        current.id,
        limit,
        offset,
      ],
    )) as Array<{
      id: number;
      displayName: string;
      city: string | null;
      isFriend: number | boolean;
      friendRequestPending: number | boolean;
    }>;

    const presences = await this.presenceService.getPresences(rows.map((row) => Number(row.id)));
    return rows.map((row) => {
      const presence = presences.get(Number(row.id));
      return {
        id: Number(row.id),
        displayName: row.displayName,
        city: row.city,
        online: presence?.online ?? false,
        lastSeenAt: presence?.lastSeenAt ?? null,
        isFriend: Boolean(row.isFriend),
        friendRequestPending: Boolean(row.friendRequestPending),
      };
    });
  }

  async findAll(): Promise<FanResponseDto[]> {
    const fans = await this.fansRepository.find({ relations: { followedTeams: true }, order: { displayName: 'ASC' } });
    return fans.map((fan) => this.fanMapper.toResponseDto(fan, fan.followedTeams.length));
  }

  async findOne(id: number): Promise<FanDetailResponseDto> {
    return this.fanMapper.toDetailResponseDto(await this.findByIdOrFail(id));
  }

  // Un aficionado desactivado conserva su información pero no puede operar ni recibe avisos
  async updateStatus(id: number, dto: UpdateStatusDto): Promise<FanDetailResponseDto> {
    const fan = await this.fansRepository.findOneBy({ id });
    if (!fan) {
      throw new NotFoundException(`Aficionado con id ${id} no encontrado`);
    }
    fan.active = dto.active;
    await this.fansRepository.save(fan);
    return this.findOne(id);
  }

  // Usado por las operaciones del aficionado (seguir equipos, boletos, apuestas): debe existir y estar activo
  async findActiveByUserOrFail(userId: number): Promise<Fan> {
    const fan = await this.findByUserOrFail(userId);
    if (!fan.active) {
      throw new BadRequestException('Tu perfil de aficionado está desactivado');
    }
    return fan;
  }

  async findByIdOrFail(id: number): Promise<Fan> {
    const fan = await this.fansRepository.findOne({ where: { id }, relations: WITH_FOLLOWED_TEAMS });
    if (!fan) {
      throw new NotFoundException(`Aficionado con id ${id} no encontrado`);
    }
    return fan;
  }

  async findActiveByIdOrFail(id: number): Promise<Fan> {
    const fan = await this.findByIdOrFail(id);
    if (!fan.active) {
      throw new BadRequestException(`El aficionado "${fan.displayName}" está inactivo`);
    }
    return fan;
  }

  async toPublicDto(fan: Fan): Promise<FanPublicDto> {
    const presence = await this.presenceService.getPresence(fan.id);
    return this.fanMapper.toPublicDto(fan, presence.online, presence.lastSeenAt);
  }

  private async findByUserOrFail(userId: number): Promise<Fan> {
    const fan = await this.fansRepository.findOne({ where: { person: { userId } }, relations: WITH_FOLLOWED_TEAMS });
    if (!fan) {
      throw new NotFoundException('Aún no tienes perfil de aficionado');
    }
    return fan;
  }
}

import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { UpdateStatusDto } from '../common/dto/update-status.dto';
import { todayIsoDate } from '../common/utils/date.utils';
import { fullNameOf, Person } from '../persons/entities/person.entity';
import { PlayerContract } from '../player-contracts/entities/player-contract.entity';
import { PlayerSkill } from '../player-skills/entities/player-skill.entity';
import { CreatePlayerDto } from './dto/create-player.dto';
import { PlayerResponseDto } from './dto/player-response.dto';
import { UpdatePlayerDto } from './dto/update-player.dto';
import { Player } from './entities/player.entity';
import { PlayerMapper } from './mappers/player.mapper';

const BY_NAME = { person: { lastName: 'ASC', firstName: 'ASC' } } as const;

// HU-GD-04: gestión de jugadores. El jugador es un perfil hijo de Persona (herencia):
// si ya existe una persona con ese documento (p. ej. un hincha registrado), el jugador se enlaza a ella.
@Injectable()
export class PlayersService {
  constructor(
    @InjectRepository(Player) private readonly playersRepository: Repository<Player>,
    @InjectRepository(Person) private readonly personsRepository: Repository<Person>,
    @InjectRepository(PlayerContract) private readonly contractsRepository: Repository<PlayerContract>,
    @InjectRepository(PlayerSkill) private readonly playerSkillsRepository: Repository<PlayerSkill>,
    private readonly playerMapper: PlayerMapper,
  ) {}

  async create(dto: CreatePlayerDto): Promise<PlayerResponseDto> {
    this.ensureBirthDateIsPast(dto.birthDate);
    const person = await this.personForDocument(dto);
    const saved = await this.playersRepository.save(this.playerMapper.toEntity(dto, person));
    return this.playerMapper.toResponseDto(saved);
  }

  async findAll(): Promise<PlayerResponseDto[]> {
    const players = await this.playersRepository.find({ order: BY_NAME });
    return this.playerMapper.toResponseDtoList(players);
  }

  async findOne(id: number): Promise<PlayerResponseDto> {
    return this.playerMapper.toResponseDto(await this.findOrFail(id));
  }

  async update(id: number, dto: UpdatePlayerDto): Promise<PlayerResponseDto> {
    const player = await this.findOrFail(id);
    if (dto.birthDate !== undefined) {
      this.ensureBirthDateIsPast(dto.birthDate);
    }
    if (dto.documentNumber !== undefined) {
      await this.ensureDocumentIsAvailable(dto.documentNumber, player.person.id);
    }
    this.playerMapper.mergeEntity(player, dto);
    await this.personsRepository.save(player.person);
    const saved = await this.playersRepository.save(player);
    return this.playerMapper.toResponseDto(saved);
  }

  async updateStatus(id: number, dto: UpdateStatusDto): Promise<PlayerResponseDto> {
    const player = await this.findOrFail(id);
    player.active = dto.active;
    return this.playerMapper.toResponseDto(await this.playersRepository.save(player));
  }

  // Borra el perfil de jugador; la persona solo se borra si no tiene cuenta ni perfil de hincha
  async remove(id: number): Promise<{ message: string }> {
    const player = await this.findOrFail(id);
    await this.ensureHasNoDependencies(player);
    const { person } = player;
    await this.playersRepository.remove(player);
    const withFan = await this.personsRepository.findOne({ where: { id: person.id }, relations: { fan: true } });
    if (withFan && withFan.userId === null && !withFan.fan) {
      await this.personsRepository.remove(withFan);
    }
    return { message: `Jugador "${fullNameOf(person)}" eliminado correctamente` };
  }

  async findOrFail(id: number): Promise<Player> {
    const player = await this.playersRepository.findOneBy({ id });
    if (!player) {
      throw new NotFoundException(`Jugador con id ${id} no encontrado`);
    }
    return player;
  }

  // Usado por las asociaciones: el jugador debe existir y estar activo
  async findActiveOrFail(id: number): Promise<Player> {
    const player = await this.findOrFail(id);
    if (!player.active) {
      throw new BadRequestException(`El jugador "${fullNameOf(player.person)}" está inactivo`);
    }
    return player;
  }

  // Reutiliza la persona con ese documento (si no es ya jugador) o crea una nueva
  private async personForDocument(dto: CreatePlayerDto): Promise<Person> {
    const existing = await this.personsRepository.findOne({
      where: { documentNumber: dto.documentNumber },
      relations: { player: true },
    });
    if (existing?.player) {
      throw new ConflictException(`Ya existe un jugador con el documento ${dto.documentNumber}`);
    }
    if (existing) return existing;
    return this.personsRepository.save(this.playerMapper.toPerson(dto));
  }

  private ensureBirthDateIsPast(birthDate: string): void {
    if (birthDate >= todayIsoDate()) {
      throw new BadRequestException('La fecha de nacimiento debe ser anterior a hoy');
    }
  }

  private async ensureDocumentIsAvailable(documentNumber: string, personId: number): Promise<void> {
    const taken = await this.personsRepository.existsBy({ documentNumber, id: Not(personId) });
    if (taken) {
      throw new ConflictException(`Ya existe una persona con el documento ${documentNumber}`);
    }
  }

  private async ensureHasNoDependencies(player: Player): Promise<void> {
    const [hasContracts, hasSkills] = await Promise.all([
      this.contractsRepository.existsBy({ player: { id: player.id } }),
      this.playerSkillsRepository.existsBy({ player: { id: player.id } }),
    ]);
    if (hasContracts || hasSkills) {
      throw new ConflictException(
        `No se puede eliminar a "${fullNameOf(player.person)}" porque tiene equipos o habilidades asociados. Puedes desactivarlo.`,
      );
    }
  }
}

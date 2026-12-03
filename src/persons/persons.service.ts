import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { todayIsoDate } from '../common/utils/date.utils';
import { CreateFanProfileDto } from '../fans/dto/create-fan-profile.dto';
import { Fan } from '../fans/entities/fan.entity';
import { FansService } from '../fans/fans.service';
import { Player } from '../players/entities/player.entity';
import { PlayerMapper } from '../players/mappers/player.mapper';
import { BecomePlayerDto } from './dto/become-player.dto';
import { MyProfileResponseDto } from './dto/person-response.dto';
import { UpsertPersonDto } from './dto/upsert-person.dto';
import { Person } from './entities/person.entity';
import { PersonMapper } from './mappers/person.mapper';

// Herencia Persona → Hincha / Jugador. Quien se registra con su correo completa aquí sus datos personales
// (clase padre) y elige ser hincha, jugador o ambos (clases hijas).
@Injectable()
export class PersonsService {
  constructor(
    @InjectRepository(Person) private readonly personsRepository: Repository<Person>,
    @InjectRepository(Fan) private readonly fansRepository: Repository<Fan>,
    @InjectRepository(Player) private readonly playersRepository: Repository<Player>,
    private readonly fansService: FansService,
    private readonly playerMapper: PlayerMapper,
    private readonly personMapper: PersonMapper,
  ) {}

  async getMine(userId: number): Promise<MyProfileResponseDto> {
    const person = await this.findByUserOrFail(userId);
    return this.toMyProfile(person);
  }

  // Crea o actualiza los datos personales. Si el administrador ya había registrado a esta persona como
  // jugador (mismo documento y sin cuenta), la cuenta se enlaza a esa persona en lugar de duplicarla.
  async upsertMine(userId: number, dto: UpsertPersonDto): Promise<MyProfileResponseDto> {
    if (dto.birthDate) this.ensureBirthDateIsPast(dto.birthDate);
    const mine = await this.personsRepository.findOneBy({ userId });
    const claimed = !mine && dto.documentNumber ? await this.findClaimable(dto.documentNumber) : null;
    const person = mine ?? claimed ?? Object.assign(new Person(), { userId, documentNumber: null, birthDate: null, phone: null });
    person.userId = userId;
    if (dto.documentNumber) {
      await this.ensureDocumentIsAvailable(dto.documentNumber, person.id);
    }
    const saved = await this.personsRepository.save(this.personMapper.apply(person, dto));
    return this.toMyProfile(saved);
  }

  // Agrega el perfil hijo "hincha"
  async becomeFan(userId: number, dto: CreateFanProfileDto): Promise<MyProfileResponseDto> {
    const person = await this.findByUserOrFail(userId);
    if (await this.fansRepository.existsBy({ person: { id: person.id } })) {
      throw new ConflictException('Ya tienes un perfil de hincha');
    }
    await this.fansService.createForPerson(person, { ...dto, email: dto.email ?? person.email ?? undefined });
    return this.toMyProfile(person);
  }

  // Agrega el perfil hijo "jugador": requiere documento y fecha de nacimiento en los datos personales
  async becomePlayer(userId: number, dto: BecomePlayerDto): Promise<MyProfileResponseDto> {
    const person = await this.findByUserOrFail(userId);
    if (!person.documentNumber || !person.birthDate) {
      throw new BadRequestException('Para ser jugador completa tu documento y tu fecha de nacimiento');
    }
    if (await this.playersRepository.existsBy({ person: { id: person.id } })) {
      throw new ConflictException('Ya tienes un perfil de jugador');
    }
    await this.playersRepository.save(this.playerMapper.toEntity(dto, person));
    return this.toMyProfile(person);
  }

  private async toMyProfile(person: Person): Promise<MyProfileResponseDto> {
    const [fan, player] = await Promise.all([
      this.fansRepository.findOne({ where: { person: { id: person.id } }, relations: { followedTeams: { team: true } } }),
      this.playersRepository.findOne({ where: { person: { id: person.id } } }),
    ]);
    return this.personMapper.toMyProfileDto(person, fan, player);
  }

  private async findByUserOrFail(userId: number): Promise<Person> {
    const person = await this.personsRepository.findOneBy({ userId });
    if (!person) {
      throw new NotFoundException('Aún no has completado tus datos personales');
    }
    return person;
  }

  // Persona registrada por el administrador (sin cuenta) que tiene ese documento
  private async findClaimable(documentNumber: string): Promise<Person | null> {
    const person = await this.personsRepository.findOneBy({ documentNumber });
    if (person && person.userId !== null) {
      throw new ConflictException(`El documento ${documentNumber} ya pertenece a otra cuenta`);
    }
    return person;
  }

  private async ensureDocumentIsAvailable(documentNumber: string, personId: number | undefined): Promise<void> {
    const taken = await this.personsRepository.existsBy({
      documentNumber,
      ...(personId !== undefined && { id: Not(personId) }),
    });
    if (taken) {
      throw new ConflictException(`El documento ${documentNumber} ya pertenece a otra persona registrada`);
    }
  }

  private ensureBirthDateIsPast(birthDate: string): void {
    if (birthDate >= todayIsoDate()) {
      throw new BadRequestException('La fecha de nacimiento debe ser anterior a hoy');
    }
  }
}

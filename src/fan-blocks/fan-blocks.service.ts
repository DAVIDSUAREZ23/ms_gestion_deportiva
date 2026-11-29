import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { buildPairKey } from '../common/utils/conversation.utils';
import { Fan } from '../fans/entities/fan.entity';
import { FanMapper } from '../fans/mappers/fan.mapper';
import { FansService } from '../fans/fans.service';
import { PresenceService } from '../presence/presence.service';
import { CreateFanBlockDto } from './dto/create-fan-block.dto';
import { FanBlockResponseDto } from './dto/fan-block-response.dto';
import { FanBlock } from './entities/fan-block.entity';
import { FanBlockMapper } from './mappers/fan-block.mapper';
import { FanBlocksRepository } from './repositories/fan-blocks.repository';

@Injectable()
export class FanBlocksService {
  constructor(
    private readonly blocksRepository: FanBlocksRepository,
    private readonly fansService: FansService,
    private readonly presenceService: PresenceService,
    private readonly fanMapper: FanMapper,
    private readonly fanBlockMapper: FanBlockMapper,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async block(userId: number, dto: CreateFanBlockDto): Promise<FanBlockResponseDto> {
    const blocker = await this.fansService.findActiveByUserOrFail(userId);
    if (blocker.id === dto.blockedFanId) {
      throw new BadRequestException('No puedes bloquearte a ti mismo');
    }
    const blocked = await this.fansService.findByIdOrFail(dto.blockedFanId);
    if (await this.blocksRepository.findByBlockerAndBlocked(blocker.id, blocked.id)) {
      throw new ConflictException('Ya bloqueaste a este aficionado');
    }
    const saved = await this.blocksRepository.save(
      Object.assign(new FanBlock(), { blocker, blocked }),
    );
    await this.cleanupBetween(blocker.id, blocked.id);
    return this.toResponseDto(saved, blocked);
  }

  async unblock(userId: number, blockedFanId: number): Promise<{ message: string }> {
    const blocker = await this.fansService.findActiveByUserOrFail(userId);
    const block = await this.blocksRepository.findByBlockerAndBlocked(blocker.id, blockedFanId);
    if (!block) {
      throw new NotFoundException('No tienes bloqueado a ese aficionado');
    }
    await this.blocksRepository.remove(block);
    // Si el otro aficionado ya no bloquea, se rehabilita la conversación existente
    await this.restoreConversation(blocker.id, blockedFanId);
    return { message: 'Aficionado desbloqueado correctamente' };
  }

  async findMine(userId: number): Promise<FanBlockResponseDto[]> {
    const blocker = await this.fansService.findActiveByUserOrFail(userId);
    const blocks = await this.blocksRepository.findByBlocker(blocker.id);
    return Promise.all(blocks.map((block) => this.toResponseDto(block, block.blocked)));
  }

  async ensureNotBlocked(fanAId: number, fanBId: number): Promise<void> {
    if (await this.blocksRepository.existsEither(fanAId, fanBId)) {
      throw new ForbiddenException('No puedes interactuar con este aficionado');
    }
  }

  findBlockedFanIds(fanId: number): Promise<number[]> {
    return this.blocksRepository.findBlockedFanIds(fanId);
  }

  private async toResponseDto(block: FanBlock, blocked: Fan): Promise<FanBlockResponseDto> {
    const presence = await this.presenceService.getPresence(blocked.id);
    return this.fanBlockMapper.toResponseDto(
      block,
      this.fanMapper.toPublicDto(blocked, presence.online, presence.lastSeenAt),
    );
  }

  // Al bloquear se cancelan solicitudes pendientes y se bloquean conversaciones entre ambos.
  private async cleanupBetween(blockerFanId: number, blockedFanId: number): Promise<void> {
    await this.dataSource.query(
      `UPDATE friend_requests
       SET status = 'CANCELLED', responded_at = NOW(6)
       WHERE status = 'PENDING'
         AND ((requester_fan_id = ? AND addressee_fan_id = ?)
           OR (requester_fan_id = ? AND addressee_fan_id = ?))`,
      [blockerFanId, blockedFanId, blockedFanId, blockerFanId],
    );
    await this.dataSource.query(
      `UPDATE conversation_participants cp
       INNER JOIN conversations c ON c.id = cp.conversation_id
       SET cp.status = 'BLOCKED'
       WHERE c.pair_key = ? AND cp.status IN ('ACTIVE', 'REQUESTED')`,
      [buildPairKey(blockerFanId, blockedFanId)],
    );
  }

  // Al desbloquear: si ya no hay bloqueos en ninguna dirección, la conversación vuelve a estar disponible.
  // Si siguen siendo amigos, ambos quedan ACTIVE; si no, quien desbloquea puede iniciar una nueva solicitud.
  private async restoreConversation(fanAId: number, fanBId: number): Promise<void> {
    if (await this.blocksRepository.existsEither(fanAId, fanBId)) {
      return;
    }
    const pairKey = buildPairKey(fanAId, fanBId);
    const friendRows = (await this.dataSource.query(
      `SELECT 1 FROM friend_requests
       WHERE status = 'ACCEPTED'
         AND ((requester_fan_id = ? AND addressee_fan_id = ?)
           OR (requester_fan_id = ? AND addressee_fan_id = ?))
       LIMIT 1`,
      [fanAId, fanBId, fanBId, fanAId],
    )) as unknown[];

    if (friendRows.length > 0) {
      await this.dataSource.query(
        `UPDATE conversation_participants cp
         INNER JOIN conversations c ON c.id = cp.conversation_id
         SET cp.status = 'ACTIVE'
         WHERE c.pair_key = ? AND cp.status = 'BLOCKED'`,
        [pairKey],
      );
      return;
    }

    await this.dataSource.query(
      `UPDATE conversation_participants cp
       INNER JOIN conversations c ON c.id = cp.conversation_id
       SET cp.status = CASE WHEN cp.fan_id = ? THEN 'ACTIVE' ELSE 'REQUESTED' END
       WHERE c.pair_key = ? AND cp.status = 'BLOCKED'`,
      [fanAId, pairKey],
    );
  }
}

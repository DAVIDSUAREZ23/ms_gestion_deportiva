import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FanBlock } from '../entities/fan-block.entity';

@Injectable()
export class FanBlocksRepository {
  constructor(@InjectRepository(FanBlock) private readonly repository: Repository<FanBlock>) {}

  findById(id: number): Promise<FanBlock | null> {
    return this.repository.findOne({ where: { id }, relations: { blocker: true, blocked: true } });
  }

  findByBlocker(blockerFanId: number): Promise<FanBlock[]> {
    return this.repository.find({
      where: { blocker: { id: blockerFanId } },
      relations: { blocked: true },
      order: { createdAt: 'DESC' },
    });
  }

  findByBlockerAndBlocked(blockerFanId: number, blockedFanId: number): Promise<FanBlock | null> {
    return this.repository.findOne({
      where: { blocker: { id: blockerFanId }, blocked: { id: blockedFanId } },
    });
  }

  existsEither(fanAId: number, fanBId: number): Promise<boolean> {
    return this.repository.exists({
      where: [
        { blocker: { id: fanAId }, blocked: { id: fanBId } },
        { blocker: { id: fanBId }, blocked: { id: fanAId } },
      ],
    });
  }

  // Ids de aficionados con los que existe un bloqueo en cualquier dirección
  async findBlockedFanIds(fanId: number): Promise<number[]> {
    const blocks = await this.repository.find({
      where: [{ blocker: { id: fanId } }, { blocked: { id: fanId } }],
      relations: { blocker: true, blocked: true },
    });
    return [
      ...new Set(
        blocks.map((block) => (block.blocker.id === fanId ? block.blocked.id : block.blocker.id)),
      ),
    ];
  }

  save(block: FanBlock): Promise<FanBlock> {
    return this.repository.save(block);
  }

  remove(block: FanBlock): Promise<FanBlock> {
    return this.repository.remove(block);
  }
}

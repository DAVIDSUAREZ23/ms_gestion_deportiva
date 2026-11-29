import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Fan } from '../../fans/entities/fan.entity';
import { FanPresence } from '../entities/fan-presence.entity';

@Injectable()
export class FanPresencesRepository {
  constructor(@InjectRepository(FanPresence) private readonly repository: Repository<FanPresence>) {}

  findByFanId(fanId: number): Promise<FanPresence | null> {
    return this.repository.findOne({ where: { fan: { id: fanId } } });
  }

  async saveLastSeen(fanId: number, lastSeenAt: Date): Promise<FanPresence> {
    const existing = await this.findByFanId(fanId);
    const presence = existing ?? new FanPresence();
    presence.fan = { id: fanId } as Fan;
    presence.lastSeenAt = lastSeenAt;
    return this.repository.save(presence);
  }
}

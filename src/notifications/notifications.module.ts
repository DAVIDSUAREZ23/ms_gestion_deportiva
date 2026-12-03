import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Bet } from '../bets/entities/bet.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { BetNotificationsService } from './bet-notifications.service';
import { ChatNotificationsService } from './chat-notifications.service';
import { NotificationsClient } from './notifications.client';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [TypeOrmModule.forFeature([Ticket, Bet])],
  providers: [NotificationsService, NotificationsClient, ChatNotificationsService, BetNotificationsService],
  exports: [NotificationsService, NotificationsClient, ChatNotificationsService, BetNotificationsService],
})
export class NotificationsModule {}

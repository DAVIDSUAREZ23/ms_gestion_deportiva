import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FansModule } from '../fans/fans.module';
import { Match } from '../matches/entities/match.entity';
import { MatchesModule } from '../matches/matches.module';
import { EpaycoClient } from '../payments/epayco/epayco.client';
import { PaymentsModule } from '../payments/payments.module';
import { TeamsModule } from '../teams/teams.module';
import { VenueSection } from '../venue-sections/entities/venue-section.entity';
import { VenueSectionsModule } from '../venue-sections/venue-sections.module';
import { VenuesModule } from '../venues/venues.module';
import { EpaycoConfirmationController } from './epayco-confirmation.controller';
import { EpaycoTransaction } from './entities/epayco-transaction.entity';
import { Ticket } from './entities/ticket.entity';
import { TicketMapper } from './mappers/ticket.mapper';
import { TicketsRepository } from './repositories/tickets.repository';
import { TicketPaymentsService } from './ticket-payments.service';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Ticket, EpaycoTransaction, Match, VenueSection]),
    FansModule,
    MatchesModule,
    VenueSectionsModule,
    TeamsModule,
    VenuesModule,
    PaymentsModule,
  ],
  controllers: [TicketsController, EpaycoConfirmationController],
  providers: [TicketsService, TicketPaymentsService, TicketMapper, TicketsRepository, EpaycoClient],
})
export class TicketsModule {}

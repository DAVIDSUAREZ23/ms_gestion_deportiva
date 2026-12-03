import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FanPaymentMethodsModule } from '../fan-payment-methods/fan-payment-methods.module';
import { FansModule } from '../fans/fans.module';
import { Match } from '../matches/entities/match.entity';
import { MatchesModule } from '../matches/matches.module';
import { PaymentsModule } from '../payments/payments.module';
import { TeamsModule } from '../teams/teams.module';
import { VenueSection } from '../venue-sections/entities/venue-section.entity';
import { VenueSectionsModule } from '../venue-sections/venue-sections.module';
import { VenuesModule } from '../venues/venues.module';
import { Ticket } from './entities/ticket.entity';
import { TicketMapper } from './mappers/ticket.mapper';
import { TicketsRepository } from './repositories/tickets.repository';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Ticket, Match, VenueSection]),
    FansModule,
    MatchesModule,
    VenueSectionsModule,
    TeamsModule,
    VenuesModule,
    FanPaymentMethodsModule,
    PaymentsModule,
  ],
  controllers: [TicketsController],
  providers: [TicketsService, TicketMapper, TicketsRepository],
})
export class TicketsModule {}

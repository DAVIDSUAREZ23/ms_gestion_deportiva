import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { BallsModule } from './balls/balls.module';
import { BetsModule } from './bets/bets.module';
import { DomainEventsModule } from './common/events/domain-events.module';
import { SecurityGuard } from './common/guards/security.guard';
import { ConversationsModule } from './conversations/conversations.module';
import { FanBlocksModule } from './fan-blocks/fan-blocks.module';
import { FanPaymentMethodsModule } from './fan-payment-methods/fan-payment-methods.module';
import { FriendRequestsModule } from './friend-requests/friend-requests.module';
import { MessagesModule } from './messages/messages.module';
import { PaymentsModule } from './payments/payments.module';
import { PersonsModule } from './persons/persons.module';
import { PlayerContractsModule } from './player-contracts/player-contracts.module';
import { PlayerProfilesModule } from './player-profiles/player-profiles.module';
import { PlayerSkillsModule } from './player-skills/player-skills.module';
import { PlayersModule } from './players/players.module';
import { SkillsModule } from './skills/skills.module';
import { SportsModule } from './sports/sports.module';
import { TeamSportsModule } from './team-sports/team-sports.module';
import { TeamsModule } from './teams/teams.module';
import { TicketsModule } from './tickets/tickets.module';
import { VenueSectionsModule } from './venue-sections/venue-sections.module';
import { FansModule } from './fans/fans.module';
import { LiveEventsModule } from './gateways/live-events/live-events.module';
import { ChatModule } from './gateways/chat/chat.module';
import { GroupsModule } from './groups/groups.module';
import { MatchAnnotationsModule } from './match-annotations/match-annotations.module';
import { MatchTrackingModule } from './match-tracking/match-tracking.module';
import { MatchesModule } from './matches/matches.module';
import { PhasesModule } from './phases/phases.module';
import { TournamentOverviewModule } from './tournament-overview/tournament-overview.module';
import { TournamentRegistrationsModule } from './tournament-registrations/tournament-registrations.module';
import { TournamentVenuesModule } from './tournament-venues/tournament-venues.module';
import { TournamentsModule } from './tournaments/tournaments.module';
import { VenuesModule } from './venues/venues.module';
import { WalletsModule } from './wallets/wallets.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DomainEventsModule,
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'mysql',
        host: configService.get<string>('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get<string>('DB_USER'),
        password: configService.get<string>('DB_PASS'),
        database: configService.get<string>('DB_NAME'),
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        synchronize: false,
        // En Docker (DB_RUN_MIGRATIONS=true) el esquema se crea al arrancar con las migraciones ya compiladas
        migrations: [__dirname + '/migrations/*{.ts,.js}'],
        migrationsRun: configService.get<string>('DB_RUN_MIGRATIONS') === 'true',
      }),
    }),
    SportsModule,
    TeamsModule,
    PlayersModule,
    SkillsModule,
    TeamSportsModule,
    PlayerContractsModule,
    PlayerSkillsModule,
    PlayerProfilesModule,
    // Módulo Gestión de Competencias (HU-GC-01 a HU-GC-08)
    VenuesModule,
    TournamentsModule,
    TournamentRegistrationsModule,
    TournamentVenuesModule,
    PhasesModule,
    GroupsModule,
    MatchesModule,
    MatchAnnotationsModule,
    MatchTrackingModule,
    BallsModule,
    PersonsModule,
    TournamentOverviewModule,
    // Aficionados (Aficionado y Aficionado Equipo)
    FansModule,
    // Monedero del aficionado (recargas, ajustes, ganancias y devoluciones)
    WalletsModule,
    // Métodos de pago guardados por cada aficionado (tarjeta, PSE y Nequi)
    FanPaymentMethodsModule,
    // Boletería (Localidad y Boleto)
    VenueSectionsModule,
    TicketsModule,
    // Apuestas (métodos de pago, pasarelas, cuotas y apuestas)
    PaymentsModule,
    BetsModule,
    // Eventos en tiempo real (Socket.IO)
    LiveEventsModule,
    // Chat entre aficionados (amistades, bloqueos, conversaciones y mensajes)
    FanBlocksModule,
    FriendRequestsModule,
    ConversationsModule,
    MessagesModule,
    ChatModule,
  ],
  controllers: [AppController],
  providers: [{ provide: APP_GUARD, useClass: SecurityGuard }],
})
export class AppModule {}

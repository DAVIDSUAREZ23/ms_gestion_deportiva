import { MigrationInterface, QueryRunner } from 'typeorm';

// HU-GE-01 a HU-GE-04, HU-GC-09 y HU-GC-11:
// - escenarios dentro de otros escenarios, con dirección y descripción
// - venta de boletos habilitable por partido y boletos pagados con el método del aficionado
// - liquidación de apuestas con el valor pagado o devuelto, y cancelación por el aficionado
// - catálogo de pelotas y seguimiento de posiciones de jugadores y pelota
export class AddVenueHierarchyTicketPaymentsAndTracking1796259077859 implements MigrationInterface {
  name = 'AddVenueHierarchyTicketPaymentsAndTracking1796259077859';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Escenarios
    await queryRunner.query(`ALTER TABLE \`venues\` ADD \`address\` varchar(200) NULL`);
    await queryRunner.query(`ALTER TABLE \`venues\` ADD \`description\` varchar(500) NULL`);
    await queryRunner.query(`ALTER TABLE \`venues\` ADD \`parent_id\` int NULL`);
    await queryRunner.query(
      `ALTER TABLE \`venues\` ADD CONSTRAINT \`FK_3dbe1c25625358161a7edc52e15\` FOREIGN KEY (\`parent_id\`) REFERENCES \`venues\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    // Venta de boletos
    await queryRunner.query(`ALTER TABLE \`matches\` ADD \`ticket_sales_enabled\` tinyint NOT NULL DEFAULT 1`);
    await queryRunner.query(`ALTER TABLE \`tickets\` ADD \`payment_method_label\` varchar(80) NULL`);
    await queryRunner.query(`ALTER TABLE \`tickets\` ADD \`payment_reference\` varchar(100) NULL`);
    await queryRunner.query(`ALTER TABLE \`tickets\` ADD UNIQUE INDEX \`IDX_21119db97ed8c0c6312832d603\` (\`payment_reference\`)`);
    await queryRunner.query(`ALTER TABLE \`tickets\` ADD \`paid_at\` datetime NULL`);
    await queryRunner.query(`ALTER TABLE \`tickets\` ADD \`fan_payment_method_id\` int NULL`);
    await queryRunner.query(`ALTER TABLE \`tickets\` ADD \`payment_gateway_id\` int NULL`);
    await queryRunner.query(
      `ALTER TABLE \`tickets\` CHANGE \`status\` \`status\` enum ('PENDING_PAYMENT', 'ACTIVE', 'PAYMENT_FAILED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE'`,
    );
    await queryRunner.query(
      `ALTER TABLE \`tickets\` ADD CONSTRAINT \`FK_d7c36bad77f25988a549b420b82\` FOREIGN KEY (\`fan_payment_method_id\`) REFERENCES \`fan_payment_methods\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`tickets\` ADD CONSTRAINT \`FK_9f815cacd921885e9817adde603\` FOREIGN KEY (\`payment_gateway_id\`) REFERENCES \`payment_gateways\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    // Apuestas: estado cancelada y valor de la liquidación
    await queryRunner.query(
      `ALTER TABLE \`bets\` CHANGE \`status\` \`status\` enum ('PENDING_PAYMENT', 'ACTIVE', 'PAYMENT_FAILED', 'WON', 'LOST', 'VOID', 'CANCELLED') NOT NULL DEFAULT 'PENDING_PAYMENT'`,
    );
    await queryRunner.query(`ALTER TABLE \`bets\` ADD \`settled_amount\` decimal(12,2) NULL`);
    // Las apuestas ya liquidadas reciben el valor que les correspondió
    await queryRunner.query(
      `UPDATE \`bets\` SET \`settled_amount\` = CASE \`status\` ` +
        `WHEN 'WON' THEN \`potential_payout\` ` +
        `WHEN 'LOST' THEN 0 ` +
        `WHEN 'VOID' THEN IF(\`paid_at\` IS NULL, 0, \`amount\`) END ` +
        `WHERE \`status\` IN ('WON', 'LOST', 'VOID')`,
    );

    // Pelotas y seguimiento
    await queryRunner.query(
      `CREATE TABLE \`balls\` (\`id\` int NOT NULL AUTO_INCREMENT, \`code\` varchar(30) NOT NULL, \`brand\` varchar(60) NULL, \`model\` varchar(60) NULL, \`active\` tinyint NOT NULL DEFAULT 1, \`sport_id\` int NOT NULL, UNIQUE INDEX \`IDX_b315a3bf3223939d0a0fb2c88b\` (\`code\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`match_trackings\` (\`id\` int NOT NULL AUTO_INCREMENT, \`started_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`finished_at\` datetime NULL, \`match_id\` int NOT NULL, \`ball_id\` int NOT NULL, UNIQUE INDEX \`REL_ba72d06c84d23132db925aa8a9\` (\`match_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`match_positions\` (\`id\` int NOT NULL AUTO_INCREMENT, \`target\` enum ('PLAYER', 'BALL') NOT NULL, \`x\` decimal(5,2) NOT NULL, \`y\` decimal(5,2) NOT NULL, \`recorded_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), \`match_id\` int NOT NULL, \`player_id\` int NULL, \`ball_id\` int NULL, INDEX \`idx_match_positions_match\` (\`match_id\`, \`id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`balls\` ADD CONSTRAINT \`FK_927b3d9fa82813c9b480411f2b7\` FOREIGN KEY (\`sport_id\`) REFERENCES \`sports\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`match_trackings\` ADD CONSTRAINT \`FK_ba72d06c84d23132db925aa8a9f\` FOREIGN KEY (\`match_id\`) REFERENCES \`matches\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`match_trackings\` ADD CONSTRAINT \`FK_615ce955c30b2f6ad845b3e7f8e\` FOREIGN KEY (\`ball_id\`) REFERENCES \`balls\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`match_positions\` ADD CONSTRAINT \`FK_9364fa3ecc27a61bb7cff227e48\` FOREIGN KEY (\`match_id\`) REFERENCES \`matches\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`match_positions\` ADD CONSTRAINT \`FK_2b261e9621e571710dfeee7153c\` FOREIGN KEY (\`player_id\`) REFERENCES \`players\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`match_positions\` ADD CONSTRAINT \`FK_9fbc9eeeec56aa72505de4450cf\` FOREIGN KEY (\`ball_id\`) REFERENCES \`balls\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`match_positions\` DROP FOREIGN KEY \`FK_9fbc9eeeec56aa72505de4450cf\``);
    await queryRunner.query(`ALTER TABLE \`match_positions\` DROP FOREIGN KEY \`FK_2b261e9621e571710dfeee7153c\``);
    await queryRunner.query(`ALTER TABLE \`match_positions\` DROP FOREIGN KEY \`FK_9364fa3ecc27a61bb7cff227e48\``);
    await queryRunner.query(`ALTER TABLE \`match_trackings\` DROP FOREIGN KEY \`FK_615ce955c30b2f6ad845b3e7f8e\``);
    await queryRunner.query(`ALTER TABLE \`match_trackings\` DROP FOREIGN KEY \`FK_ba72d06c84d23132db925aa8a9f\``);
    await queryRunner.query(`ALTER TABLE \`balls\` DROP FOREIGN KEY \`FK_927b3d9fa82813c9b480411f2b7\``);
    await queryRunner.query(`DROP TABLE \`match_positions\``);
    await queryRunner.query(`DROP TABLE \`match_trackings\``);
    await queryRunner.query(`DROP TABLE \`balls\``);

    await queryRunner.query(`ALTER TABLE \`bets\` DROP COLUMN \`settled_amount\``);
    await queryRunner.query(`UPDATE \`bets\` SET \`status\` = 'VOID' WHERE \`status\` = 'CANCELLED'`);
    await queryRunner.query(
      `ALTER TABLE \`bets\` CHANGE \`status\` \`status\` enum ('PENDING_PAYMENT', 'ACTIVE', 'PAYMENT_FAILED', 'WON', 'LOST', 'VOID') NOT NULL DEFAULT 'PENDING_PAYMENT'`,
    );

    await queryRunner.query(`ALTER TABLE \`tickets\` DROP FOREIGN KEY \`FK_9f815cacd921885e9817adde603\``);
    await queryRunner.query(`ALTER TABLE \`tickets\` DROP FOREIGN KEY \`FK_d7c36bad77f25988a549b420b82\``);
    await queryRunner.query(`UPDATE \`tickets\` SET \`status\` = 'CANCELLED' WHERE \`status\` IN ('PENDING_PAYMENT', 'PAYMENT_FAILED')`);
    await queryRunner.query(`ALTER TABLE \`tickets\` CHANGE \`status\` \`status\` enum ('ACTIVE', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE'`);
    await queryRunner.query(`ALTER TABLE \`tickets\` DROP COLUMN \`payment_gateway_id\``);
    await queryRunner.query(`ALTER TABLE \`tickets\` DROP COLUMN \`fan_payment_method_id\``);
    await queryRunner.query(`ALTER TABLE \`tickets\` DROP COLUMN \`paid_at\``);
    await queryRunner.query(`ALTER TABLE \`tickets\` DROP INDEX \`IDX_21119db97ed8c0c6312832d603\``);
    await queryRunner.query(`ALTER TABLE \`tickets\` DROP COLUMN \`payment_reference\``);
    await queryRunner.query(`ALTER TABLE \`tickets\` DROP COLUMN \`payment_method_label\``);
    await queryRunner.query(`ALTER TABLE \`matches\` DROP COLUMN \`ticket_sales_enabled\``);

    await queryRunner.query(`ALTER TABLE \`venues\` DROP FOREIGN KEY \`FK_3dbe1c25625358161a7edc52e15\``);
    await queryRunner.query(`ALTER TABLE \`venues\` DROP COLUMN \`parent_id\``);
    await queryRunner.query(`ALTER TABLE \`venues\` DROP COLUMN \`description\``);
    await queryRunner.query(`ALTER TABLE \`venues\` DROP COLUMN \`address\``);
  }
}

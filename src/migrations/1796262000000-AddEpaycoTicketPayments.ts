import { MigrationInterface, QueryRunner } from 'typeorm';

// HU-GE-04 con ePayco (observación del profesor): el boleto se paga en el checkout de ePayco y queda registrada
// la confirmación de ePayco. El cupo se reserva unos minutos mientras el aficionado paga.
export class AddEpaycoTicketPayments1796262000000 implements MigrationInterface {
  name = 'AddEpaycoTicketPayments1796262000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // El boleto ya no se paga con un método guardado del aficionado
    await queryRunner.query(`ALTER TABLE \`tickets\` DROP FOREIGN KEY \`FK_d7c36bad77f25988a549b420b82\``);
    await queryRunner.query(`ALTER TABLE \`tickets\` DROP COLUMN \`fan_payment_method_id\``);
    await queryRunner.query(`ALTER TABLE \`tickets\` ADD \`reservation_expires_at\` datetime NULL`);

    await queryRunner.query(
      `CREATE TABLE \`epayco_transactions\` (\`id\` int NOT NULL AUTO_INCREMENT, \`ref_payco\` varchar(60) NOT NULL, \`transaction_id\` varchar(60) NOT NULL, \`invoice\` varchar(40) NOT NULL, \`amount\` decimal(12,2) NOT NULL, \`currency\` varchar(5) NOT NULL, \`response_code\` tinyint NOT NULL, \`response_text\` varchar(120) NULL, \`franchise\` varchar(40) NULL, \`approval_code\` varchar(40) NULL, \`test_mode\` tinyint NOT NULL DEFAULT 1, \`source\` enum ('CONFIRMATION', 'RESPONSE') NOT NULL, \`confirmed_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`ticket_id\` int NOT NULL, UNIQUE INDEX \`IDX_1366825c99a6de17031d8abf92\` (\`ref_payco\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`epayco_transactions\` ADD CONSTRAINT \`FK_c8a910cd5e0a7a0d0e6f323e242\` FOREIGN KEY (\`ticket_id\`) REFERENCES \`tickets\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    // Pasarela del catálogo con la que se registran los boletos (modo pruebas)
    await queryRunner.query(`INSERT IGNORE INTO \`payment_gateways\` (\`code\`, \`name\`, \`sandbox\`) VALUES ('EPAYCO', 'ePayco', 1)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`epayco_transactions\` DROP FOREIGN KEY \`FK_c8a910cd5e0a7a0d0e6f323e242\``);
    await queryRunner.query(`DROP TABLE \`epayco_transactions\``);
    await queryRunner.query(`ALTER TABLE \`tickets\` DROP COLUMN \`reservation_expires_at\``);
    await queryRunner.query(`ALTER TABLE \`tickets\` ADD \`fan_payment_method_id\` int NULL`);
    await queryRunner.query(
      `ALTER TABLE \`tickets\` ADD CONSTRAINT \`FK_d7c36bad77f25988a549b420b82\` FOREIGN KEY (\`fan_payment_method_id\`) REFERENCES \`fan_payment_methods\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    // La pasarela se conserva si algún boleto o movimiento la usa
    await queryRunner.query(
      `DELETE FROM \`payment_gateways\` WHERE \`code\` = 'EPAYCO' AND \`id\` NOT IN (SELECT \`payment_gateway_id\` FROM \`tickets\` WHERE \`payment_gateway_id\` IS NOT NULL)`,
    );
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFanPaymentMethods1796100000000 implements MigrationInterface {
  name = 'AddFanPaymentMethods1796100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`fan_payment_methods\` (` +
        `\`id\` int NOT NULL AUTO_INCREMENT, ` +
        `\`alias\` varchar(60) NULL, ` +
        `\`holder_name\` varchar(100) NOT NULL, ` +
        `\`last4\` varchar(4) NULL, ` +
        `\`masked_number\` varchar(40) NULL, ` +
        `\`brand\` varchar(20) NULL, ` +
        `\`expiry_month\` tinyint NULL, ` +
        `\`expiry_year\` smallint NULL, ` +
        `\`bank_name\` varchar(60) NULL, ` +
        `\`account_type\` enum ('SAVINGS', 'CHECKING') NULL, ` +
        `\`phone\` varchar(20) NULL, ` +
        `\`fingerprint\` char(64) NULL, ` +
        `\`active\` tinyint NOT NULL DEFAULT 1, ` +
        `\`deleted_at\` datetime NULL, ` +
        `\`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ` +
        `\`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), ` +
        `\`fan_id\` int NOT NULL, ` +
        `\`payment_method_id\` int NOT NULL, ` +
        `UNIQUE INDEX \`uk_fan_payment_method_fingerprint\` (\`fingerprint\`), ` +
        `INDEX \`idx_fan_payment_methods_fan\` (\`fan_id\`), ` +
        `PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`fan_payment_methods\` ADD CONSTRAINT \`FK_fan_payment_methods_fan\` FOREIGN KEY (\`fan_id\`) REFERENCES \`fans\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`fan_payment_methods\` ADD CONSTRAINT \`FK_fan_payment_methods_payment_method\` FOREIGN KEY (\`payment_method_id\`) REFERENCES \`payment_methods\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );

    // Los tipos usados por los métodos guardados ya existen en el catálogo inicial
    await queryRunner.query(
      `INSERT IGNORE INTO \`payment_methods\` (\`code\`, \`name\`) VALUES ('CARD', 'Tarjeta débito/crédito'), ('PSE', 'PSE'), ('NEQUI', 'Nequi')`,
    );

    // Método guardado y snapshot del método usado por la apuesta
    await queryRunner.query(
      `ALTER TABLE \`bets\` ADD \`fan_payment_method_id\` int NULL, ADD \`payment_method_label\` varchar(80) NULL, ADD \`payment_method_masked\` varchar(40) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`bets\` ADD CONSTRAINT \`FK_bets_fan_payment_method\` FOREIGN KEY (\`fan_payment_method_id\`) REFERENCES \`fan_payment_methods\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`,
    );

    // Backfill: las apuestas viejas conservan una etiqueta legible del tipo de pago usado
    await queryRunner.query(
      `UPDATE \`bets\` b JOIN \`payment_methods\` pm ON pm.\`id\` = b.\`payment_method_id\` SET b.\`payment_method_label\` = CASE pm.\`code\` ` +
        `WHEN 'WALLET' THEN 'Monedero' ` +
        `WHEN 'CARD' THEN 'Tarjeta' ` +
        `WHEN 'PSE' THEN 'PSE' ` +
        `WHEN 'NEQUI' THEN 'Nequi' ` +
        `WHEN 'CASH' THEN 'Efectivo' ` +
        `ELSE pm.\`name\` END ` +
        `WHERE b.\`payment_method_label\` IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`bets\` DROP FOREIGN KEY \`FK_bets_fan_payment_method\``);
    await queryRunner.query(
      `ALTER TABLE \`bets\` DROP COLUMN \`payment_method_masked\`, DROP COLUMN \`payment_method_label\`, DROP COLUMN \`fan_payment_method_id\``,
    );
    await queryRunner.query(`ALTER TABLE \`fan_payment_methods\` DROP FOREIGN KEY \`FK_fan_payment_methods_payment_method\``);
    await queryRunner.query(`ALTER TABLE \`fan_payment_methods\` DROP FOREIGN KEY \`FK_fan_payment_methods_fan\``);
    await queryRunner.query(`DROP INDEX \`idx_fan_payment_methods_fan\` ON \`fan_payment_methods\``);
    await queryRunner.query(`DROP INDEX \`uk_fan_payment_method_fingerprint\` ON \`fan_payment_methods\``);
    await queryRunner.query(`DROP TABLE \`fan_payment_methods\``);
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

// Herencia Persona → Hincha / Jugador (observación del profesor).
// Crea la tabla padre `persons` con los datos comunes y deja en `fans` y `players` solo lo propio de cada perfil.
// Los datos existentes se migran: cada jugador y cada aficionado queda enlazado a su persona.
export class AddPersonInheritance1796261900000 implements MigrationInterface {
  name = 'AddPersonInheritance1796261900000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`persons\` (\`id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NULL, \`document_number\` varchar(20) NULL, \`first_name\` varchar(80) NOT NULL, \`last_name\` varchar(80) NOT NULL DEFAULT '', \`birth_date\` date NULL, \`email\` varchar(120) NULL, \`phone\` varchar(20) NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), ` +
        `\`legacy_player_id\` int NULL, \`legacy_fan_id\` int NULL, ` +
        `UNIQUE INDEX \`IDX_114ed4a43ad36502663f8fde31\` (\`user_id\`), UNIQUE INDEX \`IDX_1624920d21009f83fff62f5b4d\` (\`document_number\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );

    // Jugadores: cada uno pasa a ser una persona sin cuenta (el administrador los registró)
    await queryRunner.query(
      `INSERT INTO \`persons\` (\`document_number\`, \`first_name\`, \`last_name\`, \`birth_date\`, \`email\`, \`phone\`, \`legacy_player_id\`) ` +
        `SELECT \`document_number\`, \`first_name\`, \`last_name\`, \`birth_date\`, \`email\`, \`phone\`, \`id\` FROM \`players\``,
    );
    // Aficionados: cada uno es la persona de su usuario
    await queryRunner.query(
      `INSERT INTO \`persons\` (\`user_id\`, \`first_name\`, \`email\`, \`phone\`, \`legacy_fan_id\`) ` +
        `SELECT \`user_id\`, \`display_name\`, \`email\`, \`phone\`, \`id\` FROM \`fans\``,
    );

    await queryRunner.query(`ALTER TABLE \`players\` ADD \`person_id\` int NULL`);
    await queryRunner.query(`ALTER TABLE \`fans\` ADD \`person_id\` int NULL`);
    await queryRunner.query(`UPDATE \`players\` p JOIN \`persons\` pe ON pe.\`legacy_player_id\` = p.\`id\` SET p.\`person_id\` = pe.\`id\``);
    await queryRunner.query(`UPDATE \`fans\` f JOIN \`persons\` pe ON pe.\`legacy_fan_id\` = f.\`id\` SET f.\`person_id\` = pe.\`id\``);
    await queryRunner.query(`ALTER TABLE \`players\` MODIFY \`person_id\` int NOT NULL`);
    await queryRunner.query(`ALTER TABLE \`fans\` MODIFY \`person_id\` int NOT NULL`);
    await queryRunner.query(`ALTER TABLE \`persons\` DROP COLUMN \`legacy_player_id\`, DROP COLUMN \`legacy_fan_id\``);

    // Los datos comunes ya viven en la persona
    await queryRunner.query(`DROP INDEX \`IDX_9736c84fd2654d2dd894b8bb88\` ON \`players\``);
    await queryRunner.query(
      `ALTER TABLE \`players\` DROP COLUMN \`document_number\`, DROP COLUMN \`first_name\`, DROP COLUMN \`last_name\`, DROP COLUMN \`birth_date\`, DROP COLUMN \`email\`, DROP COLUMN \`phone\``,
    );
    await queryRunner.query(`DROP INDEX \`IDX_88e36d9d3dbdb2b3f069087048\` ON \`fans\``);
    await queryRunner.query(`ALTER TABLE \`fans\` DROP COLUMN \`user_id\`, DROP COLUMN \`email\`, DROP COLUMN \`phone\``);

    // Cada perfil hijo pertenece a una sola persona
    await queryRunner.query(`ALTER TABLE \`fans\` ADD UNIQUE INDEX \`IDX_c30bcae4835f813c900901d121\` (\`person_id\`)`);
    await queryRunner.query(`ALTER TABLE \`players\` ADD UNIQUE INDEX \`IDX_10e2299d43e2030a8a7beda508\` (\`person_id\`)`);
    await queryRunner.query(`CREATE UNIQUE INDEX \`REL_c30bcae4835f813c900901d121\` ON \`fans\` (\`person_id\`)`);
    await queryRunner.query(`CREATE UNIQUE INDEX \`REL_10e2299d43e2030a8a7beda508\` ON \`players\` (\`person_id\`)`);
    await queryRunner.query(
      `ALTER TABLE \`fans\` ADD CONSTRAINT \`FK_c30bcae4835f813c900901d1216\` FOREIGN KEY (\`person_id\`) REFERENCES \`persons\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`players\` ADD CONSTRAINT \`FK_10e2299d43e2030a8a7beda5084\` FOREIGN KEY (\`person_id\`) REFERENCES \`persons\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`players\` DROP FOREIGN KEY \`FK_10e2299d43e2030a8a7beda5084\``);
    await queryRunner.query(`ALTER TABLE \`fans\` DROP FOREIGN KEY \`FK_c30bcae4835f813c900901d1216\``);
    await queryRunner.query(`DROP INDEX \`REL_10e2299d43e2030a8a7beda508\` ON \`players\``);
    await queryRunner.query(`DROP INDEX \`REL_c30bcae4835f813c900901d121\` ON \`fans\``);
    await queryRunner.query(`DROP INDEX \`IDX_10e2299d43e2030a8a7beda508\` ON \`players\``);
    await queryRunner.query(`DROP INDEX \`IDX_c30bcae4835f813c900901d121\` ON \`fans\``);

    // Devuelve los datos comunes a cada perfil (un aficionado sin correo queda con cadena vacía)
    await queryRunner.query(`ALTER TABLE \`fans\` ADD \`user_id\` int NULL, ADD \`email\` varchar(120) NOT NULL DEFAULT '', ADD \`phone\` varchar(20) NULL`);
    await queryRunner.query(
      `UPDATE \`fans\` f JOIN \`persons\` pe ON pe.\`id\` = f.\`person_id\` SET f.\`user_id\` = pe.\`user_id\`, f.\`email\` = COALESCE(pe.\`email\`, ''), f.\`phone\` = pe.\`phone\``,
    );
    await queryRunner.query(`ALTER TABLE \`fans\` MODIFY \`user_id\` int NOT NULL, ALTER \`email\` DROP DEFAULT`);
    await queryRunner.query(`ALTER TABLE \`fans\` ADD UNIQUE INDEX \`IDX_88e36d9d3dbdb2b3f069087048\` (\`user_id\`)`);

    await queryRunner.query(
      `ALTER TABLE \`players\` ADD \`document_number\` varchar(20) NULL, ADD \`first_name\` varchar(80) NULL, ADD \`last_name\` varchar(80) NULL, ADD \`birth_date\` date NULL, ADD \`email\` varchar(120) NULL, ADD \`phone\` varchar(20) NULL`,
    );
    await queryRunner.query(
      `UPDATE \`players\` p JOIN \`persons\` pe ON pe.\`id\` = p.\`person_id\` SET p.\`document_number\` = COALESCE(pe.\`document_number\`, CONCAT('SIN-', p.\`id\`)), p.\`first_name\` = pe.\`first_name\`, p.\`last_name\` = pe.\`last_name\`, p.\`birth_date\` = COALESCE(pe.\`birth_date\`, '2000-01-01'), p.\`email\` = pe.\`email\`, p.\`phone\` = pe.\`phone\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`players\` MODIFY \`document_number\` varchar(20) NOT NULL, MODIFY \`first_name\` varchar(80) NOT NULL, MODIFY \`last_name\` varchar(80) NOT NULL, MODIFY \`birth_date\` date NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE \`players\` ADD UNIQUE INDEX \`IDX_9736c84fd2654d2dd894b8bb88\` (\`document_number\`)`);

    await queryRunner.query(`ALTER TABLE \`players\` DROP COLUMN \`person_id\``);
    await queryRunner.query(`ALTER TABLE \`fans\` DROP COLUMN \`person_id\``);
    await queryRunner.query(`DROP TABLE \`persons\``);
  }
}

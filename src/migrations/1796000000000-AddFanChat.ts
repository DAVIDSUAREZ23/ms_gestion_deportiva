import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFanChat1796000000000 implements MigrationInterface {
  name = 'AddFanChat1796000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`fans\` ADD \`allow_stranger_messages\` tinyint NOT NULL DEFAULT 1`,
    );

    await queryRunner.query(
      `CREATE TABLE \`fan_presences\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`last_seen_at\` datetime(6) NULL,
        \`fan_id\` int NOT NULL,
        UNIQUE INDEX \`uk_fan_presence\` (\`fan_id\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`fan_presences\` ADD CONSTRAINT \`FK_fan_presences_fan\` FOREIGN KEY (\`fan_id\`) REFERENCES \`fans\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `CREATE TABLE \`fan_blocks\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`blocker_fan_id\` int NOT NULL,
        \`blocked_fan_id\` int NOT NULL,
        UNIQUE INDEX \`uk_fan_block\` (\`blocker_fan_id\`, \`blocked_fan_id\`),
        INDEX \`idx_fan_blocks_blocked\` (\`blocked_fan_id\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`fan_blocks\` ADD CONSTRAINT \`FK_fan_blocks_blocker\` FOREIGN KEY (\`blocker_fan_id\`) REFERENCES \`fans\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`fan_blocks\` ADD CONSTRAINT \`FK_fan_blocks_blocked\` FOREIGN KEY (\`blocked_fan_id\`) REFERENCES \`fans\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `CREATE TABLE \`friend_requests\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`status\` enum('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`responded_at\` datetime(6) NULL,
        \`requester_fan_id\` int NOT NULL,
        \`addressee_fan_id\` int NOT NULL,
        INDEX \`idx_friend_requests_requester_status\` (\`requester_fan_id\`, \`status\`),
        INDEX \`idx_friend_requests_addressee_status\` (\`addressee_fan_id\`, \`status\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`friend_requests\` ADD CONSTRAINT \`FK_friend_requests_requester\` FOREIGN KEY (\`requester_fan_id\`) REFERENCES \`fans\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`friend_requests\` ADD CONSTRAINT \`FK_friend_requests_addressee\` FOREIGN KEY (\`addressee_fan_id\`) REFERENCES \`fans\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `CREATE TABLE \`conversations\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`type\` enum('DIRECT') NOT NULL DEFAULT 'DIRECT',
        \`pair_key\` varchar(41) NOT NULL,
        \`last_message_at\` datetime(6) NULL,
        \`last_message_preview\` varchar(255) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`initiated_by_fan_id\` int NOT NULL,
        UNIQUE INDEX \`uk_conversations_pair\` (\`pair_key\`),
        INDEX \`idx_conversations_last_message\` (\`last_message_at\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`conversations\` ADD CONSTRAINT \`FK_conversations_initiator\` FOREIGN KEY (\`initiated_by_fan_id\`) REFERENCES \`fans\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `CREATE TABLE \`conversation_participants\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`status\` enum('ACTIVE', 'REQUESTED', 'DECLINED', 'BLOCKED') NOT NULL,
        \`joined_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`last_read_at\` datetime(6) NULL,
        \`conversation_id\` int NOT NULL,
        \`fan_id\` int NOT NULL,
        UNIQUE INDEX \`uk_conversation_participant\` (\`conversation_id\`, \`fan_id\`),
        INDEX \`idx_conversation_participants_fan_status\` (\`fan_id\`, \`status\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`conversation_participants\` ADD CONSTRAINT \`FK_conversation_participants_conversation\` FOREIGN KEY (\`conversation_id\`) REFERENCES \`conversations\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`conversation_participants\` ADD CONSTRAINT \`FK_conversation_participants_fan\` FOREIGN KEY (\`fan_id\`) REFERENCES \`fans\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `CREATE TABLE \`messages\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`content\` text NOT NULL,
        \`type\` enum('TEXT') NOT NULL DEFAULT 'TEXT',
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`conversation_id\` int NOT NULL,
        \`sender_fan_id\` int NOT NULL,
        INDEX \`idx_messages_conversation_created\` (\`conversation_id\`, \`created_at\`),
        INDEX \`idx_messages_sender\` (\`sender_fan_id\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`messages\` ADD CONSTRAINT \`FK_messages_conversation\` FOREIGN KEY (\`conversation_id\`) REFERENCES \`conversations\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`messages\` ADD CONSTRAINT \`FK_messages_sender\` FOREIGN KEY (\`sender_fan_id\`) REFERENCES \`fans\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE \`messages\``);
    await queryRunner.query(`DROP TABLE \`conversation_participants\``);
    await queryRunner.query(`DROP TABLE \`conversations\``);
    await queryRunner.query(`DROP TABLE \`friend_requests\``);
    await queryRunner.query(`DROP TABLE \`fan_blocks\``);
    await queryRunner.query(`DROP TABLE \`fan_presences\``);
    await queryRunner.query(`ALTER TABLE \`fans\` DROP COLUMN \`allow_stranger_messages\``);
  }
}

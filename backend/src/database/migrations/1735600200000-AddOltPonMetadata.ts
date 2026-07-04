import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOltPonMetadata1735600200000 implements MigrationInterface {
  name = 'AddOltPonMetadata1735600200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE olts ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'`);
    await queryRunner.query(`ALTER TABLE pons ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE pons DROP COLUMN IF EXISTS metadata`);
    await queryRunner.query(`ALTER TABLE olts DROP COLUMN IF EXISTS metadata`);
  }
}

import { MigrationInterface, QueryRunner } from 'typeorm';

export class OrganizationDefaultMapView1735600500000 implements MigrationInterface {
  name = 'OrganizationDefaultMapView1735600500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE organizations
      ADD COLUMN IF NOT EXISTS "defaultMapView" jsonb DEFAULT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE organizations
      DROP COLUMN IF EXISTS "defaultMapView"
    `);
  }
}

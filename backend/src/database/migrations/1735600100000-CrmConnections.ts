import { MigrationInterface, QueryRunner } from 'typeorm';

export class CrmConnections1735600100000 implements MigrationInterface {
  name = 'CrmConnections1735600100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'cpe_device_type') THEN
          CREATE TYPE cpe_device_type AS ENUM ('router','onu_bridge','media_converter','switch','other');
        END IF;
      END
      $$;
    `);
    await queryRunner.query(`ALTER TABLE onus ADD COLUMN IF NOT EXISTS "splitterId" uuid`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS cpe_devices (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        "customerId" uuid REFERENCES customers(id) ON DELETE SET NULL,
        "onuId" uuid REFERENCES onus(id) ON DELETE SET NULL,
        "splitterId" uuid REFERENCES splitters(id) ON DELETE SET NULL,
        type cpe_device_type NOT NULL DEFAULT 'router',
        label varchar NOT NULL,
        brand varchar,
        model varchar,
        "serialNumber" varchar,
        "macAddress" varchar,
        "managementIp" varchar,
        "wifiSsid" varchar,
        "installedAt" timestamptz,
        metadata jsonb NOT NULL DEFAULT '{}',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz
      )`);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'onus_splitter_fk') THEN
          ALTER TABLE onus ADD CONSTRAINT onus_splitter_fk FOREIGN KEY ("splitterId") REFERENCES splitters(id) ON DELETE SET NULL;
        END IF;
      END
      $$;
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS cpe_devices_customer_idx ON cpe_devices ("organizationId", "customerId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS cpe_devices_onu_idx ON cpe_devices ("organizationId", "onuId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS cpe_devices_splitter_idx ON cpe_devices ("organizationId", "splitterId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS cpe_devices_serial_idx ON cpe_devices ("organizationId", "serialNumber")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS cpe_devices`);
    await queryRunner.query(`ALTER TABLE onus DROP CONSTRAINT IF EXISTS onus_splitter_fk`);
    await queryRunner.query(`ALTER TABLE onus DROP COLUMN IF EXISTS "splitterId"`);
    await queryRunner.query(`DROP TYPE IF EXISTS cpe_device_type`);
  }
}

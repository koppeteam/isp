import { MigrationInterface, QueryRunner } from 'typeorm';

export class TopologyDevices1735600300000 implements MigrationInterface {
  name = 'TopologyDevices1735600300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE topology_device_type AS ENUM ('olt','splitter','router','onu')`);
    await queryRunner.query(`
      CREATE TABLE topology_devices (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        type topology_device_type NOT NULL,
        name varchar NOT NULL,
        "parentId" uuid REFERENCES topology_devices(id) ON DELETE SET NULL,
        "customerId" uuid REFERENCES customers(id) ON DELETE SET NULL,
        "serialNumber" varchar,
        model varchar,
        latitude numeric(10,7) NOT NULL,
        longitude numeric(10,7) NOT NULL,
        metadata jsonb NOT NULL DEFAULT '{}',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz
      )`);
    await queryRunner.query(`CREATE INDEX topology_devices_type_idx ON topology_devices ("organizationId", type)`);
    await queryRunner.query(`CREATE INDEX topology_devices_serial_idx ON topology_devices ("organizationId", "serialNumber")`);
    await queryRunner.query(`CREATE INDEX topology_devices_parent_idx ON topology_devices ("organizationId", "parentId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS topology_devices');
    await queryRunner.query('DROP TYPE IF EXISTS topology_device_type');
  }
}

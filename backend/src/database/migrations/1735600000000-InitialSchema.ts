import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1735600000000 implements MigrationInterface {
  name = 'InitialSchema1735600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'timescaledb') THEN
          CREATE EXTENSION IF NOT EXISTS timescaledb;
        END IF;
      END
      $$;
    `);
    await queryRunner.query(`CREATE TYPE olt_vendor AS ENUM ('huawei','zte','nokia','vsol','bdcom','syrotech','other')`);
    await queryRunner.query(`CREATE TYPE olt_access_protocol AS ENUM ('ssh','telnet','snmp')`);
    await queryRunner.query(`CREATE TYPE olt_credential_status AS ENUM ('active','disabled','auth_failed','unknown')`);
    await queryRunner.query(`CREATE TYPE olt_user_status AS ENUM ('active','locked','disabled','unknown')`);
    await queryRunner.query(`CREATE TYPE olt_event_type AS ENUM ('credential_auth_ok','credential_auth_failed','user_seen','user_status_changed','poll_started','poll_completed')`);
    await queryRunner.query(`CREATE TYPE onu_status AS ENUM ('online','offline','power_off','wire_down','inactive','unknown')`);
    await queryRunner.query(`CREATE TYPE cpe_device_type AS ENUM ('router','onu_bridge','media_converter','switch','other')`);
    await queryRunner.query(`CREATE TYPE alarm_severity AS ENUM ('critical','major','minor','warning','info')`);
    await queryRunner.query(`CREATE TYPE alarm_status AS ENUM ('open','acknowledged','resolved')`);
    await queryRunner.query(`
      CREATE TABLE organizations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        name varchar NOT NULL,
        slug varchar NOT NULL UNIQUE,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz
      )`);
    await queryRunner.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        name varchar NOT NULL,
        email varchar NOT NULL,
        "passwordHash" varchar NOT NULL,
        roles text[] NOT NULL DEFAULT ARRAY['viewer'],
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        UNIQUE ("organizationId", email)
      )`);
    await queryRunner.query(`
      CREATE TABLE olts (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        name varchar NOT NULL,
        vendor olt_vendor NOT NULL,
        model varchar NOT NULL,
        "managementIp" varchar NOT NULL,
        "siteName" varchar,
        latitude numeric(10,7),
        longitude numeric(10,7),
        "isActive" boolean NOT NULL DEFAULT true,
        "pollingProfile" jsonb NOT NULL DEFAULT '{}',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        UNIQUE ("organizationId", "managementIp")
      )`);
    await queryRunner.query(`
      CREATE TABLE pons (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL,
        "oltId" uuid NOT NULL REFERENCES olts(id) ON DELETE CASCADE,
        slot integer NOT NULL,
        port integer NOT NULL,
        label varchar,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        UNIQUE ("oltId", slot, port)
      )`);
    await queryRunner.query(`
      CREATE TABLE olt_credentials (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL,
        "oltId" uuid NOT NULL REFERENCES olts(id) ON DELETE CASCADE,
        label varchar NOT NULL,
        protocol olt_access_protocol NOT NULL DEFAULT 'ssh',
        port integer NOT NULL DEFAULT 22,
        username varchar NOT NULL,
        "passwordSecret" varchar NOT NULL,
        "enablePasswordSecret" varchar,
        status olt_credential_status NOT NULL DEFAULT 'unknown',
        "lastAuthAt" timestamptz,
        "lastAuthFailedAt" timestamptz,
        "lastError" text,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz
      )`);
    await queryRunner.query(`CREATE INDEX olt_credentials_lookup_idx ON olt_credentials ("organizationId", "oltId", username)`);
    await queryRunner.query(`
      CREATE TABLE olt_users (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL,
        "oltId" uuid NOT NULL REFERENCES olts(id) ON DELETE CASCADE,
        username varchar NOT NULL,
        privilege varchar,
        "sourceAddress" varchar,
        status olt_user_status NOT NULL DEFAULT 'unknown',
        "lastLoginAt" timestamptz,
        "lastSeenAt" timestamptz,
        raw jsonb NOT NULL DEFAULT '{}',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        UNIQUE ("organizationId", "oltId", username)
      )`);
    await queryRunner.query(`
      CREATE TABLE olt_events (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL,
        "oltId" uuid NOT NULL REFERENCES olts(id) ON DELETE CASCADE,
        type olt_event_type NOT NULL,
        title varchar NOT NULL,
        message text,
        context jsonb NOT NULL DEFAULT '{}',
        "happenedAt" timestamptz NOT NULL
      )`);
    await queryRunner.query(`CREATE INDEX olt_events_time_idx ON olt_events ("organizationId", "oltId", "happenedAt")`);
    await queryRunner.query(`
      CREATE TABLE customers (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        "accountNo" varchar NOT NULL,
        name varchar NOT NULL,
        phone varchar,
        address varchar,
        latitude numeric(10,7),
        longitude numeric(10,7),
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        UNIQUE ("organizationId", "accountNo")
      )`);
    await queryRunner.query(`
      CREATE TABLE onus (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL,
        "ponId" uuid NOT NULL REFERENCES pons(id) ON DELETE CASCADE,
        "customerId" uuid REFERENCES customers(id),
        "splitterId" uuid,
        "serialNumber" varchar NOT NULL,
        "onuIndex" varchar,
        status onu_status NOT NULL DEFAULT 'unknown',
        "lastRxPower" numeric(6,2),
        "lastSeenAt" timestamptz,
        metadata jsonb NOT NULL DEFAULT '{}',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        UNIQUE ("organizationId", "serialNumber")
      )`);
    await queryRunner.query(`CREATE INDEX onus_status_idx ON onus ("organizationId", status)`);
    await queryRunner.query(`
      CREATE TABLE onu_history (
        id uuid DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL,
        "onuId" uuid NOT NULL REFERENCES onus(id) ON DELETE CASCADE,
        status onu_status NOT NULL,
        "rxPower" numeric(6,2),
        raw jsonb NOT NULL DEFAULT '{}',
        "sampledAt" timestamptz NOT NULL
      )`);
    await queryRunner.query(`
      CREATE TABLE rx_history (
        id uuid DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL,
        "onuId" uuid NOT NULL REFERENCES onus(id) ON DELETE CASCADE,
        "rxPower" numeric(6,2) NOT NULL,
        "sampledAt" timestamptz NOT NULL
      )`);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'timescaledb') THEN
          PERFORM create_hypertable('onu_history', 'sampledAt', if_not_exists => TRUE);
          PERFORM create_hypertable('rx_history', 'sampledAt', if_not_exists => TRUE);
        END IF;
      END
      $$;
    `);
    await queryRunner.query(`
      CREATE TABLE alarms (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL,
        "onuId" uuid REFERENCES onus(id) ON DELETE SET NULL,
        severity alarm_severity NOT NULL,
        status alarm_status NOT NULL DEFAULT 'open',
        type varchar NOT NULL,
        title varchar NOT NULL,
        description text,
        context jsonb NOT NULL DEFAULT '{}',
        "acknowledgedAt" timestamptz,
        "resolvedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz
      )`);
    await queryRunner.query(`
      CREATE TABLE fiber_routes (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL,
        name varchar NOT NULL,
        "geoJson" jsonb NOT NULL,
        "lengthMeters" numeric(8,2),
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz
      )`);
    await queryRunner.query(`
      CREATE TABLE splitters (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL,
        "routeId" uuid,
        name varchar NOT NULL,
        ratio varchar NOT NULL,
        latitude numeric(10,7) NOT NULL,
        longitude numeric(10,7) NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz
      )`);
    await queryRunner.query(`ALTER TABLE onus ADD CONSTRAINT onus_splitter_fk FOREIGN KEY ("splitterId") REFERENCES splitters(id) ON DELETE SET NULL`);
    await queryRunner.query(`
      CREATE TABLE cpe_devices (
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
    await queryRunner.query(`CREATE INDEX cpe_devices_customer_idx ON cpe_devices ("organizationId", "customerId")`);
    await queryRunner.query(`CREATE INDEX cpe_devices_onu_idx ON cpe_devices ("organizationId", "onuId")`);
    await queryRunner.query(`CREATE INDEX cpe_devices_splitter_idx ON cpe_devices ("organizationId", "splitterId")`);
    await queryRunner.query(`CREATE INDEX cpe_devices_serial_idx ON cpe_devices ("organizationId", "serialNumber")`);
    await queryRunner.query(`
      CREATE TABLE joint_boxes (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL,
        "routeId" uuid,
        name varchar NOT NULL,
        "hasLoop" boolean NOT NULL DEFAULT false,
        latitude numeric(10,7) NOT NULL,
        longitude numeric(10,7) NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz
      )`);
    await queryRunner.query(`
      CREATE TABLE radius_sessions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL,
        username varchar NOT NULL,
        "customerId" uuid,
        "framedIp" varchar,
        "nasIp" varchar,
        "startedAt" timestamptz NOT NULL,
        "stoppedAt" timestamptz,
        "inputOctets" bigint NOT NULL DEFAULT 0,
        "outputOctets" bigint NOT NULL DEFAULT 0,
        raw jsonb NOT NULL DEFAULT '{}',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz
      )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS radius_sessions, joint_boxes, cpe_devices, splitters, fiber_routes, alarms, rx_history, onu_history, onus, customers, olt_events, olt_users, olt_credentials, pons, olts, users, organizations CASCADE');
    await queryRunner.query('DROP TYPE IF EXISTS alarm_status, alarm_severity, cpe_device_type, onu_status, olt_event_type, olt_user_status, olt_credential_status, olt_access_protocol, olt_vendor');
  }
}

import { OltAccessProtocol, OltVendor, OnuOperationalStatus } from '../../../common/enums';

export interface OltConnectionProfile {
  oltId: string;
  organizationId: string;
  vendor: OltVendor;
  model: string;
  host: string;
  protocol: OltAccessProtocol;
  port: number;
  username: string;
  password: string;
  enablePassword?: string;
  pollingProfile?: Record<string, unknown>;
}

export interface DiscoveredOnu {
  serialNumber: string;
  onuIndex?: string;
  status: OnuOperationalStatus;
  rxPower?: number;
  slot: number;
  port: number;
  metadata?: Record<string, unknown>;
  raw: Record<string, unknown>;
}

export interface DiscoveredPon {
  slot: number;
  port: number;
  label?: string;
  metadata?: Record<string, unknown>;
  raw: Record<string, unknown>;
}

export interface OltPollResult {
  commandOutputs: Record<string, string>;
  onus: DiscoveredOnu[];
}

export interface StructuredSyncResponse {
  rawCommandResponses: Record<string, Array<{ line: string }>>;
  olt: {
    information: Record<string, unknown>;
    configuration: {
      vlans: Array<Record<string, unknown>>;
      ports: Array<Record<string, unknown>>;
      uplinkPorts: Array<Record<string, unknown>>;
      macTable: Array<Record<string, unknown>>;
      optical: Array<Record<string, unknown>>;
      ponOptical: Array<Record<string, unknown>>;
    };
    logs: Array<Record<string, unknown>>;
  };
  onu: {
    configuration: {
      authList: Array<Record<string, unknown>>;
      status: Array<Record<string, unknown>>;
    };
    details: {
      deviceInfo: Array<Record<string, unknown>>;
      softwareInfo: Array<Record<string, unknown>>;
      authInfo: Array<Record<string, unknown>>;
      statusInfo: Array<Record<string, unknown>>;
      securityInfo: Array<Record<string, unknown>>;
      resourceInfo: Array<Record<string, unknown>>;
      uniInfo: Array<Record<string, unknown>>;
    };
    optical: {
      parameters: Array<Record<string, unknown>>;
      levels: Array<Record<string, unknown>>;
      physical: Array<Record<string, unknown>>;
      summary: Array<Record<string, unknown>>;
    };
    version: Array<Record<string, unknown>>;
    statistics: Array<Record<string, unknown>>;
    autoFind: Array<Record<string, unknown>>;
    reboot: Array<Record<string, unknown>>;
    rogueDetection: Array<Record<string, unknown>>;
    services: {
      tcont: Array<Record<string, unknown>>;
      gem: Array<Record<string, unknown>>;
      service: Array<Record<string, unknown>>;
      servicePorts: Array<Record<string, unknown>>;
      portVlan: Array<Record<string, unknown>>;
    };
    rapidDeployment: Array<Record<string, unknown>>;
  };
}

export interface OltSyncResult {
  oltId: string;
  sampledAt: string;
  commands: string[];
  metadata: Record<string, unknown>;
  commandOutputs: Record<string, string>;
  structuredResponse: StructuredSyncResponse;
  onus: DiscoveredOnu[];
  onusBySerial: Record<string, DiscoveredOnu>;
  onusByIndex: Record<string, DiscoveredOnu>;
  pons: DiscoveredPon[];
  ponsByLocation: Record<string, DiscoveredPon>;
  createdPons: number;
  createdOnus: number;
  updatedOnus: number;
  parsedPons: number;
  upserted: number;
}

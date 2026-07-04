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

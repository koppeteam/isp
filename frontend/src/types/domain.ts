export type OnuStatus = 'online' | 'offline' | 'power_off' | 'wire_down' | 'inactive' | 'unknown';
export type AlarmSeverity = 'critical' | 'major' | 'minor' | 'warning' | 'info';
export type AlarmStatus = 'open' | 'acknowledged' | 'resolved';

export interface Customer {
  id: string;
  accountNo: string;
  name: string;
  phone?: string;
  address?: string;
  latitude?: string;
  longitude?: string;
}

export interface Onu {
  id: string;
  pon?: Pon;
  serialNumber: string;
  onuIndex?: string;
  status: OnuStatus;
  lastRxPower?: string;
  lastSeenAt?: string;
  customer?: Customer;
  splitter?: Splitter;
  devices?: CpeDevice[];
  metadata?: Record<string, unknown>;
}

export type CpeDeviceType = 'router' | 'onu_bridge' | 'media_converter' | 'switch' | 'other';

export interface CpeDevice {
  id: string;
  type: CpeDeviceType;
  label: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  macAddress?: string;
  managementIp?: string;
  wifiSsid?: string;
  installedAt?: string;
  splitter?: Splitter;
}

export interface Alarm {
  id: string;
  severity: AlarmSeverity;
  status: AlarmStatus;
  type: string;
  title: string;
  description?: string;
  createdAt: string;
  onu?: Onu;
}

export interface FiberRoute {
  id: string;
  name: string;
  geoJson: Record<string, unknown>;
  lengthMeters?: string;
}

export interface Splitter {
  id: string;
  routeId?: string;
  name: string;
  ratio: string;
  latitude: string;
  longitude: string;
}

export interface JointBox {
  id: string;
  routeId?: string;
  name: string;
  hasLoop: boolean;
  latitude: string;
  longitude: string;
}

export interface RadiusSession {
  id: string;
  username: string;
  framedIp?: string;
  nasIp?: string;
  startedAt: string;
  stoppedAt?: string;
  inputOctets: string;
  outputOctets: string;
}

export interface RxPoint {
  id: string;
  rxPower: string;
  sampledAt: string;
}

export interface Topology {
  routes: FiberRoute[];
  splitters: Splitter[];
  jointBoxes: JointBox[];
}

export interface Pon {
  id: string;
  oltId: string;
  slot: number;
  port: number;
  label?: string;
  olt?: Olt;
  metadata?: PonMetadata;
}

export interface StructuredSyncResponse {
  olt?: {
    information?: Record<string, unknown>;
    configuration?: {
      vlans?: Array<Record<string, unknown>>;
      ports?: Array<Record<string, unknown>>;
      macTable?: Array<Record<string, unknown>>;
    };
  };
  onu?: {
    configuration?: {
      authList?: Array<Record<string, unknown>>;
      status?: Array<Record<string, unknown>>;
    };
    details?: {
      deviceInfo?: Array<Record<string, unknown>>;
      softwareInfo?: Array<Record<string, unknown>>;
      authInfo?: Array<Record<string, unknown>>;
      statusInfo?: Array<Record<string, unknown>>;
      securityInfo?: Array<Record<string, unknown>>;
      resourceInfo?: Array<Record<string, unknown>>;
      uniInfo?: Array<Record<string, unknown>>;
    };
    optical?: {
      summary?: Array<Record<string, unknown>>;
    };
    version?: Array<Record<string, unknown>>;
    statistics?: Array<Record<string, unknown>>;
    services?: {
      tcont?: Array<Record<string, unknown>>;
      gem?: Array<Record<string, unknown>>;
      service?: Array<Record<string, unknown>>;
      servicePorts?: Array<Record<string, unknown>>;
      portVlan?: Array<Record<string, unknown>>;
    };
    rapidDeployment?: Array<Record<string, unknown>>;
  };
}

export interface OltMetadata {
  software_version?: string;
  uptime?: string;
  mac_address?: string;
  vendor?: string;
  cpu_usage_percent?: number;
  memory_usage_percent?: number;
  lastPollRaw?: Record<string, string[]>;
  structuredResponse?: StructuredSyncResponse;
  commandConfig?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface PonMetadata {
  protocol?: string;
  adminState?: string;
  [key: string]: unknown;
}

export type OltVendor = 'huawei' | 'zte' | 'nokia' | 'vsol' | 'bdcom' | 'syrotech' | 'other';
export type OltAccessProtocol = 'ssh' | 'telnet' | 'snmp';
export type OltCredentialStatus = 'active' | 'disabled' | 'auth_failed' | 'unknown';
export type OltUserStatus = 'active' | 'locked' | 'disabled' | 'unknown';

export interface Olt {
  id: string;
  name: string;
  vendor: OltVendor;
  model: string;
  managementIp: string;
  siteName?: string;
  isActive: boolean;
  metadata?: OltMetadata;
}

export interface OltCredential {
  id: string;
  label: string;
  protocol: OltAccessProtocol;
  port: number;
  username: string;
  status: OltCredentialStatus;
  lastAuthAt?: string;
  lastAuthFailedAt?: string;
  lastError?: string;
}

export interface OltUser {
  id: string;
  username: string;
  privilege?: string;
  sourceAddress?: string;
  status: OltUserStatus;
  lastLoginAt?: string;
  lastSeenAt?: string;
}

export interface OltEvent {
  id: string;
  type: string;
  title: string;
  message?: string;
  happenedAt: string;
}

export interface OltDetail {
  olt: Olt;
  pons: Pon[];
  credentials: OltCredential[];
  users: OltUser[];
  events: OltEvent[];
}

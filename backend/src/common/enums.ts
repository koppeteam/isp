export enum UserRole {
  Owner = 'owner',
  Admin = 'admin',
  Noc = 'noc',
  FieldTech = 'field_tech',
  Viewer = 'viewer',
}

export enum OltVendor {
  Huawei = 'huawei',
  Zte = 'zte',
  Nokia = 'nokia',
  Vsol = 'vsol',
  Bdcom = 'bdcom',
  Syrotech = 'syrotech',
  Other = 'other',
}

export enum OltAccessProtocol {
  Ssh = 'ssh',
  Telnet = 'telnet',
  Snmp = 'snmp',
}

export enum OltCredentialStatus {
  Active = 'active',
  Disabled = 'disabled',
  AuthFailed = 'auth_failed',
  Unknown = 'unknown',
}

export enum OltUserStatus {
  Active = 'active',
  Locked = 'locked',
  Disabled = 'disabled',
  Unknown = 'unknown',
}

export enum OltEventType {
  CredentialAuthOk = 'credential_auth_ok',
  CredentialAuthFailed = 'credential_auth_failed',
  UserSeen = 'user_seen',
  UserStatusChanged = 'user_status_changed',
  PollStarted = 'poll_started',
  PollCompleted = 'poll_completed',
}

export enum OnuOperationalStatus {
  Online = 'online',
  Offline = 'offline',
  PowerOff = 'power_off',
  WireDown = 'wire_down',
  Inactive = 'inactive',
  Unknown = 'unknown',
}

export enum AlarmSeverity {
  Critical = 'critical',
  Major = 'major',
  Minor = 'minor',
  Warning = 'warning',
  Info = 'info',
}

export enum AlarmStatus {
  Open = 'open',
  Acknowledged = 'acknowledged',
  Resolved = 'resolved',
}

export enum FiberAssetType {
  Route = 'route',
  Splitter = 'splitter',
  JointBox = 'joint_box',
  Loop = 'loop',
}

export enum CpeDeviceType {
  Router = 'router',
  OnuBridge = 'onu_bridge',
  MediaConverter = 'media_converter',
  Switch = 'switch',
  Other = 'other',
}

export enum TopologyDeviceType {
  Olt = 'olt',
  Splitter = 'splitter',
  Router = 'router',
  Onu = 'onu',
}

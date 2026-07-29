import { Alarm, Customer, Olt, OltDetail, Onu, RadiusSession, RxPoint, Topology } from '../types/domain';

const demoSplitterA = { id: 's1', routeId: 'r1', name: 'SPL-01', ratio: '1:8', latitude: '23.0312', longitude: '72.5701' };
const demoSplitterB = { id: 's2', routeId: 'r2', name: 'SPL-07', ratio: '1:16', latitude: '23.0278', longitude: '72.5790' };

export const demoOnus: Onu[] = [
  { id: 'onu-1', serialNumber: 'HWTC-A92D10', onuIndex: '0/1/1:12', status: 'online', lastRxPower: '-18.6', lastSeenAt: new Date().toISOString(), customer: { id: 'c1', accountNo: 'C-1001', name: 'Rahul Sharma', phone: '+91 98765 41001', address: 'Sector 11, Main Road', latitude: '23.0295', longitude: '72.5714' }, splitter: demoSplitterA, devices: [{ id: 'dev-1', type: 'router', label: 'Rahul home router', brand: 'TP-Link', model: 'Archer C6', serialNumber: 'RTR-1001', managementIp: '10.20.1.11', wifiSsid: 'Rahul_Fiber', splitter: demoSplitterA }] },
  { id: 'onu-2', serialNumber: 'ZTEG-77D4AA', onuIndex: '0/1/2:08', status: 'wire_down', lastRxPower: '-34.8', lastSeenAt: new Date(Date.now() - 420000).toISOString(), customer: { id: 'c2', accountNo: 'C-1002', name: 'Neha Fiber Home', phone: '+91 98765 41002', address: 'Lake View Apt', latitude: '23.0350', longitude: '72.5789' }, splitter: demoSplitterB, devices: [{ id: 'dev-2', type: 'router', label: 'Lake View router', brand: 'VSOL', model: 'HG323AC', serialNumber: 'RTR-1002', managementIp: '10.20.1.12', wifiSsid: 'LakeView_5G', splitter: demoSplitterB }] },
  { id: 'onu-3', serialNumber: 'NOKI-1882AB', onuIndex: '0/2/1:22', status: 'power_off', lastRxPower: '-31.2', lastSeenAt: new Date(Date.now() - 720000).toISOString(), customer: { id: 'c3', accountNo: 'C-1003', name: 'Metro Pharmacy', phone: '+91 98765 41003', address: 'Market Circle', latitude: '23.0251', longitude: '72.5652' } },
  { id: 'onu-4', serialNumber: 'VSOL-73A9FF', onuIndex: '0/2/4:02', status: 'inactive', lastRxPower: '-27.9', lastSeenAt: new Date(Date.now() - 1800000).toISOString(), customer: { id: 'c4', accountNo: 'C-1004', name: 'Asha Residency', phone: '+91 98765 41004', address: 'Ring Road', latitude: '23.0397', longitude: '72.5619' } },
  { id: 'onu-5', serialNumber: 'BDCM-93BF20', onuIndex: '0/3/2:16', status: 'online', lastRxPower: '-20.4', lastSeenAt: new Date().toISOString(), customer: { id: 'c5', accountNo: 'C-1005', name: 'Cloud Cafe', phone: '+91 98765 41005', address: 'University Road', latitude: '23.0207', longitude: '72.5836' } },
];

export const demoAlarms: Alarm[] = [
  { id: 'a1', severity: 'critical', status: 'open', type: 'onu.wire_down', title: 'Wire down on PON 0/1/2', description: 'Likely fiber cut near Joint Box JB-12. Three ONUs dropped together.', createdAt: new Date(Date.now() - 360000).toISOString(), onu: demoOnus[1] },
  { id: 'a2', severity: 'critical', status: 'open', type: 'onu.power_off', title: 'Power off detected', description: 'Customer-side equipment stopped responding after RX degradation.', createdAt: new Date(Date.now() - 640000).toISOString(), onu: demoOnus[2] },
  { id: 'a3', severity: 'major', status: 'acknowledged', type: 'onu.inactive', title: 'Inactive ONU', description: 'No session activity for 30 minutes.', createdAt: new Date(Date.now() - 1200000).toISOString(), onu: demoOnus[3] },
];

export const demoCustomers: Customer[] = demoOnus.map((onu) => onu.customer!).filter(Boolean);

export const demoTopology: Topology = {
  routes: [
    { id: 'r1', name: 'Core Route North', lengthMeters: '1420', geoJson: { points: [[10, 72], [24, 54], [42, 42], [62, 35], [82, 28]] } },
    { id: 'r2', name: 'Market Distribution', lengthMeters: '860', geoJson: { points: [[42, 42], [48, 62], [57, 74], [74, 82]] } },
  ],
  splitters: [
    demoSplitterA,
    demoSplitterB,
  ],
  jointBoxes: [
    { id: 'j1', routeId: 'r1', name: 'JB-12', hasLoop: true, latitude: '23.0333', longitude: '72.5721' },
    { id: 'j2', routeId: 'r2', name: 'JB-19', hasLoop: false, latitude: '23.0291', longitude: '72.5810' },
  ],
};

export const demoRx: RxPoint[] = Array.from({ length: 18 }, (_, index) => ({
  id: `rx-${index}`,
  rxPower: (-18 - Math.sin(index / 2) * 2 - (index > 12 ? index - 12 : 0) * 1.8).toFixed(1),
  sampledAt: new Date(Date.now() - (17 - index) * 300000).toISOString(),
}));

export const demoRadius: RadiusSession = {
  id: 'rad-1',
  username: 'C-1002',
  framedIp: '10.12.44.91',
  nasIp: '172.16.1.10',
  startedAt: new Date(Date.now() - 7200000).toISOString(),
  inputOctets: '1288490188',
  outputOctets: '4080218931',
};

export const demoOlts: Olt[] = [
  { id: 'olt-1', name: 'North POP Huawei', vendor: 'huawei', model: 'MA5800-X7', managementIp: '172.16.1.10', siteName: 'North POP', isActive: true },
  { id: 'olt-2', name: 'Market ZTE', vendor: 'zte', model: 'C320', managementIp: '172.16.2.10', siteName: 'Market POP', isActive: true },
  { id: 'olt-3', name: 'Ring Road VSOL', vendor: 'vsol', model: 'V1600D', managementIp: '172.16.3.10', siteName: 'Ring Road', isActive: true },
];

export const demoOltDetails: Record<string, OltDetail> = {
  'olt-1': {
    olt: {
      ...demoOlts[0],
      metadata: {
        software_version: 'V7R10',
        uptime: '13 days, 04:12:58',
        mac_address: 'AA:BB:CC:DD:EE:01',
        vendor: 'huawei',
        cpu_usage_percent: 18,
        memory_usage_percent: 42,
        lastPollRaw: {
          'show gpon onu status': ['ONU 0/1/1:12 online', 'ONU 0/1/2:08 wire down'],
        },
      },
    },
    pons: [
      { id: 'pon-1', oltId: 'olt-1', slot: 1, port: 1, label: 'North PON 1', metadata: { protocol: 'gpon', adminState: 'up' } },
      { id: 'pon-2', oltId: 'olt-1', slot: 1, port: 2, label: 'North PON 2', metadata: { protocol: 'gpon', adminState: 'down' } },
    ],
    credentials: [
      { id: 'cred-1', label: 'NOC SSH', protocol: 'ssh', port: 22, username: 'noc_reader', status: 'active', lastAuthAt: new Date(Date.now() - 180000).toISOString() },
      { id: 'cred-2', label: 'Field Telnet Backup', protocol: 'telnet', port: 23, username: 'field_ops', status: 'auth_failed', lastAuthFailedAt: new Date(Date.now() - 900000).toISOString(), lastError: 'Password rejected by OLT' },
    ],
    users: [
      { id: 'ou-1', username: 'admin', privilege: 'super', sourceAddress: '10.10.1.22', status: 'active', lastLoginAt: new Date(Date.now() - 3600000).toISOString(), lastSeenAt: new Date(Date.now() - 120000).toISOString() },
      { id: 'ou-2', username: 'installer', privilege: 'read-write', sourceAddress: '10.10.1.58', status: 'locked', lastLoginAt: new Date(Date.now() - 86400000).toISOString(), lastSeenAt: new Date(Date.now() - 600000).toISOString() },
    ],
    events: [
      { id: 'oe-1', type: 'credential_auth_ok', title: 'NOC SSH login OK', message: 'noc_reader authenticated successfully', happenedAt: new Date(Date.now() - 180000).toISOString() },
      { id: 'oe-2', type: 'user_status_changed', title: 'installer locked', message: 'OLT reported locked user status', happenedAt: new Date(Date.now() - 600000).toISOString() },
    ],
  },
  'olt-2': {
    olt: {
      ...demoOlts[1],
      metadata: {
        software_version: 'C320-11.2',
        uptime: '7 days, 18:33:22',
        mac_address: 'AA:BB:CC:DD:EE:02',
        vendor: 'zte',
        cpu_usage_percent: 22,
        memory_usage_percent: 61,
        lastPollRaw: {
          'show running-config | include gpon': ['gpon 1/1 description Market PON 1'],
        },
      },
    },
    pons: [{ id: 'pon-3', oltId: 'olt-2', slot: 1, port: 1, label: 'Market PON 1', metadata: { protocol: 'gpon', adminState: 'up' } }],
    credentials: [{ id: 'cred-3', label: 'ZTE API SSH', protocol: 'ssh', port: 22, username: 'zte_noc', status: 'active', lastAuthAt: new Date(Date.now() - 300000).toISOString() }],
    users: [{ id: 'ou-3', username: 'zte_noc', privilege: '15', status: 'active', lastSeenAt: new Date(Date.now() - 300000).toISOString() }],
    events: [{ id: 'oe-3', type: 'poll_completed', title: 'Poll completed', message: 'ONU status and RX power synced', happenedAt: new Date(Date.now() - 300000).toISOString() }],
  },
  'olt-3': {
    olt: {
      ...demoOlts[2],
      metadata: {
        software_version: 'V1.0.17',
        uptime: '25 days, 2:41:10',
        mac_address: '00:11:22:33:44:55',
        cpu_usage_percent: 24,
        memory_usage_percent: 54,
        lastPollRaw: {
          'show running-config | include gpon': ['GPON configuration line 1'],
          'show gpon onu status': ['GPON ONU status line 1'],
        },
      },
    },
    pons: [{ id: 'pon-4', oltId: 'olt-3', slot: 2, port: 4, label: 'Ring Road PON 4', metadata: { protocol: 'gpon', adminState: 'up' } }],
    credentials: [{ id: 'cred-4', label: 'VSOL SNMP', protocol: 'snmp', port: 161, username: 'snmp_ro', status: 'unknown' }],
    users: [],
    events: [{ id: 'oe-4', type: 'poll_started', title: 'Waiting for first poll', happenedAt: new Date(Date.now() - 1200000).toISOString() }],
  },
};

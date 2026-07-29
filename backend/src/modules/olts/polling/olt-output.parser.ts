import { OltVendor, OnuOperationalStatus } from '../../../common/enums';
import { DiscoveredOnu, DiscoveredPon, StructuredSyncResponse } from './olt-polling.types';

const DEFAULT_COMMANDS = [
  'show onu information',
  'show onu info',
  'show gpon onu information',
  'show epon onu information',
  'show onu optical-information',
  'show onu optical-info',
  'show pon onu status',
];

export function commandsForVendor(vendor: OltVendor, pollingProfile?: Record<string, unknown>) {
  const configured = pollingProfile?.commands;
  if (Array.isArray(configured) && configured.every((command) => typeof command === 'string')) {
    return configured as string[];
  }

  if (vendor === OltVendor.Vsol) {
    return [
      'show mac address-table',
      'show running-config',
      'show interface vlan',
      'show vlan all',
    ];
  }

  return DEFAULT_COMMANDS;
}

export function discoverVlanDetailCommands(output: string) {
  const ids = Array.from(output.matchAll(/\b(?:vlan|VLAN)\s+(\d{1,4})\b/gi))
    .map((match) => Number(match[1]))
    .filter((value) => Number.isInteger(value) && value > 0);

  return [...new Set(ids.map((id) => `show vlan ${id}`))];
}

export function parseVlanMetadataFromOutputs(outputs: Record<string, string>) {
  return Object.entries(outputs)
    .filter(([command]) => /^show vlan\s+\d+$/i.test(command))
    .map(([command, output]) => {
      const id = Number(command.match(/\d+/)?.[0]);
      const lines = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      const metadata: Record<string, unknown> = { id };

      for (const line of lines) {
        const nameMatch = line.match(/^name\s*[:=]\s*(.+)$/i) ?? line.match(/^name\s+(.+)$/i);
        if (nameMatch) {
          metadata.name = nameMatch[1].trim();
          continue;
        }

        const statusMatch = line.match(/^status\s*[:=]\s*(.+)$/i) ?? line.match(/^status\s+(.+)$/i);
        if (statusMatch) {
          metadata.status = statusMatch[1].trim().toLowerCase();
          continue;
        }

        const portsMatch = line.match(/^ports\s*[:=]\s*(.+)$/i) ?? line.match(/^ports\s+(.+)$/i);
        if (portsMatch) {
          metadata.ports = portsMatch[1]
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean);
        }
      }

      return metadata;
    });
}

interface DiscoveredOnuCandidate {
  serialNumber?: string;
  onuIndex?: string;
  status: OnuOperationalStatus;
  rxPower?: number;
  slot: number;
  port: number;
  metadata?: Record<string, unknown>;
  raw: Record<string, unknown>;
}

function mergeDiscoveredOnu(existing: DiscoveredOnuCandidate | undefined, next: DiscoveredOnuCandidate) {
  if (!existing) return next;
  return {
    serialNumber: existing.serialNumber ?? next.serialNumber,
    onuIndex: existing.onuIndex ?? next.onuIndex,
    status: next.status !== OnuOperationalStatus.Unknown ? next.status : existing.status,
    rxPower: next.rxPower ?? existing.rxPower,
    slot: existing.slot || next.slot,
    port: existing.port || next.port,
    metadata: {
      ...(existing.metadata ?? {}),
      ...(next.metadata ?? {}),
    },
    raw: {
      ...(existing.raw ?? {}),
      ...next.raw,
      lines: [...asLines(existing.raw.lines), ...asLines(next.raw.lines)],
    },
  };
}

export function parseOnusFromOutputs(outputs: Record<string, string>) {
  const byIndex = new Map<string, DiscoveredOnuCandidate>();
  const bySerial = new Map<string, DiscoveredOnuCandidate>();

  for (const [command, output] of Object.entries(outputs)) {
    for (const line of output.split(/\r?\n/)) {
      const candidate = parseOnuLine(line, command);
      if (!candidate) continue;

      if (candidate.serialNumber) {
        const existingBySerial = bySerial.get(candidate.serialNumber);
        const merged = mergeDiscoveredOnu(existingBySerial, candidate);
        bySerial.set(candidate.serialNumber, merged);
        if (merged.onuIndex) {
          byIndex.set(merged.onuIndex, merged);
        }
        continue;
      }

      if (candidate.onuIndex) {
        const existingByIndex = byIndex.get(candidate.onuIndex);
        byIndex.set(candidate.onuIndex, mergeDiscoveredOnu(existingByIndex, candidate));
      }
    }
  }

  for (const [, candidate] of byIndex.entries()) {
    if (!candidate.serialNumber) continue;
    const existingBySerial = bySerial.get(candidate.serialNumber);
    bySerial.set(candidate.serialNumber, mergeDiscoveredOnu(existingBySerial, candidate));
  }

  return [...bySerial.values()].map((onu) => ({
    ...onu,
    serialNumber: onu.serialNumber!,
  }));
}

export function parsePonsFromOutputs(outputs: Record<string, string>) {
  const byLocation = new Map<string, DiscoveredPon>();

  for (const [command, output] of Object.entries(outputs)) {
    for (const line of output.split(/\r?\n/)) {
      const pon = parsePonLine(line, command);
      if (!pon) continue;

      const key = `${pon.slot}/${pon.port}`;
      byLocation.set(key, {
        ...(byLocation.get(key) ?? {}),
        ...pon,
        metadata: {
          ...(byLocation.get(key)?.metadata ?? {}),
          ...(pon.metadata ?? {}),
        },
        raw: {
          ...(byLocation.get(key)?.raw ?? {}),
          ...pon.raw,
          lines: [...asLines(byLocation.get(key)?.raw.lines), line.trim()],
        },
      });
    }
  }

  return [...byLocation.values()];
}

export function parseOltMetadataFromOutputs(outputs: Record<string, string>) {
  const metadata: Record<string, unknown> = { lastPollRaw: {} };

  for (const [command, output] of Object.entries(outputs)) {
    const lines = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    (metadata.lastPollRaw as Record<string, string[]>)[command] = lines;

    for (const line of lines) {
      const extracted = extractMetadata(line);
      if (!extracted) continue;
      for (const [key, value] of Object.entries(extracted)) {
        if (value === undefined || value === null) continue;
        if (metadata[key] === undefined) {
          metadata[key] = value;
        } else if (typeof metadata[key] === 'string' && metadata[key] !== value) {
          metadata[key] = [metadata[key], value];
        }
      }
    }
  }

  return metadata;
}

export function buildStructuredSyncResponse(
  outputs: Record<string, string>,
  discoveredOnus: DiscoveredOnu[],
  _discoveredPons: DiscoveredPon[],
): StructuredSyncResponse {
  const oltMetadata = parseOltMetadataFromOutputs(outputs);
  const vlanMetadata = parseVlanMetadataFromOutputs(Object.fromEntries(Object.entries(outputs).filter(([command]) => /^show vlan\s+\d+$/i.test(command))));
  const macTable = parseMacTableFromOutputs(outputs);
  const ports = parsePortMetadataFromOutputs(outputs);

  const rawCommandResponses = Object.entries(outputs).reduce<Record<string, Array<{ line: string }>>>((acc, [command, output]) => {
    acc[command] = output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => ({ line }));
    return acc;
  }, {});

  const defaultResponsesForCommands = [
    'show mac address-table',
    'show running-config',
    'show interface vlan',
    'show vlan all',
  ];
  for (const command of defaultResponsesForCommands) {
    if (!rawCommandResponses[command]) {
      rawCommandResponses[command] = [];
    }
  }

  return {
    rawCommandResponses,
    olt: {
      information: flattenMetadata(oltMetadata),
      configuration: {
        vlans: vlanMetadata,
        ports,
        uplinkPorts: [],
        macTable,
        optical: [],
        ponOptical: [],
      },
      logs: [],
    },
    onu: {
      configuration: {
        authList: discoveredOnus.map((onu) => ({
          onuId: onu.onuIndex ?? onu.serialNumber,
          status: normalizeStatus(onu.status),
          description: extractString(onu.metadata?.description),
          model: extractString(onu.metadata?.model),
          profile: extractString(onu.metadata?.profile_name),
          mode: extractString(onu.metadata?.mode),
          information: extractString(onu.metadata?.information),
        })),
        status: discoveredOnus.map((onu) => ({
          onuId: onu.onuIndex ?? onu.serialNumber,
          adminState: extractString(onu.metadata?.admin_state),
          operationalState: normalizeStatus(onu.status),
          description: extractString(onu.metadata?.description),
        })),
      },
      details: {
        deviceInfo: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, model: extractString(onu.metadata?.model), vendorId: extractString(onu.metadata?.vendor_id), productCode: extractString(onu.metadata?.product_code), productSerialNumber: extractString(onu.metadata?.product_serial_number), equipmentId: extractString(onu.metadata?.equipment_id), chipInformation: extractString(onu.metadata?.chip_information), regionCode: extractString(onu.metadata?.region_code), onuType: extractString(onu.metadata?.onu_type) })),
        softwareInfo: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, mainSoftwareVersion: extractString(onu.metadata?.main_software_version), standbySoftwareVersion: extractString(onu.metadata?.standby_software_version), version: extractString(onu.metadata?.version), omccVersion: extractString(onu.metadata?.omcc_version) })),
        authInfo: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, serialNumber: onu.serialNumber, snPassword: extractString(onu.metadata?.sn_password), loid: extractString(onu.metadata?.loid), loidPassword: extractString(onu.metadata?.loid_password) })),
        statusInfo: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, adminStatus: extractString(onu.metadata?.admin_status), operateStatus: extractString(onu.metadata?.operate_status), survivalTime: extractString(onu.metadata?.survival_time), startupTime: extractString(onu.metadata?.startup_time), systemUptime: extractString(onu.metadata?.system_uptime) })),
        securityInfo: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, securityMode: extractString(onu.metadata?.security_mode), securityCapability: extractString(onu.metadata?.security_capability) })),
        resourceInfo: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, totalGemPortNumber: extractString(onu.metadata?.total_gem_port_number), gemPortNumber: extractString(onu.metadata?.gem_port_number), tcontNumber: extractString(onu.metadata?.tcont_number), totalPriorityQueueNumber: extractString(onu.metadata?.total_priority_queue_number), upPriorityQueueNumber: extractString(onu.metadata?.up_priority_queue_number), downPriorityQueueNumber: extractString(onu.metadata?.down_priority_queue_number), trafficSchedulerNumber: extractString(onu.metadata?.traffic_scheduler_number), trafficManagementOption: extractString(onu.metadata?.traffic_management_option) })),
        uniInfo: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, totalUniNumber: extractString(onu.metadata?.total_uni_number), ethernetUniNumber: extractString(onu.metadata?.ethernet_uni_number), geNumber: extractString(onu.metadata?.ge_number), feNumber: extractString(onu.metadata?.fe_number) })),
      },
      optical: {
        parameters: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, interfacePon: extractString(onu.metadata?.interface_pon), gemBlockLength: extractString(onu.metadata?.gem_block_length), sfThreshold: extractString(onu.metadata?.sf_threshold), sdThreshold: extractString(onu.metadata?.sd_threshold), alarmStatus: extractString(onu.metadata?.alarm_status), alarmDisableInterval: extractString(onu.metadata?.alarm_disable_interval), totalTcontNumber: extractString(onu.metadata?.total_tcont_number), piggybackDbaReportMode: extractString(onu.metadata?.piggyback_dba_report_mode) })),
        levels: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, rxOpticalLevelOnu: extractString(onu.metadata?.rx_optical_level_onu), rxOpticalLevelOlt: extractString(onu.metadata?.rx_optical_level_olt), txOpticalLevel: extractString(onu.metadata?.tx_optical_level), lowerRxOpticalThreshold: extractString(onu.metadata?.lower_rx_optical_threshold), upperRxOpticalThreshold: extractString(onu.metadata?.upper_rx_optical_threshold), lowerTxOpticalThreshold: extractString(onu.metadata?.lower_tx_optical_threshold), upperTxOpticalThreshold: extractString(onu.metadata?.upper_tx_optical_threshold) })),
        physical: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, onuResponseTime: extractString(onu.metadata?.onu_response_time), powerFeedVoltage: extractString(onu.metadata?.power_feed_voltage), laserBiasCurrent: extractString(onu.metadata?.laser_bias_current), temperature: extractString(onu.metadata?.temperature), distance: extractString(onu.metadata?.distance) })),
        summary: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, description: extractString(onu.metadata?.description), rxPower: extractString(onu.metadata?.optical_rx_power ?? onu.metadata?.rx_power_onu), txPower: extractString(onu.metadata?.optical_tx_power ?? onu.metadata?.tx_power_onu), rxPowerOlt: extractString(onu.metadata?.rx_power_olt) })),
      },
      version: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, description: extractString(onu.metadata?.description), mainSoftwareVersion: extractString(onu.metadata?.main_software_version), standbySoftwareVersion: extractString(onu.metadata?.standby_software_version), version: extractString(onu.metadata?.version) })),
      statistics: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, inputBytes: extractString(onu.metadata?.input_bytes), inputPackets: extractString(onu.metadata?.input_packets), outputBytes: extractString(onu.metadata?.output_bytes), outputPackets: extractString(onu.metadata?.output_packets) })),
      autoFind: [],
      reboot: [],
      rogueDetection: [],
      services: {
        tcont: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, information: extractString(onu.metadata?.information), description: extractString(onu.metadata?.description), tcontId: extractString(onu.metadata?.tcont), name: extractString(onu.metadata?.name), dbaProfile: extractString(onu.metadata?.dba_profile) })),
        gem: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, information: extractString(onu.metadata?.information), description: extractString(onu.metadata?.description), gemPortId: extractString(onu.metadata?.gem_port), name: extractString(onu.metadata?.name), tcont: extractString(onu.metadata?.tcont), cos: extractString(onu.metadata?.cos), downstreamState: extractString(onu.metadata?.downstream_state), upQueueMapId: extractString(onu.metadata?.up_queue_map_id), downQueueMapId: extractString(onu.metadata?.down_queue_map_id) })),
        service: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, information: extractString(onu.metadata?.information), description: extractString(onu.metadata?.description), serviceName: extractString(onu.metadata?.service_name), gemPort: extractString(onu.metadata?.gem_port), vlanMode: extractString(onu.metadata?.vlan_mode), vlanList: extractString(onu.metadata?.vlan_list), cosList: extractString(onu.metadata?.cos_list), port: extractString(onu.metadata?.port) })),
        servicePorts: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, information: extractString(onu.metadata?.information), description: extractString(onu.metadata?.description), servicePort: extractString(onu.metadata?.service_port), gemPortId: extractString(onu.metadata?.gem_port_id), beginVlanId: extractString(onu.metadata?.begin_vlan_id), endVlanId: extractString(onu.metadata?.end_vlan_id), outerVlanId: extractString(onu.metadata?.outer_vlan_id), innerVlanId: extractString(onu.metadata?.inner_vlan_id), vlan: extractString(onu.metadata?.vlan), svlan: extractString(onu.metadata?.svlan), mode: extractString(onu.metadata?.mode), enableStatus: extractString(onu.metadata?.enable_status) })),
        portVlan: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, information: extractString(onu.metadata?.information), description: extractString(onu.metadata?.description), portName: extractString(onu.metadata?.port_name), mode: extractString(onu.metadata?.mode), vlan: extractString(onu.metadata?.vlan), vlanPriority: extractString(onu.metadata?.vlan_priority), defaultVlan: extractString(onu.metadata?.default_vlan), defaultPriority: extractString(onu.metadata?.default_priority) })),
      },
      rapidDeployment: discoveredOnus.map((onu) => ({ onuId: onu.onuIndex ?? onu.serialNumber, status: normalizeStatus(onu.status), description: extractString(onu.metadata?.description), model: extractString(onu.metadata?.model), profile: extractString(onu.metadata?.profile_name), mode: extractString(onu.metadata?.mode), information: extractString(onu.metadata?.information), deploymentStatus: extractString(onu.metadata?.deployment_status) })),
    },
  };
}

function parseOnuLine(line: string, command: string): DiscoveredOnu | null {
  const trimmed = line.trim();
  if (!trimmed || /^([-=]+|index|interface|pon\s+|onu\s+id|port\s+)/i.test(trimmed)) return null;

  const serialNumber = extractSerial(trimmed);
  const onuIndex = extractOnuIndex(trimmed);
  const location = extractPonLocation(trimmed, onuIndex);
  const rxPower = extractRxPower(trimmed);
  const metadata = {
    ...(extractMetadata(trimmed) ?? {}),
    ...(extractOnuCommandMetadata(trimmed) ?? {}),
  };

  if (!serialNumber && !onuIndex && Object.keys(metadata).length === 0) return null;

  return {
    serialNumber: serialNumber ?? '',
    onuIndex,
    status: extractStatus(trimmed),
    rxPower,
    slot: location.slot,
    port: location.port,
    metadata,
    raw: { command, line: trimmed },
  };
}

function extractOnuCommandMetadata(line: string) {
  const trimmed = line.trim();
  const onuCommand = trimmed.match(/^(?:onu|ont)\s+(\S+)\s+(.+)$/i);
  if (!onuCommand) return undefined;

  const [, onuIndex, rest] = onuCommand;
  const metadata: Record<string, unknown> = { onuIndex };

  const exactPatterns: Array<[RegExp, (match: RegExpMatchArray) => void]> = [
    [/^onu\s+\S+\s+desc\s+(.+)$/i, (m) => { metadata.description = m[1].trim(); }],
    [/^onu\s+\S+\s+profile\s+alarm\s+name\s+(.+)$/i, (m) => { metadata.alarm_profile_name = m[1].trim(); }],
    [/^onu\s+\S+\s+profile\s+pri\s+name\s+(.+)$/i, (m) => { metadata.profile_name = m[1].trim(); }],
    [/^onu\s+\S+\s+tcont\s+(\d+)\s+dba\s+(\S+)$/i, (m) => { metadata[`tcont_${m[1]}_dba`] = m[2].trim(); }],
    [/^onu\s+\S+\s+gemport\s+(\d+)\s+tcont\s+(\d+)\s+gemport_name\s+(\S+)(?:\s+portid\s+(\d+))?/i,
      (m) => {
        metadata[`gemport_${m[1]}_name`] = m[3].trim();
        if (m[4]) metadata[`gemport_${m[1]}_port_id`] = Number(m[4]);
      }],
    [/^onu\s+\S+\s+gemport\s+(\d+)\s+traffic-limit\s+downstream\s+(\S+)$/i, (m) => { metadata[`gemport_${m[1]}_traffic_limit_downstream`] = m[2].trim(); }],
    [/^onu\s+\S+\s+service\s+\S+\s+gemport\s+(\d+)\s+vlan\s+(.+)$/i, (m) => { metadata[`service_gemport_${m[1]}_vlan`] = m[2].trim(); }],
    [/^onu\s+\S+\s+service-port\s+(\d+)\s+gemport\s+(\d+)\s+uservlan\s+(\d+)\s+vlan\s+(\d+)(?:\s+new_cos\s+(\d+))?/i,
      (m) => {
        metadata[`service_port_${m[1]}_gemport`] = Number(m[2]);
        metadata[`service_port_${m[1]}_uservlan`] = Number(m[3]);
        metadata[`service_port_${m[1]}_vlan`] = Number(m[4]);
        if (m[5]) metadata[`service_port_${m[1]}_new_cos`] = Number(m[5]);
      }],
    [/^onu\s+\S+\s+pri\s+equid\s+(\S+)$/i, (m) => { metadata.pri_equid = m[1].trim(); }],
    [/^onu\s+\S+\s+deactivate$/i, () => { metadata.admin_state = 'inactive'; }],
    [/^onu\s+\S+\s+activate$/i, () => { metadata.admin_state = 'active'; }],
    [/^onu\s+\S+\s+pri\s+wan_adv\s+index\s+\d+\s+route\s+mode\s+(\S+)/i, (m) => { metadata.wan_adv_route_mode = m[1].trim(); }],
    [/^onu\s+\S+\s+pri\s+wan_adv\s+index\s+\d+\s+route\s+ipv4\s+pppoe\s+proxy\s+(disable|enable)\s+user\s+(\S+)/i,
      (m) => { metadata.wan_adv_pppoe_proxy = m[1].trim(); metadata.wan_adv_pppoe_user = m[2].trim(); }],
    [/^onu\s+\S+\s+pri\s+wifi_ssid\s+(\d+)\s+name\s+([^\s]+).*auth_mode\s+(\S+)\s+encrypt_type\s+(\S+)\s+shared_key\s+(\S+)\s+rekey_interval\s+(\d+)/i,
      (m) => {
        metadata[`wifi_ssid_${m[1]}_name`] = m[2].trim();
        metadata[`wifi_ssid_${m[1]}_auth_mode`] = m[3].trim();
        metadata[`wifi_ssid_${m[1]}_encrypt_type`] = m[4].trim();
        metadata[`wifi_ssid_${m[1]}_shared_key`] = m[5].trim();
        metadata[`wifi_ssid_${m[1]}_rekey_interval`] = Number(m[6]);
      }],
  ];

  for (const [pattern, handler] of exactPatterns) {
    const matched = trimmed.match(pattern);
    if (matched) {
      handler(matched);
      return metadata;
    }
  }

  const tokens = rest.match(/"[^"]*"|'[^']*'|[^\s]+/g) ?? [];
  for (let i = 0; i < tokens.length; i += 1) {
    const rawToken = tokens[i];
    const token = rawToken.replace(/^['"]|['"]$/g, '');
    const kvMatch = token.match(/^([^=]+)=(.+)$/);
    let key = kvMatch ? kvMatch[1].toLowerCase().replace(/-/g, '_') : token.toLowerCase().replace(/-/g, '_');
    if (kvMatch) {
      const rawValue = kvMatch[2].replace(/^['"]|['"]$/g, '');
      metadata[key] = parseValue(rawValue);
      continue;
    }

    const nextToken = tokens[i + 1];
    if (!nextToken) break;
    let rawValue = nextToken.replace(/^['"]|['"]$/g, '');

    if (['desc', 'description', 'name', 'alias', 'profile', 'model', 'vendor_id', 'product_code', 'product_serial_number', 'equipment_id', 'chip_information', 'region_code', 'onu_type'].includes(key)) {
      const remaining = tokens.slice(i + 1).map((item) => item.replace(/^['"]|['"]$/g, '')).join(' ');
      metadata[key] = remaining.trim();
      break;
    }

    if (/^(true|false)$/i.test(rawValue)) {
      metadata[key] = rawValue.toLowerCase() === 'true';
      i += 1;
      continue;
    }

    if (/^-?\d+(?:\.\d+)?$/.test(rawValue)) {
      metadata[key] = Number(rawValue);
      i += 1;
      continue;
    }

    if (/^[A-Za-z0-9_.@/]+$/.test(rawValue)) {
      metadata[key] = rawValue;
      i += 1;
      continue;
    }
  }

  if (metadata.desc && typeof metadata.desc === 'string') {
    metadata.description = metadata.desc;
    delete metadata.desc;
  }

  return Object.keys(metadata).length > 1 ? metadata : undefined;
}

function parseValue(rawValue: string) {
  if (/^(true|false)$/i.test(rawValue)) return rawValue.toLowerCase() === 'true';
  if (/^-?\d+(?:\.\d+)?$/.test(rawValue)) return Number(rawValue);
  return rawValue;
}

function extractSerial(line: string) {
  const labelled = line.match(/\b(?:sn|serial(?:\s+number)?|loid)\s*[:=]?\s*([A-Z0-9-]{8,32})\b/i)?.[1];
  if (labelled) return normalizeSerial(labelled);

  const vendorSerial = line.match(/\b([A-Z]{4}[-]?[A-F0-9]{6,16})\b/i)?.[1];
  if (vendorSerial) return normalizeSerial(vendorSerial);

  const longSerial = line.match(/\b([A-F0-9]{12,16})\b/i)?.[1];
  return longSerial ? normalizeSerial(longSerial) : undefined;
}

function normalizeSerial(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

function extractOnuIndex(line: string) {
  return (
    line.match(/\b(?:onu\s+index|index|interface|intf)\s*[:=]?\s*([A-Za-z-]*\d+(?:\/\d+){1,3}(?::\d+)?)\b/i)?.[1] ??
    line.match(/\b((?:gpon|epon)?[-]?\d+(?:\/\d+){1,3}(?::\d+)?)\b/i)?.[1]
  );
}

function extractPonLocation(line: string, onuIndex?: string) {
  const labelled = line.match(/\b(?:pon|port)\s*[:=]?\s*(\d+)\/(\d+)(?:\/(\d+))?\b/i);
  if (labelled) {
    return labelled[3]
      ? { slot: Number(labelled[2]), port: Number(labelled[3]) }
      : { slot: Number(labelled[1]), port: Number(labelled[2]) };
  }

  const numbers = onuIndex?.match(/\d+/g)?.map(Number) ?? [];
  if (numbers.length >= 3) return { slot: numbers[numbers.length - 2], port: numbers[numbers.length - 1] };
  if (numbers.length >= 2) return { slot: numbers[0], port: numbers[1] };
  return { slot: 0, port: 0 };
}

function extractRxPower(line: string) {
  const match = line.match(/(-?\d+(?:\.\d+)?)\s*(?:dbm|dBm)\b/);
  if (!match) return undefined;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

function parsePonLine(line: string, command: string): DiscoveredPon | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const match = trimmed.match(/\b(?:interface\s+)?gpon\s*[:\s]*?(\d+)[/](\d+)\b/i) ??
    trimmed.match(/\bgpon\s*(\d+)[/](\d+)\b/i) ??
    trimmed.match(/\bONT\s*[:\s]*?(\d+):(\d+)\b/i) ??
    trimmed.match(/\bPON\s*[:\s]*?(\d+)[/](\d+)\b/i);

  const numbered = match;
  const slot = numbered ? Number(numbered[1]) : undefined;
  const port = numbered ? Number(numbered[2]) : undefined;

  if (slot === undefined || port === undefined) return null;

  return {
    slot,
    port,
    label: extractPonLabel(trimmed),
    metadata: extractPonMetadata(trimmed),
    raw: { command, line: trimmed },
  };
}

function extractPonLabel(line: string) {
  const match = line.match(/(?:description|alias|label)\s*[:=]\s*"?([^"\n]+)"?/i);
  if (!match) return undefined;
  return match[1].trim();
}

function extractPonMetadata(line: string) {
  const metadata: Record<string, unknown> = {};
  const protocolMatch = line.match(/\b(gpon|epon)\b/i);
  if (protocolMatch) metadata.protocol = protocolMatch[1].toLowerCase();
  const adminMatch = line.match(/\b(admin|operational)\s*state\s*[:=]\s*(up|down|enabled|disabled|active|inactive)\b/i);
  if (adminMatch) metadata.adminState = adminMatch[2].toLowerCase();
  return Object.keys(metadata).length ? metadata : undefined;
}

function parseMacTableFromOutputs(outputs: Record<string, string>) {
  return Object.entries(outputs)
    .filter(([command]) => /^show mac address-table$/i.test(command))
    .flatMap(([, output]) => output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => parseMacTableLine(line)).filter((entry): entry is { vlanId: number; macAddress: string; type: string; port: string } => Boolean(entry)));
}

function parseMacTableLine(line: string) {
  const match = line.match(/^(?:VLAN|vlan)?\s*(\d+)\s+([0-9A-Fa-f:.-]+)\s+(\S+)\s+(.+)$/i);
  if (!match) return undefined;
  const [, vlan, macAddress, type, port] = match;
  return { vlanId: Number(vlan), macAddress, type, port: port.trim() };
}

function parsePortMetadataFromOutputs(outputs: Record<string, string>) {
  return Object.entries(outputs)
    .filter(([command]) => /^show interface vlan$/i.test(command))
    .flatMap(([, output]) => output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => parsePortLine(line)).filter((entry): entry is { portId: string; linkStatus: string } => Boolean(entry)));
}

function parsePortLine(line: string) {
  const match = line.match(/^Interface\s+(\S+)\s+is\s+(.+)$/i);
  if (!match) return undefined;
  return { portId: match[1], linkStatus: match[2].toLowerCase() };
}

function flattenMetadata(metadata: Record<string, unknown>) {
  return Object.entries(metadata).reduce<Record<string, unknown>>((acc, [key, value]) => {
    if (value !== undefined && value !== null) {
      acc[key] = value;
    }
    return acc;
  }, {});
}

function normalizeStatus(value: unknown) {
  if (typeof value === 'string') {
    const lower = value.toLowerCase();
    if (lower.includes('online') || lower.includes('active') || lower.includes('up')) return 'online';
    if (lower.includes('offline') || lower.includes('down')) return 'offline';
    if (lower.includes('power')) return 'power_off';
    if (lower.includes('wire')) return 'wire_down';
    if (lower.includes('inactive')) return 'inactive';
  }
  return 'unknown';
}

function extractString(value: unknown) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return undefined;
}

function extractMetadata(line: string) {
  const metadata: Record<string, unknown> = {};

  const keyValue = line.match(/^(?:\s*[-*[]*)?\s*([A-Za-z ]+?)\s*[:=]\s*(.+?)\s*$/);
  if (keyValue) {
    const key = keyValue[1]
      .trim()
      .toLowerCase()
      .replace(/[^\w]+/g, '_')
      .replace(/__+/g, '_')
      .replace(/^_+|_+$/g, '');
    const rawValue = keyValue[2].trim();
    let value: string | number | boolean = rawValue;
    if (/^-?\d+(?:\.\d+)?$/.test(rawValue)) value = Number(rawValue);
    if (/^(true|false)$/i.test(rawValue)) value = rawValue.toLowerCase() === 'true';
    metadata[key] = value;
  }

  const uptimeMatch = line.match(/uptime\s*[:=]?\s*([0-9dhmsy\s,]+)/i);
  if (uptimeMatch) metadata.uptime = uptimeMatch[1].trim();

  const softwareMatch = line.match(/software(?: version)?\s*[:=]\s*(.+)$/i) ?? line.match(/\bversion\b\s*[:=]\s*(.+)$/i);
  if (softwareMatch) metadata.software_version = softwareMatch[softwareMatch.length - 1].trim();

  const modelMatch = line.match(/(?:model|device model)\s*[:=]\s*(.+)$/i);
  if (modelMatch) metadata.model = modelMatch[1].trim();

  const cpuMatch = line.match(/cpu(?: utilization| usage)?\s*[:=]\s*(\d+(?:\.\d+)?)%?/i);
  if (cpuMatch) metadata.cpu_usage_percent = Number(cpuMatch[1]);

  const memMatch = line.match(/memory(?: utilization| usage)?\s*[:=]\s*(\d+(?:\.\d+)?)%?/i);
  if (memMatch) metadata.memory_usage_percent = Number(memMatch[1]);

  const macMatch = line.match(/(?:mac|mac address)\s*[:=]\s*([0-9A-Fa-f:.-]{11,})/i);
  if (macMatch) metadata.mac_address = macMatch[1].trim();

  const vendorMatch = line.match(/vendor\s*[:=]\s*(.+)$/i);
  if (vendorMatch) metadata.vendor = vendorMatch[1].trim();

  const txMatch = line.match(/tx\s*power\s*[:=]\s*(-?\d+(?:\.\d+)?)\s*dBm/i);
  if (txMatch) metadata.tx_power_dbm = Number(txMatch[1]);

  const rxMatch = line.match(/rx\s*power\s*[:=]\s*(-?\d+(?:\.\d+)?)\s*dBm/i);
  if (rxMatch) metadata.rx_power_dbm = Number(rxMatch[1]);

  return Object.keys(metadata).length ? metadata : undefined;
}

function extractStatus(line: string) {
  const lower = line.toLowerCase();
  if (/\b(power\s*off|dying\s*gasp|losi|poweroff)\b/.test(lower)) return OnuOperationalStatus.PowerOff;
  if (/\b(los|wire\s*down|fiber\s*down|link\s*down|down\s*link)\b/.test(lower)) return OnuOperationalStatus.WireDown;
  if (/\b(online|working|active|up|registered)\b/.test(lower)) return OnuOperationalStatus.Online;
  if (/\b(inactive|disabled|deactive)\b/.test(lower)) return OnuOperationalStatus.Inactive;
  if (/\b(offline|down|lost|deregistered)\b/.test(lower)) return OnuOperationalStatus.Offline;
  return OnuOperationalStatus.Unknown;
}

function asLines(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

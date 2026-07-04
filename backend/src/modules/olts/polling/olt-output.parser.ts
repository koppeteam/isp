import { OltVendor, OnuOperationalStatus } from '../../../common/enums';
import { DiscoveredOnu, DiscoveredPon } from './olt-polling.types';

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
      'show running-config | include gpon',
      'show running-config | include onu',
      'show interface gpon',
      'show gpon onu information',
      'show gpon onu info',
      'show gpon onu status',
      'show gpon onu optical-information',
      'show gpon onu optical-info',
      'show onu information',
      'show onu info',
      'show onu status',
      'show onu optical-information',
      'show onu optical-info',
    ];
  }

  return DEFAULT_COMMANDS;
}

export function parseOnusFromOutputs(outputs: Record<string, string>) {
  const bySerial = new Map<string, DiscoveredOnu>();

  for (const [command, output] of Object.entries(outputs)) {
    for (const line of output.split(/\r?\n/)) {
      const onu = parseOnuLine(line, command);
      if (!onu) continue;

      const existing = bySerial.get(onu.serialNumber);
      bySerial.set(onu.serialNumber, {
        ...(existing ?? {}),
        ...onu,
        metadata: {
          ...(existing?.metadata ?? {}),
          ...(onu.metadata ?? {}),
        },
        raw: {
          ...(existing?.raw ?? {}),
          ...onu.raw,
          lines: [...asLines(existing?.raw.lines), line.trim()],
        },
      });
    }
  }

  return [...bySerial.values()];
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

function parseOnuLine(line: string, command: string): DiscoveredOnu | null {
  const trimmed = line.trim();
  if (!trimmed || /^([-=]+|index|interface|pon\s+|onu\s+id|port\s+)/i.test(trimmed)) return null;

  const serialNumber = extractSerial(trimmed);
  if (!serialNumber) return null;

  const onuIndex = extractOnuIndex(trimmed);
  const location = extractPonLocation(trimmed, onuIndex);
  const rxPower = extractRxPower(trimmed);
  const metadata = extractMetadata(trimmed);

  return {
    serialNumber,
    onuIndex,
    status: extractStatus(trimmed),
    rxPower,
    slot: location.slot,
    port: location.port,
    metadata,
    raw: { command, line: trimmed },
  };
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

function extractMetadata(line: string) {
  const metadata: Record<string, unknown> = {};

  const keyValue = line.match(/^(?:\s*[-*\[]*)?\s*([A-Za-z ]+?)\s*[:=]\s*(.+?)\s*$/);
  if (keyValue) {
    const key = keyValue[1].trim().toLowerCase().replace(/\s+/g, '_');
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

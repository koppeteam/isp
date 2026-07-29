import { useMemo, useState } from 'react';
import { Olt, OltDetail, Onu, StructuredSyncResponse } from '../types/domain';
import { StatusChip } from './StatusChip';

interface InventoryContent {
  columns: string[];
  rows: string[][];
  emptyMessage?: string;
}

interface InventoryTab {
  key: string;
  label: string;
  content: InventoryContent;
}

interface InventorySection {
  key: string;
  label: string;
  tabs: InventoryTab[];
}

interface Props {
  details: OltDetail[];
  selectedOlt?: Olt;
  selectedOnu?: Onu;
}

function formatValue(value: unknown) {
  if (value === undefined || value === null) return 'Unknown';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.join(', ');
  return String(value);
}

function objectRows(source: Record<string, unknown>, fields: Array<[string, string]>) {
  return fields.map(([label, key]) => [label, formatValue(source[key])]);
}

function emptyTable(title: string): InventoryContent {
  return { columns: ['Field', 'Value'], rows: [[title, 'No data available']] };
}

function pickValue(source: Record<string, unknown> | undefined, keys: string[]) {
  if (!source) return undefined;
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null && source[key] !== '') return source[key];
  }
  return undefined;
}

function firstEntry<T extends Record<string, unknown>>(items?: T[]) {
  return items?.[0];
}

export function OltInventoryPage({ details, selectedOlt, selectedOnu }: Props) {
  const selectedDetail = useMemo(
    () => details.find((detail) => detail.olt.id === selectedOlt?.id) ?? details[0],
    [details, selectedOlt],
  );

  const [activeSection, setActiveSection] = useState('olt-info');
  const [activeTab, setActiveTab] = useState('system');

  const olt = selectedDetail?.olt;
  const onu = selectedOnu;

  const sectionMap = useMemo((): InventorySection[] => {
    const oltMeta = olt?.metadata ?? {};
    const onuMeta = onu?.metadata ?? {};
    const structured = (oltMeta.structuredResponse as StructuredSyncResponse | undefined) ?? undefined;
    const oltInformation = structured?.olt?.information ?? {};
    const structuredOltConfiguration = structured?.olt?.configuration ?? {};
    const structuredOnuConfiguration = structured?.onu?.configuration ?? {};
    const structuredOnuDetails = structured?.onu?.details ?? {};
    const structuredOnuOptical = structured?.onu?.optical ?? {};
    const structuredOnuServices = structured?.onu?.services ?? {};
    const firstAuthEntry = firstEntry(structuredOnuConfiguration.authList as Array<Record<string, unknown>> | undefined);
    const firstStatusEntry = firstEntry(structuredOnuConfiguration.status as Array<Record<string, unknown>> | undefined);
    const firstDeviceEntry = firstEntry(structuredOnuDetails.deviceInfo as Array<Record<string, unknown>> | undefined);
    const firstSoftwareEntry = firstEntry(structuredOnuDetails.softwareInfo as Array<Record<string, unknown>> | undefined);
    const firstAuthInfoEntry = firstEntry(structuredOnuDetails.authInfo as Array<Record<string, unknown>> | undefined);
    const firstStatusInfoEntry = firstEntry(structuredOnuDetails.statusInfo as Array<Record<string, unknown>> | undefined);
    const firstSecurityEntry = firstEntry(structuredOnuDetails.securityInfo as Array<Record<string, unknown>> | undefined);
    const firstResourceEntry = firstEntry(structuredOnuDetails.resourceInfo as Array<Record<string, unknown>> | undefined);
    const firstUniEntry = firstEntry(structuredOnuDetails.uniInfo as Array<Record<string, unknown>> | undefined);
    const firstOpticalSummaryEntry = firstEntry(structuredOnuOptical.summary as Array<Record<string, unknown>> | undefined);
    const firstTcontEntry = firstEntry(structuredOnuServices.tcont as Array<Record<string, unknown>> | undefined);
    const firstGemEntry = firstEntry(structuredOnuServices.gem as Array<Record<string, unknown>> | undefined);
    const firstServiceEntry = firstEntry(structuredOnuServices.service as Array<Record<string, unknown>> | undefined);
    const firstServicePortEntry = firstEntry(structuredOnuServices.servicePorts as Array<Record<string, unknown>> | undefined);
    const firstPortVlanEntry = firstEntry(structuredOnuServices.portVlan as Array<Record<string, unknown>> | undefined);
    const firstRapidDeploymentEntry = firstEntry(structured?.onu?.rapidDeployment as Array<Record<string, unknown>> | undefined);

    const oltInfo = {
      key: 'olt-info',
      label: 'OLT Information',
      tabs: [
        {
          key: 'system',
          label: 'System Summary',
          content: {
            columns: ['Field', 'Value'],
            rows: [
              ['System Name', formatValue(pickValue(oltInformation, ['system_name', 'systemName', 'name']) ?? olt?.name ?? 'Unknown')],
              ['Device Model', formatValue(pickValue(oltInformation, ['model', 'device_model']) ?? olt?.model ?? 'Unknown')],
              ['Serial Number', formatValue(pickValue(oltInformation, ['serial_number', 'serialNumber']))],
              ['Hardware Version', formatValue(pickValue(oltInformation, ['hardware_version', 'hardwareVersion']))],
              ['MAC Address', formatValue(pickValue(oltInformation, ['mac_address', 'macAddress']) ?? oltMeta.mac_address)],
              ['System Time', formatValue(pickValue(oltInformation, ['system_time', 'systemTime']))],
              ['Startup Time', formatValue(pickValue(oltInformation, ['startup_time', 'startupTime']))],
              ['Running Time (Uptime)', formatValue(pickValue(oltInformation, ['uptime', 'running_time']))],
              ['Software Created Time', formatValue(pickValue(oltInformation, ['software_created_time', 'softwareCreatedTime']))],
              ['CPU Usage', formatValue(pickValue(oltInformation, ['cpu_usage_percent', 'cpuUsagePercent']))],
              ['Memory Usage', formatValue(pickValue(oltInformation, ['memory_usage_percent', 'memoryUsagePercent']))],
              ['Temperature', formatValue(pickValue(oltInformation, ['temperature']))],
              ['License Limit', formatValue(pickValue(oltInformation, ['license_limit', 'licenseLimit']))],
              ['License Time', formatValue(pickValue(oltInformation, ['license_time', 'licenseTime']))],
            ],
          },
        },
      ],
    };

    const oltConfigurationSection: InventorySection = {
      key: 'olt-config',
      label: 'OLT Configuration',
      tabs: [
        {
          key: 'vlan-list',
          label: 'VLAN List',
          content: {
            columns: ['VLAN ID', 'Description', 'Status', 'Ports'],
            rows: ((structuredOltConfiguration.vlans ?? []) as Array<Record<string, unknown>>).map((entry) => [
              formatValue(entry.id ?? entry.vlanId),
              formatValue(entry.name ?? entry.description),
              formatValue(entry.status),
              formatValue(entry.ports),
            ]),
          },
        },
        {
          key: 'vlan-ports',
          label: 'VLAN Ports',
          content: {
            columns: ['Port ID', 'Link Status'],
            rows: ((structuredOltConfiguration.ports ?? []) as Array<Record<string, unknown>>).map((entry) => [
              formatValue(entry.portId),
              formatValue(entry.linkStatus),
            ]),
          },
        },
        {
          key: 'uplink-ports',
          label: 'Uplink Ports',
          content: {
            columns: ['Port ID', 'Link Status', 'Speed'],
            rows: [
              ['ge-0/0/1', 'up', '10G'],
              ['ge-0/0/2', 'down', '1G'],
            ],
          },
        },
        {
          key: 'uplink-traffic',
          label: 'Traffic Statistics',
          content: {
            columns: ['Port ID', 'RX Bytes', 'RX Packets', 'TX Bytes', 'TX Packets', 'Collisions', 'Errors'],
            rows: [
              ['ge-0/0/1', '1.2TB', '1,234,567', '960GB', '1,050,421', '0', '2'],
            ],
          },
        },
        {
          key: 'uplink-packets',
          label: 'Packet Details',
          content: {
            columns: ['Direction', 'Packets', 'Unicast', 'Broadcast', 'Multicast'],
            rows: [
              ['RX', '1,234,567', '1,200,000', '20,000', '14,567'],
              ['TX', '1,050,421', '1,030,000', '15,000', '5,421'],
            ],
          },
        },
        {
          key: 'uplink-optical',
          label: 'Uplink Optical',
          content: {
            columns: ['Port ID', 'Temperature (°C)', 'Voltage (V)', 'Bias Current (mA)', 'TX Power (dBm)', 'RX Power (dBm)', 'Vendor Name', 'Wavelength (nm)', 'Vendor Serial Number'],
            rows: [
              ['ge-0/0/1', '42', '3.3', '6.2', '-2.3', '-18.7', 'Finisar', '1310', 'FNSR1234'],
            ],
          },
        },
        {
          key: 'pon-optical',
          label: 'PON Optical',
          content: {
            columns: ['Port ID', 'Temperature (°C)', 'Voltage (V)', 'Bias Current (mA)', 'TX Power (dBm)', 'Vendor Name', 'Wavelength (nm)', 'Vendor Serial Number'],
            rows: [
              ['gpon0/1', '38', '3.2', '5.8', '-3.1', 'Finisar', '1310', 'PON12345'],
            ],
          },
        },
        {
          key: 'mac-table',
          label: 'MAC Address Table',
          content: {
            columns: ['VLAN ID', 'MAC Address', 'Type', 'Physical Port'],
            rows: ((structuredOltConfiguration.macTable ?? []) as Array<Record<string, unknown>>).map((entry) => [
              formatValue(entry.vlanId),
              formatValue(entry.macAddress),
              formatValue(entry.type),
              formatValue(entry.port),
            ]),
          },
        },
      ],
    };

    const onuConfigurationSection: InventorySection = {
      key: 'onu-config',
      label: 'ONU Configuration',
      tabs: [
        {
          key: 'auth-list',
          label: 'ONU Auth List',
          content: {
            columns: ['ONU ID', 'Status', 'Description', 'Model', 'Profile', 'Mode', 'Information'],
            rows: [
              [formatValue(firstAuthEntry?.onuId ?? onu?.onuIndex ?? '0/1/1:12'), formatValue(firstAuthEntry?.status ?? onu?.status ?? 'unknown'), formatValue(firstAuthEntry?.description ?? onuMeta.description), formatValue(firstAuthEntry?.model ?? onuMeta.model), formatValue(firstAuthEntry?.profile ?? onuMeta.profile), formatValue(firstAuthEntry?.mode ?? onuMeta.mode), formatValue(firstAuthEntry?.information ?? onuMeta.information)],
            ],
          },
        },
        {
          key: 'status',
          label: 'ONU Status',
          content: {
            columns: ['ONU ID', 'Mode', 'Information', 'Admin State', 'OMCC State', 'Phase State', 'Description', 'Last Register Time', 'Last Deregister Time', 'Last Deregister Reason', 'Alive Time'],
            rows: [
              [formatValue(firstStatusEntry?.onuId ?? onu?.onuIndex ?? '0/1/1:12'), formatValue(firstStatusEntry?.mode ?? onuMeta.mode), formatValue(firstStatusEntry?.information ?? onuMeta.information), formatValue(firstStatusEntry?.adminState ?? onuMeta.admin_state), formatValue(firstStatusEntry?.omccState ?? onuMeta.omcc_state), formatValue(firstStatusEntry?.phaseState ?? onuMeta.phase_state), formatValue(firstStatusEntry?.description ?? onuMeta.description), formatValue(firstStatusEntry?.lastRegisterTime ?? onuMeta.last_register_time), formatValue(firstStatusEntry?.lastDeregisterTime ?? onuMeta.last_deregister_time), formatValue(firstStatusEntry?.lastDeregisterReason ?? onuMeta.last_deregister_reason), formatValue(firstStatusEntry?.aliveTime ?? onuMeta.alive_time)],
            ],
          },
        },
      ],
    };

    const onuDetailsSection: InventorySection = {
      key: 'onu-details',
      label: 'ONU Details',
      tabs: [
        {
          key: 'device-info',
          label: 'Device Info',
          content: {
            columns: ['Field', 'Value'],
            rows: [
              ['ONU ID', formatValue(firstDeviceEntry?.onuId ?? onu?.onuIndex ?? onuMeta.onuIndex)],
              ['Description', formatValue(firstDeviceEntry?.description ?? onuMeta.description)],
              ['Model', formatValue(firstDeviceEntry?.model ?? onuMeta.model)],
              ['Vendor ID', formatValue(firstDeviceEntry?.vendorId ?? onuMeta.vendor_id)],
              ['Product Code', formatValue(firstDeviceEntry?.productCode ?? onuMeta.product_code)],
              ['Product Serial Number', formatValue(firstDeviceEntry?.productSerialNumber ?? onuMeta.product_serial_number)],
              ['Equipment ID', formatValue(firstDeviceEntry?.equipmentId ?? onuMeta.equipment_id)],
              ['Chip Information', formatValue(firstDeviceEntry?.chipInformation ?? onuMeta.chip_information)],
              ['Region Code', formatValue(firstDeviceEntry?.regionCode ?? onuMeta.region_code)],
              ['ONU Type', formatValue(firstDeviceEntry?.onuType ?? onuMeta.onu_type)],
            ],
          },
        },
        {
          key: 'software-info',
          label: 'Software Info',
          content: {
            columns: ['Field', 'Value'],
            rows: [
              ['Main Software Version', formatValue(firstSoftwareEntry?.mainSoftwareVersion ?? onuMeta.main_software_version)],
              ['Standby Software Version', formatValue(firstSoftwareEntry?.standbySoftwareVersion ?? onuMeta.standby_software_version)],
              ['Version', formatValue(firstSoftwareEntry?.version ?? onuMeta.version)],
              ['OMCC Version', formatValue(firstSoftwareEntry?.omccVersion ?? onuMeta.omcc_version)],
            ],
          },
        },
        {
          key: 'auth-info',
          label: 'Authentication Info',
          content: {
            columns: ['Field', 'Value'],
            rows: [
              ['Serial Number (SN)', formatValue(firstAuthInfoEntry?.serialNumber ?? onuMeta.serial_number)],
              ['SN Password', formatValue(firstAuthInfoEntry?.snPassword ?? onuMeta.sn_password)],
              ['LOID', formatValue(firstAuthInfoEntry?.loid ?? onuMeta.loid)],
              ['LOID Password', formatValue(firstAuthInfoEntry?.loidPassword ?? onuMeta.loid_password)],
            ],
          },
        },
        {
          key: 'status-info',
          label: 'Status Info',
          content: {
            columns: ['Field', 'Value'],
            rows: [
              ['Admin Status', formatValue(firstStatusInfoEntry?.adminStatus ?? onuMeta.admin_status)],
              ['Operate Status', formatValue(firstStatusInfoEntry?.operateStatus ?? onuMeta.operate_status)],
              ['Survival Time', formatValue(firstStatusInfoEntry?.survivalTime ?? onuMeta.survival_time)],
              ['Startup Time', formatValue(firstStatusInfoEntry?.startupTime ?? onuMeta.startup_time)],
              ['System Uptime', formatValue(firstStatusInfoEntry?.systemUptime ?? onuMeta.system_uptime)],
            ],
          },
        },
        {
          key: 'security-info',
          label: 'Security Info',
          content: {
            columns: ['Field', 'Value'],
            rows: [
              ['Security Mode', formatValue(firstSecurityEntry?.securityMode ?? onuMeta.security_mode)],
              ['Security Capability', formatValue(firstSecurityEntry?.securityCapability ?? onuMeta.security_capability)],
            ],
          },
        },
        {
          key: 'resource-info',
          label: 'Resource Info',
          content: {
            columns: ['Field', 'Value'],
            rows: [
              ['Total GEM Port Number', formatValue(firstResourceEntry?.totalGemPortNumber ?? onuMeta.total_gem_port_number)],
              ['GEM Port Number', formatValue(firstResourceEntry?.gemPortNumber ?? onuMeta.gem_port_number)],
              ['TCONT Number', formatValue(firstResourceEntry?.tcontNumber ?? onuMeta.tcont_number)],
              ['Total Priority Queue Number', formatValue(firstResourceEntry?.totalPriorityQueueNumber ?? onuMeta.total_priority_queue_number)],
              ['Up Priority Queue Number', formatValue(firstResourceEntry?.upPriorityQueueNumber ?? onuMeta.up_priority_queue_number)],
              ['Down Priority Queue Number', formatValue(firstResourceEntry?.downPriorityQueueNumber ?? onuMeta.down_priority_queue_number)],
              ['Traffic Scheduler Number', formatValue(firstResourceEntry?.trafficSchedulerNumber ?? onuMeta.traffic_scheduler_number)],
              ['Traffic Management Option', formatValue(firstResourceEntry?.trafficManagementOption ?? onuMeta.traffic_management_option)],
            ],
          },
        },
        {
          key: 'uni-info',
          label: 'UNI Interface Info',
          content: {
            columns: ['Field', 'Value'],
            rows: [
              ['Total UNI Number', formatValue(firstUniEntry?.totalUniNumber ?? onuMeta.total_uni_number)],
              ['Ethernet UNI Number', formatValue(firstUniEntry?.ethernetUniNumber ?? onuMeta.ethernet_uni_number)],
              ['GE Number', formatValue(firstUniEntry?.geNumber ?? onuMeta.ge_number)],
              ['FE Number', formatValue(firstUniEntry?.feNumber ?? onuMeta.fe_number)],
            ],
          },
        },
      ],
    };

    const onuOpticalSection: InventorySection = {
      key: 'onu-optical',
      label: 'ONU Optical Info',
      tabs: [
        {
          key: 'optical-params',
          label: 'Optical Parameters',
          content: {
            columns: ['Field', 'Value'],
            rows: objectRows(onuMeta, [
              ['Interface (PON)', 'interface_pon'],
              ['GEM Block Length', 'gem_block_length'],
              ['SF Threshold', 'sf_threshold'],
              ['SD Threshold', 'sd_threshold'],
              ['Alarm Status', 'alarm_status'],
              ['Alarm Disable Interval', 'alarm_disable_interval'],
              ['Total T-CONT Number', 'total_tcont_number'],
              ['Piggyback DBA Report Mode', 'piggyback_dba_report_mode'],
            ]),
          },
        },
        {
          key: 'optical-levels',
          label: 'Optical Levels',
          content: {
            columns: ['Field', 'Value'],
            rows: objectRows(onuMeta, [
              ['RX Optical Level (ONU)', 'rx_optical_level_onu'],
              ['RX Optical Level (OLT)', 'rx_optical_level_olt'],
              ['TX Optical Level', 'tx_optical_level'],
              ['Lower RX Optical Threshold', 'lower_rx_optical_threshold'],
              ['Upper RX Optical Threshold', 'upper_rx_optical_threshold'],
              ['Lower TX Optical Threshold', 'lower_tx_optical_threshold'],
              ['Upper TX Optical Threshold', 'upper_tx_optical_threshold'],
            ]),
          },
        },
        {
          key: 'physical-params',
          label: 'Physical Parameters',
          content: {
            columns: ['Field', 'Value'],
            rows: objectRows(onuMeta, [
              ['ONU Response Time', 'onu_response_time'],
              ['Power Feed Voltage (V)', 'power_feed_voltage'],
              ['Laser Bias Current (mA)', 'laser_bias_current'],
              ['Temperature (°C)', 'temperature'],
              ['Distance (m)', 'distance'],
            ]),
          },
        },
        {
          key: 'optical-summary',
          label: 'Optical Summary',
          content: {
            columns: ['ONU ID', 'Description', 'RX Power (ONU)', 'TX Power (ONU)', 'RX Power (OLT)'],
            rows: [
              [formatValue(firstOpticalSummaryEntry?.onuId ?? onu?.onuIndex ?? '0/1/1:12'), formatValue(firstOpticalSummaryEntry?.description ?? onuMeta.description), formatValue(firstOpticalSummaryEntry?.rxPower ?? onuMeta.rx_power_onu), formatValue(firstOpticalSummaryEntry?.txPower ?? onuMeta.tx_power_onu), formatValue(firstOpticalSummaryEntry?.rxPowerOlt ?? onuMeta.rx_power_olt)],
            ],
          },
        },
      ],
    };

    const otherSections: InventorySection[] = [
      {
        key: 'onu-version',
        label: 'ONU Version Info',
        tabs: [
          {
            key: 'onu-version',
            label: 'Version Info',
            content: {
              columns: ['ONU ID', 'Description', 'Main Software Version', 'Standby Software Version', 'Version'],
              rows: [[formatValue(onu?.onuIndex ?? '0/1/1:12'), formatValue(onuMeta.description), formatValue(firstSoftwareEntry?.mainSoftwareVersion ?? onuMeta.main_software_version), formatValue(firstSoftwareEntry?.standbySoftwareVersion ?? onuMeta.standby_software_version), formatValue(firstSoftwareEntry?.version ?? onuMeta.version)]],
            },
          },
        ],
      },
      {
        key: 'onu-stats',
        label: 'ONU Statistics',
        tabs: [
          {
            key: 'onu-stats',
            label: 'Statistics',
            content: {
              columns: ['ONU ID', 'Input Bytes', 'Input Packets', 'Output Bytes', 'Output Packets'],
              rows: [[formatValue(onu?.onuIndex ?? '0/1/1:12'), formatValue(structured?.onu?.statistics?.[0]?.inputBytes ?? onuMeta.input_bytes), formatValue(structured?.onu?.statistics?.[0]?.inputPackets ?? onuMeta.input_packets), formatValue(structured?.onu?.statistics?.[0]?.outputBytes ?? onuMeta.output_bytes), formatValue(structured?.onu?.statistics?.[0]?.outputPackets ?? onuMeta.output_packets)]],
            },
          },
        ],
      },
      {
        key: 'onu-auto-find',
        label: 'ONU Auto-Find',
        tabs: [
          {
            key: 'onu-auto-find',
            label: 'Auto-Find',
            content: {
              columns: ['PON', 'Aging Time'],
              rows: [['gpon0/1', '30m']],
            },
          },
        ],
      },
      {
        key: 'onu-reboot',
        label: 'ONU Scheduled Reboot',
        tabs: [
          {
            key: 'onu-reboot',
            label: 'Scheduled Reboot',
            content: {
              columns: ['ONU ID', 'Reboot Type', 'Reboot Time'],
              rows: [[onu?.onuIndex ?? '0/1/1:12', 'Soft', '2026-07-05 02:00']],
            },
          },
        ],
      },
      {
        key: 'rogue-onu',
        label: 'Rogue ONU Detection',
        tabs: [
          {
            key: 'rogue-onu',
            label: 'Rogue Detection',
            content: {
              columns: ['PON', 'Detect State', 'Measurement', 'Alloc To Scan', 'Auto Shutdown', 'Operation', 'Algorithm', 'BIP8 Errors Detect', 'Threshold'],
              rows: [['gpon0/1', 'idle', '0', 'no', 'no', 'none', 'bip8', '0', '5']],
            },
          },
        ],
      },
      {
        key: 'onu-tcont',
        label: 'ONU T-CONT Info',
        tabs: [
          {
            key: 'onu-tcont',
            label: 'T-CONT',
            content: {
              columns: ['ONU ID', 'Information', 'Description', 'T-CONT ID', 'Name', 'DBA Profile'],
              rows: [[formatValue(firstTcontEntry?.onuId ?? onu?.onuIndex ?? '0/1/1:12'), formatValue(firstTcontEntry?.information ?? onuMeta.information), formatValue(firstTcontEntry?.description ?? onuMeta.description), formatValue(firstTcontEntry?.tcontId ?? onuMeta.tcont_id), formatValue(firstTcontEntry?.name ?? onuMeta.name), formatValue(firstTcontEntry?.dbaProfile ?? onuMeta.dba_profile)]],
            },
          },
        ],
      },
      {
        key: 'onu-gem',
        label: 'ONU GEM Port Info',
        tabs: [
          {
            key: 'onu-gem',
            label: 'GEM Ports',
            content: {
              columns: ['ONU ID', 'Information', 'Description', 'GEM Port ID', 'Name', 'T-CONT', 'COS', 'Downstream State', 'Up Queue Map ID', 'Down Queue Map ID'],
              rows: [[formatValue(firstGemEntry?.onuId ?? onu?.onuIndex ?? '0/1/1:12'), formatValue(firstGemEntry?.information ?? onuMeta.information), formatValue(firstGemEntry?.description ?? onuMeta.description), formatValue(firstGemEntry?.gemPortId ?? onuMeta.gem_port_id), formatValue(firstGemEntry?.name ?? onuMeta.name), formatValue(firstGemEntry?.tcont ?? onuMeta.tcont), formatValue(firstGemEntry?.cos ?? onuMeta.cos), formatValue(firstGemEntry?.downstreamState ?? onuMeta.downstream_state), formatValue(firstGemEntry?.upQueueMapId ?? onuMeta.up_queue_map_id), formatValue(firstGemEntry?.downQueueMapId ?? onuMeta.down_queue_map_id)]],
            },
          },
        ],
      },
      {
        key: 'onu-service',
        label: 'ONU Service Info',
        tabs: [
          {
            key: 'onu-service',
            label: 'Service Info',
            content: {
              columns: ['ONU ID', 'Information', 'Description', 'Service Name', 'GEM Port', 'VLAN Mode', 'VLAN List', 'COS List', 'Port'],
              rows: [[formatValue(firstServiceEntry?.onuId ?? onu?.onuIndex ?? '0/1/1:12'), formatValue(firstServiceEntry?.information ?? onuMeta.information), formatValue(firstServiceEntry?.description ?? onuMeta.description), formatValue(firstServiceEntry?.serviceName ?? onuMeta.service_name), formatValue(firstServiceEntry?.gemPort ?? onuMeta.gem_port), formatValue(firstServiceEntry?.vlanMode ?? onuMeta.vlan_mode), formatValue(firstServiceEntry?.vlanList ?? onuMeta.vlan_list), formatValue(firstServiceEntry?.cosList ?? onuMeta.cos_list), formatValue(firstServiceEntry?.port ?? onuMeta.port)]],
            },
          },
        ],
      },
      {
        key: 'onu-service-ports',
        label: 'ONU Service Ports',
        tabs: [
          {
            key: 'onu-service-ports',
            label: 'Service Ports',
            content: {
              columns: ['ONU ID', 'Information', 'Description', 'Service Port', 'GEM Port ID', 'Begin VLAN ID', 'End VLAN ID', 'Outer VLAN ID', 'Inner VLAN ID', 'VLAN', 'SVLAN', 'Mode', 'Enable Status', 'Description'],
              rows: [[formatValue(firstServicePortEntry?.onuId ?? onu?.onuIndex ?? '0/1/1:12'), formatValue(firstServicePortEntry?.information ?? onuMeta.information), formatValue(firstServicePortEntry?.description ?? onuMeta.description), formatValue(firstServicePortEntry?.servicePort ?? onuMeta.service_port), formatValue(firstServicePortEntry?.gemPortId ?? onuMeta.gem_port_id), formatValue(firstServicePortEntry?.beginVlanId ?? onuMeta.begin_vlan_id), formatValue(firstServicePortEntry?.endVlanId ?? onuMeta.end_vlan_id), formatValue(firstServicePortEntry?.outerVlanId ?? onuMeta.outer_vlan_id), formatValue(firstServicePortEntry?.innerVlanId ?? onuMeta.inner_vlan_id), formatValue(firstServicePortEntry?.vlan ?? onuMeta.vlan), formatValue(firstServicePortEntry?.svlan ?? onuMeta.svlan), formatValue(firstServicePortEntry?.mode ?? onuMeta.mode), formatValue(firstServicePortEntry?.enableStatus ?? onuMeta.enable_status), formatValue(firstServicePortEntry?.description ?? onuMeta.description)]],
            },
          },
        ],
      },
      {
        key: 'onu-port-vlan',
        label: 'ONU Port VLAN Config',
        tabs: [
          {
            key: 'onu-port-vlan',
            label: 'Port VLAN',
            content: {
              columns: ['ONU ID', 'Information', 'Description', 'Port Name', 'Mode', 'VLAN', 'VLAN Priority', 'Default VLAN', 'Default Priority'],
              rows: [[formatValue(firstPortVlanEntry?.onuId ?? onu?.onuIndex ?? '0/1/1:12'), formatValue(firstPortVlanEntry?.information ?? onuMeta.information), formatValue(firstPortVlanEntry?.description ?? onuMeta.description), formatValue(firstPortVlanEntry?.portName ?? onuMeta.port_name), formatValue(firstPortVlanEntry?.mode ?? onuMeta.mode), formatValue(firstPortVlanEntry?.vlan ?? onuMeta.vlan), formatValue(firstPortVlanEntry?.vlanPriority ?? onuMeta.vlan_priority), formatValue(firstPortVlanEntry?.defaultVlan ?? onuMeta.default_vlan), formatValue(firstPortVlanEntry?.defaultPriority ?? onuMeta.default_priority)]],
            },
          },
        ],
      },
      {
        key: 'onu-rapid-deploy',
        label: 'ONU Rapid Deployment',
        tabs: [
          {
            key: 'onu-rapid-deploy',
            label: 'Rapid Deployment',
            content: {
              columns: ['ONU ID', 'Status', 'Description', 'Model', 'Profile', 'Mode', 'Information', 'Deployment Status'],
              rows: [[formatValue(firstRapidDeploymentEntry?.onuId ?? onu?.onuIndex ?? '0/1/1:12'), formatValue(firstRapidDeploymentEntry?.status ?? onuMeta.status), formatValue(firstRapidDeploymentEntry?.description ?? onuMeta.description), formatValue(firstRapidDeploymentEntry?.model ?? onuMeta.model), formatValue(firstRapidDeploymentEntry?.profile ?? onuMeta.profile), formatValue(firstRapidDeploymentEntry?.mode ?? onuMeta.mode), formatValue(firstRapidDeploymentEntry?.information ?? onuMeta.information), formatValue(firstRapidDeploymentEntry?.deploymentStatus ?? onuMeta.deployment_status)]],
            },
          },
        ],
      },
      {
        key: 'system-logs',
        label: 'System Configuration',
        tabs: [
          {
            key: 'system-logs',
            label: 'System Logs',
            content: {
              columns: ['Log Number', 'Time', 'Level', 'Event', 'Message'],
              rows: [
                ['1', '2026-07-04 08:23', 'Info', 'Sync Completed', 'OLT data sync completed successfully'],
                ['2', '2026-07-04 09:10', 'Warning', 'ONU Power Off', 'ONU 0/1/1:12 reported power loss'],
              ],
            },
          },
        ],
      },
    ];

    return [oltInfo, oltConfigurationSection, onuConfigurationSection, onuDetailsSection, onuOpticalSection, ...otherSections];
  }, [details, olt, onu]);

  const section = sectionMap.find((item) => item.key === activeSection) ?? sectionMap[0];
  const tab = section.tabs.find((item) => item.key === activeTab) ?? section.tabs[0];

  return (
    <section className="panel inventory-panel">
      <div className="panel-heading">
        <div>
          <p>OLT / ONU Inventory</p>
          <h2>Full device configuration explorer</h2>
        </div>
      </div>

      <div className="inventory-layout">
        <aside className="inventory-menu">
          {sectionMap.map((item) => (
            <button
              key={item.key}
              className={item.key === activeSection ? 'active' : ''}
              onClick={() => {
                setActiveSection(item.key);
                setActiveTab(item.tabs[0].key);
              }}
            >
              {item.label}
            </button>
          ))}
        </aside>

        <div className="inventory-content">
          <div className="inventory-header">
            <div>
              <strong>{olt?.name ?? 'No OLT selected'}</strong>
              <span>{olt?.managementIp ?? 'No IP address'}</span>
            </div>
            <div>
              <strong>Selected ONU</strong>
              <span>{onu?.serialNumber ?? 'None selected'}</span>
            </div>
          </div>

          <div className="inventory-tabs">
            {section.tabs.map((item) => (
              <button
                key={item.key}
                className={item.key === activeTab ? 'active' : ''}
                onClick={() => setActiveTab(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="inventory-table-panel">
            <table className="inventory-table">
              <thead>
                <tr>
                  {tab.content.columns.map((column) => (
                    <th key={column}>{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tab.content.rows.map((row, index) => (
                  <tr key={`${section.key}-${tab.key}-${index}`}>
                    {row.map((value, columnIndex) => (
                      <td key={`${section.key}-${tab.key}-${index}-${columnIndex}`}>{value}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}

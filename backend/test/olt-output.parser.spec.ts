import { OnuOperationalStatus } from '../src/common/enums';
import { buildStructuredSyncResponse, discoverVlanDetailCommands, parseVlanMetadataFromOutputs } from '../src/modules/olts/polling/olt-output.parser';

describe('VLAN discovery parsing', () => {
  it('extracts VLAN detail commands from interface VLAN output', () => {
    const output = `
Interface Vlan1 is up, line protocol is up
  Vlan 100
  Vlan 200
  Vlan 300
`;

    expect(discoverVlanDetailCommands(output)).toEqual(['show vlan 100', 'show vlan 200', 'show vlan 300']);
  });

  it('parses VLAN details into structured metadata', () => {
    const outputs = {
      'show vlan 100': `VLAN 100
Name: CUSTOMER_A
Status: active
Ports: ge-0/0/1, ge-0/0/2`,
    };

    expect(parseVlanMetadataFromOutputs(outputs)).toEqual([
      {
        id: 100,
        name: 'CUSTOMER_A',
        status: 'active',
        ports: ['ge-0/0/1', 'ge-0/0/2'],
      },
    ]);
  });

  it('builds a structured sync response with grouped sections', () => {
    const outputs = {
      'show running-config': `System Name: OLT-01
Software Version: 3.2.1
Model: VSOL-OLT
MAC Address: 00:11:22:33:44:55
`,
      'show interface vlan': `Interface Vlan1 is up
  Vlan 100
  Vlan 200
`,
      'show vlan 100': `VLAN 100
Name: CUSTOMER_A
Status: active
Ports: ge-0/0/1, ge-0/0/2
`,
      'show vlan 200': `VLAN 200
Name: CUSTOMER_B
Status: active
Ports: ge-0/0/3
`,
      'show mac address-table': `VLAN 100 00:11:22:33:44:55 Dynamic ge-0/0/1
`,
    };

    const structured = buildStructuredSyncResponse(outputs, [
      {
        serialNumber: 'SN1234567890',
        onuIndex: '1/1/1:1',
        status: OnuOperationalStatus.Online,
        slot: 1,
        port: 1,
        metadata: {
          description: 'Customer ONU',
          model: 'VSOL-ONU',
          version: '1.0.0',
          admin_state: 'active',
          optical_rx_power: '-22.5',
          optical_tx_power: '-2.1',
          tcont: '1',
          gem_port: '1',
          service_port: '1',
          vlan: '100',
        },
        raw: { line: 'ONU discovered' },
      },
    ], [
      {
        slot: 1,
        port: 1,
        label: 'PON 1/1',
        metadata: { protocol: 'gpon', adminState: 'up' },
        raw: { line: 'PON 1/1' },
      },
    ]);

    expect(structured.olt.information.system_name).toBe('OLT-01');
    expect(structured.olt.configuration.vlans).toEqual([
      { id: 100, name: 'CUSTOMER_A', status: 'active', ports: ['ge-0/0/1', 'ge-0/0/2'] },
      { id: 200, name: 'CUSTOMER_B', status: 'active', ports: ['ge-0/0/3'] },
    ]);
    expect(structured.rawCommandResponses).toMatchObject({
      'show mac address-table': [{ line: 'VLAN 100 00:11:22:33:44:55 Dynamic ge-0/0/1' }],
      'show running-config': [{ line: 'System Name: OLT-01' }, { line: 'Software Version: 3.2.1' }, { line: 'Model: VSOL-OLT' }, { line: 'MAC Address: 00:11:22:33:44:55' }],
      'show interface vlan': [{ line: 'Interface Vlan1 is up' }, { line: 'Vlan 100' }, { line: 'Vlan 200' }],
      'show vlan all': [],
    });
    expect(structured.rawCommandResponses['show vlan 100']).toEqual([
      { line: 'VLAN 100' },
      { line: 'Name: CUSTOMER_A' },
      { line: 'Status: active' },
      { line: 'Ports: ge-0/0/1, ge-0/0/2' },
    ]);
    expect(structured.onu.configuration.authList[0]).toMatchObject({ onuId: '1/1/1:1', status: 'online', description: 'Customer ONU' });
    expect(structured.onu.details.deviceInfo[0].model).toBe('VSOL-ONU');
    expect(structured.onu.optical.summary[0]).toMatchObject({ onuId: '1/1/1:1', rxPower: '-22.5', txPower: '-2.1' });
    expect(structured.onu.services.tcont[0]).toMatchObject({ onuId: '1/1/1:1', tcontId: '1' });
  });
});

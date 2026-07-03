import { MapPin, RadioTower, Signal } from 'lucide-react';
import { Onu } from '../types/domain';
import { StatusChip } from './StatusChip';

interface OnuTableProps {
  onus: Onu[];
  selectedId: string;
  onSelect: (onu: Onu) => void;
}

export function OnuTable({ onus, selectedId, onSelect }: OnuTableProps) {
  return (
    <section className="panel table-panel">
      <div className="panel-heading">
        <div>
          <p>Live ONU Status</p>
          <h2>Customer drops</h2>
        </div>
        <RadioTower size={22} />
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ONU</th>
              <th>Customer</th>
              <th>Status</th>
              <th>RX</th>
              <th>Location</th>
            </tr>
          </thead>
          <tbody>
            {onus.map((onu) => (
              <tr key={onu.id} className={onu.id === selectedId ? 'selected' : ''} onClick={() => onSelect(onu)}>
                <td>
                  <strong>{onu.serialNumber}</strong>
                  <span>{onu.onuIndex ?? 'Index pending'}</span>
                </td>
                <td>
                  <strong>{onu.customer?.name ?? 'Unassigned'}</strong>
                  <span>{onu.customer?.accountNo ?? 'No account'}</span>
                </td>
                <td><StatusChip status={onu.status} /></td>
                <td>
                  <div className="rx-cell">
                    <Signal size={15} />
                    {onu.lastRxPower ?? '--'} dBm
                  </div>
                </td>
                <td>
                  <div className="rx-cell">
                    <MapPin size={15} />
                    {onu.customer?.latitude ? 'Mapped' : 'Missing'}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

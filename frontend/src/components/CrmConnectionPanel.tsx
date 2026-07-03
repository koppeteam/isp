import { Home, MapPin, Network, Phone, Router } from 'lucide-react';
import { Onu } from '../types/domain';

interface CrmConnectionPanelProps {
  selected?: Onu;
}

export function CrmConnectionPanel({ selected }: CrmConnectionPanelProps) {
  const router = selected?.devices?.find((device) => device.type === 'router') ?? selected?.devices?.[0];

  return (
    <section className="panel crm-panel">
      <div className="panel-heading">
        <div>
          <p>CRM Connection</p>
          <h2>Customer assignment</h2>
        </div>
        <Home size={22} />
      </div>
      <div className="crm-grid">
        <article>
          <Phone size={17} />
          <span>Customer</span>
          <strong>{selected?.customer?.name ?? 'Unassigned'}</strong>
          <small>{selected?.customer?.phone ?? 'Phone pending'}</small>
          <small>{selected?.customer?.address ?? 'Address pending'}</small>
        </article>
        <article>
          <Router size={17} />
          <span>Router</span>
          <strong>{router?.label ?? 'Router not set'}</strong>
          <small>{[router?.brand, router?.model].filter(Boolean).join(' ') || 'Model pending'}</small>
          <small>{router?.managementIp ?? router?.serialNumber ?? 'Device details pending'}</small>
        </article>
        <article>
          <Network size={17} />
          <span>Splitter</span>
          <strong>{router?.splitter?.name ?? selected?.splitter?.name ?? 'Splitter not linked'}</strong>
          <small>{router?.splitter?.ratio ?? selected?.splitter?.ratio ?? 'Ratio pending'}</small>
          <small>ONU {selected?.serialNumber ?? 'not selected'}</small>
        </article>
        <article>
          <MapPin size={17} />
          <span>Address</span>
          <strong>{selected?.customer?.accountNo ?? 'No account'}</strong>
          <small>{selected?.customer?.latitude && selected?.customer?.longitude ? `${selected.customer.latitude}, ${selected.customer.longitude}` : 'Map pin pending'}</small>
        </article>
      </div>
    </section>
  );
}

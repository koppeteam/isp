import { motion } from 'framer-motion';
import { LocateFixed, MapPin } from 'lucide-react';
import { Customer, Onu } from '../types/domain';

interface CustomerMapProps {
  customers: Customer[];
  onus: Onu[];
  selectedId: string;
}

function position(index: number) {
  const coords = [
    [21, 64],
    [39, 38],
    [55, 58],
    [72, 28],
    [78, 72],
    [28, 30],
  ];
  return coords[index % coords.length];
}

export function CustomerMap({ customers, onus, selectedId }: CustomerMapProps) {
  return (
    <section className="panel map-panel">
      <div className="panel-heading">
        <div>
          <p>Customer Location on Map</p>
          <h2>Service area</h2>
        </div>
        <LocateFixed size={22} />
      </div>
      <div className="map-canvas">
        <div className="map-grid" />
        <svg viewBox="0 0 100 100" className="map-roads" aria-hidden="true">
          <path d="M8 72 C24 55, 31 48, 47 45 S76 38, 92 20" />
          <path d="M18 20 C32 39, 49 61, 83 80" />
          <path d="M20 85 C40 66, 55 55, 70 44" />
        </svg>
        {customers.map((customer, index) => {
          const [left, top] = position(index);
          const onu = onus.find((item) => item.customer?.id === customer.id);
          return (
            <motion.button
              className={`map-pin ${onu?.status ?? 'unknown'} ${onu?.id === selectedId ? 'active' : ''}`}
              style={{ left: `${left}%`, top: `${top}%` }}
              key={customer.id}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              title={customer.name}
            >
              <MapPin size={18} />
              <span>{customer.name}</span>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}

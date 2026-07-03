import { motion } from 'framer-motion';
import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: string | number;
  tone: 'green' | 'red' | 'amber' | 'blue' | 'violet';
  icon: LucideIcon;
  note: string;
}

export function MetricCard({ label, value, tone, icon: Icon, note }: MetricCardProps) {
  return (
    <motion.section className={`metric-card ${tone}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
      <div className="metric-icon">
        <Icon size={20} />
      </div>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        <span>{note}</span>
      </div>
    </motion.section>
  );
}

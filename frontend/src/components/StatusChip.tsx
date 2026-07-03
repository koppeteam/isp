import { AlertTriangle, CheckCircle2, CircleHelp, PlugZap, PowerOff, WifiOff } from 'lucide-react';
import { OnuStatus } from '../types/domain';

const labels: Record<OnuStatus, string> = {
  online: 'Online',
  offline: 'Offline',
  power_off: 'Power Off',
  wire_down: 'Wire Down',
  inactive: 'Inactive',
  unknown: 'Unknown',
};

const icons = {
  online: CheckCircle2,
  offline: WifiOff,
  power_off: PowerOff,
  wire_down: PlugZap,
  inactive: AlertTriangle,
  unknown: CircleHelp,
};

export function StatusChip({ status }: { status: OnuStatus }) {
  const Icon = icons[status];
  return (
    <span className={`status-chip ${status}`}>
      <Icon size={14} />
      {labels[status]}
    </span>
  );
}

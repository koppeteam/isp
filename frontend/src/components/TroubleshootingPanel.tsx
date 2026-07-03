import { ClipboardCheck, Compass, Route, ShieldAlert, Wrench } from 'lucide-react';
import { Alarm, Onu, RadiusSession } from '../types/domain';
import { formatBytes } from '../lib/api';
import { StatusChip } from './StatusChip';

interface Props {
  selected?: Onu;
  alarm?: Alarm;
  radius?: RadiusSession | null;
}

export function TroubleshootingPanel({ selected, alarm, radius }: Props) {
  return (
    <section className="panel troubleshoot-panel">
      <div className="panel-heading">
        <div>
          <p>Field Team Troubleshooting Support</p>
          <h2>{selected?.customer?.name ?? 'Select an ONU'}</h2>
        </div>
        <Wrench size={22} />
      </div>

      {selected && (
        <>
          <div className="focus-box">
            <StatusChip status={selected.status} />
            <strong>{selected.serialNumber}</strong>
            <span>{selected.customer?.address ?? 'No address saved'}</span>
          </div>

          <div className="steps">
            <div><ShieldAlert size={18} /><span>Check alarm</span><strong>{alarm?.title ?? 'No active alarm linked'}</strong></div>
            <div><Compass size={18} /><span>Power loss ID</span><strong>{Number(selected.lastRxPower ?? 0) < -28 ? 'High loss suspected' : 'Signal acceptable'}</strong></div>
            <div><Route size={18} /><span>Route hint</span><strong>Visit nearest joint box, then splitter branch</strong></div>
            <div><ClipboardCheck size={18} /><span>RADIUS</span><strong>{radius?.framedIp ? `${radius.framedIp} via ${radius.nasIp}` : 'No session found'}</strong></div>
          </div>

          {radius && (
            <div className="radius-card">
              <span>Last session traffic</span>
              <strong>{formatBytes(radius.inputOctets)} down / {formatBytes(radius.outputOctets)} up</strong>
            </div>
          )}
        </>
      )}
    </section>
  );
}

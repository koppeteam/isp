import { KeyRound, RefreshCw, Router, ShieldCheck, UserRoundCheck } from 'lucide-react';
import { Olt, OltCredentialStatus, OltDetail, OltUserStatus } from '../types/domain';

const credentialLabels: Record<OltCredentialStatus, string> = {
  active: 'Auth OK',
  auth_failed: 'Auth Failed',
  disabled: 'Disabled',
  unknown: 'Unknown',
};

const userLabels: Record<OltUserStatus, string> = {
  active: 'Active',
  locked: 'Locked',
  disabled: 'Disabled',
  unknown: 'Unknown',
};

function time(value?: string) {
  return value ? new Date(value).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : 'Not seen yet';
}

interface Props {
  olts: Olt[];
  selectedId?: string;
  details: OltDetail[];
  onSelect: (olt: Olt) => void;
  onSync?: (olt: Olt) => void;
  syncingId?: string;
}

export function OltAccessPanel({ olts, selectedId, details, onSelect, onSync, syncingId }: Props) {
  const detailsByOlt = new Map(details.map((detail) => [detail.olt.id, detail]));
  const selectedDetail = (selectedId ? detailsByOlt.get(selectedId) : undefined) ?? details[0];

  return (
    <section className="panel olt-panel">
      <div className="panel-heading">
        <div>
          <p>All OLT and ONU Support</p>
          <h2>Multi-OLT access, users and events</h2>
        </div>
        <Router size={22} />
      </div>

      <div className="olt-layout">
        <div className="olt-list">
          {olts.map((olt) => {
            const detail = detailsByOlt.get(olt.id);
            return (
              <button key={olt.id} className={selectedId === olt.id ? 'active' : ''} onClick={() => onSelect(olt)}>
                <strong>{olt.name}</strong>
                <span>{olt.vendor.toUpperCase()} - {olt.managementIp}</span>
                <small>{detail?.pons.length ?? 0} PONs - {detail?.credentials.length ?? 0} credentials</small>
              </button>
            );
          })}
        </div>

        <div className="olt-multi-detail">
          <div className="olt-cards">
            {details.map((detail) => (
              <button key={detail.olt.id} className={selectedId === detail.olt.id ? 'active' : ''} onClick={() => onSelect(detail.olt)}>
                <strong>{detail.olt.name}</strong>
                <span>{detail.pons.length} PONs</span>
                <span>{detail.credentials.length} credentials</span>
                <span>{detail.users.length} users</span>
              </button>
            ))}
          </div>

          {selectedDetail && (
            <div className="olt-detail">
              <div className="olt-summary">
                <span><Router size={16} /> {selectedDetail.olt.vendor.toUpperCase()} {selectedDetail.olt.model}</span>
                <span><KeyRound size={16} /> {selectedDetail.credentials.length} credential sets</span>
                <span><UserRoundCheck size={16} /> {selectedDetail.users.length} OLT users</span>
                {typeof selectedDetail.olt.metadata?.vendor === 'string' && (
                  <span>{selectedDetail.olt.metadata.vendor.toString()}</span>
                )}
                {typeof selectedDetail.olt.metadata?.software_version === 'string' && (
                  <span>SW {selectedDetail.olt.metadata.software_version}</span>
                )}
                {typeof selectedDetail.olt.metadata?.uptime === 'string' && (
                  <span>Uptime {selectedDetail.olt.metadata.uptime}</span>
                )}
                {typeof selectedDetail.olt.metadata?.mac_address === 'string' && (
                  <span>MAC {selectedDetail.olt.metadata.mac_address}</span>
                )}
                {typeof selectedDetail.olt.metadata?.cpu_usage_percent === 'number' && (
                  <span>CPU {selectedDetail.olt.metadata.cpu_usage_percent}%</span>
                )}
                {typeof selectedDetail.olt.metadata?.memory_usage_percent === 'number' && (
                  <span>RAM {selectedDetail.olt.metadata.memory_usage_percent}%</span>
                )}
                {onSync && (
                  <button className="icon-button" onClick={() => onSync(selectedDetail.olt)} title="Sync OLT now">
                    <RefreshCw size={16} className={syncingId === selectedDetail.olt.id ? 'spin' : ''} />
                  </button>
                )}
              </div>

              <div className="mini-columns">
                <div>
                  <h3>Credentials</h3>
                  {selectedDetail.credentials.map((credential) => (
                    <article key={credential.id} className={`mini-row ${credential.status}`}>
                      <strong>{credential.label}</strong>
                      <span>{credential.protocol.toUpperCase()}:{credential.port} - {credential.username}</span>
                      <small>{credentialLabels[credential.status]} - {time(credential.lastAuthAt ?? credential.lastAuthFailedAt)}</small>
                    </article>
                  ))}
                </div>
                <div>
                  <h3>PONs</h3>
                  {selectedDetail.pons.map((pon) => (
                    <article key={pon.id} className="mini-row">
                      <strong>{pon.label ?? `PON ${pon.slot}/${pon.port}`}</strong>
                      <span>Slot {pon.slot} · Port {pon.port}</span>
                      {pon.metadata?.protocol && <small>Protocol: {pon.metadata.protocol}</small>}
                      {pon.metadata?.adminState && <small>State: {pon.metadata.adminState}</small>}
                    </article>
                  ))}
                </div>
              </div>

              <div className="mini-columns">
                <div>
                  <h3>Users</h3>
                  {selectedDetail.users.map((user) => (
                    <article key={user.id} className={`mini-row ${user.status}`}>
                      <strong>{user.username}</strong>
                      <span>{user.privilege ?? 'No privilege'} · {user.sourceAddress ?? 'No source IP'}</span>
                      <small>{userLabels[user.status]} - {time(user.lastSeenAt)}</small>
                    </article>
                  ))}
                </div>
                <div>
                  <h3>Poll health</h3>
                  <article className="mini-row">
                    <strong>{Object.keys(selectedDetail.olt.metadata?.lastPollRaw ?? {}).length}</strong>
                    <span>Commands captured</span>
                  </article>
                  {selectedDetail.olt.metadata?.lastPollRaw && (
                    <article className="mini-row">
                      <strong>{Object.values(selectedDetail.olt.metadata.lastPollRaw).flat().length}</strong>
                      <span>Raw lines stored</span>
                    </article>
                  )}
                </div>
              </div>

              <div className="timeline">
                <h3><ShieldCheck size={16} /> When it happened</h3>
                {selectedDetail.events.map((event) => (
                  <article key={event.id}>
                    <strong>{event.title}</strong>
                    <span>{event.message ?? event.type}</span>
                    <time>{time(event.happenedAt)}</time>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

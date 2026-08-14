import React, { useEffect, useState } from 'react';
import { Activity, ArrowLeft, Cable, Gauge, MapPin, UserPlus } from 'lucide-react';
import { useOuiData } from '../../contexts/OuiDataContext';
import type { OnuDetails } from '../../contexts/OuiDataContext';
import { api } from '../../lib/api';
import { OnuCharts } from './OnuCharts';
import { MetricCard } from '../MetricCard';

export function OnuDetailPage({ selectedId, onOpenInMap, onOpenDefaultMap, onSelect }: { selectedId?: string; onOpenInMap: (id: string) => void; onOpenDefaultMap: () => void; onSelect: (id?: string) => void }) {
  const { devices, users, onuDetails, onuStates, setUsers, setDevices } = useOuiData();
  const [selectedUserId, setSelectedUserId] = useState('');
  const [sortKey, setSortKey] = useState<'name' | 'serial' | 'status' | 'user' | 'location'>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const onunDevices = devices.filter((device) => device.type === 'onu');
  const selected = selectedId ? devices.find((d) => d.id === selectedId) : undefined;

  const sortedOnuDevices = [...onunDevices].sort((a, b) => {
    const userA = users.find((user) => user.id === a.customerId || user.serialNumber === a.serialNumber)?.name ?? 'Unlinked';
    const userB = users.find((user) => user.id === b.customerId || user.serialNumber === b.serialNumber)?.name ?? 'Unlinked';
    const stateA = a.serialNumber ? Object.values(onuStates).find((entry) => entry.serialNumber === a.serialNumber) : undefined;
    const stateB = b.serialNumber ? Object.values(onuStates).find((entry) => entry.serialNumber === b.serialNumber) : undefined;
    const statusA = stateA && stateA.phaseState === 'working' ? 'Online' : 'Offline';
    const statusB = stateB && stateB.phaseState === 'working' ? 'Online' : 'Offline';
    const locA = Number.isFinite(a.lat) && Number.isFinite(a.lng) ? `${a.lat.toFixed(4)}, ${a.lng.toFixed(4)}` : '—';
    const locB = Number.isFinite(b.lat) && Number.isFinite(b.lng) ? `${b.lat.toFixed(4)}, ${b.lng.toFixed(4)}` : '—';
    const values = {
      name: [a.name.toLowerCase(), b.name.toLowerCase()],
      serial: [(a.serialNumber ?? '—').toLowerCase(), (b.serialNumber ?? '—').toLowerCase()],
      status: [statusA.toLowerCase(), statusB.toLowerCase()],
      user: [userA.toLowerCase(), userB.toLowerCase()],
      location: [locA.toLowerCase(), locB.toLowerCase()],
    }[sortKey];
    const direction = sortDirection === 'asc' ? 1 : -1;
    if (values[0] === values[1]) return 0;
    return values[0] < values[1] ? -1 * direction : 1 * direction;
  });

  const handleSort = (key: typeof sortKey) => {
    setSortKey((current) => {
      if (current === key) {
        setSortDirection((direction) => (direction === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortDirection('asc');
      }
      return key;
    });
  };

  useEffect(() => {
    if (selected) {
      setSelectedUserId(selected.customerId ?? '');
    }
  }, [selected, selected?.customerId]);

  const handleLinkUser = async () => {
    if (!selected || !selectedUserId) return;
    const serialNumber = selected.serialNumber ?? selected.name;
    if (!serialNumber) return;

    try {
      await api.linkCustomerToOnu(selectedUserId, serialNumber);
      setDevices((current) => current.map((device) => (device.id === selected.id ? { ...device, customerId: selectedUserId } : device)));
      setUsers((current) => current.map((user) => (user.id === selectedUserId ? { ...user, serialNumber } : user)));
    } catch (error) {
      console.error('Failed to link user to ONU', error);
    }
  };

  if (!selectedId) {
    return (
      <div className="onu-detail-page">
        <section className="panel-block onu-hero">
          <div className="onu-header-row">
            <div>
              <span className="eyebrow">Network inventory</span>
              <h2>ONU inventory</h2>
            </div>
            <div className="header-badges">
              <span className="soft-badge">{onunDevices.length} active</span>
            </div>
          </div>

          <div className="inventory-toolbar">
            <div className="inventory-search">
              <input type="search" placeholder="Search ONU, serial, customer..." />
            </div>
            <button type="button" className="secondary-button">Export</button>
          </div>

          <div className="table-card modern-table">
            <table>
              <thead>
                <tr>
                  <th><button type="button" className="table-sort-button" onClick={() => handleSort('name')}>ONU {sortKey === 'name' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
                  <th><button type="button" className="table-sort-button" onClick={() => handleSort('serial')}>Serial {sortKey === 'serial' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
                  <th><button type="button" className="table-sort-button" onClick={() => handleSort('status')}>Status {sortKey === 'status' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
                  <th><button type="button" className="table-sort-button" onClick={() => handleSort('user')}>User {sortKey === 'user' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
                  <th><button type="button" className="table-sort-button" onClick={() => handleSort('location')}>Location {sortKey === 'location' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
                  <th className="select-column-header">Select</th>
                </tr>
              </thead>
              <tbody>
                {sortedOnuDevices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="empty-row">No ONUs available</td>
                  </tr>
                ) : (
                  sortedOnuDevices.map((device) => {
                    const state = device.serialNumber ? Object.values(onuStates).find((entry) => entry.serialNumber === device.serialNumber) : undefined;
                    const isOnline = state ? state.phaseState === 'working' : false;
                    const linkedUser = users.find((user) => user.id === device.customerId || user.serialNumber === device.serialNumber);

                    return (
                      <tr key={device.id} className="clickable-row" onClick={() => onSelect(device.id)}>
                        <td>{device.name}</td>
                        <td>{device.serialNumber ?? '—'}</td>
                        <td><span className={`pill ${isOnline ? '' : 'down'}`}>{isOnline ? 'Online' : 'Offline'}</span></td>
                        <td>{linkedUser?.name ?? 'Unlinked'}</td>
                        <td>{Number.isFinite(device.lat) && Number.isFinite(device.lng) ? `${device.lat.toFixed(4)}, ${device.lng.toFixed(4)}` : '—'}</td>
                        <td className="select-cell">
                          <button
                            type="button"
                            className="small-select-button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onSelect(device.id);
                            }}
                          >
                            Select
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (!selected) return <div className="empty-state">No ONU selected</div>;

  const state = (() => {
    if (!selected.serialNumber) return undefined;
    return Object.values(onuStates).find((s) => s.serialNumber === selected.serialNumber);
  })();

  const statusText = state && state.phaseState === 'working' ? 'Online' : 'Offline';
  const details: OnuDetails | undefined = (selected?.metadata?.onuDetails as OnuDetails) ?? onuDetails.find((d) => String(d.onuIndex) === String(selected.name));
  const model = selected.model ?? 'Unknown';
  const parentName = devices.find((d) => d.id === selected.parentId)?.name ?? 'Root';
  const userName = users.find((u) => u.id === selected.customerId)?.name ?? 'Unlinked';
  const lat = Number(selected.lat ?? 0);
  const lng = Number(selected.lng ?? 0);

  return (
    <div className="onu-detail-page">
      <section className="panel-block onu-hero">
        <div className="onu-header-row">
          <div>
            <span className="eyebrow">Network inventory</span>
            <h2>{selected.name}</h2>
          </div>

          <div className="onu-header-actions">
            <button className="ghost-button" onClick={() => onSelect(undefined)}>
              <ArrowLeft size={16} /> Back to inventory
            </button>
            <button className="ghost-button" onClick={() => onOpenInMap(selected.id)}>Open map at device</button>
            <button className="secondary-button" onClick={onOpenDefaultMap}>Open default view</button>
            <button className="primary-button" onClick={() => alert('Sync requested')}>Sync</button>
          </div>
        </div>

        <div className="onu-summary-row">
          <MetricCard label="Status" value={statusText} tone={statusText === 'Online' ? 'green' : 'amber'} icon={Activity} note="Network" />
          <MetricCard label="Serial" value={selected.serialNumber ?? selected.name ?? '—'} tone="violet" icon={Cable} note="Identity" />
          <MetricCard label="Signal" value={`${details?.opticalInfo?.rxOpticalLevelOnu ?? 'N/A'} dBm`} tone="blue" icon={Gauge} note="RX ONU" />
          <MetricCard label="Location" value={`${Number.isFinite(lat) ? lat.toFixed(4) : '0.0000'}, ${Number.isFinite(lng) ? lng.toFixed(4) : '0.0000'}`} tone="amber" icon={MapPin} note="Coordinates" />
        </div>

        <div className="onu-meta-grid">
          <div className="meta-item"><span>Model</span><strong>{model}</strong></div>
          <div className="meta-item"><span>Parent</span><strong>{parentName}</strong></div>
          <div className="meta-item"><span>Linked user</span><strong>{userName}</strong></div>
          <div className="meta-item"><span>Last sync</span><strong>{state ? (state.phaseState === 'working' ? 'Live' : 'Stale') : 'Unknown'}</strong></div>
        </div>
      </section>

      <div className="onu-content-grid">
        <aside className="panel-block">
          <div className="section-header">
            <h3>Device details</h3>
            <span className={`pill ${statusText === 'Online' ? '' : 'down'}`}>{statusText}</span>
          </div>

          <dl className="info-list">
            <div><dt>Serial</dt><dd>{selected.serialNumber ?? 'N/A'}</dd></div>
            <div><dt>Model</dt><dd>{model}</dd></div>
            <div><dt>Location</dt><dd>{lat.toFixed(6)}, {lng.toFixed(6)}</dd></div>
            <div><dt>Parent</dt><dd>{parentName}</dd></div>
            <div><dt>User</dt><dd>{userName}</dd></div>
            <div><dt>State</dt><dd>{state ? (state.phaseState === 'working' ? 'Up' : 'Down') : 'Unknown'}</dd></div>
          </dl>

          <div className="map-assist-banner">
            <div>
              <strong>Map edit mode</strong>
              <span>Choose a target point on the map, then confirm the move.</span>
            </div>
          </div>

          <div className="action-stack detail-action-grid">
            <button className="primary-button" onClick={() => onOpenInMap(selected.id)}>Open map at device</button>
            <button className="secondary-button" onClick={onOpenDefaultMap}>Edit on default location</button>
            <button className="ghost-button" onClick={() => navigator.clipboard?.writeText(selected.serialNumber ?? selected.id)}>Copy ID</button>
          </div>

          <div className="user-link-box">
            <div className="section-header compact-header">
              <h3>Link customer</h3>
              <UserPlus size={15} />
            </div>
            <div className="user-link-row">
              <select value={selectedUserId} onChange={(event) => setSelectedUserId(event.target.value)}>
                <option value="">Unlinked</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>{user.name}</option>
                ))}
              </select>
              <button type="button" className="secondary-button" onClick={handleLinkUser}>Link</button>
            </div>
          </div>
        </aside>

        <main className="onu-main-column">
          <section className="panel-block">
            <div className="section-header">
              <h3>Optical history</h3>
              <span className="helper-label">Last 24h</span>
            </div>
            <OnuCharts onuId={selected.serialNumber ?? selected.id} />
          </section>

          <section className="panel-block">
            <div className="section-header">
              <h3>Live metrics</h3>
            </div>
            <div className="detail-grid">
              <div><dt>RX ONU</dt><dd>{details?.opticalInfo?.rxOpticalLevelOnu ?? 'N/A'}</dd></div>
              <div><dt>RX OLT</dt><dd>{details?.opticalInfo?.rxOpticalLevelOlt ?? 'N/A'}</dd></div>
              <div><dt>TX</dt><dd>{details?.opticalInfo?.txOpticalLevel ?? 'N/A'}</dd></div>
              <div><dt>Distance</dt><dd>{details?.distance?.distance ?? 'N/A'}</dd></div>
              <div><dt>Voltage</dt><dd>{details?.opticalInfo?.powerFeedVoltage ?? 'N/A'}</dd></div>
              <div><dt>Temperature</dt><dd>{details?.opticalInfo?.temperature ?? 'N/A'}</dd></div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BellRing, Cable, CheckCircle2, CircleOff, Gauge, PlugZap, PowerOff, RefreshCw, Search, Wifi } from 'lucide-react';
import { io } from 'socket.io-client';
import { api } from './lib/api';
import { Alarm, Customer, Olt, OltDetail, Onu, OnuStatus, RadiusSession, RxPoint, Topology } from './types/domain';
import { CustomerMap } from './components/CustomerMap';
import { CrmConnectionPanel } from './components/CrmConnectionPanel';
import { FiberTopology } from './components/FiberTopology';
import { MetricCard } from './components/MetricCard';
import { OltAccessPanel } from './components/OltAccessPanel';
import { OltInventoryPage } from './components/OltInventoryPage';
import { OnuTable } from './components/OnuTable';
import { RxChart } from './components/RxChart';
import { StatusChip } from './components/StatusChip';
import { TroubleshootingPanel } from './components/TroubleshootingPanel';

const statuses: Array<{ key: 'all' | OnuStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'online', label: 'Online' },
  { key: 'wire_down', label: 'Wire Down' },
  { key: 'power_off', label: 'Power Off' },
  { key: 'inactive', label: 'Inactive' },
];

const socketUrl = import.meta.env.VITE_SOCKET_URL ?? 'http://localhost:4000/realtime';

export default function App() {
  const [onus, setOnus] = useState<Onu[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [topology, setTopology] = useState<Topology>({ routes: [], splitters: [], jointBoxes: [] });
  const [olts, setOlts] = useState<Olt[]>([]);
  const [selectedOlt, setSelectedOlt] = useState<Olt | undefined>();
  const [oltDetails, setOltDetails] = useState<OltDetail[]>([]);
  const [rxHistory, setRxHistory] = useState<RxPoint[]>([]);
  const [radius, setRadius] = useState<RadiusSession | null>(null);
  const [selected, setSelected] = useState<Onu | undefined>();
  const [selectedPage, setSelectedPage] = useState<'overview' | 'inventory'>('overview');
  const [filter, setFilter] = useState<'all' | OnuStatus>('all');
  const [query, setQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncingOltId, setSyncingOltId] = useState<string>();

  async function load() {
    setIsRefreshing(true);
    const [onuRows, customerRows, alarmRows, topologyRows, oltRows, oltDetailRows] = await Promise.all([
      api.crmConnections(),
      api.customers(),
      api.alarms(),
      api.topology(),
      api.olts(),
      api.oltDetails(),
    ]);
    setOnus(onuRows);
    setCustomers(customerRows);
    setAlarms(alarmRows);
    setTopology(topologyRows);
    setOlts(oltRows);
    setOltDetails(oltDetailRows);
    setSelected((current) => current ?? onuRows[0]);
    setSelectedOlt((current) => current ?? oltRows[0]);
    setIsRefreshing(false);
  }

  async function syncOlt(olt: Olt) {
    setSyncingOltId(olt.id);
    await api.syncOlt(olt.id);
    await load();
    setSyncingOltId(undefined);
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!selected) return;
    void api.rxHistory(selected.id).then(setRxHistory);
    void api.lastRadiusSession(selected.customer?.accountNo ?? selected.serialNumber).then(setRadius);
  }, [selected]);

  useEffect(() => {
    const token = localStorage.getItem('isp_access_token');
    if (!token) return;
    const socket = io(socketUrl, { auth: { token } });
    socket.on('onu.status.updated', (payload: Partial<Onu> & { onuId: string }) => {
      setOnus((rows) => rows.map((onu) => (onu.id === payload.onuId ? { ...onu, status: payload.status ?? onu.status, lastRxPower: payload.lastRxPower ?? onu.lastRxPower } : onu)));
    });
    socket.on('alarm.opened', (alarm: Alarm) => setAlarms((rows) => [alarm, ...rows]));
    return () => {
      socket.close();
    };
  }, []);

  const filteredOnus = useMemo(() => {
    return onus.filter((onu) => {
      const matchesStatus = filter === 'all' || onu.status === filter;
      const haystack = `${onu.serialNumber} ${onu.customer?.name ?? ''} ${onu.customer?.accountNo ?? ''}`.toLowerCase();
      return matchesStatus && haystack.includes(query.toLowerCase());
    });
  }, [onus, filter, query]);

  const summary = useMemo(() => {
    return onus.reduce<Record<string, number>>((acc, onu) => {
      acc[onu.status] = (acc[onu.status] ?? 0) + 1;
      return acc;
    }, {});
  }, [onus]);

  const selectedAlarm = alarms.find((alarm) => alarm.onu?.id === selected?.id);
  const highLoss = onus.filter((onu) => Number(onu.lastRxPower ?? 0) < -28).length;

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Cable size={24} /></div>
          <div><strong>ISP Monitor</strong><span>NOC SaaS</span></div>
        </div>
        <nav>
          <a className="active"><Gauge size={18} /> Overview</a>
          <a><Wifi size={18} /> ONUs</a>
          <a><BellRing size={18} /> Alarms</a>
          <a><Cable size={18} /> Fiber Map</a>
        </nav>
        <div className="help-card">
          <strong>Freshers view</strong>
          <span>Every alert includes the customer, signal, route hint, and next field action in one place.</span>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p>Realtime ISP Monitoring</p>
            <h1>Network operations dashboard</h1>
          </div>
          <div className="top-actions">
            <label className="search-box">
              <Search size={18} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search ONU, customer, account" />
            </label>
            <button className="icon-button" onClick={() => void load()} title="Refresh">
              <RefreshCw size={18} className={isRefreshing ? 'spin' : ''} />
            </button>
          </div>
        </header>

        <section className="metrics-grid">
          <MetricCard label="Live Online ONUs" value={summary.online ?? 0} tone="green" icon={CheckCircle2} note="Healthy customer drops" />
          <MetricCard label="Wire Down" value={summary.wire_down ?? 0} tone="red" icon={PlugZap} note="Fiber path needs action" />
          <MetricCard label="Power Off" value={summary.power_off ?? 0} tone="amber" icon={PowerOff} note="Customer-side power issue" />
          <MetricCard label="Power Loss" value={highLoss} tone="violet" icon={CircleOff} note="RX below -28 dBm" />
        </section>

        <section className="filter-strip">
          <div className="page-toggle-buttons">
            <button className={selectedPage === 'overview' ? 'active' : ''} onClick={() => setSelectedPage('overview')}>
              Overview
            </button>
            <button className={selectedPage === 'inventory' ? 'active' : ''} onClick={() => setSelectedPage('inventory')}>
              OLT Inventory
            </button>
          </div>
          {selectedPage === 'overview' && (
            <div className="status-filter-buttons">
              {statuses.map((item) => (
                <button key={item.key} className={filter === item.key ? 'active' : ''} onClick={() => setFilter(item.key)}>
                  {item.key === 'all' ? item.label : item.label}
                </button>
              ))}
            </div>
          )}
        </section>

        {selectedPage === 'overview' ? (
          <motion.section className="dashboard-grid" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <OnuTable onus={filteredOnus} selectedId={selected?.id ?? ''} onSelect={setSelected} />
            <OltAccessPanel olts={olts} selectedId={selectedOlt?.id} details={oltDetails} onSelect={setSelectedOlt} onSync={(olt) => void syncOlt(olt)} syncingId={syncingOltId} />
            <CustomerMap customers={customers} onus={onus} selectedId={selected?.id ?? ''} />
            <RxChart data={rxHistory} />
            <TroubleshootingPanel selected={selected} alarm={selectedAlarm} radius={radius} />
            <CrmConnectionPanel selected={selected} />
            <FiberTopology topology={topology} />
            <section className="panel alarms-panel">
              <div className="panel-heading">
                <div>
                  <p>Wire Down Detection</p>
                  <h2>Active alarms</h2>
                </div>
                <BellRing size={22} />
              </div>
              <div className="alarm-list">
                {alarms.map((alarm) => (
                  <article key={alarm.id} className={`alarm-item ${alarm.severity}`}>
                    <strong>{alarm.title}</strong>
                    <span>{alarm.description}</span>
                    {alarm.onu && <StatusChip status={alarm.onu.status} />}
                  </article>
                ))}
              </div>
            </section>
          </motion.section>
        ) : (
          <motion.section className="inventory-panel-wrapper" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <OltInventoryPage details={oltDetails} selectedOlt={selectedOlt} selectedOnu={selected} />
          </motion.section>
        )}
      </section>
    </main>
  );
}

import React, { useEffect, useState } from 'react';
import { DashboardCharts } from './DashboardCharts';
import { MetricCard } from '../MetricCard';
import { BarChart2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { api } from '../../lib/api';

export function DashboardPage() {
  const [loading, setLoading] = useState(false);
  const [metrics, setMetrics] = useState({ onu: 0, up: 0, users: 0, devices: 0 });

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      try {
        const [onus, users, devices] = await Promise.all([api.onus(), api.users(), api.topologyDevices()]);
        if (!mounted) return;
        setMetrics({ onu: onus.length, up: onus.filter((o: any) => o.status === 'working').length, users: users.length, devices: devices.length });
      } catch (e) {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    void load();
    return () => { mounted = false; };
  }, []);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.36 }}>
      <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
        <MetricCard label="ONUs" value={metrics.onu} tone="violet" icon={BarChart2} note="Total ONUs" />
        <MetricCard label="Working" value={metrics.up} tone="green" icon={BarChart2} note="Currently up" />
        <MetricCard label="Users" value={metrics.users} tone="blue" icon={BarChart2} note="Registered users" />
        <MetricCard label="Devices" value={metrics.devices} tone="amber" icon={BarChart2} note="Topology devices" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 12 }}>
        <div>
          <div className="chart-card">
            <h3>Network traffic</h3>
            <DashboardCharts />
          </div>
        </div>
        <aside>
          <div className="panel-block">
            <h3>Recent alerts</h3>
            <div className="empty-state">No alerts</div>
          </div>
          <div className="panel-block" style={{ marginTop: 12 }}>
            <h3>Quick actions</h3>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button className="secondary-button">Sync ONUs</button>
              <button className="ghost-button">Import snapshot</button>
            </div>
          </div>
        </aside>
      </div>
    </motion.div>
  );
}

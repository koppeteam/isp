import React, { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../../lib/api';

export function OnuCharts({ onuId }: { onuId: string }) {
  const [data, setData] = useState<Array<{ time: string; rx?: number }>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      try {
        const rows = await api.rxHistory(onuId);
        if (!mounted) return;
        const mapped = (rows ?? []).map((r: any) => ({ time: new Date(r.sampledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), rx: Number(r.rxPower) }));
        setData(mapped.reverse());
      } catch (e) {
        setData([]);
      } finally {
        setLoading(false);
      }
    }
    void load();
    return () => { mounted = false; };
  }, [onuId]);

  if (loading) return <div>Loading charts…</div>;
  if (!data.length) return <div className="empty-state">No chart data</div>;

  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(2,6,23,0.04)" />
        <XAxis dataKey="time" tick={{ fontSize: 12 }} />
        <YAxis tick={{ fontSize: 12 }} />
        <Tooltip />
        <Line type="monotone" dataKey="rx" stroke="#8b5cf6" strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

import React from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

const sampleData = [
  { time: '00:00', rx: 120, tx: 80 },
  { time: '02:00', rx: 200, tx: 160 },
  { time: '04:00', rx: 180, tx: 140 },
  { time: '06:00', rx: 240, tx: 220 },
  { time: '08:00', rx: 300, tx: 260 },
  { time: '10:00', rx: 340, tx: 300 },
  { time: '12:00', rx: 420, tx: 380 },
];

export function DashboardCharts() {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={sampleData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="colorRx" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#60a5fa" stopOpacity={0.9} />
            <stop offset="95%" stopColor="#60a5fa" stopOpacity={0.12} />
          </linearGradient>
          <linearGradient id="colorTx" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#34d399" stopOpacity={0.9} />
            <stop offset="95%" stopColor="#34d399" stopOpacity={0.12} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(2,6,23,0.04)" />
        <XAxis dataKey="time" tick={{ fontSize: 12 }} />
        <YAxis tick={{ fontSize: 12 }} />
        <Tooltip />
        <Area type="monotone" dataKey="rx" stroke="#3b82f6" fillOpacity={1} fill="url(#colorRx)" />
        <Area type="monotone" dataKey="tx" stroke="#10b981" fillOpacity={1} fill="url(#colorTx)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

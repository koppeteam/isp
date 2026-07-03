import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity } from 'lucide-react';
import { RxPoint } from '../types/domain';

export function RxChart({ data }: { data: RxPoint[] }) {
  const points = data
    .slice()
    .reverse()
    .map((point) => ({
      time: new Date(point.sampledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      rx: Number(point.rxPower),
    }));

  return (
    <section className="panel chart-panel">
      <div className="panel-heading">
        <div>
          <p>RX Power History</p>
          <h2>Signal trend</h2>
        </div>
        <Activity size={22} />
      </div>
      <div className="chart">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 12, right: 16, left: -24, bottom: 0 }}>
            <defs>
              <linearGradient id="rxGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#0ea5a4" stopOpacity={0.34} />
                <stop offset="95%" stopColor="#0ea5a4" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#d7dee8" />
            <XAxis dataKey="time" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} domain={[-40, -12]} />
            <Tooltip />
            <Area type="monotone" dataKey="rx" stroke="#0f766e" strokeWidth={3} fill="url(#rxGradient)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

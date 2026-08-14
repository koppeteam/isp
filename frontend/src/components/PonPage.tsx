import React, { useMemo } from 'react';
import { Zap, Eye, Signal } from 'lucide-react';

interface OnuDetails {
  slot: number;
  pon: number;
  onu: number;
  distance: { distance: number };
  opticalInfo: {
    rxOpticalLevelOnu: number;
    rxOpticalLevelOlt: number;
    txOpticalLevel: number;
    powerFeedVoltage: number;
    temperature: number;
  };
}

interface Device {
  id: string;
  name: string;
  type: 'olt' | 'splitter' | 'router' | 'onu';
  serialNumber?: string;
}

interface OnuInfo {
  serialNumber: string;
  pon: number;
  slot: number;
}

interface PonPageProps {
  devices: Device[];
  onuInfo: OnuInfo[];
  onuDetails: OnuDetails[];
}

export const PonPage: React.FC<PonPageProps> = ({ devices, onuInfo, onuDetails }) => {
  const ponStats = useMemo(() => {
    const stats: Record<
      string,
      {
        ponId: string;
        slotId: number;
        ponPort: number;
        deviceName: string;
        onuCount: number;
        activeCount: number;
        avgRxPower: number;
        maxTemp: number;
      }
    > = {};

    onuInfo.forEach((onu) => {
      const key = `${onu.slot}-${onu.pon}`;
      if (!stats[key]) {
        const device = devices.find((d) => d.type === 'olt');
        stats[key] = {
          ponId: key,
          slotId: onu.slot,
          ponPort: onu.pon,
          deviceName: device?.name || 'Unknown OLT',
          onuCount: 0,
          activeCount: 0,
          avgRxPower: 0,
          maxTemp: 0,
        };
      }
      stats[key].onuCount++;
    });

    onuDetails.forEach((detail) => {
      const key = `${detail.slot}-${detail.pon}`;
      if (stats[key]) {
        stats[key].avgRxPower += detail.opticalInfo.rxOpticalLevelOnu;
        stats[key].maxTemp = Math.max(stats[key].maxTemp, detail.opticalInfo.temperature);
        stats[key].activeCount++;
      }
    });

    Object.values(stats).forEach((stat) => {
      if (stat.onuCount > 0) {
        stat.avgRxPower = stat.avgRxPower / stat.onuCount;
      }
    });

    return Object.values(stats).sort((a, b) => {
      if (a.slotId !== b.slotId) return a.slotId - b.slotId;
      return a.ponPort - b.ponPort;
    });
  }, [devices, onuInfo, onuDetails]);

  return (
    <section className="page-content">
      <header className="command-bar">
        <div>
          <span>PON Network Overview</span>
          <h1>PON Ports & Statistics</h1>
        </div>
      </header>

      <div className="stats-grid">
        {ponStats.length === 0 ? (
          <div className="empty-state" style={{ gridColumn: '1 / -1', padding: '40px 20px' }}>
            <p>No PON data available. Load ONU information to see PON statistics.</p>
          </div>
        ) : (
          ponStats.map((stat) => (
            <div key={stat.ponId} className="stat-card pon-card">
              <div className="card-header">
                <div className="card-title">
                  <h3>
                    PON {stat.slotId}/{stat.ponPort}
                  </h3>
                  <span className="badge">{stat.onuCount} ONUs</span>
                </div>
              </div>

              <div className="card-body">
                <div className="stat-item">
                  <label>OLT Device</label>
                  <span className="value">{stat.deviceName}</span>
                </div>

                <div className="stat-row">
                  <div className="stat-item">
                    <Eye size={16} />
                    <label>Rx Power (avg)</label>
                    <span className="value">
                      {stat.avgRxPower.toFixed(2)} dBm
                    </span>
                  </div>
                  <div className="stat-item">
                    <Signal size={16} />
                    <label>Active ONUs</label>
                    <span className="value">{stat.activeCount}</span>
                  </div>
                  <div className="stat-item">
                    <Zap size={16} />
                    <label>Max Temp</label>
                    <span className="value">{stat.maxTemp}°C</span>
                  </div>
                </div>

                <div className="card-footer">
                  <div className="progress-bar">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${(stat.activeCount / stat.onuCount) * 100}%`,
                      }}
                    ></div>
                  </div>
                  <small>
                    {stat.activeCount} of {stat.onuCount} ONUs active
                  </small>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {ponStats.length > 0 && (
        <div className="table-card modern-table">
          <h2>PON Detailed Information</h2>
          <table>
            <thead>
              <tr>
                <th>PON ID</th>
                <th>OLT Device</th>
                <th>Total ONUs</th>
                <th>Active ONUs</th>
                <th>Avg RX Power</th>
                <th>Max Temperature</th>
                <th>Utilization</th>
              </tr>
            </thead>
            <tbody>
              {ponStats.map((stat) => (
                <tr key={stat.ponId}>
                  <td className="font-semibold">PON {stat.slotId}/{stat.ponPort}</td>
                  <td>{stat.deviceName}</td>
                  <td>
                    <span className="badge">{stat.onuCount}</span>
                  </td>
                  <td>
                    <span className="badge success">{stat.activeCount}</span>
                  </td>
                  <td className="mono">{stat.avgRxPower.toFixed(2)} dBm</td>
                  <td className="mono">{stat.maxTemp}°C</td>
                  <td>
                    <div className="inline-progress">
                      <div
                        className="progress-bar small"
                        style={{
                          width: '100px',
                          height: '6px',
                        }}
                      >
                        <div
                          className="progress-fill"
                          style={{
                            width: `${(stat.activeCount / stat.onuCount) * 100}%`,
                          }}
                        ></div>
                      </div>
                      <span className="ml-2">
                        {Math.round((stat.activeCount / stat.onuCount) * 100)}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

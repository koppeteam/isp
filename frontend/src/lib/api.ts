import { Alarm, Customer, Olt, OltDetail, Onu, OnuStatus, RadiusSession, RxPoint, Topology } from '../types/domain';
import { demoAlarms, demoCustomers, demoOltDetails, demoOlts, demoOnus, demoRadius, demoRx, demoTopology } from './demoData';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';
const USE_DEMO_DATA = import.meta.env.VITE_USE_DEMO_DATA === 'true';
const emptyTopology: Topology = { routes: [], splitters: [], jointBoxes: [] };

function token() {
  return localStorage.getItem('isp_access_token');
}

async function request<T>(path: string, fallback: T, init?: RequestInit): Promise<T> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: token() ? { Authorization: `Bearer ${token()}` } : {},
    });
    if (!response.ok) return fallback;
    return (await response.json()) as T;
  } catch {
    return fallback;
  }
}

export const api = {
  onus: (status?: OnuStatus) => request<Onu[]>(`/onus${status ? `?status=${status}` : ''}`, USE_DEMO_DATA ? (status ? demoOnus.filter((onu) => onu.status === status) : demoOnus) : []),
  crmConnections: () => request<Onu[]>('/crm/connections', USE_DEMO_DATA ? demoOnus : []),
  customers: () => request<Customer[]>('/customers/map', USE_DEMO_DATA ? demoCustomers : []),
  alarms: () => request<Alarm[]>('/alarms?status=open', USE_DEMO_DATA ? demoAlarms : []),
  topology: () => request<Topology>('/fiber/topology', USE_DEMO_DATA ? demoTopology : emptyTopology),
  olts: () => request<Olt[]>('/olts', USE_DEMO_DATA ? demoOlts : []),
  oltDetails: () => {
    if (USE_DEMO_DATA) return request<OltDetail[]>('/olts/details', Object.values(demoOltDetails));
    const path = token() ? '/olts/details' : '/olts/bootstrap/sync';
    return request<OltDetail[]>(path, []);
  },
  oltDetail: async (oltId: string) => {
    if (USE_DEMO_DATA) return request<OltDetail>(`/olts/${oltId}`, demoOltDetails[oltId] ?? demoOltDetails['olt-1']);
    if (token()) return request<OltDetail>(`/olts/${oltId}`, {} as OltDetail);
    const rows = await request<OltDetail[]>('/olts/bootstrap/sync', []);
    return (rows && rows[0]) ?? ({} as OltDetail);
  },
  syncOlt: (oltId: string) => request<{ discovered: number; upserted: number; createdPons: number }>(`/olts/${oltId}/sync`, { discovered: 0, upserted: 0, createdPons: 0 }, { method: 'POST' }),
  configCommands: (oltId: string) => request<{ ConfigCommand: { ONU_INFO: string } }>(`/olts/${oltId}/configCommands`, { ConfigCommand: { ONU_INFO: '' } }),
  rxHistory: (onuId: string) => request<RxPoint[]>(`/telemetry/onus/${onuId}/rx-history`, USE_DEMO_DATA ? demoRx : []),
  lastRadiusSession: (username: string) => request<RadiusSession | null>(`/radius/users/${username}/last-session`, USE_DEMO_DATA ? demoRadius : null),
};

export function formatBytes(value: string) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes)) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(size > 10 ? 0 : 1)} ${units[unit]}`;
}

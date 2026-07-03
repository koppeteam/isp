import { Alarm, Customer, Olt, OltDetail, Onu, OnuStatus, RadiusSession, RxPoint, Topology } from '../types/domain';
import { demoAlarms, demoCustomers, demoOltDetails, demoOlts, demoOnus, demoRadius, demoRx, demoTopology } from './demoData';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';

function token() {
  return localStorage.getItem('isp_access_token');
}

async function request<T>(path: string, fallback: T): Promise<T> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: token() ? { Authorization: `Bearer ${token()}` } : {},
    });
    if (!response.ok) return fallback;
    return (await response.json()) as T;
  } catch {
    return fallback;
  }
}

export const api = {
  onus: (status?: OnuStatus) => request<Onu[]>(`/onus${status ? `?status=${status}` : ''}`, status ? demoOnus.filter((onu) => onu.status === status) : demoOnus),
  crmConnections: () => request<Onu[]>('/crm/connections', demoOnus),
  customers: () => request<Customer[]>('/customers/map', demoCustomers),
  alarms: () => request<Alarm[]>('/alarms?status=open', demoAlarms),
  topology: () => request<Topology>('/fiber/topology', demoTopology),
  olts: () => request<Olt[]>('/olts', demoOlts),
  oltDetails: () => request<OltDetail[]>('/olts/details', Object.values(demoOltDetails)),
  oltDetail: (oltId: string) => request<OltDetail>(`/olts/${oltId}`, demoOltDetails[oltId] ?? demoOltDetails['olt-1']),
  rxHistory: (onuId: string) => request<RxPoint[]>(`/telemetry/onus/${onuId}/rx-history`, demoRx),
  lastRadiusSession: (username: string) => request<RadiusSession | null>(`/radius/users/${username}/last-session`, demoRadius),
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

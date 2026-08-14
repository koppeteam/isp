import { Alarm, Customer, Olt, OltDetail, Onu, OnuStatus, RadiusSession, RxPoint, Topology } from '../types/domain';
import { demoAlarms, demoCustomers, demoOltDetails, demoOlts, demoOnus, demoRadius, demoRx, demoTopology } from './demoData';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';
const USE_DEMO_DATA = import.meta.env.VITE_USE_DEMO_DATA === 'true';
const emptyTopology: Topology = { routes: [], splitters: [], jointBoxes: [] };

function token() {
  return localStorage.getItem('isp_access_token');
}

async function request<T>(path: string, fallback: T, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? 'GET').toString().toUpperCase();
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token() ? { Authorization: `Bearer ${token()}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      if (text) console.warn(`[api] ${path} -> ${response.status}: ${text}`);
      if (method !== 'GET') {
        throw new Error(`[api] ${path} failed: ${response.status} ${text}`);
      }
      return fallback;
    }
    return (await response.json()) as T;
  } catch (error) {
    console.warn(`[api] ${path} failed`, error);
    if (method !== 'GET') {
      throw error;
    }
    return fallback;
  }
}

export type TopologyDeviceType = 'olt' | 'splitter' | 'router' | 'onu';

export type TopologyDevice = {
  id: string;
  type: TopologyDeviceType;
  name: string;
  parentId?: string | null;
  customerId?: string | null;
  customer?: Customer;
  serialNumber?: string | null;
  model?: string | null;
  latitude: string;
  longitude: string;
  metadata?: Record<string, unknown>;
};

export type CreateTopologyDevicePayload = {
  type: TopologyDeviceType;
  name: string;
  parentId?: string | null;
  customerId?: string | null;
  serialNumber?: string | null;
  model?: string;
  latitude: number;
  longitude: number;
  metadata?: Record<string, unknown>;
};

export type CreateCustomerPayload = {
  accountNo: string;
  name: string;
  phone?: string;
  address?: string;
  latitude?: string;
  longitude?: string;
};

export type OnuSyncPayload = Array<{
  OnuState: Record<string, unknown>;
  onuInfo: Array<Record<string, unknown>>;
  onuDetails: Array<Record<string, unknown>>;
}>;

export const api = {
  onus: (status?: OnuStatus) => request<Onu[]>(`/onus${status ? `?status=${status}` : ''}`, USE_DEMO_DATA ? (status ? demoOnus.filter((onu) => onu.status === status) : demoOnus) : []),
  crmConnections: () => request<Onu[]>('/crm/connections', USE_DEMO_DATA ? demoOnus : []),
  users: () => request<Customer[]>('/customers', USE_DEMO_DATA ? demoCustomers : []),
  customersMap: () => request<Customer[]>('/customers/map', USE_DEMO_DATA ? demoCustomers : []),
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
  createCustomer: (payload: CreateCustomerPayload) => request<Customer>('/customers', {} as Customer, { method: 'POST', body: JSON.stringify(payload) }),
  updateCustomer: (id: string, payload: Partial<CreateCustomerPayload>) =>
    request<Customer>(`/customers/${encodeURIComponent(id)}`, {} as Customer, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteCustomer: (id: string) => request<{ removed: boolean }>(`/customers/${encodeURIComponent(id)}`, { removed: false }, { method: 'DELETE' }),
  linkCustomerToOnu: (customerId: string, serialNumber: string) =>
    request<{ customer: Customer }>(`/customers/${customerId}/link-onu`, { customer: {} as Customer }, { method: 'POST', body: JSON.stringify({ serialNumber }) }),
  topologyDevices: () => request<TopologyDevice[]>('/topology/devices', []),
  bootstrapSync: () => request<OnuSyncPayload>('/olts/bootstrap/sync', [], { cache: 'no-store' }),
  fetchLastSuccessful: () => request<OnuSyncPayload>('/olts/bootstrap/fetchLastSuccessful', [], { cache: 'no-store', headers: { Accept: 'application/json' } }),
  createTopologyDevice: (payload: CreateTopologyDevicePayload) =>
    request<TopologyDevice>('/topology/devices', {} as TopologyDevice, { method: 'POST', body: JSON.stringify(payload) }),
  updateTopologyDevice: (id: string, payload: Partial<CreateTopologyDevicePayload>) =>
    request<TopologyDevice>(`/topology/devices/${encodeURIComponent(id)}`, {} as TopologyDevice, { method: 'PATCH', body: JSON.stringify(payload) }),
  removeTopologyDevice: (id: string) => request<{ removed: boolean }>(`/topology/devices/${encodeURIComponent(id)}`, { removed: false }, { method: 'DELETE' }),
  syncOnuTopology: (response: unknown) => request<{ synced: number; devices: TopologyDevice[] }>('/topology/onu-sync', { synced: 0, devices: [] }, { method: 'POST', body: JSON.stringify({ response }) }),
  getDefaultMapView: () => request<{ lat: number; lng: number; zoom: number; mapView: 'satellite' | 'light' }>('/map/default-view', { lat: 14.6261, lng: 74.5889, zoom: 16, mapView: 'satellite' }),
  saveDefaultMapView: (payload: { lat: number; lng: number; zoom: number; mapView: 'satellite' | 'light' }) =>
    request<{ lat: number; lng: number; zoom: number; mapView: 'satellite' | 'light' }>('/map/default-view', payload, { method: 'PATCH', body: JSON.stringify(payload) }),
  onuDetails: () => request<OnuSyncPayload>('/onuDetails', []),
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

import { api } from '../lib/api';

export async function fetchDashboardMetrics() {
  const [onus, users, devices] = await Promise.all([api.onus(), api.users(), api.topologyDevices()]);
  return {
    onu: onus.length,
    up: onus.filter((o: any) => o.status === 'working').length,
    users: users.length,
    devices: devices.length,
  };
}

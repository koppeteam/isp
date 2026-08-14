import { createContext, useCallback, useContext, useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { api, type TopologyDevice as ApiTopologyDevice } from '../lib/api';
import type { Customer } from '../types/domain';

export type OnuState = {
  onuIndex: string;
  adminState: string;
  omccState: string;
  phaseState: string;
  serialNumber: string;
};

export type OnuInfo = {
  onuIndex: string;
  slot: number;
  pon: number;
  onu: number;
  model: string;
  profile: string;
  mode: string;
  serialNumber: string;
};

export type OnuDetails = {
  onuIndex: string;
  slot: number;
  pon: number;
  onu: number;
  opticalInfo: {
    alarm: string;
    piggybackDbaRptMode: string;
    rxOpticalLevelOnu: number;
    rxOpticalLevelOlt: number;
    lowerRxOpticalThreshold: string;
    upperRxOpticalThreshold: string;
    txOpticalLevel: number;
    lowerTxOpticalThreshold: string;
    upperTxOpticalThreshold: string;
    onuResponseTime: number;
    powerFeedVoltage: number;
    laserBiasCurrent: number;
    temperature: number;
  };
  distance: { distance: number };
};

export type SyncResponse = Array<{
  OnuState: Record<string, OnuState>;
  onuInfo: OnuInfo[];
  onuDetails: OnuDetails[];
}>;

export type DeviceType = 'olt' | 'splitter' | 'router' | 'onu';

export type User = {
  id: string;
  name: string;
  phone: string;
  accountNo: string;
  area?: string;
  serialNumber?: string;
};

export type Device = {
  id: string;
  type: DeviceType;
  name: string;
  lat: number;
  lng: number;
  parentId?: string;
  customerId?: string;
  serialNumber?: string;
  model?: string;
  metadata?: Record<string, unknown>;
};

type OuiDataContextValue = {
  bootstrapData: SyncResponse;
  setBootstrapData: Dispatch<SetStateAction<SyncResponse>>;
  onuStates: Record<string, OnuState>;
  onuInfo: OnuInfo[];
  onuDetails: OnuDetails[];
  users: User[];
  setUsers: Dispatch<SetStateAction<User[]>>;
  devices: Device[];
  setDevices: Dispatch<SetStateAction<Device[]>>;
  loading: boolean;
  refreshBootstrap: () => Promise<void>;
};

const OuiDataContext = createContext<OuiDataContextValue | undefined>(undefined);

function fromApiDevice(device: ApiTopologyDevice): Device {
  return {
    id: device.id,
    type: device.type,
    name: device.name,
    parentId: device.parentId ?? undefined,
    customerId: device.customerId ?? undefined,
    serialNumber: device.serialNumber ?? undefined,
    model: device.model ?? undefined,
    metadata: device.metadata,
    lat: Number(device.latitude),
    lng: Number(device.longitude),
  };
}

function findOnuStateForDevice(device: Device, payload?: SyncResponse[0]): OnuState | undefined {
  if (!payload) return undefined;
  const directIndex = payload.OnuState?.[device.name ?? ''];
  if (directIndex) return directIndex;
  if (!device.serialNumber) return undefined;
  return Object.values(payload.OnuState ?? {}).find((state) => state.serialNumber === device.serialNumber);
}

export function mergeBootstrapMetadata(device: Device, payload?: SyncResponse[0]): Device {
  if (!payload) return device;
  const state = findOnuStateForDevice(device, payload);
  const info = payload.onuInfo?.find((onu) => onu.serialNumber === device.serialNumber || onu.onuIndex === device.name);
  const detail = info ? payload.onuDetails?.find((onuDetail) => String(onuDetail.onuIndex) === String(info.onuIndex)) : undefined;
  return {
    ...device,
    metadata: {
      ...device.metadata,
      ...(info ? { onuInfo: info } : {}),
      ...(state ? { onuState: state } : {}),
      ...(detail ? { onuDetails: detail } : {}),
    },
  };
}

export function bootstrapOnuToDevice(onu: OnuInfo, index: number, payload?: SyncResponse[0]): Device {
  const state = payload?.OnuState?.[onu.onuIndex];
  const detail = payload?.onuDetails?.find((item) => String(item.onuIndex) === String(onu.onuIndex));
  return {
    id: `bootstrap-onu-${onu.onuIndex}`,
    type: 'onu',
    name: onu.onuIndex,
    serialNumber: onu.serialNumber,
    lat: 12.992 + index * 0.018,
    lng: 77.636 + index * 0.026,
    metadata: {
      onuInfo: onu,
      ...(state ? { onuState: state } : {}),
      ...(detail ? { onuDetails: detail } : {}),
    },
  };
}

export function isValidSyncPayloadRow(value: unknown): value is SyncResponse[0] {
  return (
    typeof value === 'object' &&
    value !== null &&
    ((value as any).OnuState === undefined || typeof (value as any).OnuState === 'object') &&
    Array.isArray((value as any).onuInfo) &&
    Array.isArray((value as any).onuDetails)
  );
}

function toUser(device: Customer): User {
  return {
    id: device.id,
    name: device.name,
    phone: device.phone ?? '',
    accountNo: device.accountNo,
    area: device.address ?? '',
    serialNumber: '',
  };
}

export function OuiDataProvider({ children }: { children: ReactNode }) {
  const [bootstrapData, setBootstrapData] = useState<SyncResponse>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshBootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const [bootstrapRows, topologyDevices, usersRows] = await Promise.all([
        api.bootstrapSync(),
        api.topologyDevices(),
        api.users(),
      ]);

      let payload = Array.isArray(bootstrapRows) ? bootstrapRows : [];
      const hasUsableBootstrapPayload = payload.some((row) => isValidSyncPayloadRow(row));
      if (!hasUsableBootstrapPayload) {
        const lastSuccessfulRows = await api.fetchLastSuccessful();
        payload = Array.isArray(lastSuccessfulRows) ? lastSuccessfulRows : [];
      }
      const bootPayload = payload[0] as SyncResponse[0] | undefined;
      if (bootPayload && isValidSyncPayloadRow(bootPayload)) {
        setBootstrapData(payload as SyncResponse);
      } else if (payload.length) {
        console.warn('Received invalid bootstrap sync payload, preserving previous bootstrap context.', payload);
      }

      const topology = (topologyDevices ?? []).map(fromApiDevice);
      const bootstrapOnus = (bootPayload?.onuInfo ?? []).map((onu, index) => bootstrapOnuToDevice(onu, index, bootPayload));

      setDevices((currentDevices) => {
        const baseDevices = topology.length ? topology : currentDevices;
        const devicesWithMetadata = baseDevices.map((device) => mergeBootstrapMetadata(device, bootPayload));

        const knownOnuKeys = new Set<string>();
        devicesWithMetadata
          .filter((device) => device.type === 'onu')
          .forEach((device) => {
            if (device.serialNumber) knownOnuKeys.add(`serial:${device.serialNumber}`);
            if (device.name) knownOnuKeys.add(`name:${device.name}`);
          });

        const newBootstrapOnus = bootstrapOnus.filter((bootstrapOnu) => {
          const serialKey = bootstrapOnu.serialNumber ? `serial:${bootstrapOnu.serialNumber}` : undefined;
          const nameKey = bootstrapOnu.name ? `name:${bootstrapOnu.name}` : undefined;
          return !(serialKey && knownOnuKeys.has(serialKey)) && !(nameKey && knownOnuKeys.has(nameKey));
        });

        const orderedDevices = [
          ...devicesWithMetadata.filter((device) => device.type !== 'onu'),
          ...devicesWithMetadata.filter((device) => device.type === 'onu'),
          ...newBootstrapOnus,
        ];
        return orderedDevices;
      });
      setUsers((usersRows ?? []).map(toUser));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  const onuStates = useMemo(
    () => Object.assign({}, ...bootstrapData.map((row) => row.OnuState ?? {})),
    [bootstrapData],
  );
  const onuInfo = useMemo(
    () => bootstrapData.flatMap((row) => row.onuInfo ?? []),
    [bootstrapData],
  );
  const onuDetails = useMemo(
    () => bootstrapData.flatMap((row) => row.onuDetails ?? []),
    [bootstrapData],
  );

  const value = useMemo<OuiDataContextValue>(
    () => ({
      bootstrapData,
      setBootstrapData,
      onuStates,
      onuInfo,
      onuDetails,
      users,
      setUsers,
      devices,
      setDevices,
      loading,
      refreshBootstrap,
    }),
    [bootstrapData, devices, loading, onuDetails, onuInfo, onuStates, refreshBootstrap, users],
  );

  return <OuiDataContext.Provider value={value}>{children}</OuiDataContext.Provider>;
}

export function useOuiData() {
  const context = useContext(OuiDataContext);
  if (!context) {
    throw new Error('useOuiData must be used inside OuiDataProvider');
  }
  return context;
}

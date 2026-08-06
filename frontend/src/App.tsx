import { Fragment, FormEvent, MouseEvent, useEffect, useMemo, useState, useRef } from 'react';
import { Cable, ChevronDown, ChevronUp, GitBranch, Link2, LocateFixed, MapPin, Network, Plus, RefreshCw, Router, Save, Table2, Trash2, UserRound } from 'lucide-react';
import { api } from './lib/api';
import { useOuiData, type Device, type DeviceType, type OnuDetails, type OnuInfo, type OnuState } from './contexts/OuiDataContext';
import type { TopologyDevice as ApiTopologyDevice } from './lib/api';

type SidebarView = 'map' | 'onu' | 'user' | 'link';

const globalMapBounds = { minLat: -90, maxLat: 90, minLng: -180, maxLng: 180 };

function isOnuUp(state?: OnuState) {
  return state?.adminState === 'enable' && state.omccState === 'enable' && state.phaseState === 'working';
}

function project(lat: number, lng: number, center: { lat: number; lng: number }, zoomLevel: number) {
  const bbox = mapBBox(center, zoomLevel);
  const x = ((lng - bbox.minLng) / (bbox.maxLng - bbox.minLng)) * 100;
  const y = (1 - (lat - bbox.minLat) / (bbox.maxLat - bbox.minLat)) * 100;
  return { x: Math.min(100, Math.max(0, x)), y: Math.min(100, Math.max(0, y)) };
}

function mapBBox(center: { lat: number; lng: number }, zoom: number) {
  const width = 120 / 2 ** (Math.max(1, zoom) - 1);
  const height = 70 / 2 ** (Math.max(1, zoom) - 1);
  const minLng = Math.max(globalMapBounds.minLng, center.lng - width / 2);
  const maxLng = Math.min(globalMapBounds.maxLng, center.lng + width / 2);
  const minLat = Math.max(globalMapBounds.minLat, center.lat - height / 2);
  const maxLat = Math.min(globalMapBounds.maxLat, center.lat + height / 2);
  return { minLat, minLng, maxLat, maxLng };
}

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

export default function App() {
  const { bootstrapData, onuStates, onuInfo, onuDetails, users, setUsers, devices, setDevices, loading, refreshBootstrap } = useOuiData();
  const [selectedId, setSelectedId] = useState<string>();
  const [sidebarView, setSidebarView] = useState<SidebarView>('map');
  const [mapPick, setMapPick] = useState<{ lat: number; lng: number }>();
  const [mapCenter, setMapCenter] = useState({ lat: 14.6261, lng: 74.5889 });
  const [zoom, setZoom] = useState(16);
  const [mapView, setMapView] = useState<'satellite' | 'light'>('satellite');
  const [mapSearch, setMapSearch] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [mapUrl, setMapUrl] = useState('');
  const [parsedUrlCoords, setParsedUrlCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [onuSearch, setOnuSearch] = useState('');
  const [onuSortKey, setOnuSortKey] = useState<'name' | 'serial' | 'status' | 'user'>('name');
  const [onuSortDirection, setOnuSortDirection] = useState<'asc' | 'desc'>('asc');
  const panState = useRef<null | { startX: number; startY: number; startLat: number; startLng: number; startCenter: { lat: number; lng: number } }>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draftDeviceType, setDraftDeviceType] = useState<DeviceType | ''>('');
  const [notice, setNotice] = useState<string>('');
  const [dirtyDevices, setDirtyDevices] = useState<Record<string, boolean>>({});
  const originalPositions = useRef<Record<string, { lat: number; lng: number }>>({});
  const [isAddDeviceOpen, setIsAddDeviceOpen] = useState(false);
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [isCreateLinkOpen, setIsCreateLinkOpen] = useState(false);

  const selectedDevice = devices.find((device) => device.id === selectedId);
  const selectedMetadataDetails = selectedDevice?.metadata?.onuDetails as OnuDetails | undefined;

  function getDeviceOnuState(device?: Device): OnuState | undefined {
    if (!device) return undefined;
    if (device.serialNumber) {
      const bySerial = Object.values(onuStates).find((state) => state.serialNumber === device.serialNumber);
      if (bySerial) return bySerial;
    }
    const metadataState = device.metadata?.onuState as OnuState | undefined;
    if (metadataState) return metadataState;
    const byName = device.name ? onuStates[device.name] : undefined;
    if (byName) return byName;
    const byId = device.id ? onuStates[device.id] : undefined;
    if (byId) return byId;
    return undefined;
  }

  function getDeviceOnuDetails(device?: Device): OnuDetails | undefined {
    if (!device) return undefined;
    const metadata = device.metadata?.onuDetails as OnuDetails | undefined;
    if (metadata) return metadata;

    const metadataInfo = device.metadata?.onuInfo as OnuInfo | undefined;
    if (metadataInfo?.onuIndex) {
      const detail = onuDetails.find((detail) => String(detail.onuIndex) === String(metadataInfo.onuIndex));
      if (detail) return detail;
    }

    if (device.serialNumber) {
      const info = onuInfo.find((onu) => onu.serialNumber === device.serialNumber);
      if (info) {
        const detail = onuDetails.find((detail) => String(detail.onuIndex) === String(info.onuIndex));
        if (detail) return detail;
      }
    }

    const lookupIndex = metadataInfo?.onuIndex ?? device.name;
    return lookupIndex ? onuDetails.find((detail) => String(detail.onuIndex) === String(lookupIndex)) : undefined;
  }

  const selectedDetails = getDeviceOnuDetails(selectedDevice) ?? selectedMetadataDetails;
  const selectedUser = users.find((user) => user.id === selectedDevice?.customerId || user.serialNumber === selectedDevice?.serialNumber);
  const selectedState = getDeviceOnuState(selectedDevice);

  function selectDevice(deviceId: string, centerMap = true) {
    const device = devices.find((d) => d.id === deviceId);
    if (!device) {
      setSelectedId(deviceId);
      return;
    }
    setSelectedId(deviceId);
    if (centerMap) {
      setMapCenter({ lat: device.lat, lng: device.lng });
    }
  }

  const sortedOnuDevices = useMemo(() => {
    const onus = devices.filter((device) => device.type === 'onu');
    const normalizedQuery = onuSearch.trim().toLowerCase();
    const filtered = normalizedQuery
      ? onus.filter((device) => {
          const user = users.find((user) => user.id === device.customerId || user.serialNumber === device.serialNumber);
          const text = `${device.name ?? ''} ${device.serialNumber ?? ''} ${user?.name ?? ''}`.toLowerCase();
          return text.includes(normalizedQuery);
        })
      : onus;
    return [...filtered].sort((a, b) => {
      const value = (device: typeof a) => {
        if (onuSortKey === 'serial') return device.serialNumber ?? '';
        if (onuSortKey === 'status') return isOnuUp(getDeviceOnuState(device)) ? 'up' : 'down';
        if (onuSortKey === 'user') return users.find((user) => user.id === device.customerId || user.serialNumber === device.serialNumber)?.name ?? '';
        return device.name ?? '';
      };
      const left = value(a).toString().toLowerCase();
      const right = value(b).toString().toLowerCase();
      if (left === right) return 0;
      return onuSortDirection === 'asc' ? (left < right ? -1 : 1) : left < right ? 1 : -1;
    });
  }, [devices, onuSearch, onuSortKey, onuSortDirection, onuStates, users]);

  const [expandedOnuId, setExpandedOnuId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!loading && !bootstrapData.length && !devices.length) {
      void refreshBootstrap();
    }
  }, [bootstrapData.length, devices.length, loading, refreshBootstrap]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const counts = useMemo(() => {
    const onuDevices = devices.filter((device) => device.type === 'onu');
    const actualDevices = devices.filter((device) => !isTemporaryBootstrapDevice(device.id));
    return {
      onu: onuDevices.length,
      up: onuDevices.filter((device) => isOnuUp(getDeviceOnuState(device))).length,
      users: users.length,
      devices: actualDevices.length,
    };
  }, [devices, onuStates, users.length]);

  type PolylineProps = {
    positions: Array<[number, number]>;
    color?: string;
    center: { lat: number; lng: number };
    zoom: number;
  };

  function Polyline({ positions, color = 'green', center, zoom }: PolylineProps) {
    if (positions.length < 2) return null;
    const points = positions
      .map(([lat, lng]) => {
        const point = project(lat, lng, center, zoom);
        return `${point.x},${point.y}`;
      })
      .join(' ');
    return <polyline points={points} fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />;
  }

  const clusteredMarkers = useMemo(() => {
    const groups: Array<{ devices: Device[]; x: number; y: number }> = [];
    const threshold = 4;
    // cluster across all devices on the map (include unlinked devices)
    devices.forEach((device) => {
      const point = project(device.lat, device.lng, mapCenter, zoom);
      const group = groups.find((candidate) => Math.hypot(candidate.x - point.x, candidate.y - point.y) < threshold);
      if (group) {
        group.devices.push(device);
        group.x = (group.x * (group.devices.length - 1) + point.x) / group.devices.length;
        group.y = (group.y * (group.devices.length - 1) + point.y) / group.devices.length;
      } else {
        groups.push({ devices: [device], x: point.x, y: point.y });
      }
    });
    return groups;
  }, [devices, mapCenter, zoom]);

  const parentOptions = useMemo(() => devices.filter((device) => device.id !== selectedDevice?.id && device.type !== 'onu'), [devices, selectedDevice?.id]);
  // parent candidates should be non-ONU devices
  const addDeviceParentOptions = useMemo(() => devices.filter((device) => device.type !== 'onu'), [devices]);

  async function syncOnu() {
    await refreshBootstrap();
    setNotice('Bootstrap sync refreshed');
  }

  async function addUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const serialNumber = String(form.get('serialNumber') ?? '');
    const name = String(form.get('name') ?? '').trim();
    const phone = String(form.get('phone') ?? '').trim();
    const accountNo = String(form.get('accountNo') ?? '').trim();
    const runtimeCrypto = typeof globalThis !== 'undefined' ? (globalThis as any).crypto : undefined;
    const fallbackUser = {
      id: runtimeCrypto?.randomUUID ? runtimeCrypto.randomUUID() : `user-${Date.now()}`,
      name,
      phone,
      accountNo,
      serialNumber,
    };
    const customer = await api.createCustomer({
      name: fallbackUser.name,
      phone: fallbackUser.phone,
      accountNo: fallbackUser.accountNo,
      latitude: mapPick?.lat.toFixed(7),
      longitude: mapPick?.lng.toFixed(7),
    });
    if (customer.id) {
      await api.linkCustomerToOnu(customer.id, serialNumber);
      setUsers((current) => [...current, { ...fallbackUser, id: customer.id }]);
      setDevices((current) => current.map((device) => (device.serialNumber === serialNumber ? { ...device, customerId: customer.id } : device)));
    } else {
      setUsers((current) => [...current, fallbackUser]);
    }
    event.currentTarget.reset();
    setIsCreateUserOpen(false);
    setNotice(`User ${name || 'created'} and linked to ${serialNumber || 'the selected ONU'}`);
  }

  function findOnuDeviceBySerial(serialNumber: string) {
    return devices.find((device) => device.type === 'onu' && device.serialNumber === serialNumber);
  }

  async function addDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const type = String(form.get('type')) as DeviceType;
    const name = String(form.get('name') || type.toUpperCase()).trim();
    const serialNumber = String(form.get('serialNumber') || '').trim();
    const payload = {
      type,
      name,
      parentId: String(form.get('parentId') || '') || undefined,
      serialNumber: serialNumber || undefined,
      latitude: Number(form.get('lat') || mapPick?.lat || 12.9716),
      longitude: Number(form.get('lng') || mapPick?.lng || 77.5946),
    };

    if (type === 'onu') {
      if (!serialNumber) {
        setNotice('Select an ONU serial number from sync data');
        return;
      }
      const existingOnu = findOnuDeviceBySerial(serialNumber);
      if (!existingOnu) {
        setNotice('ONU serial not found in synced ONUs; choose a synced ONU.');
        return;
      }
      if (isTemporaryBootstrapDevice(existingOnu.id)) {
        try {
          const persisted = await persistBootstrapDevice(existingOnu, {
            parentId: payload.parentId,
            latitude: payload.latitude,
            longitude: payload.longitude,
          });
          setSelectedId(persisted.id);
          setIsAddDeviceOpen(false);
          setNotice(`Selected existing ONU ${serialNumber} from sync`);
          return;
        } catch (error) {
          console.error(error);
          setNotice('Failed to persist synced ONU. Please try again.');
          return;
        }
      }
      try {
        const saved = await api.updateTopologyDevice(existingOnu.id, {
          parentId: payload.parentId ?? null,
          latitude: payload.latitude,
          longitude: payload.longitude,
        });
        setDevices((current) =>
          current.map((device) =>
            device.id === existingOnu.id
              ? {
                  ...device,
                  parentId: saved.id ? saved.parentId ?? undefined : payload.parentId,
                  lat: saved.id ? Number(saved.latitude) : payload.latitude,
                  lng: saved.id ? Number(saved.longitude) : payload.longitude,
                }
              : device,
          ),
        );
        setSelectedId(existingOnu.id);
        setIsAddDeviceOpen(false);
        setNotice(`Selected existing ONU ${serialNumber} from sync`);
      } catch (error) {
        console.error(error);
        setNotice('Failed to update synced ONU location.');
      }
      return;
    }

    try {
      const saved = await api.createTopologyDevice(payload);
      if (!saved.id) {
        throw new Error('Device creation failed');
      }
      setDevices((current) => [...current, fromApiDevice(saved)]);
      setSelectedId(saved.id);
      event.currentTarget.reset();
      setIsAddDeviceOpen(false);
      setNotice(`${payload.name} added to the map`);
    } catch (error) {
      console.error(error);
      setNotice('Failed to add device. Please try again.');
    }
  }

  function isTemporaryBootstrapDevice(deviceId: string) {
    return deviceId.startsWith('bootstrap-onu-');
  }

  async function persistBootstrapDevice(device: Device, override?: Partial<{ name: string; parentId?: string; serialNumber?: string; latitude: number; longitude: number }>) {
    const payload = {
      type: device.type,
      name: override?.name ?? device.name,
      parentId: override?.parentId ?? device.parentId,
      serialNumber: override?.serialNumber ?? device.serialNumber,
      latitude: override?.latitude ?? device.lat,
      longitude: override?.longitude ?? device.lng,
    };
    const saved = await api.createTopologyDevice(payload);
    if (!saved.id) throw new Error('Failed to persist imported device');
    const persisted = fromApiDevice(saved);
    setDevices((current) => current.map((entry) => (entry.id === device.id ? persisted : entry)));
    if (selectedId === device.id) {
      setSelectedId(persisted.id);
    }
    return persisted;
  }

  async function updateSelected(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDevice) return;
    const form = new FormData(event.currentTarget);
    const serialNumber = String(form.get('serialNumber') || '');
    const userId = String(form.get('userId') || '');
    const payload = {
      parentId: String(form.get('parentId') || '') || null,
      customerId: userId || null,
      serialNumber: serialNumber || null,
      latitude: Number(form.get('lat')),
      longitude: Number(form.get('lng')),
    };
    let deviceToUpdate = selectedDevice;
    if (isTemporaryBootstrapDevice(selectedDevice.id)) {
      deviceToUpdate = await persistBootstrapDevice(selectedDevice, {
        parentId: payload.parentId ?? undefined,
        serialNumber: payload.serialNumber ?? undefined,
        latitude: payload.latitude,
        longitude: payload.longitude,
      });
    }
    const saved = await api.updateTopologyDevice(deviceToUpdate.id, payload);
    setDevices((current) =>
      current.map((device) =>
        device.id === deviceToUpdate.id
          ? {
              ...device,
              parentId: saved.id ? saved.parentId ?? undefined : payload.parentId ?? undefined,
              customerId: saved.id ? saved.customerId ?? undefined : payload.customerId ?? undefined,
              serialNumber: saved.id ? saved.serialNumber ?? undefined : payload.serialNumber ?? undefined,
              metadata: saved.id ? saved.metadata : device.metadata,
              lat: saved.id ? Number(saved.latitude) : payload.latitude,
              lng: saved.id ? Number(saved.longitude) : payload.longitude,
            }
          : device,
      ),
    );
    if (userId && serialNumber) {
      setUsers((current) => current.map((user) => (user.id === userId ? { ...user, serialNumber } : user)));
      await api.linkCustomerToOnu(userId, serialNumber);
    }
    setNotice('Location and parent link updated');
  }

  async function linkUserToOnu(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const userId = String(form.get('userId') || '');
    const deviceId = String(form.get('deviceId') || '');
    if (!userId || !deviceId) return;

    let deviceToUpdate = devices.find((device) => device.id === deviceId);
    if (!deviceToUpdate) return;
    if (isTemporaryBootstrapDevice(deviceId)) {
      deviceToUpdate = await persistBootstrapDevice(deviceToUpdate);
    }

    const serialNumber = deviceToUpdate.serialNumber ?? '';
    const payload = {
      parentId: null,
      customerId: userId || null,
      serialNumber: serialNumber || null,
      latitude: Number(form.get('lat')),
      longitude: Number(form.get('lng')),
    };
    const saved = await api.updateTopologyDevice(deviceToUpdate.id, payload);
    setDevices((current) =>
      current.map((device) =>
        device.id === deviceToUpdate.id
          ? {
              ...device,
              customerId: saved.id ? saved.customerId ?? undefined : payload.customerId ?? undefined,
              serialNumber: saved.id ? saved.serialNumber ?? undefined : payload.serialNumber ?? undefined,
              lat: saved.id ? Number(saved.latitude) : payload.latitude,
              lng: saved.id ? Number(saved.longitude) : payload.longitude,
            }
          : device,
      ),
    );
    const user = users.find((entry) => entry.id === userId);
    if (user && serialNumber) {
      setUsers((current) => current.map((entry) => (entry.id === userId ? { ...entry, serialNumber } : entry)));
      await api.linkCustomerToOnu(userId, serialNumber);
    }
    setIsCreateLinkOpen(false);
    setNotice(`${user?.name ?? 'User'} linked to the selected ONU`);
  }

  function handleMapSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = mapSearch.trim();
    const lower = query.toLowerCase();
    const regionMap: Record<string, { lat: number; lng: number }> = {
      bangalore: { lat: 12.9716, lng: 77.5946 },
      usa: { lat: 38.0, lng: -97.0 },
      mumbai: { lat: 19.076, lng: 72.8777 },
      delhi: { lat: 28.6139, lng: 77.2090 },
      london: { lat: 51.5074, lng: -0.1278 },
      singapore: { lat: 1.3521, lng: 103.8198 },
    };
    if (regionMap[lower]) {
      setMapCenter(regionMap[lower]);
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    const match = query.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (match) {
      setMapCenter({ lat: Number(match[1]), lng: Number(match[2]) });
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    // free-text geocoding using Nominatim
    setSearchLoading(true);
    setSearchResults([]);
    setShowSearchResults(true);
    void fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(query)}`, {
      headers: { Accept: 'application/json' },
    })
      .then((res) => res.json())
      .then((rows) => setSearchResults(Array.isArray(rows) ? rows : []))
      .catch(() => setSearchResults([]))
      .finally(() => setSearchLoading(false));
  }

  function centerOnResult(result: any) {
    const lat = Number(result.lat);
    const lon = Number(result.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    setMapCenter({ lat, lng: lon });
    if (selectedId) {
      setMapPick({ lat, lng: lon });
      setNotice('Move target set for selected ONU. Click Move selected here.');
    }
    setShowSearchResults(false);
  }

  function addDeviceAtResult(result: any) {
    const lat = Number(result.lat);
    const lon = Number(result.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    // if an existing device already exists nearby, select it instead of creating a new one
    const nearby = devices.find((d) => {
      const p = project(d.lat, d.lng, mapCenter, zoom);
      const qx = project(lat, lon, mapCenter, zoom).x;
      const qy = project(lat, lon, mapCenter, zoom).y;
      return Math.hypot(p.x - qx, p.y - qy) < 3;
    });
    if (nearby) {
      setSelectedId(nearby.id);
      setShowSearchResults(false);
      setNotice('Selected existing device at location');
      return;
    }
    setMapPick({ lat, lng: lon });
    setIsAddDeviceOpen(true);
    setShowSearchResults(false);
  }

  function parseMapUrlCandidate(url: string) {
    try {
      const normalized = String(url).trim();
      if (!normalized) return null;
      // @lat,lng pattern used by Google Maps
      const atMatch = normalized.match(/@(-?\d+\.?\d*),(-?\d+\.?\d*)/);
      if (atMatch) return { lat: Number(atMatch[1]), lng: Number(atMatch[2]) };
      // #map=zoom/lat/lon pattern used by OSM
      const mapMatch = normalized.match(/#map=\d+\/(-?\d+\.?\d*)\/(-?\d+\.?\d*)/);
      if (mapMatch) return { lat: Number(mapMatch[1]), lng: Number(mapMatch[2]) };
      // mlat/mlon query params (OSM)
      const mlatMatch = normalized.match(/[?&]mlat=(-?\d+\.?\d*)&?[^#]*[?&]mlon=(-?\d+\.?\d*)/);
      if (mlatMatch) return { lat: Number(mlatMatch[1]), lng: Number(mlatMatch[2]) };
      const mlatMatch2 = normalized.match(/mlat=(-?\d+\.?\d*)/);
      const mlonMatch2 = normalized.match(/mlon=(-?\d+\.?\d*)/);
      if (mlatMatch2 && mlonMatch2) return { lat: Number(mlatMatch2[1]), lng: Number(mlonMatch2[1]) };
      // q=lat,lng or ?q=lat,lng (google maps queries)
      const qMatch = normalized.match(/[?&]q=(-?\d+\.?\d*),(-?\d+\.?\d*)/);
      if (qMatch) return { lat: Number(qMatch[1]), lng: Number(qMatch[2]) };
      // fallback: plain lat,lng in the string
      const coordMatch = normalized.match(/(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)/);
      if (coordMatch) return { lat: Number(coordMatch[1]), lng: Number(coordMatch[2]) };
      return null;
    } catch {
      return null;
    }
  }

  async function handleMapUrlSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let coords = parseMapUrlCandidate(mapUrl);
    if (!coords) {
      // try resolving short URLs via backend
      try {
        const apiBase = (import.meta.env.VITE_API_BASE_URL as string) ?? 'http://localhost:4000/api/v1';
        const resp = await fetch(`${apiBase}/geo/resolve?url=${encodeURIComponent(mapUrl)}`);
        const json = await resp.json();
        if (json?.url) {
          coords = parseMapUrlCandidate(json.url as string);
        }
      } catch {
        // ignore
      }
    }
    if (!coords) {
      setNotice('Unable to parse coordinates from URL');
      setParsedUrlCoords(null);
      return;
    }
    setParsedUrlCoords(coords);
    setMapCenter(coords);
    setNotice('Map centered from URL');
  }

  function addDeviceAtParsedUrl() {
    if (!parsedUrlCoords) return;
    const { lat, lng } = parsedUrlCoords;
    const nearby = devices.find((d) => {
      const p = project(d.lat, d.lng, mapCenter, zoom);
      const qx = project(lat, lng, mapCenter, zoom).x;
      const qy = project(lat, lng, mapCenter, zoom).y;
      return Math.hypot(p.x - qx, p.y - qy) < 3;
    });
    if (nearby) {
      setSelectedId(nearby.id);
      setNotice('Selected existing device at parsed location');
      return;
    }
    setMapPick(parsedUrlCoords);
    setIsAddDeviceOpen(true);
  }

  function handleViewportMouseDown(event: MouseEvent<HTMLDivElement>) {
    if (draggingId) return;
    const rect = (event.currentTarget as HTMLDivElement).getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const bbox = mapBBox(mapCenter, zoom);
    const startLat = bbox.maxLat - y * (bbox.maxLat - bbox.minLat);
    const startLng = bbox.minLng + x * (bbox.maxLng - bbox.minLng);
    panState.current = { startX: x, startY: y, startLat, startLng, startCenter: { ...mapCenter } };
  }

  function handleViewportMouseMove(event: MouseEvent<HTMLDivElement>) {
    if (!panState.current) return;
    const rect = (event.currentTarget as HTMLDivElement).getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const bbox = mapBBox(panState.current.startCenter, zoom);
    const latNow = bbox.maxLat - y * (bbox.maxLat - bbox.minLat);
    const lngNow = bbox.minLng + x * (bbox.maxLng - bbox.minLng);
    const deltaLat = panState.current.startLat - latNow;
    const deltaLng = panState.current.startLng - lngNow;
    const nextCenter = {
      lat: Math.max(globalMapBounds.minLat, Math.min(globalMapBounds.maxLat, panState.current.startCenter.lat + deltaLat)),
      lng: Math.max(globalMapBounds.minLng, Math.min(globalMapBounds.maxLng, panState.current.startCenter.lng + deltaLng)),
    };
    setMapCenter(nextCenter);
  }

  function handleViewportMouseUp() {
    panState.current = null;
  }

  async function handleLocateCurrent() {
    const browserNavigator = typeof globalThis !== 'undefined' ? (globalThis as any).navigator : undefined;
    if (!browserNavigator?.geolocation) {
      setNotice('Geolocation is not available in this browser.');
      return;
    }
    browserNavigator.geolocation.getCurrentPosition(
      (position: GeolocationPosition) => setMapCenter({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => setNotice('Unable to get current location'),
    );
  }

  function viewportPointToLatLng(x: number, y: number) {
    const bbox = mapBBox(mapCenter, zoom);
    return {
      lat: bbox.maxLat - y * (bbox.maxLat - bbox.minLat),
      lng: bbox.minLng + x * (bbox.maxLng - bbox.minLng),
    };
  }

  function selectNearbyDevice(target: { lat: number; lng: number }) {
    const threshold = 2.5;
    return devices.find((d) => {
      const p = project(d.lat, d.lng, mapCenter, zoom);
      const qx = project(target.lat, target.lng, mapCenter, zoom).x;
      const qy = project(target.lat, target.lng, mapCenter, zoom).y;
      return Math.hypot(p.x - qx, p.y - qy) < threshold;
    });
  }

  function moveSelectedToPick() {
    if (!selectedDevice) {
      setNotice('Select a device first to move it.');
      return;
    }
    if (!mapPick) {
      setNotice('Click the map to choose a move target first.');
      return;
    }
    setDevices((current) =>
      current.map((device) =>
        device.id === selectedDevice.id ? { ...device, lat: mapPick.lat, lng: mapPick.lng } : device,
      ),
    );
    setDirtyDevices((cur) => ({ ...cur, [selectedDevice.id]: true }));
    setNotice(`${selectedDevice.type.toUpperCase()} moved to the picked location`);
  }

  function handleMapClick(event: MouseEvent<HTMLDivElement>) {
    if (draggingId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const nextPoint = viewportPointToLatLng(x, y);
    const nearby = selectNearbyDevice(nextPoint);
    if (nearby) {
      selectDevice(nearby.id);
      return;
    }
    setMapPick(nextPoint);
    if (!selectedDevice) {
      setIsAddDeviceOpen(true);
    }
  }

  function handleMapDoubleClick(event: MouseEvent<HTMLDivElement>) {
    if (draggingId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const nextPoint = viewportPointToLatLng(x, y);
    const nearby = selectNearbyDevice(nextPoint);
    if (nearby) {
      selectDevice(nearby.id);
      return;
    }
    setMapPick(nextPoint);
    if (!selectedDevice) {
      setIsAddDeviceOpen(true);
    }
  }

  function handleMapContextMenu(event: MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    if (draggingId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const nextPoint = viewportPointToLatLng(x, y);
    const nearby = selectNearbyDevice(nextPoint);
    if (nearby) {
      selectDevice(nearby.id);
      return;
    }
    setMapPick(nextPoint);
    if (!selectedDevice) {
      setIsAddDeviceOpen(true);
    }
  }

  function handleMarkerPointerDown(deviceId: string, event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    selectDevice(deviceId, false);
    setDraggingId(deviceId);
    setDevices((current) => {
      if (originalPositions.current[deviceId]) return current;
      const device = current.find((entry) => entry.id === deviceId);
      if (!device) return current;
      originalPositions.current[deviceId] = { lat: device.lat, lng: device.lng };
      return current;
    });
  }

  function handleMarkerPointerMove(event: MouseEvent<HTMLDivElement>) {
    if (!draggingId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const next = {
      lat: globalMapBounds.maxLat - y * (globalMapBounds.maxLat - globalMapBounds.minLat),
      lng: globalMapBounds.minLng + x * (globalMapBounds.maxLng - globalMapBounds.minLng),
    };
    setDevices((current) => current.map((device) => (device.id === draggingId ? { ...device, lat: next.lat, lng: next.lng } : device)));
  }

  async function handleMarkerPointerUp() {
    if (!draggingId) return;
    const device = devices.find((entry) => entry.id === draggingId);
    setDraggingId(null);
    if (device) {
      setDirtyDevices((cur) => ({ ...cur, [device.id]: true }));
      await saveDevicePosition(device.id);
    }
  }

  async function saveDevicePosition(deviceId: string) {
    const device = devices.find((d) => d.id === deviceId);
    if (!device) return;
    setNotice('Saving position...');
    const saved = await api.updateTopologyDevice(device.id, { latitude: device.lat, longitude: device.lng });
    if (saved.id) {
      setDirtyDevices((cur) => { const next = { ...cur }; delete next[deviceId]; return next; });
      setNotice('Position saved');
    } else {
      setNotice('Save failed');
    }
  }

  async function saveAllPositions() {
    const ids = Object.keys(dirtyDevices);
    if (!ids.length) return setNotice('No changes to save');
    setNotice('Saving all positions...');
    for (const id of ids) {
      const device = devices.find((d) => d.id === id);
      if (!device) continue;
      const saved = await api.updateTopologyDevice(device.id, { latitude: device.lat, longitude: device.lng });
      if (saved.id) {
        setDirtyDevices((cur) => { const next = { ...cur }; delete next[id]; return next; });
        delete originalPositions.current[id];
      }
    }
    setNotice('All saves complete');
  }

  function resetMarkerPosition(deviceId: string) {
    const original = originalPositions.current[deviceId];
    if (!original) return;
    setDevices((current) => current.map((device) => (device.id === deviceId ? { ...device, lat: original.lat, lng: original.lng } : device)));
    setDirtyDevices((cur) => {
      const next = { ...cur };
      delete next[deviceId];
      return next;
    });
    delete originalPositions.current[deviceId];
    setNotice('Marker reset to default position');
  }

  function resetAllMarkerPositions() {
    setDevices((current) => current.map((device) => {
      const original = originalPositions.current[device.id];
      return original ? { ...device, lat: original.lat, lng: original.lng } : device;
    }));
    setDirtyDevices({});
    originalPositions.current = {};
    setNotice('All moved markers reset to default positions');
  }

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="brand-block">
          <span>OUI Control</span>
          <h2>Operations</h2>
        </div>
        <nav className="sidebar-nav" aria-label="Sidebar navigation">
          {[
            { key: 'map', label: 'MAP', icon: <MapPin size={18} /> },
            { key: 'onu', label: 'ONU', icon: <Cable size={18} /> },
            { key: 'user', label: 'USER', icon: <UserRound size={18} /> },
            { key: 'link', label: 'LINK', icon: <Link2 size={18} /> },
          ].map((item) => (
            <button key={item.key} className={sidebarView === item.key ? 'active' : ''} onClick={() => setSidebarView(item.key as SidebarView)}>
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-summary">
          <strong>{counts.onu}</strong>
          <span>Active ONUs</span>
        </div>
      </aside>

      <main className="topology-app">
        <section className="map-stage">
          <header className="command-bar">
            <div>
              <span>Manage topology</span>
              <h1>ONU network map</h1>
            </div>
            <div className="action-group">
              <button className="secondary-button" onClick={() => { setMapPick(undefined); setIsAddDeviceOpen(true); }}>
                <Plus size={16} /> Add device
              </button>
              <button className="sync-button" onClick={syncOnu}>
                <RefreshCw size={17} /> Sync ONU
              </button>
            </div>
          </header>

          <div className="stats-strip">
            <strong>{counts.onu}<span>ONUs</span></strong>
            <strong>{counts.up}<span>Working</span></strong>
            <strong>{counts.users}<span>Users</span></strong>
            <strong>{counts.devices}<span>Devices</span></strong>
          </div>

          <div className="map-canvas" onMouseMove={handleMarkerPointerMove} onMouseUp={handleMarkerPointerUp} onMouseLeave={handleMarkerPointerUp}>
            <div className="map-toolbar">
              <form className="map-search" onSubmit={handleMapSearch}>
                <input type="text" value={mapSearch} onChange={(event) => setMapSearch(event.target.value)} placeholder="Search region or lat,lng" />
                <button type="submit">Search</button>
              </form>
              <form className="map-url" onSubmit={handleMapUrlSubmit}>
                <input type="text" value={mapUrl} onChange={(e) => setMapUrl(e.target.value)} placeholder="Paste map URL or lat,lng" />
                <button type="submit">Parse URL</button>
                {parsedUrlCoords && (
                  <div className="parsed-coords">
                    <small>{parsedUrlCoords.lat.toFixed(6)}, {parsedUrlCoords.lng.toFixed(6)}</small>
                    <button type="button" onClick={addDeviceAtParsedUrl}>Add device here</button>
                  </div>
                )}
              </form>
              {showSearchResults && (
                <div className="search-results">
                  {searchLoading && <div className="search-loading">Searching...</div>}
                  {!searchLoading && searchResults.length === 0 && <div className="search-empty">No results</div>}
                  {!searchLoading && searchResults.map((res) => (
                    <div key={`${res.place_id}-${res.lat}-${res.lon}`} className="search-item">
                      <div className="search-title">{res.display_name}</div>
                      <div className="search-actions">
                        <button type="button" onClick={() => centerOnResult(res)}>Center</button>
                        <button type="button" onClick={() => addDeviceAtResult(res)}>Add device here</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="zoom-controls" role="group" aria-label="Zoom controls">
                <button type="button" onClick={(event) => { event.stopPropagation(); setZoom((current) => Math.min(20, current + 1)); }}><ChevronUp size={16} /></button>
                <button type="button" onClick={(event) => { event.stopPropagation(); setZoom((current) => Math.max(1, current - 1)); }}><ChevronDown size={16} /></button>
                <button type="button" onClick={(event) => { event.stopPropagation(); handleLocateCurrent(); }}><LocateFixed size={16} /></button>
              </div>
              <div className="map-view-toggle">
                <button type="button" className={mapView === 'satellite' ? 'active' : ''} onClick={() => setMapView('satellite')}>Satellite</button>
                <button type="button" className={mapView === 'light' ? 'active' : ''} onClick={() => setMapView('light')}>Light</button>
              </div>
              {selectedDevice && mapPick && (
                <div className="map-move-panel">
                  <span>Move {selectedDevice.type.toUpperCase()} to picked target</span>
                  <div className="move-actions">
                    <button type="button" className="secondary-button" onClick={moveSelectedToPick}>Move selected here</button>
                    <button type="button" className="ghost-button" onClick={() => setMapPick(undefined)}>Clear target</button>
                  </div>
                </div>
              )}
              <div className="zoom-presets">
                <button type="button" onClick={() => setZoom(2)}>Nation</button>
                <button type="button" onClick={() => setZoom(5)}>Taluk</button>
                <button type="button" onClick={() => setZoom(8)}>District</button>
                <button type="button" onClick={() => setZoom(16)}>Local</button>
              </div>
              <div className="zoom-label">Zoom: {zoom}</div>
            </div>
            <div className="map-viewport" onMouseDown={handleViewportMouseDown} onMouseMove={handleViewportMouseMove} onMouseUp={handleViewportMouseUp} onMouseLeave={handleViewportMouseUp} onClick={handleMapClick} onDoubleClick={handleMapDoubleClick} onContextMenu={handleMapContextMenu}>
                <iframe
                  title="Topology satellite map"
                  src={mapView === 'satellite'
                    ? `https://maps.google.com/maps?q=${mapCenter.lat},${mapCenter.lng}&z=${zoom}&t=k&output=embed`
                    : `https://maps.google.com/maps?q=${mapCenter.lat},${mapCenter.lng}&z=${zoom}&t=m&output=embed`
                  }
                />
                <svg className="link-layer" viewBox="0 0 100 100" preserveAspectRatio="none">
                {devices.map((child) => {
                  const parent = devices.find((device) => device.id === child.parentId);
                  if (!parent) return null;
                  return <Polyline key={`${parent.id}-${child.id}`} positions={[[parent.lat, parent.lng], [child.lat, child.lng]]} color="green" center={mapCenter} zoom={zoom} />;
                })}
              </svg>
              {clusteredMarkers.map((cluster) => {
                if (cluster.devices.length > 1) {
                  return (
                    <button
                      key={`cluster-${cluster.devices.map((device) => device.id).join('-')}`}
                      className="map-cluster"
                      style={{ left: `${cluster.x}%`, top: `${cluster.y}%` }}
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        selectDevice(cluster.devices[0].id);
                      }}
                    >
                      <span>{cluster.devices.length}</span>
                    </button>
                  );
                }
                const device = cluster.devices[0];
                const up = device.type !== 'onu' || isOnuUp(getDeviceOnuState(device));
                const userLabel = users.find((user) => user.id === device.customerId || user.serialNumber === device.serialNumber)?.name;
                const showTooltip = selectedId === device.id;
                return (
                  <button
                    key={device.id}
                    className={`map-marker ${device.type} ${up ? 'up' : 'down'} ${selectedId === device.id ? 'selected' : ''}`}
                    style={{ left: `${cluster.x}%`, top: `${cluster.y}%` }}
                    onMouseDown={(event) => handleMarkerPointerDown(device.id, event)}
                    onClick={(event) => {
                      event.stopPropagation();
                      selectDevice(device.id);
                    }}
                    type="button"
                  >
                    <div className="marker-icon">
                      {device.type === 'olt' && <Network size={18} />}
                      {device.type === 'splitter' && <GitBranch size={18} />}
                      {device.type === 'router' && <Router size={18} />}
                      {device.type === 'onu' && <Cable size={18} />}
                    </div>
                    {showTooltip && (
                      <div className="marker-tooltip">
                        <div className="tooltip-name">{device.serialNumber ?? device.name}</div>
                        <div className="tooltip-meta">{device.type.toUpperCase()} • {userLabel ?? 'Unlinked'}</div>
                        <div className="tooltip-meta">Status: {up ? 'Up' : 'Down'}</div>
                      </div>
                    )}
                  </button>
                );
              })}
              {mapPick && (
                <div className="picked-point" style={{ left: `${project(mapPick.lat, mapPick.lng, mapCenter, zoom).x}%`, top: `${project(mapPick.lat, mapPick.lng, mapCenter, zoom).y}%` }}>
                  <LocateFixed size={16} />
                </div>
              )}
            </div>
          </div>
        </section>

        <aside className="control-panel">
          {notice && <div className="notice-banner">{notice}</div>}

          {sidebarView === 'map' && (
            <>
              <section className="panel-block">
                <div className="panel-header">
                  <h2><MapPin size={18} /> Device placement</h2>
                  <button type="button" className="ghost-button" onClick={() => setIsAddDeviceOpen(true)}><Plus size={16} /> New device</button>
                </div>
                <p className="helper-text">Click on the map to drop a pin and create a new device, or place devices manually below.</p>
              </section>

              <section className="panel-block">
                <h2><Save size={18} /> Unsaved changes</h2>
                {Object.keys(dirtyDevices).length ? (
                  <>
                    <p className="helper-text">{Object.keys(dirtyDevices).length} device(s) moved — save to persist.</p>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button type="button" onClick={() => saveAllPositions()}><Save size={16} /> Save all</button>
                      {selectedDevice && dirtyDevices[selectedDevice.id] && (
                        <button type="button" onClick={() => saveDevicePosition(selectedDevice.id)}><Save size={16} /> Save selected</button>
                      )}
                      <button type="button" className="ghost-button" onClick={() => resetAllMarkerPositions()}><RefreshCw size={16} /> Reset all</button>
                      {selectedDevice && dirtyDevices[selectedDevice.id] && (
                        <button type="button" className="ghost-button" onClick={() => resetMarkerPosition(selectedDevice.id)}><RefreshCw size={16} /> Reset selected</button>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="empty-state">No unsaved position changes</p>
                )}
              </section>

              <section className="panel-block">
                <h2><MapPin size={18} /> Add device</h2>
                <form onSubmit={addDevice}>
                  <select name="type" required value={draftDeviceType} onChange={(event) => setDraftDeviceType(event.target.value as DeviceType)}>
                    <option value="">Device type</option>
                    <option value="router">Router</option>
                    <option value="splitter">Splitter</option>
                    <option value="olt">OLT</option>
                    <option value="onu">ONU</option>
                  </select>
                  <input name="name" placeholder="Device name" />
                  <select name="parentId" disabled={!draftDeviceType || draftDeviceType === 'onu'}>
                    <option value="">No parent</option>
                    {addDeviceParentOptions.map((device) => <option key={device.id} value={device.id}>{device.name}</option>)}
                  </select>
                  {draftDeviceType === 'onu' && (
                    <select name="serialNumber">
                      <option value="">ONU serial number</option>
                      {onuInfo.map((onu) => <option key={onu.serialNumber} value={onu.serialNumber}>{onu.serialNumber}</option>)}
                    </select>
                  )}
                  <div className="coordinate-row">
                    <input name="lat" placeholder="Lat" defaultValue={mapPick?.lat.toFixed(6) ?? '12.971600'} />
                    <input name="lng" placeholder="Long" defaultValue={mapPick?.lng.toFixed(6) ?? '77.594600'} />
                  </div>
                  <button><Plus size={16} /> Add to map</button>
                </form>
              </section>

              <section className="panel-block detail-block">
                <h2><Cable size={18} /> Selected device</h2>
                {selectedDevice ? (
                  <>
                    <div className={`status-banner ${isOnuUp(selectedState) ? 'up' : 'down'}`}>
                      {selectedDevice.name} {selectedDevice.type === 'onu' ? (isOnuUp(selectedState) ? 'is working' : 'is down') : 'selected'}
                    </div>
                    <form key={selectedDevice.id} onSubmit={updateSelected}>
                      <select name="userId" defaultValue={selectedUser?.id ?? ''}>
                        <option value="">Link user</option>
                        {users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
                      </select>
                      <select name="parentId" defaultValue={selectedDevice.parentId ?? ''}>
                        <option value="">Change parent</option>
                        {parentOptions.map((device) => <option key={device.id} value={device.id}>{device.name}</option>)}
                      </select>
                      <select name="serialNumber" defaultValue={selectedDevice.serialNumber ?? ''}>
                        <option value="">ONU SN</option>
                        {onuInfo.map((onu) => <option key={onu.serialNumber} value={onu.serialNumber}>{onu.serialNumber}</option>)}
                      </select>
                      <div className="coordinate-row">
                        <input name="lat" type="number" step="0.000001" defaultValue={selectedDevice.lat} />
                        <input name="lng" type="number" step="0.000001" defaultValue={selectedDevice.lng} />
                      </div>
                      <button><Save size={16} /> Save changes</button>
                    </form>
                    {mapPick && (
                      <div className="map-action-row">
                        <button type="button" className="secondary-button" onClick={moveSelectedToPick}>Move selected here</button>
                        <button type="button" className="ghost-button" onClick={() => setMapPick(undefined)}>Clear move target</button>
                      </div>
                    )}
                    {selectedDetails && (
                      <dl className="onu-grid">
                        <div><dt>RX ONU</dt><dd>{selectedDetails.opticalInfo.rxOpticalLevelOnu} dBm</dd></div>
                        <div><dt>RX OLT</dt><dd>{selectedDetails.opticalInfo.rxOpticalLevelOlt} dBm</dd></div>
                        <div><dt>TX</dt><dd>{selectedDetails.opticalInfo.txOpticalLevel} dBm</dd></div>
                        <div><dt>Distance</dt><dd>{selectedDetails.distance.distance} m</dd></div>
                        <div><dt>Voltage</dt><dd>{selectedDetails.opticalInfo.powerFeedVoltage} V</dd></div>
                        <div><dt>Temp</dt><dd>{selectedDetails.opticalInfo.temperature} C</dd></div>
                      </dl>
                    )}
                    <button
                      className="danger-button"
                      onClick={async () => {
                        await api.removeTopologyDevice(selectedDevice.id);
                        setDevices((current) => current.filter((device) => device.id !== selectedDevice.id));
                        setSelectedId(undefined);
                        setNotice('Marker removed from the topology');
                      }}
                    >
                      <Trash2 size={16} /> Remove from map
                    </button>
                  </>
                ) : (
                  <p className="empty-state">Sync ONU data or add a device, then select a marker.</p>
                )}
              </section>
            </>
          )}

          {sidebarView === 'onu' && (
            <section className="panel-block detail-block">
              <div className="panel-header">
                <h2><Table2 size={18} /> ONU inventory</h2>
                <span className="pill">Live sync</span>
              </div>
              <div className="search-toolbar">
                <input type="search" placeholder="Search ONUs" value={onuSearch} onChange={(event) => setOnuSearch(event.target.value)} />
                <select value={onuSortKey} onChange={(event) => setOnuSortKey(event.target.value as typeof onuSortKey)}>
                  <option value="name">Name</option>
                  <option value="serial">Serial</option>
                  <option value="status">Status</option>
                  <option value="user">User</option>
                </select>
                <button type="button" className="ghost-button" onClick={() => setOnuSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'))}>
                  {onuSortDirection === 'asc' ? 'Asc' : 'Desc'}
                </button>
              </div>
              <div className="table-card scrollable">
                <table>
                  <thead>
                    <tr>
                      <th>ONU</th>
                      <th>Status</th>
                      <th>User</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedOnuDevices.map((device) => {
                      const state = getDeviceOnuState(device);
                      const linkedUser = users.find((user) => user.id === device.customerId || user.serialNumber === device.serialNumber);
                      const metadataOnuInfo = device.metadata?.onuInfo as OnuInfo | undefined;
                      const detail = getDeviceOnuDetails(device);
                      return (
                        <Fragment key={device.id}>
                          <tr className={selectedId === device.id ? 'selected-row' : ''} onClick={() => { selectDevice(device.id); setExpandedOnuId((prev) => (prev === device.id ? undefined : device.id)); }}>
                            <td>{device.serialNumber ?? device.name}</td>
                            <td><span className={`mini-pill ${isOnuUp(state) ? 'up' : 'down'}`}>{isOnuUp(state) ? 'Up' : 'Down'}</span></td>
                            <td>{linkedUser?.name ?? 'Unlinked'}</td>
                          </tr>
                          {expandedOnuId === device.id && (
                            <tr className="onu-expansion-row">
                              <td colSpan={3}>
                                <div className="onu-expansion-grid">
                                  <div className="onu-expansion-panel">
                                    <h3>Location</h3>
                                    <form onSubmit={async (e) => {
                                      e.preventDefault();
                                      const form = new FormData(e.currentTarget as HTMLFormElement);
                                      const lat = Number(form.get('lat'));
                                      const lng = Number(form.get('lng'));
                                      if (!Number.isFinite(lat) || !Number.isFinite(lng)) { setNotice('Invalid coordinates'); return; }
                                      const saved = await api.updateTopologyDevice(device.id, { latitude: lat, longitude: lng });
                                      setDevices((current) => current.map((d) => d.id === device.id ? { ...d, lat: Number(saved.latitude ?? lat), lng: Number(saved.longitude ?? lng) } : d));
                                      setNotice('ONU location saved');
                                    }}>
                                      <div className="coordinate-row">
                                        <input name="lat" type="number" step="0.000001" defaultValue={device.lat} placeholder="Lat" />
                                        <input name="lng" type="number" step="0.000001" defaultValue={device.lng} placeholder="Lng" />
                                      </div>
                                      <button type="submit">Save location</button>
                                    </form>
                                    {selectedId === device.id && (
                                      <div className="map-action-row">
                                        <p>Click the map to choose a new target, then use the move control below.</p>
                                        <button type="button" className="ghost-button" onClick={() => setSidebarView('map')}>Show map</button>
                                      </div>
                                    )}
                                    <div className="onu-expansion-summary">
                                      <div><strong>Parent:</strong> {devices.find((d) => d.id === device.parentId)?.name ?? 'Root'}</div>
                                      <div><strong>Linked user:</strong> {linkedUser?.name ?? 'Unlinked'}</div>
                                      <div><strong>Status:</strong> {isOnuUp(state) ? 'Up' : 'Down'}</div>
                                    </div>
                                  </div>
                                  <div className="onu-expansion-panel">
                                    <h3>ONU Details</h3>
                                    <div className="detail-grid">
                                      <div><dt>Model</dt><dd>{device.model ?? metadataOnuInfo?.model ?? 'N/A'}</dd></div>
                                      <div><dt>Serial</dt><dd>{device.serialNumber ?? device.name}</dd></div>
                                      <div><dt>Slot</dt><dd>{detail?.slot ?? metadataOnuInfo?.slot ?? 'N/A'}</dd></div>
                                      <div><dt>PON</dt><dd>{detail?.pon ?? metadataOnuInfo?.pon ?? 'N/A'}</dd></div>
                                      <div><dt>ONU Index</dt><dd>{detail?.onu ?? metadataOnuInfo?.onu ?? 'N/A'}</dd></div>
                                      <div><dt>Power</dt><dd>{detail ? `${detail.opticalInfo.rxOpticalLevelOnu} / ${detail.opticalInfo.txOpticalLevel} dBm` : 'N/A'}</dd></div>
                                      <div><dt>Distance</dt><dd>{detail?.distance?.distance != null ? `${detail.distance.distance} m` : 'N/A'}</dd></div>
                                      <div><dt>Voltage</dt><dd>{detail?.opticalInfo?.powerFeedVoltage != null ? `${detail.opticalInfo.powerFeedVoltage} V` : 'N/A'}</dd></div>
                                      <div><dt>Temperature</dt><dd>{detail?.opticalInfo?.temperature != null ? `${detail.opticalInfo.temperature} °C` : 'N/A'}</dd></div>
                                      <div><dt>RX OLT</dt><dd>{detail?.opticalInfo?.rxOpticalLevelOlt != null ? `${detail.opticalInfo.rxOpticalLevelOlt} dBm` : 'N/A'}</dd></div>
                                      <div><dt>Laser bias</dt><dd>{detail?.opticalInfo?.laserBiasCurrent != null ? `${detail.opticalInfo.laserBiasCurrent} mA` : 'N/A'}</dd></div>
                                      <div><dt>Response</dt><dd>{detail?.opticalInfo?.onuResponseTime != null ? `${detail.opticalInfo.onuResponseTime} ms` : 'N/A'}</dd></div>
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {selectedDevice && selectedDetails && (
                <div className="detail-grid">
                  <div>
                    <h3>ONU Details</h3>
                    <p><strong>Model:</strong> {selectedDevice.model ?? 'N/A'}</p>
                    <p><strong>Serial:</strong> {selectedDevice.serialNumber ?? 'N/A'}</p>
                    <p><strong>Parent:</strong> {devices.find((device) => device.id === selectedDevice.parentId)?.name ?? 'Root'}</p>
                  </div>
                  <div>
                    <h3>ONU Info</h3>
                    <p><strong>RX ONU:</strong> {selectedDetails.opticalInfo.rxOpticalLevelOnu} dBm</p>
                    <p><strong>TX:</strong> {selectedDetails.opticalInfo.txOpticalLevel} dBm</p>
                    <p><strong>Distance:</strong> {selectedDetails.distance.distance} m</p>
                  </div>
                </div>
              )}
            </section>
          )}

          {sidebarView === 'user' && (
            <section className="panel-block detail-block">
              <div className="panel-header">
                <h2><UserRound size={18} /> Customer table</h2>
                <button type="button" className="ghost-button" onClick={() => setIsCreateUserOpen(true)}><Plus size={16} /> New user</button>
              </div>
              <div className="table-card">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Account</th>
                      <th>Serial</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => (
                      <tr key={user.id}>
                        <td>{user.name}</td>
                        <td>{user.accountNo}</td>
                        <td>{user.serialNumber || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {sidebarView === 'link' && (
            <section className="panel-block detail-block">
              <div className="panel-header">
                <h2><Link2 size={18} /> ONU + User links</h2>
                <button type="button" className="ghost-button" onClick={() => setIsCreateLinkOpen(true)}><Plus size={16} /> New link</button>
              </div>
              <div className="table-card">
                <table>
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>ONU</th>
                      <th>Location</th>
                    </tr>
                  </thead>
                  <tbody>
                    {devices.filter((device) => device.type === 'onu' && device.customerId).map((device) => {
                      const user = users.find((entry) => entry.id === device.customerId);
                      return (
                        <tr key={device.id}>
                          <td>{user?.name ?? 'Unknown'}</td>
                          <td>{device.serialNumber ?? device.name}</td>
                          <td>{device.lat.toFixed(4)}, {device.lng.toFixed(4)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </aside>
      </main>

      {isAddDeviceOpen && (
        <div className="modal-backdrop" onClick={() => setIsAddDeviceOpen(false)}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="panel-header">
              <h2><MapPin size={18} /> Create device</h2>
              <button type="button" className="ghost-button" onClick={() => setIsAddDeviceOpen(false)}>Close</button>
            </div>
            <form onSubmit={addDevice}>
              <select name="type" required value={draftDeviceType} onChange={(event) => setDraftDeviceType(event.target.value as DeviceType)}>
                <option value="">Device type</option>
                <option value="router">Router</option>
                <option value="splitter">Splitter</option>
                <option value="olt">OLT</option>
                <option value="onu">ONU</option>
              </select>
              <input name="name" placeholder="Device name" />
              <select name="parentId" disabled={!draftDeviceType || draftDeviceType === 'onu'}>
                <option value="">No parent</option>
                {addDeviceParentOptions.map((device) => <option key={device.id} value={device.id}>{device.name}</option>)}
              </select>
              {draftDeviceType === 'onu' && (
                <select name="serialNumber">
                  <option value="">ONU serial number</option>
                  {onuInfo.map((onu) => <option key={onu.serialNumber} value={onu.serialNumber}>{onu.serialNumber}</option>)}
                </select>
              )}
              <div className="coordinate-row">
                <input name="lat" placeholder="Lat" defaultValue={mapPick?.lat.toFixed(6) ?? '12.971600'} />
                <input name="lng" placeholder="Long" defaultValue={mapPick?.lng.toFixed(6) ?? '77.594600'} />
              </div>
              <button><Plus size={16} /> Save device</button>
            </form>
          </div>
        </div>
      )}

      {isCreateUserOpen && (
        <div className="modal-backdrop" onClick={() => setIsCreateUserOpen(false)}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="panel-header">
              <h2><UserRound size={18} /> Create user</h2>
              <button type="button" className="ghost-button" onClick={() => setIsCreateUserOpen(false)}>Close</button>
            </div>
            <form onSubmit={addUser}>
              <input name="name" placeholder="User name" required />
              <input name="phone" placeholder="Phone" />
              <input name="accountNo" placeholder="Account number" />
              <select name="serialNumber" required>
                <option value="">Link ONU SN</option>
                {onuInfo.map((onu) => <option key={onu.serialNumber} value={onu.serialNumber}>{onu.serialNumber}</option>)}
              </select>
              <button><Plus size={16} /> Add user</button>
            </form>
          </div>
        </div>
      )}

      {isCreateLinkOpen && (
        <div className="modal-backdrop" onClick={() => setIsCreateLinkOpen(false)}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="panel-header">
              <h2><Link2 size={18} /> Link ONU + user</h2>
              <button type="button" className="ghost-button" onClick={() => setIsCreateLinkOpen(false)}>Close</button>
            </div>
            <form onSubmit={linkUserToOnu}>
              <select name="userId" required>
                <option value="">Select user</option>
                {users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
              </select>
              <select name="deviceId" required>
                <option value="">Select ONU</option>
                {devices.filter((device) => device.type === 'onu').map((device) => <option key={device.id} value={device.id}>{device.serialNumber ?? device.name}</option>)}
              </select>
              <div className="coordinate-row">
                <input name="lat" placeholder="Lat" defaultValue={mapPick?.lat.toFixed(6) ?? '12.971600'} />
                <input name="lng" placeholder="Long" defaultValue={mapPick?.lng.toFixed(6) ?? '77.594600'} />
              </div>
              <button><Link2 size={16} /> Save link</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

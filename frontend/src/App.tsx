import React, { Fragment, FormEvent, MouseEvent, WheelEvent, useEffect, useMemo, useState, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Cable, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Edit3, GitBranch, Link2, LocateFixed, MapPin, Network, Plus, RefreshCw, Router, Save, Table2, Trash2, UserRound } from 'lucide-react';
import { api } from './lib/api';
import { motion } from 'framer-motion';
import { BarChart2 } from 'lucide-react';
const DashboardPage = React.lazy(() => import('./components/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const OnuDetailPage = React.lazy(() => import('./components/onu/OnuDetailPage').then((m) => ({ default: m.OnuDetailPage })));
const UsersPageComponent = React.lazy(() => import('./components/UsersPage').then((m) => ({ default: m.UsersPage })));
const DevicesPageComponent = React.lazy(() => import('./components/DevicesPage').then((m) => ({ default: m.DevicesPage })));
const PonPageComponent = React.lazy(() => import('./components/PonPage').then((m) => ({ default: m.PonPage })));
import { bootstrapOnuToDevice, isValidSyncPayloadRow, mergeBootstrapMetadata, useOuiData, type Device, type DeviceType, type OnuDetails, type OnuInfo, type OnuState } from './contexts/OuiDataContext';
import type { TopologyDevice as ApiTopologyDevice } from './lib/api';

type SidebarView = 'onu' | 'user' | 'link';
type DefaultMapView = { lat: number; lng: number; zoom: number; mapView: 'satellite' | 'light' };

const globalMapBounds = { minLat: -90, maxLat: 90, minLng: -180, maxLng: 180 };
const DEFAULT_MAP_VIEW: DefaultMapView = {
  lat: 14.6261,
  lng: 74.5889,
  zoom: 16,
  mapView: 'satellite' as const,
};

function getDefaultMapView() {
  if (typeof window === 'undefined') return DEFAULT_MAP_VIEW;
  try {
    const raw = window.localStorage.getItem('isp-default-map-view');
    if (!raw) return DEFAULT_MAP_VIEW;
    const parsed = JSON.parse(raw) as Partial<{ lat: number; lng: number; zoom: number; mapView: string }>;
    const lat = Number.isFinite(parsed.lat) ? Number(parsed.lat) : DEFAULT_MAP_VIEW.lat;
    const lng = Number.isFinite(parsed.lng) ? Number(parsed.lng) : DEFAULT_MAP_VIEW.lng;
    const zoom = Number.isFinite(parsed.zoom) ? Number(parsed.zoom) : DEFAULT_MAP_VIEW.zoom;
    const nextMapView: 'satellite' | 'light' = parsed.mapView === 'light' ? 'light' : 'satellite';
    return { lat, lng, zoom, mapView: nextMapView };
  } catch {
    return DEFAULT_MAP_VIEW;
  }
}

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

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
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

function getTileLayerConfig(view: 'satellite' | 'light') {
  if (view === 'satellite') {
    return { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', maxNativeZoom: 18 };
  }
  return { url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png', maxNativeZoom: 19 };
}

export default function App() {
  const { bootstrapData, setBootstrapData, onuStates, onuInfo, onuDetails, users, setUsers, devices, setDevices, loading, refreshBootstrap } = useOuiData();
  const [defaultMapView, setDefaultMapView] = useState<DefaultMapView>(() => getDefaultMapView());
  const [selectedId, setSelectedId] = useState<string>();
  const [route, setRoute] = useState<'dashboard' | 'map' | 'onu' | 'pon' | 'users' | 'devices'>('map');
  const [sidebarView, setSidebarView] = useState<SidebarView>('onu');
  const [mapPick, setMapPick] = useState<{ lat: number; lng: number }>();
  const [mapCenter, setMapCenter] = useState({ lat: defaultMapView.lat, lng: defaultMapView.lng });
  const [zoom, setZoom] = useState(defaultMapView.zoom);
  const [mapView, setMapView] = useState<'satellite' | 'light'>(defaultMapView.mapView);
  const [mapSearch, setMapSearch] = useState('');
  const leafletMapRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const mapCenterRef = useRef(mapCenter);
  const mapMoveRAF = useRef<number | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const mapPanAnimation = useRef<number | null>(null);
  const lastPanPoint = useRef<null | { x: number; y: number; t: number }>(null);
  const velocityRef = useRef<{ lat: number; lng: number }>({ lat: 0, lng: 0 });
  const inertiaAnim = useRef<number | null>(null);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [mapUrl, setMapUrl] = useState('');
  const [parsedUrlCoords, setParsedUrlCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [onuSearch, setOnuSearch] = useState('');
  const [onuStatusFilter, setOnuStatusFilter] = useState<'all' | 'up' | 'down'>('all');
  const [onuSortKey, setOnuSortKey] = useState<'name' | 'serial' | 'status' | 'user'>('name');
  const [onuSortDirection, setOnuSortDirection] = useState<'asc' | 'desc'>('asc');
  const panState = useRef<null | { startX: number; startY: number; startLat: number; startLng: number; startCenter: { lat: number; lng: number } }>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draggingPick, setDraggingPick] = useState(false);
  const [draftDeviceType, setDraftDeviceType] = useState<DeviceType | ''>('');
  const [notice, setNotice] = useState<string>('');
  const [dirtyDevices, setDirtyDevices] = useState<Record<string, boolean>>({});
  const originalPositions = useRef<Record<string, { lat: number; lng: number }>>({});
  const [isAddDeviceOpen, setIsAddDeviceOpen] = useState(false);
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [isCreateLinkOpen, setIsCreateLinkOpen] = useState(false);

  const selectedDevice = devices.find((device) => device.id === selectedId);
  const selectedMetadataDetails = selectedDevice?.metadata?.onuDetails as OnuDetails | undefined;
  const isSelectedOnu = selectedDevice?.type === 'onu';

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

  function hasAccurateLocation(device: Device) {
    return Number.isFinite(device.lat) && Number.isFinite(device.lng) && Math.abs(device.lat) > 1e-5 && Math.abs(device.lng) > 1e-5;
  }

  function centerMapOnLatLng(lat: number, lng: number) {
    setMapCenter({ lat, lng });
    const map = mapInstanceRef.current;
    if (map) {
      map.setView([lat, lng], map.getZoom(), { animate: true });
    }
  }

  function getFallbackPointNearCenter() {
    const map = mapInstanceRef.current;
    if (!map) {
      return { lat: mapCenter.lat, lng: mapCenter.lng };
    }

    const centerContainer = map.latLngToContainerPoint([mapCenter.lat, mapCenter.lng]);
    const occupied = devices
      .filter((device) => !(selectedId === device.id && device.type === 'onu' && !hasAccurateLocation(device)))
      .map((device) => map.latLngToContainerPoint([device.lat, device.lng]));
    const minDistance = 44;
    if (!occupied.some((point) => point.distanceTo(centerContainer) < minDistance)) {
      return { lat: mapCenter.lat, lng: mapCenter.lng };
    }

    const angles = [0, 45, 90, 135, 180, 225, 270, 315];
    const radii = [40, 60, 80, 100, 120];
    const size = map.getSize();
    for (const radius of radii) {
      for (const angle of angles) {
        const radians = (angle * Math.PI) / 180;
        const candidate = L.point(
          centerContainer.x + Math.cos(radians) * radius,
          centerContainer.y + Math.sin(radians) * radius,
        );
        if (candidate.x < 0 || candidate.y < 0 || candidate.x > size.x || candidate.y > size.y) continue;
        if (!occupied.some((point) => point.distanceTo(candidate) < minDistance)) {
          const latlng = map.containerPointToLatLng(candidate);
          return { lat: latlng.lat, lng: latlng.lng };
        }
      }
    }

    return { lat: mapCenter.lat, lng: mapCenter.lng };
  }

  function selectDevice(deviceId: string, centerMap = true) {
    const device = devices.find((d) => d.id === deviceId);
    if (!device) {
      setSelectedId(deviceId);
      return;
    }

    setSelectedId(deviceId);
    setSidebarView('onu');
    if (device.type === 'onu') {
      setMapPick({ lat: device.lat, lng: device.lng });
    }
    if (centerMap) {
      if (device.type === 'onu' && !hasAccurateLocation(device)) {
        const fallback = getFallbackPointNearCenter();
        setMapPick(fallback);
        setNotice('Selected ONU has no accurate position. Use Move selected here or drag the marker to place it.');
        setSidebarView('onu');
        return;
      }
      centerMapOnLatLng(device.lat, device.lng);
    }
  }

  const handleOnuSort = (key: 'name' | 'serial' | 'status' | 'user') => {
    setOnuSortKey((currentKey) => {
      if (currentKey === key) {
        setOnuSortDirection((currentDirection) => (currentDirection === 'asc' ? 'desc' : 'asc'));
      } else {
        setOnuSortDirection('asc');
      }
      return key;
    });
  };

  const sortedOnuDevices = useMemo(() => {
    const onus = devices.filter((device) => device.type === 'onu');
    const normalizedQuery = onuSearch.trim().toLowerCase();

    const filtered = onus.filter((device) => {
      const state = getDeviceOnuState(device);
      const user = users.find((entry) => entry.id === device.customerId || entry.serialNumber === device.serialNumber);
      const matchesStatus = onuStatusFilter === 'all' || (onuStatusFilter === 'up' ? isOnuUp(state) : !isOnuUp(state));
      const matchesSearch = !normalizedQuery || [device.name ?? '', device.serialNumber ?? '', user?.name ?? ''].join(' ').toLowerCase().includes(normalizedQuery);
      return matchesStatus && matchesSearch;
    });

    return [...filtered].sort((a, b) => {
      const value = (device: typeof a) => {
        if (onuSortKey === 'serial') return device.serialNumber ?? '';
        if (onuSortKey === 'status') return isOnuUp(getDeviceOnuState(device)) ? 'up' : 'down';
        if (onuSortKey === 'user') return users.find((entry) => entry.id === device.customerId || entry.serialNumber === device.serialNumber)?.name ?? '';
        return device.name ?? '';
      };
      const left = value(a).toString().toLowerCase();
      const right = value(b).toString().toLowerCase();
      if (left === right) return 0;
      const direction = onuSortDirection === 'asc' ? -1 : 1;
      return left < right ? direction : direction * -1;
    });
  }, [devices, onuSearch, onuSortKey, onuSortDirection, onuStatusFilter, onuStates, users]);

  const [expandedOnuId, setExpandedOnuId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!loading && !bootstrapData.length && !devices.length) {
      void refreshBootstrap();
    }
  }, [bootstrapData.length, devices.length, loading, refreshBootstrap]);

  useEffect(() => {
    async function loadDefaultMapView() {
      try {
        const saved = await api.getDefaultMapView();
        const parsed: DefaultMapView = {
          lat: Number(saved?.lat),
          lng: Number(saved?.lng),
          zoom: Number(saved?.zoom),
          mapView: saved?.mapView === 'light' ? 'light' : 'satellite',
        };
        if (Number.isFinite(parsed.lat) && Number.isFinite(parsed.lng) && Number.isFinite(parsed.zoom)) {
          setDefaultMapView(parsed);
          setMapCenter({ lat: parsed.lat, lng: parsed.lng });
          setZoom(parsed.zoom);
          setMapView(parsed.mapView);
        }
      } catch {
        // keep the fallback local default when the backend is unavailable
      }
    }
    void loadDefaultMapView();
  }, []);

  useEffect(() => {
    mapCenterRef.current = mapCenter;
  }, [mapCenter]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  function cancelMapPanAnimation() {
    if (mapPanAnimation.current !== null) {
      window.cancelAnimationFrame(mapPanAnimation.current);
      mapPanAnimation.current = null;
    }
    if (inertiaAnim.current !== null) {
      window.cancelAnimationFrame(inertiaAnim.current);
      inertiaAnim.current = null;
    }
  }

  function animateMapCenter(targetCenter: { lat: number; lng: number }) {
    cancelMapPanAnimation();
    const startCenter = mapCenterRef.current;
    const duration = 260;
    const startTime = performance.now();

    function step(now: number) {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const nextCenter = {
        lat: startCenter.lat + (targetCenter.lat - startCenter.lat) * ease,
        lng: startCenter.lng + (targetCenter.lng - startCenter.lng) * ease,
      };
      setMapCenter(nextCenter);
      if (t < 1) {
        mapPanAnimation.current = window.requestAnimationFrame(step);
      } else {
        mapPanAnimation.current = null;
      }
    }

    mapPanAnimation.current = window.requestAnimationFrame(step);
  }

  useEffect(() => {
    if (!leafletMapRef.current || mapInstanceRef.current) return;

    const map = L.map(leafletMapRef.current, {
      zoomControl: false,
      attributionControl: false,
      minZoom: 1,
      maxZoom: 20,
      inertia: true,
      zoomSnap: 1,
      zoomDelta: 1,
    });

    map.setView([mapCenter.lat, mapCenter.lng], zoom);
    const cfg = getTileLayerConfig(mapView);
    const tileLayer = L.tileLayer(cfg.url, {
      attribution: '© OpenStreetMap contributors | © Esri',
      maxZoom: 20,
      maxNativeZoom: cfg.maxNativeZoom,
      subdomains: 'abc',
    });
    tileLayer.addTo(map);

    tileLayerRef.current = tileLayer;
    mapInstanceRef.current = map;

    const scheduleMapUpdate = () => {
      if (mapMoveRAF.current !== null) return;
      mapMoveRAF.current = window.requestAnimationFrame(() => {
        const center = map.getCenter();
        setMapCenter({ lat: center.lat, lng: center.lng });
        setZoom(Math.round(map.getZoom()));
        mapMoveRAF.current = null;
      });
    };

    map.on('move', scheduleMapUpdate);
    map.on('zoom', scheduleMapUpdate);
    map.on('click', (event) => handleLeafletMapClick(event.latlng));
    map.on('dblclick', (event) => handleLeafletMapDoubleClick(event.latlng));
    map.on('contextmenu', (event) => handleLeafletMapContextMenu(event.latlng));

    mapInstanceRef.current = map;
    setMapReady(true);

    return () => {
      if (mapMoveRAF.current !== null) {
        window.cancelAnimationFrame(mapMoveRAF.current);
        mapMoveRAF.current = null;
      }
      map.off('move', scheduleMapUpdate);
      map.off('zoom', scheduleMapUpdate);
      map.off('click');
      map.off('dblclick');
      map.off('contextmenu');
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    const tileLayer = tileLayerRef.current;
    const map = mapInstanceRef.current;
    if (!tileLayer || !map) return;
    const cfg = getTileLayerConfig(mapView);
    tileLayer.setUrl(cfg.url);
    // tell Leaflet the native max zoom so it will upscale tiles when needed
    // and prevent user from zooming past available tiles
    // update tileLayer option and map max zoom
    tileLayer.options.maxNativeZoom = cfg.maxNativeZoom;
    map.setMaxZoom(cfg.maxNativeZoom);
    // clamp our app zoom state if it's above native
    setZoom((z) => Math.min(z, cfg.maxNativeZoom));
  }, [mapView]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const center = map.getCenter();
    const centerChanged = Math.abs(center.lat - mapCenter.lat) > 1e-6 || Math.abs(center.lng - mapCenter.lng) > 1e-6;
    const zoomChanged = Math.round(map.getZoom()) !== zoom;
    if (centerChanged || zoomChanged) {
      map.setView([mapCenter.lat, mapCenter.lng], zoom, {
        animate: true,
        duration: 0.35,
      });
    }
  }, [mapCenter, zoom]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;
    const refresh = () => map.invalidateSize();
    refresh();
    const timer = window.setTimeout(refresh, 120);
    return () => window.clearTimeout(timer);
  }, [route, mapReady, selectedId]);

  function handleLeafletMapClick(latlng: L.LatLng) {
    const nextPoint = { lat: latlng.lat, lng: latlng.lng };
    if (selectedDevice) {
      if (selectedDevice.type === 'onu') {
        setMapPick(nextPoint);
        setNotice('Edit target set for the selected ONU. Use Move here to place it.');
        return;
      }
      setNotice('Finish editing the selected device before opening the add-device form.');
      return;
    }
    const nearby = selectNearbyDevice(nextPoint);
    if (nearby) {
      selectDevice(nearby.id);
    }
  }

  function handleLeafletMapDoubleClick(latlng: L.LatLng) {
    const nextPoint = { lat: latlng.lat, lng: latlng.lng };
    if (selectedDevice) {
      if (selectedDevice.type === 'onu') {
        setMapPick(nextPoint);
        setNotice('Edit target set for the selected ONU. Use Move here to place it.');
        return;
      }
      setNotice('Finish editing the selected device before opening the add-device form.');
      return;
    }
    const nearby = selectNearbyDevice(nextPoint);
    if (nearby) {
      selectDevice(nearby.id);
    }
  }

  function handleLeafletMapContextMenu(latlng: L.LatLng) {
    const nextPoint = { lat: latlng.lat, lng: latlng.lng };
    if (selectedDevice) {
      if (selectedDevice.type === 'onu') {
        setMapPick(nextPoint);
        setNotice('Selected ONU target updated. Save to lock the new location.');
        return;
      }
      setNotice('Finish editing the selected device before opening the add-device form.');
      return;
    }
    const nearby = selectNearbyDevice(nextPoint);
    if (nearby) {
      selectDevice(nearby.id);
      return;
    }
    setMapPick(nextPoint);
    setIsAddDeviceOpen(true);
  }

  function handleViewportContextMenu(event: any) {
    // called for right-clicks on overlaying elements
    event.preventDefault();
    const map = mapInstanceRef.current;
    const container = leafletMapRef.current;
    if (map && container) {
      const rect = container.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const latlng = map.containerPointToLatLng(L.point(px, py));
      handleLeafletMapContextMenu(latlng);
      return;
    }
    // fallback to app-level viewport mapping
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const nextPoint = viewportPointToLatLng(x, y);
    const fakeLatLng = L.latLng(nextPoint.lat, nextPoint.lng);
    handleLeafletMapContextMenu(fakeLatLng);
  }

  function handleViewportTouchStart(event: any) {
    // two-finger tap => open context menu at midpoint
    if (!event.touches || event.touches.length !== 2) return;
    event.preventDefault();
    const t1 = event.touches[0];
    const t2 = event.touches[1];
    const mx = (t1.clientX + t2.clientX) / 2;
    const my = (t1.clientY + t2.clientY) / 2;
    const map = mapInstanceRef.current;
    const container = leafletMapRef.current;
    if (map && container) {
      const rect = container.getBoundingClientRect();
      const px = mx - rect.left;
      const py = my - rect.top;
      const latlng = map.containerPointToLatLng(L.point(px, py));
      handleLeafletMapContextMenu(latlng);
    }
  }

  function panMapBy(deltaLat: number, deltaLng: number) {
    const current = mapCenterRef.current;
    const target = {
      lat: clamp(current.lat + deltaLat, globalMapBounds.minLat, globalMapBounds.maxLat),
      lng: clamp(current.lng + deltaLng, globalMapBounds.minLng, globalMapBounds.maxLng),
    };
    animateMapCenter(target);
  }

  function startInertia() {
    if (inertiaAnim.current !== null) return;
    let last = performance.now();
    function step(now: number) {
      const dt = Math.max(1, now - last);
      last = now;
      const v = velocityRef.current;
      if (!v) return;
      const nextLat = mapCenterRef.current.lat + v.lat * dt;
      const nextLng = mapCenterRef.current.lng + v.lng * dt;
      setMapCenter({
        lat: clamp(nextLat, globalMapBounds.minLat, globalMapBounds.maxLat),
        lng: clamp(nextLng, globalMapBounds.minLng, globalMapBounds.maxLng),
      });
      const decay = Math.pow(0.92, dt / 16);
      velocityRef.current = { lat: v.lat * decay, lng: v.lng * decay };
      if (Math.hypot(velocityRef.current.lat, velocityRef.current.lng) < 0.0000005) {
        inertiaAnim.current = null;
        return;
      }
      inertiaAnim.current = window.requestAnimationFrame(step);
    }
    inertiaAnim.current = window.requestAnimationFrame(step);
  }

  const counts = useMemo(() => {
    const onuDevices = devices.filter((device) => device.type === 'onu');
    const uniqueOnuKeys = new Set<string>();
    onuDevices.forEach((device) => {
      if (device.serialNumber) {
        uniqueOnuKeys.add(`serial:${device.serialNumber}`);
      } else if (device.name) {
        uniqueOnuKeys.add(`name:${device.name}`);
      }
    });
    const payloadOnuInfo = bootstrapData[0]?.onuInfo ?? [];
    const payloadOnuKeys = payloadOnuInfo.reduce<Set<string>>((acc, onu) => {
      if (onu.serialNumber) {
        acc.add(`serial:${onu.serialNumber}`);
      } else if (onu.onuIndex) {
        acc.add(`name:${onu.onuIndex}`);
      }
      return acc;
    }, new Set<string>());
    const mergedOnuKeys = new Set<string>([...uniqueOnuKeys, ...payloadOnuKeys]);
    const actualDevices = devices.filter((device) => !isTemporaryBootstrapDevice(device.id));
    return {
      onu: payloadOnuInfo.length || mergedOnuKeys.size,
      up: onuDevices.filter((device) => isOnuUp(getDeviceOnuState(device))).length,
      users: users.length,
      devices: actualDevices.length,
    };
  }, [devices, onuStates, users.length, bootstrapData]);

  type PolylineProps = {
    positions: Array<[number, number]>;
    color?: string;
    center: { lat: number; lng: number };
    zoom: number;
  };

  function Polyline({ positions, color = 'green', center, zoom }: PolylineProps) {
    if (positions.length < 2) return null;
    const pts: string[] = [];
    for (const [lat, lng] of positions) {
      const viewportPoint = getViewportPercent(lat, lng);
      const point = viewportPoint ?? project(lat, lng, center, zoom);
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
        // invalid point, abort rendering this polyline
        return null;
      }
      pts.push(`${point.x},${point.y}`);
    }
    if (pts.length < 2) return null;
    const points = pts.join(' ');
    const className = color === 'green' ? 'up-link' : 'down-link blink';
    return <polyline className={className} points={points} fill="none" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />;
  }

  function getViewportPercent(lat: number, lng: number) {
    const map = mapInstanceRef.current;
    if (!map) return null;
    const point = map.latLngToContainerPoint([lat, lng]);
    const size = map.getSize();
    if (!size.x || !size.y) return null;
    return {
      x: (point.x / size.x) * 100,
      y: (point.y / size.y) * 100,
    };
  }

  const clusteredMarkers = useMemo(() => {
    const map = mapInstanceRef.current;
    const groups: Array<{ devices: Device[]; x: number; y: number }> = [];
    const threshold = map ? 6 : 4;
    devices.forEach((device) => {
      const point = map ? getViewportPercent(device.lat, device.lng) : null;
      const effectivePoint = point ?? project(device.lat, device.lng, mapCenter, zoom);
      const group = groups.find((candidate) => Math.hypot(candidate.x - effectivePoint.x, candidate.y - effectivePoint.y) < threshold);
      if (group) {
        group.devices.push(device);
        group.x = (group.x * (group.devices.length - 1) + effectivePoint.x) / group.devices.length;
        group.y = (group.y * (group.devices.length - 1) + effectivePoint.y) / group.devices.length;
      } else {
        groups.push({ devices: [device], x: effectivePoint.x, y: effectivePoint.y });
      }
    });
    return groups;
  }, [devices, mapCenter, zoom, mapReady]);

  const parentOptions = useMemo(() => devices.filter((device) => device.id !== selectedDevice?.id && device.type !== 'onu'), [devices, selectedDevice?.id]);
  // parent candidates should be non-ONU devices
  const addDeviceParentOptions = useMemo(() => devices.filter((device) => device.type !== 'onu'), [devices]);
  const linkedOnuSerials = useMemo(
    () => Object.fromEntries(
      users.map((user) => {
        const linkedOnu = devices.find((device) => device.type === 'onu' && device.customerId === user.id);
        return [user.id, linkedOnu?.serialNumber ?? user.serialNumber ?? ''];
      }),
    ),
    [users, devices],
  );

  async function syncOnu() {
    try {
      const olts = await api.olts();
      const oltId = olts[0]?.id;
      if (oltId) {
        await api.syncOlt(oltId);
      }
      await refreshBootstrap();
      setNotice(oltId ? 'Live sync triggered and bootstrap data refreshed' : 'Bootstrap sync refreshed');
    } catch (error) {
      console.error('Failed to trigger live sync', error);
      setNotice('Live sync failed');
    }
  }

  async function loadLastSuccessful() {
    try {
      const lastSuccessfulRows = await api.fetchLastSuccessful();
      const payload = Array.isArray(lastSuccessfulRows) ? lastSuccessfulRows : [];
      const bootPayload = payload[0] as { OnuState?: Record<string, unknown>; onuInfo?: Array<Record<string, unknown>>; onuDetails?: Array<Record<string, unknown>> } | undefined;
      if (bootPayload && isValidSyncPayloadRow(bootPayload)) {
        const [topologyDevices, usersRows] = await Promise.all([
          api.topologyDevices(),
          api.users(),
        ]);

        setBootstrapData(payload as typeof bootstrapData);
        setUsers(
          (usersRows ?? []).map((customer) => ({
            id: customer.id,
            name: customer.name,
            phone: customer.phone ?? '',
            accountNo: customer.accountNo,
            area: customer.address ?? '',
            serialNumber: (topologyDevices ?? []).find((device) => device.type === 'onu' && device.customerId === customer.id)?.serialNumber ?? '',
          }))
        );

        setDevices((currentDevices) => {
          const topology = (topologyDevices ?? []).map(fromApiDevice);
          const baseDevices = topology.length ? topology : currentDevices;
          const devicesWithMetadata = baseDevices.map((device) => mergeBootstrapMetadata(device, bootPayload));
          const bootstrapOnus = (bootPayload.onuInfo ?? []).map((onu, index) => bootstrapOnuToDevice(onu as OnuInfo, index, bootPayload));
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
          return [
            ...devicesWithMetadata.filter((device) => device.type !== 'onu'),
            ...devicesWithMetadata.filter((device) => device.type === 'onu'),
            ...newBootstrapOnus,
          ];
        });
        setNotice('Loaded last successful sync snapshot');
        return;
      }

      await refreshBootstrap();
      setNotice('No last successful snapshot was available, so the live sync data was loaded instead');
    } catch (error) {
      console.error('Failed to load last successful sync', error);
      setNotice('Failed to load last successful sync');
    }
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
      centerMapOnLatLng(regionMap[lower].lat, regionMap[lower].lng);
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    const match = query.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (match) {
      centerMapOnLatLng(Number(match[1]), Number(match[2]));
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
    centerMapOnLatLng(lat, lon);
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
    // cancel any ongoing inertia animation
    if (inertiaAnim.current !== null) {
      window.cancelAnimationFrame(inertiaAnim.current);
      inertiaAnim.current = null;
      velocityRef.current = { lat: 0, lng: 0 };
    }
    const rect = (event.currentTarget as HTMLDivElement).getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const bbox = mapBBox(mapCenter, zoom);
    const startLat = bbox.maxLat - y * (bbox.maxLat - bbox.minLat);
    const startLng = bbox.minLng + x * (bbox.maxLng - bbox.minLng);
    panState.current = { startX: x, startY: y, startLat, startLng, startCenter: { ...mapCenter } };
    lastPanPoint.current = { x, y, t: performance.now() };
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
    mapCenterRef.current = nextCenter;
    // compute instantaneous velocity (degrees per ms)
    const now = performance.now();
    const last = lastPanPoint.current;
    if (last) {
      const dt = Math.max(1, now - last.t);
      const currentBbox = mapBBox(mapCenterRef.current, zoom);
      const widthLng = currentBbox.maxLng - currentBbox.minLng;
      const heightLat = currentBbox.maxLat - currentBbox.minLat;
      const dx = x - last.x;
      const dy = y - last.y;
      const deltaLatInstant = -dy * heightLat;
      const deltaLngInstant = dx * widthLng;
      velocityRef.current = { lat: deltaLatInstant / dt, lng: deltaLngInstant / dt };
    }
    lastPanPoint.current = { x, y, t: now };
  }

  function handleViewportMouseUp() {
    // when user releases, start inertia if velocity exists
    const v = velocityRef.current;
    panState.current = null;
    lastPanPoint.current = null;
    const speed = Math.hypot(v.lat, v.lng);
    if (speed > 0.000005) {
      startInertia();
    }
  }

  async function handleLocateCurrent() {
    const browserNavigator = typeof globalThis !== 'undefined' ? (globalThis as any).navigator : undefined;
    if (!browserNavigator?.geolocation) {
      setNotice('Geolocation is not available in this browser.');
      return;
    }

    browserNavigator.geolocation.getCurrentPosition(
      (position: GeolocationPosition) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const nextZoom = 18;
        setMapCenter({ lat, lng });
        setZoom(nextZoom);
        setMapPick(undefined);
        const map = mapInstanceRef.current;
        if (map) {
          map.flyTo([lat, lng], nextZoom, { animate: true, duration: 1.1 });
        }
        setNotice('Current GPS location centered on the map');
      },
      () => setNotice('Unable to get current location. Please allow browser location access.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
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
    const map = mapInstanceRef.current;
    if (map) {
      const targetPoint = map.latLngToContainerPoint([target.lat, target.lng]);
      return devices.find((d) => {
        const devicePoint = map.latLngToContainerPoint([d.lat, d.lng]);
        return devicePoint.distanceTo(targetPoint) < 24;
      });
    }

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

  function clearSelectedOnuTarget() {
    if (selectedDevice?.type === 'onu') {
      setMapPick({ lat: selectedDevice.lat, lng: selectedDevice.lng });
      setNotice('Target restored to the current ONU location.');
      return;
    }
    setMapPick(undefined);
  }

  function resetSelectedOnuTarget() {
    clearSelectedOnuTarget();
    if (selectedDevice?.type === 'onu') {
      setNotice('ONU target reset. Choose a map point or click Move here from the table.');
    }
  }

  function handleMapClick(event: MouseEvent<HTMLDivElement>) {
    if (draggingId || draggingPick) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const nextPoint = viewportPointToLatLng(x, y);
    if (selectedDevice) {
      if (selectedDevice.type === 'onu') {
        setMapPick(nextPoint);
        setNotice('Edit target set for the selected ONU. Use Move here to place it.');
        return;
      }
      setNotice('Finish editing the selected device before opening the add-device form.');
      return;
    }
    const nearby = selectNearbyDevice(nextPoint);
    if (nearby) {
      selectDevice(nearby.id);
    }
  }

  function handleMapDoubleClick(event: MouseEvent<HTMLDivElement>) {
    if (draggingId || draggingPick) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const nextPoint = viewportPointToLatLng(x, y);
    if (selectedDevice) {
      if (selectedDevice.type === 'onu') {
        setMapPick(nextPoint);
        setNotice('Edit target set for the selected ONU. Use Move here to place it.');
        return;
      }
      setNotice('Finish editing the selected device before opening the add-device form.');
      return;
    }
    const nearby = selectNearbyDevice(nextPoint);
    if (nearby) {
      selectDevice(nearby.id);
    }
  }

  function handleViewportWheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault();
    if (draggingId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const bbox = mapBBox(mapCenter, zoom);
    const lat = bbox.maxLat - y * (bbox.maxLat - bbox.minLat);
    const lng = bbox.minLng + x * (bbox.maxLng - bbox.minLng);
    const deltaFactor = 0.002 * (21 - zoom);
    const nextCenter = {
      lat: Math.max(globalMapBounds.minLat, Math.min(globalMapBounds.maxLat, mapCenter.lat + event.deltaY * deltaFactor)),
      lng: Math.max(globalMapBounds.minLng, Math.min(globalMapBounds.maxLng, mapCenter.lng + event.deltaX * deltaFactor)),
    };
    setMapCenter(nextCenter);
  }

  function handleMapContextMenu(event: MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    if (draggingId || draggingPick) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const nextPoint = viewportPointToLatLng(x, y);
    if (selectedDevice) {
      if (selectedDevice.type === 'onu') {
        setMapPick(nextPoint);
        setNotice('Selected ONU target updated. Save to lock the new location.');
        return;
      }
      setNotice('Finish editing the selected device before opening the add-device form.');
      return;
    }
    const nearby = selectNearbyDevice(nextPoint);
    if (nearby) {
      selectDevice(nearby.id);
      return;
    }
    setMapPick(nextPoint);
    setIsAddDeviceOpen(true);
  }

  function handleMarkerPointerDown(deviceId: string, event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    const targetDevice = devices.find((entry) => entry.id === deviceId);
    if (!targetDevice) return;
    if (selectedId !== deviceId) {
      selectDevice(deviceId, false);
      return;
    }
    if (targetDevice.type !== 'onu') {
      setNotice('Only the selected ONU can be moved in edit mode.');
      return;
    }
    setDraggingId(deviceId);
    setDevices((current) => {
      if (originalPositions.current[deviceId]) return current;
      const device = current.find((entry) => entry.id === deviceId);
      if (!device) return current;
      originalPositions.current[deviceId] = { lat: device.lat, lng: device.lng };
      return current;
    });
  }

  function handlePickedPointPointerDown(event: MouseEvent<HTMLDivElement>) {
    event.stopPropagation();
    if (!selectedDevice || selectedDevice.type !== 'onu') return;
    setDraggingPick(true);
    if (!originalPositions.current[selectedDevice.id]) {
      originalPositions.current[selectedDevice.id] = { lat: selectedDevice.lat, lng: selectedDevice.lng };
    }
  }

  function handleMarkerPointerMove(event: MouseEvent<HTMLDivElement>) {
    if (draggingPick) {
      const map = mapInstanceRef.current;
      const container = leafletMapRef.current;
      if (!map || !container) return;
      const rect = container.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const latlng = map.containerPointToLatLng(L.point(px, py));
      setMapPick({ lat: latlng.lat, lng: latlng.lng });
      return;
    }
    if (!draggingId) return;
    const map = mapInstanceRef.current;
    const container = leafletMapRef.current;
    if (map && container) {
      const rect = container.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      // convert container pixel to lat/lng using Leaflet
      const latlng = map.containerPointToLatLng(L.point(px, py));
      setDevices((current) => current.map((device) => (device.id === draggingId ? { ...device, lat: latlng.lat, lng: latlng.lng } : device)));
      return;
    }
    // fallback to global mapping if map not available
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
    if (draggingPick) {
      setDraggingPick(false);
      if (selectedDevice && selectedDevice.type === 'onu') {
        setDirtyDevices((cur) => ({ ...cur, [selectedDevice.id]: true }));
        setNotice('Position changed — click Save to persist');
      }
      return;
    }
    if (!draggingId) return;
    const device = devices.find((entry) => entry.id === draggingId);
    setDraggingId(null);
    if (device) {
      setDirtyDevices((cur) => ({ ...cur, [device.id]: true }));
      // Do not auto-save on pointer up to avoid accidental moves being persisted.
      // Require an explicit action (Save selected / Save all) to persist changes.
      setNotice('Position changed — click Save to persist');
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

  async function saveSelectedDevicePosition() {
    if (!selectedDevice) return;
    await saveDevicePosition(selectedDevice.id);
    setSidebarView('onu');
    setMapPick(undefined);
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
    if (selectedId === deviceId) {
      setMapPick({ lat: original.lat, lng: original.lng });
    }
    delete originalPositions.current[deviceId];
    setNotice('Marker reset to previous position');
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

  function openMapAtDevice(deviceId: string, useDefaultView = false) {
    setRoute('map');
    const device = devices.find((entry) => entry.id === deviceId);
    setSelectedId(deviceId);
    setSidebarView('onu');
    if (useDefaultView) {
      setMapCenter({ lat: defaultMapView.lat, lng: defaultMapView.lng });
      setZoom(defaultMapView.zoom);
      setMapView(defaultMapView.mapView);
      setMapPick(device ? { lat: device.lat, lng: device.lng } : { lat: defaultMapView.lat, lng: defaultMapView.lng });
      setNotice(device ? 'Edit mode active — use the temporary pin to move the ONU.' : 'Default map view opened with a temporary pin.');
      return;
    }
    if (device) {
      setMapCenter({ lat: device.lat, lng: device.lng });
      setMapPick({ lat: device.lat, lng: device.lng });
      setNotice('ONU selected in edit mode.');
    }
  }

  async function saveCurrentMapAsDefault() {
    const nextDefault: DefaultMapView = { lat: mapCenter.lat, lng: mapCenter.lng, zoom, mapView };
    try {
      const saved = await api.saveDefaultMapView(nextDefault);
      const parsed: DefaultMapView = {
        lat: Number(saved?.lat),
        lng: Number(saved?.lng),
        zoom: Number(saved?.zoom),
        mapView: saved?.mapView === 'light' ? 'light' : 'satellite',
      };
      if (Number.isFinite(parsed.lat) && Number.isFinite(parsed.lng) && Number.isFinite(parsed.zoom)) {
        setDefaultMapView(parsed);
        window.localStorage.setItem('isp-default-map-view', JSON.stringify(parsed));
      }
    } catch {
      window.localStorage.setItem('isp-default-map-view', JSON.stringify(nextDefault));
    }
    setNotice('Default map view saved');
  }

  function applyDefaultMapView(view: DefaultMapView) {
    setDefaultMapView(view);
    setMapCenter({ lat: view.lat, lng: view.lng });
    setZoom(view.zoom);
    setMapView(view.mapView);
    setMapPick(undefined);
    const map = mapInstanceRef.current;
    if (map) {
      map.setView([view.lat, view.lng], view.zoom, { animate: true, duration: 0.9 });
      map.invalidateSize();
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('isp-default-map-view', JSON.stringify(view));
    }
  }

  async function resetMapToDefaultView() {
    try {
      const nextDefault = await api.getDefaultMapView();
      const parsed: DefaultMapView = {
        lat: Number(nextDefault?.lat),
        lng: Number(nextDefault?.lng),
        zoom: Number(nextDefault?.zoom),
        mapView: nextDefault?.mapView === 'light' ? 'light' : 'satellite',
      };
      if (Number.isFinite(parsed.lat) && Number.isFinite(parsed.lng) && Number.isFinite(parsed.zoom)) {
        applyDefaultMapView(parsed);
        setNotice('Map reset to default view');
        return;
      }
    } catch {
      // fallback to local default if backend is unavailable
    }

    const fallback = getDefaultMapView();
    applyDefaultMapView(fallback);
    setNotice('Map reset to default view');
  }

  return (
    <div className="app-shell">
      <header className="top-nav">
        <nav>
          {[
            { key: 'dashboard', label: 'Dashboard', icon: <BarChart2 size={16} /> },
            { key: 'map', label: 'Map' },
            { key: 'onu', label: 'ONU' },
            { key: 'pon', label: 'PON' },
            { key: 'users', label: 'Users' },
            { key: 'devices', label: 'Devices' },
          ].map((item) => (
            <button key={item.key} className={route === item.key ? 'active' : ''} onClick={() => setRoute(item.key as any)}>
              {item.icon ?? null}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </header>

      {route === 'map' && (
        <aside className="app-sidebar">
        <div className="brand-block">
          <span>OUI Control</span>
          <h2>Map Controls</h2>
        </div>
        <nav className="sidebar-nav" aria-label="Sidebar navigation">
          {[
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
        )}

      <main className="topology-app">
        {route !== 'map' && (
          <div className="content-overlay">
            {route === 'dashboard' && (
              <section className="dashboard-page">
                <div style={{ padding: 6 }}>
                  {/* Lazy load dashboard component */}
                  <React.Suspense fallback={<div>Loading dashboard…</div>}>
                    <DashboardPage />
                  </React.Suspense>
                </div>
              </section>
            )}

            {route === 'users' && (
              <React.Suspense fallback={<div style={{ padding: '20px' }}>Loading users…</div>}>
                <UsersPageComponent
                  users={users}
                  setUsers={setUsers}
                  onuSerialNumbers={onuInfo.map((o) => o.serialNumber)}
                  linkedOnuSerials={linkedOnuSerials}
                />
              </React.Suspense>
            )}

            {route === 'devices' && (
              <React.Suspense fallback={<div style={{ padding: '20px' }}>Loading devices…</div>}>
                <DevicesPageComponent
                  devices={devices}
                  setDevices={setDevices}
                  users={users}
                  onuInfo={onuInfo}
                  onSelectForMap={(device) => {
                    setRoute('map');
                    selectDevice(device.id);
                  }}
                />
              </React.Suspense>
            )}

            {route === 'onu' && (
              <section className="onu-page">
                <header className="command-bar"><h1>ONU Inventory</h1></header>
                <div className="table-card">
                  <React.Suspense fallback={<div>Loading ONU details…</div>}>
                    <OnuDetailPage
                      selectedId={selectedId}
                      onOpenInMap={(id: string) => openMapAtDevice(id, false)}
                      onOpenDefaultMap={() => openMapAtDevice(selectedId ?? '', true)}
                      onSelect={(id?: string) => setSelectedId(id)}
                    />
                  </React.Suspense>
                </div>
              </section>
            )}

            {route === 'pon' && (
              <React.Suspense fallback={<div style={{ padding: '20px' }}>Loading PON data…</div>}>
                <PonPageComponent
                  devices={devices}
                  onuInfo={onuInfo}
                  onuDetails={onuDetails}
                />
              </React.Suspense>
            )}
          </div>
        )}
        <section className="map-stage">
          <header className="command-bar">
            <div>
              <span>Manage topology</span>
              <h1>ONU network map</h1>
            </div>
            <div className="action-group">
              <button
                className="secondary-button"
                onClick={() => {
                  if (isSelectedOnu) {
                    setNotice('Finish the ONU edit flow before creating a new device.');
                    return;
                  }
                  setMapPick(undefined);
                  setIsAddDeviceOpen(true);
                }}
                disabled={isSelectedOnu}
                title={isSelectedOnu ? 'Finish ONU edit mode before creating a device' : 'Add a new device'}
              >
                <Plus size={16} /> Add device
              </button>
              <button className="secondary-button" onClick={loadLastSuccessful}>
                <RefreshCw size={16} /> Fetch last successful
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
              <button type="button" className="secondary-button" onClick={saveCurrentMapAsDefault}>Set default view</button>
              <button type="button" className="ghost-button" onClick={resetMapToDefaultView}>Reset to default view</button>
              {selectedDevice && (
                <div className="map-move-panel">
                  <span>{mapPick ? `Edit ${selectedDevice.type.toUpperCase()} on default location` : `Selected ${selectedDevice.type.toUpperCase()} ready for edit`}</span>
                  <div className="move-actions">
                    {mapPick && (
                      <button type="button" className="secondary-button" onClick={moveSelectedToPick}>Move here</button>
                    )}
                    {dirtyDevices[selectedDevice.id] && (
                      <button type="button" className="sync-button" onClick={() => void saveSelectedDevicePosition()}>Save</button>
                    )}
                    {Object.keys(dirtyDevices).length > 0 && (
                      <button type="button" className="secondary-button" onClick={() => void saveAllPositions()}>Save all</button>
                    )}
                    {dirtyDevices[selectedDevice.id] && (
                      <button type="button" className="ghost-button" onClick={() => resetMarkerPosition(selectedDevice.id)}>Reset</button>
                    )}
                    {mapPick ? (
                      <button type="button" className="ghost-button" onClick={resetSelectedOnuTarget}>Clear target</button>
                    ) : (
                      <button type="button" className="ghost-button" onClick={resetSelectedOnuTarget}>Reset target</button>
                    )}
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
            <div className="map-viewport" onContextMenu={(e) => { e.preventDefault(); handleViewportContextMenu(e); }} onTouchStart={(e) => handleViewportTouchStart(e)}>
              <div ref={leafletMapRef} className="leaflet-map" />
              <svg className="link-layer" viewBox="0 0 100 100" preserveAspectRatio="none">
                {devices.map((child) => {
                  const parent = devices.find((device) => device.id === child.parentId);
                  if (!parent) return null;
                  const childState = getDeviceOnuState(child);
                  const up = child.type !== 'onu' || isOnuUp(childState);
                  return <Polyline key={`${parent.id}-${child.id}`} positions={[[parent.lat, parent.lng], [child.lat, child.lng]]} color={up ? 'green' : 'red'} center={mapCenter} zoom={zoom} />;
                })}
              </svg>
              {clusteredMarkers.map((cluster) => {
                const markerStyle = { left: `${cluster.x}%`, top: `${cluster.y}%` };
                if (cluster.devices.length > 1) {
                  return (
                    <button
                      key={`cluster-${cluster.devices.map((device) => device.id).join('-')}`}
                      className="map-cluster"
                      style={markerStyle}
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
                      if (selectedId === device.id && device.type === 'onu') {
                        setSidebarView('onu');
                        return;
                      }
                      selectDevice(device.id);
                    }}
                    type="button"
                  >
                    <div className="marker-icon">
                      {device.type === 'olt' && <Network size={18} />}
                      {device.type === 'splitter' && <GitBranch size={18} />}
                      {device.type === 'router' && <Router size={18} />}
                      {device.type === 'onu' && <Cable size={18} />}
                      {selectedId === device.id && device.type === 'onu' && (
                        <button
                          type="button"
                          className="marker-edit-button"
                          onMouseDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation();
                            setSidebarView('onu');
                            selectDevice(device.id, false);
                          }}
                          title="Edit selected ONU"
                        >
                          <Edit3 size={12} />
                        </button>
                      )}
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
              {mapPick && (() => {
                const point = mapReady ? getViewportPercent(mapPick.lat, mapPick.lng) : null;
                const pickedStyle = point
                  ? { left: `${point.x}%`, top: `${point.y}%` }
                  : { left: `${project(mapPick.lat, mapPick.lng, mapCenter, zoom).x}%`, top: `${project(mapPick.lat, mapPick.lng, mapCenter, zoom).y}%` };
                return (
                  <div
                    className="picked-point"
                    style={pickedStyle}
                    onMouseDown={(event) => {
                      event.stopPropagation();
                      if (!selectedDevice || selectedDevice.type !== 'onu') return;
                      setDraggingPick(true);
                      if (!originalPositions.current[selectedDevice.id]) {
                        originalPositions.current[selectedDevice.id] = { lat: selectedDevice.lat, lng: selectedDevice.lng };
                      }
                    }}
                  >
                    <LocateFixed size={16} />
                  </div>
                );
              })()}
              <div className="map-pan-controls">
                <button type="button" onClick={() => panMapBy((mapBBox(mapCenter, zoom).maxLat - mapBBox(mapCenter, zoom).minLat) * 0.24, 0)} title="Pan up"><ChevronUp size={16} /></button>
                <button type="button" onClick={() => panMapBy(0, -(mapBBox(mapCenter, zoom).maxLng - mapBBox(mapCenter, zoom).minLng) * 0.24)} title="Pan left"><ChevronLeft size={16} /></button>
                <button type="button" onClick={() => panMapBy(0, (mapBBox(mapCenter, zoom).maxLng - mapBBox(mapCenter, zoom).minLng) * 0.24)} title="Pan right"><ChevronRight size={16} /></button>
                <button type="button" onClick={() => panMapBy(-(mapBBox(mapCenter, zoom).maxLat - mapBBox(mapCenter, zoom).minLat) * 0.24, 0)} title="Pan down"><ChevronDown size={16} /></button>
              </div>
            </div>
          </div>
        </section>

        <aside className="control-panel">
          {notice && <div className="notice-banner">{notice}</div>}

          {selectedDevice && selectedDevice.type === 'onu' && (
            <section className="panel-block selected-asset-card">
              <div className="panel-header">
                <h2><Cable size={18} /> Selected ONU</h2>
                <span className="pill">Edit mode</span>
              </div>
              <div className="selected-asset-grid">
                <div>
                  <label>Serial</label>
                  <strong>{selectedDevice.serialNumber ?? selectedDevice.name}</strong>
                </div>
                <div>
                  <label>Status</label>
                  <strong className={isOnuUp(selectedState) ? 'text-up' : 'text-down'}>{isOnuUp(selectedState) ? 'Working' : 'Down'}</strong>
                </div>
                <div>
                  <label>Location</label>
                  <strong>{selectedDevice.lat.toFixed(5)}, {selectedDevice.lng.toFixed(5)}</strong>
                </div>
                <div>
                  <label>Parent</label>
                  <strong>{devices.find((device) => device.id === selectedDevice.parentId)?.name ?? 'Root'}</strong>
                </div>
              </div>

              <form
                className="selected-asset-form"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  const parentId = String(form.get('parentId') || '');
                  const customerId = String(form.get('customerId') || '');
                  const nextParent = parentId || null;
                  const nextCustomer = customerId || null;
                  const saved = await api.updateTopologyDevice(selectedDevice.id, {
                    parentId: nextParent,
                    customerId: nextCustomer,
                    latitude: selectedDevice.lat,
                    longitude: selectedDevice.lng,
                  });
                  setDevices((current) => current.map((device) =>
                    device.id === selectedDevice.id
                      ? { ...device, parentId: saved.id ? saved.parentId ?? undefined : nextParent ?? undefined, customerId: saved.customerId ?? nextCustomer ?? undefined }
                      : device,
                  ));
                  setSidebarView('onu');
                  setNotice('ONU details updated');
                }}
              >
                <label className="field-label">Parent device</label>
                <select name="parentId" defaultValue={selectedDevice.parentId ?? ''}>
                  <option value="">No parent</option>
                  {parentOptions.map((device) => (
                    <option key={device.id} value={device.id}>{device.name}</option>
                  ))}
                </select>

                <label className="field-label">Linked user</label>
                <select name="customerId" defaultValue={selectedDevice.customerId ?? ''}>
                  <option value="">Unlinked</option>
                  {users.map((user) => (
                    <option key={user.id} value={user.id}>{user.name}</option>
                  ))}
                </select>

                <div className="move-actions">
                  {mapPick && (
                    <button type="button" className="secondary-button" onClick={moveSelectedToPick}>Move here</button>
                  )}
                  {dirtyDevices[selectedDevice.id] && (
                    <button type="button" className="sync-button" onClick={() => { void saveSelectedDevicePosition(); }}>Save</button>
                  )}
                  {dirtyDevices[selectedDevice.id] && (
                    <button type="button" className="ghost-button" onClick={() => resetMarkerPosition(selectedDevice.id)}>Reset</button>
                  )}
                  <button type="button" className="ghost-button" onClick={clearSelectedOnuTarget}>Clear target</button>
                  <button type="submit" className="secondary-button">Apply</button>
                </div>
              </form>
            </section>
          )}

          {sidebarView === 'onu' && (
            <section className="panel-block detail-block">
              <div className="panel-header">
                <h2><Table2 size={18} /> ONU inventory</h2>
                <span className="pill">Live sync</span>
              </div>
              <div className="search-toolbar">
                <input type="search" placeholder="Search ONUs" value={onuSearch} onChange={(event) => setOnuSearch(event.target.value)} />
                <select value={onuStatusFilter} onChange={(event) => setOnuStatusFilter(event.target.value as 'all' | 'up' | 'down')}>
                  <option value="all">All Status</option>
                  <option value="up">Up</option>
                  <option value="down">Down</option>
                </select>
                <select value={onuSortKey} onChange={(event) => setOnuSortKey(event.target.value as typeof onuSortKey)}>
                  <option value="name">Sort by name</option>
                  <option value="serial">Sort by serial</option>
                  <option value="status">Sort by status</option>
                  <option value="user">Sort by user</option>
                </select>
                <button type="button" className="ghost-button" onClick={() => setOnuSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'))}>
                  {onuSortDirection === 'asc' ? 'Ascending' : 'Descending'}
                </button>
              </div>
              <div className="table-card scrollable">
                <table>
                  <thead>
                    <tr>
                      <th>
                        <button type="button" className="sort-button" onClick={() => handleOnuSort('name')}>
                          ONU {onuSortKey === 'name' ? (onuSortDirection === 'asc' ? '↑' : '↓') : ''}
                        </button>
                      </th>
                      <th>
                        <button type="button" className="sort-button" onClick={() => handleOnuSort('status')}>
                          Status {onuSortKey === 'status' ? (onuSortDirection === 'asc' ? '↑' : '↓') : ''}
                        </button>
                      </th>
                      <th>
                        <button type="button" className="sort-button" onClick={() => handleOnuSort('user')}>
                          User {onuSortKey === 'user' ? (onuSortDirection === 'asc' ? '↑' : '↓') : ''}
                        </button>
                      </th>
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
                          <tr
                            className={`${selectedId === device.id ? 'selected-row' : ''} ${isOnuUp(state) ? '' : 'offline-row'}`}
                            onClick={() => { selectDevice(device.id); setExpandedOnuId((prev) => (prev === device.id ? undefined : device.id)); }}
                          >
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
                                        <div className="move-actions">
                                          {mapPick ? (
                                            <button type="button" className="secondary-button" onClick={moveSelectedToPick}>Move here</button>
                                          ) : (
                                            <button type="button" className="secondary-button" onClick={() => {
                                              setMapPick({ lat: device.lat, lng: device.lng });
                                              setNotice('ONU target set to its current location. Move it to a new point to update the target.');
                                            }}>
                                              Move to ONU
                                            </button>
                                          )}
                                          <button type="button" className="ghost-button" onClick={resetSelectedOnuTarget}>Reset target</button>
                                        </div>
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

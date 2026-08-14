import React, { useState } from 'react';
import { Plus, Edit2, Trash2, X, MapPin } from 'lucide-react';
import { api } from '../lib/api';
import type { Device } from '../contexts/OuiDataContext';

interface DevicesPageProps {
  devices: Device[];
  setDevices: (devices: Device[] | ((prev: Device[]) => Device[])) => void;
  users: Array<{ id: string; name: string }>;
  onuInfo: Array<{ serialNumber: string }>;
  onSelectForMap?: (device: Device) => void;
}

const DEVICE_TYPES = [
  { value: 'olt', label: 'OLT (Optical Line Terminal)' },
  { value: 'splitter', label: 'Splitter' },
  { value: 'router', label: 'Router' },
  { value: 'onu', label: 'ONU (Optical Network Unit)' },
];

export const DevicesPage: React.FC<DevicesPageProps> = ({
  devices,
  setDevices,
  users,
  onuInfo,
  onSelectForMap,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Partial<Device>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<Device['type'] | 'all'>('all');
  const [sortKey, setSortKey] = useState<'name' | 'type' | 'location' | 'serial' | 'user'>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const filteredDevices = devices.filter((device) => {
    const matchesSearch = device.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = filterType === 'all' || device.type === filterType;
    return matchesSearch && matchesType;
  });

  const sortedDevices = [...filteredDevices].sort((a, b) => {
    const typeLabelA = DEVICE_TYPES.find((t) => t.value === a.type)?.label.split('(')[0].trim() ?? a.type;
    const typeLabelB = DEVICE_TYPES.find((t) => t.value === b.type)?.label.split('(')[0].trim() ?? b.type;
    const userA = users.find((u) => u.id === a.customerId)?.name ?? '—';
    const userB = users.find((u) => u.id === b.customerId)?.name ?? '—';
    const locationA = `${a.lat.toFixed(4)}, ${a.lng.toFixed(4)}`;
    const locationB = `${b.lat.toFixed(4)}, ${b.lng.toFixed(4)}`;
    const values = {
      name: [a.name.toLowerCase(), b.name.toLowerCase()],
      type: [typeLabelA.toLowerCase(), typeLabelB.toLowerCase()],
      location: [locationA.toLowerCase(), locationB.toLowerCase()],
      serial: [(a.serialNumber ?? '—').toLowerCase(), (b.serialNumber ?? '—').toLowerCase()],
      user: [userA.toLowerCase(), userB.toLowerCase()],
    }[sortKey];
    const left = values[0];
    const right = values[1];
    const direction = sortDirection === 'asc' ? 1 : -1;
    if (left === right) return 0;
    return left < right ? -1 * direction : 1 * direction;
  });

  const handleSort = (key: typeof sortKey) => {
    setSortKey((current) => {
      if (current === key) {
        setSortDirection((direction) => (direction === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortDirection('asc');
      }
      return key;
    });
  };

  const handleOpenModal = (device?: Device) => {
    if (device) {
      setFormData(device);
      setEditingId(device.id);
      setIsEditing(true);
    } else {
      setFormData({ type: 'onu', lat: 0, lng: 0 });
      setEditingId(null);
      setIsEditing(false);
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setFormData({});
    setEditingId(null);
    setIsEditing(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const payload = {
        type: formData.type as Device['type'],
        name: formData.name || '',
        latitude: Number(formData.lat) || 0,
        longitude: Number(formData.lng) || 0,
        serialNumber: formData.serialNumber || undefined,
        parentId: formData.parentId || undefined,
        customerId: formData.customerId || undefined,
        model: formData.model || undefined,
      };

      if (isEditing && editingId) {
        const response = await api.updateTopologyDevice(editingId, payload);
        setDevices(
          devices.map((d) =>
            d.id === editingId
              ? {
                  ...d,
                  ...formData,
                  lat: Number(response.latitude),
                  lng: Number(response.longitude),
                }
              : d
          )
        );
      } else {
        const response = await api.createTopologyDevice(payload);
        setDevices([
          ...devices,
          {
            ...formData,
            id: response.id,
            lat: Number(response.latitude),
            lng: Number(response.longitude),
          } as Device,
        ]);
      }
      handleCloseModal();
    } catch (error) {
      console.error('Error saving device:', error);
    }
  };

  const handleDelete = async (deviceId: string) => {
    if (!confirm('Are you sure you want to delete this device?')) return;

    try {
      await api.removeTopologyDevice(deviceId);
      setDevices(devices.filter((d) => d.id !== deviceId));
    } catch (error) {
      console.error('Error deleting device:', error);
    }
  };

  return (
    <section className="page-content">
      <header className="command-bar">
        <div>
          <span>Network topology management</span>
          <h1>Devices</h1>
        </div>
        <div className="action-group">
          <input
            type="search"
            placeholder="Search devices..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="search-input"
          />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as Device['type'] | 'all')}
            className="filter-select"
          >
            <option value="all">All Types</option>
            {DEVICE_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
          <button className="primary-button" onClick={() => handleOpenModal()}>
            <Plus size={16} /> Add Device
          </button>
        </div>
      </header>

      <div className="table-card modern-table">
        <table>
          <thead>
            <tr>
              <th><button type="button" className="table-sort-button" onClick={() => handleSort('name')}>Name {sortKey === 'name' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th><button type="button" className="table-sort-button" onClick={() => handleSort('type')}>Type {sortKey === 'type' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th><button type="button" className="table-sort-button" onClick={() => handleSort('location')}>Location {sortKey === 'location' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th><button type="button" className="table-sort-button" onClick={() => handleSort('serial')}>Serial {sortKey === 'serial' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th><button type="button" className="table-sort-button" onClick={() => handleSort('user')}>Linked User {sortKey === 'user' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {sortedDevices.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty-state">
                  No devices found. Add one to get started.
                </td>
              </tr>
            ) : (
              sortedDevices.map((device) => {
                const linkedUser = users.find((u) => u.id === device.customerId);
                return (
                  <tr key={device.id}>
                    <td className="font-semibold">{device.name}</td>
                    <td>
                      <span className="badge type-badge">
                        {DEVICE_TYPES.find((t) => t.value === device.type)?.label.split('(')[0].trim()}
                      </span>
                    </td>
                    <td className="mono">
                      {device.lat.toFixed(4)}, {device.lng.toFixed(4)}
                    </td>
                    <td className="mono">{device.serialNumber || '—'}</td>
                    <td>{linkedUser?.name || '—'}</td>
                    <td className="action-cell">
                      {onSelectForMap && (
                        <button
                          className="icon-button map"
                          onClick={() => onSelectForMap(device)}
                          title="Show on map"
                        >
                          <MapPin size={16} />
                        </button>
                      )}
                      <button
                        className="icon-button edit"
                        onClick={() => handleOpenModal(device)}
                        title="Edit"
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        className="icon-button delete"
                        onClick={() => handleDelete(device.id)}
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="modal-backdrop" onClick={handleCloseModal}>
          <div className="modal-card modern-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{isEditing ? 'Edit Device' : 'Add New Device'}</h2>
              <button className="close-button" onClick={handleCloseModal}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="modal-form">
              <div className="form-group">
                <label htmlFor="name">Device Name *</label>
                <input
                  id="name"
                  type="text"
                  required
                  value={formData.name || ''}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Device name"
                />
              </div>

              <div className="form-group">
                <label htmlFor="type">Device Type *</label>
                <select
                  id="type"
                  required
                  value={formData.type || 'onu'}
                  onChange={(e) =>
                    setFormData({ ...formData, type: e.target.value as Device['type'] })
                  }
                >
                  {DEVICE_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>

              {formData.type === 'onu' && (
                <div className="form-group">
                  <label htmlFor="serialNumber">ONU Serial Number</label>
                  <select
                    id="serialNumber"
                    value={formData.serialNumber || ''}
                    onChange={(e) =>
                      setFormData({ ...formData, serialNumber: e.target.value })
                    }
                  >
                    <option value="">Select Serial Number</option>
                    {onuInfo.map((onu) => (
                      <option key={onu.serialNumber} value={onu.serialNumber}>
                        {onu.serialNumber}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="lat">Latitude *</label>
                  <input
                    id="lat"
                    type="number"
                    step="0.000001"
                    required
                    value={formData.lat || ''}
                    onChange={(e) =>
                      setFormData({ ...formData, lat: Number(e.target.value) })
                    }
                    placeholder="Latitude"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="lng">Longitude *</label>
                  <input
                    id="lng"
                    type="number"
                    step="0.000001"
                    required
                    value={formData.lng || ''}
                    onChange={(e) =>
                      setFormData({ ...formData, lng: Number(e.target.value) })
                    }
                    placeholder="Longitude"
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="customerId">Link User</label>
                <select
                  id="customerId"
                  value={formData.customerId || ''}
                  onChange={(e) =>
                    setFormData({ ...formData, customerId: e.target.value || undefined })
                  }
                >
                  <option value="">No user linked</option>
                  {users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-actions">
                <button type="button" className="ghost-button" onClick={handleCloseModal}>
                  Cancel
                </button>
                <button type="submit" className="primary-button">
                  {isEditing ? 'Update Device' : 'Add Device'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

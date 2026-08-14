import React, { useState } from 'react';
import { Plus, Edit2, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import type { User } from '../contexts/OuiDataContext';

interface UsersPageProps {
  users: User[];
  setUsers: (users: User[] | ((prev: User[]) => User[])) => void;
  onuSerialNumbers: string[];
  linkedOnuSerials?: Record<string, string | undefined>;
}

export const UsersPage: React.FC<UsersPageProps> = ({ users, setUsers, onuSerialNumbers, linkedOnuSerials = {} }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Partial<User>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [sortKey, setSortKey] = useState<'name' | 'accountNo' | 'phone' | 'serial'>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const filteredUsers = users.filter((user) =>
    user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.accountNo.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const sortedUsers = [...filteredUsers].sort((a, b) => {
    const linkedA = linkedOnuSerials[a.id] || a.serialNumber || 'Unlinked';
    const linkedB = linkedOnuSerials[b.id] || b.serialNumber || 'Unlinked';
    const values = {
      name: [a.name, b.name],
      accountNo: [a.accountNo, b.accountNo],
      phone: [(a.phone ?? '—').toLowerCase(), (b.phone ?? '—').toLowerCase()],
      serial: [linkedA.toLowerCase(), linkedB.toLowerCase()],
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

  const handleOpenModal = (user?: User) => {
    if (user) {
      setFormData(user);
      setEditingId(user.id);
      setIsEditing(true);
    } else {
      setFormData({});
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
        name: formData.name || '',
        accountNo: formData.accountNo || '',
        phone: formData.phone,
      };

      if (isEditing && editingId) {
        const response = await api.updateCustomer(editingId, payload);
        const updatedUser: User = {
          ...formData,
          id: editingId,
          name: response.name,
          accountNo: response.accountNo,
          phone: response.phone ?? '',
        } as User;
        setUsers(users.map(u => u.id === editingId ? updatedUser : u));
      } else {
        // Create new user
        const response = await api.createCustomer(payload);
        const newUser: User = {
          id: response.id,
          name: response.name,
          accountNo: response.accountNo,
          phone: response.phone ?? '',
          serialNumber: formData.serialNumber,
        };
        setUsers([...users, newUser]);
      }
      handleCloseModal();
    } catch (error) {
      console.error('Error saving user:', error);
    }
  };

  const handleDelete = async (userId: string) => {
    if (!confirm('Are you sure you want to delete this user?')) return;

    try {
      const result = await api.deleteCustomer(userId);
      if (result.removed) {
        setUsers(users.filter(u => u.id !== userId));
      }
    } catch (error) {
      console.error('Error deleting user:', error);
    }
  };

  return (
    <section className="page-content">
      <header className="command-bar">
        <div>
          <span>Manage customers</span>
          <h1>Users & Accounts</h1>
        </div>
        <div className="action-group">
          <input
            type="search"
            placeholder="Search users..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="search-input"
          />
          <button className="primary-button" onClick={() => handleOpenModal()}>
            <Plus size={16} /> New User
          </button>
        </div>
      </header>

      <div className="table-card modern-table">
        <table>
          <thead>
            <tr>
              <th><button type="button" className="table-sort-button" onClick={() => handleSort('name')}>Name {sortKey === 'name' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th><button type="button" className="table-sort-button" onClick={() => handleSort('accountNo')}>Account Number {sortKey === 'accountNo' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th><button type="button" className="table-sort-button" onClick={() => handleSort('phone')}>Phone {sortKey === 'phone' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th><button type="button" className="table-sort-button" onClick={() => handleSort('serial')}>ONU Serial {sortKey === 'serial' ? (sortDirection === 'asc' ? '↑' : '↓') : ''}</button></th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {sortedUsers.length === 0 ? (
              <tr>
                <td colSpan={5} className="empty-state">
                  No users found. Create one to get started.
                </td>
              </tr>
            ) : (
              sortedUsers.map((user) => {
                const linkedOnuSerial = linkedOnuSerials[user.id] || user.serialNumber || 'Unlinked';
                return (
                  <tr key={user.id}>
                    <td className="font-semibold">{user.name}</td>
                    <td>{user.accountNo}</td>
                    <td>{user.phone || '—'}</td>
                    <td>
                      <span className="badge">{linkedOnuSerial}</span>
                    </td>
                    <td className="action-cell">
                    <button
                      className="icon-button edit"
                      onClick={() => handleOpenModal(user)}
                      title="Edit"
                    >
                      <Edit2 size={16} />
                    </button>
                      <button
                        className="icon-button delete"
                        onClick={() => handleDelete(user.id)}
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
              <h2>{isEditing ? 'Edit User' : 'Create New User'}</h2>
              <button className="close-button" onClick={handleCloseModal}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="modal-form">
              <div className="form-group">
                <label htmlFor="name">Name *</label>
                <input
                  id="name"
                  type="text"
                  required
                  value={formData.name || ''}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Full name"
                />
              </div>

              <div className="form-group">
                <label htmlFor="accountNo">Account Number *</label>
                <input
                  id="accountNo"
                  type="text"
                  required
                  value={formData.accountNo || ''}
                  onChange={(e) => setFormData({ ...formData, accountNo: e.target.value })}
                  placeholder="Account number"
                />
              </div>

              <div className="form-group">
                <label htmlFor="phone">Phone</label>
                <input
                  id="phone"
                  type="tel"
                  value={formData.phone || ''}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="Phone number"
                />
              </div>

              <div className="form-group">
                <label htmlFor="serialNumber">Link ONU</label>
                <select
                  id="serialNumber"
                  value={formData.serialNumber || ''}
                  onChange={(e) => setFormData({ ...formData, serialNumber: e.target.value })}
                >
                  <option value="">Select ONU Serial Number</option>
                  {onuSerialNumbers.map((sn) => (
                    <option key={sn} value={sn}>
                      {sn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-actions">
                <button type="button" className="ghost-button" onClick={handleCloseModal}>
                  Cancel
                </button>
                <button type="submit" className="primary-button">
                  {isEditing ? 'Update User' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

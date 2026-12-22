'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Pencil, Plus, Trash2, Users } from 'lucide-react';
import DashboardLayout from '@/components/layout/dashboard-layout';
import ManagementModal from '@/components/layout/management-modal';
import { useAuth } from '@/contexts/auth-context';

interface POSUser {
  id: number;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  occupation: Occupation;
  storeId: number | null;
  storeName: string | null;
}

interface StoreBranch {
  id: number;
  name: string;
  location: string;
  status: 'ACTIVE' | 'INACTIVE';
}

type Occupation = 'STOCKKEEPER' | 'MANAGER' | 'CASHIER';

interface UserForm {
  fullName: string;
  username: string;
  email: string;
  phone: string;
  occupation: Occupation | '';
  storeId: string;
  password: string;
  confirmPassword: string;
}

const emptyForm: UserForm = {
  fullName: '',
  username: '',
  email: '',
  phone: '',
  occupation: '',
  storeId: '',
  password: '',
  confirmPassword: '',
};

const occupations: { value: Occupation; label: string }[] = [
  { value: 'STOCKKEEPER', label: 'Stockkeeper' },
  { value: 'MANAGER', label: 'Manager' },
  { value: 'CASHIER', label: 'Cashier' },
];

export default function UsersPage() {
  const { token } = useAuth();
  const [users, setUsers] = useState<POSUser[]>([]);
  const [stores, setStores] = useState<StoreBranch[]>([]);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [editingUser, setEditingUser] = useState<POSUser | null>(null);
  const [deletingUser, setDeletingUser] = useState<POSUser | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingStores, setIsLoadingStores] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [storeError, setStoreError] = useState('');
  const [notice, setNotice] = useState('');

  const loadUsers = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError('');

    try {
      const response = await fetch('/api/users', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load users.');
      setUsers(data.users);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load users.');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  const loadStores = useCallback(async () => {
    if (!token) return;
    setIsLoadingStores(true);
    setStoreError('');

    try {
      const response = await fetch('/api/stores', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load stores.');
      setStores(data.stores);
    } catch (loadError) {
      setStoreError(loadError instanceof Error ? loadError.message : 'Unable to load stores.');
    } finally {
      setIsLoadingStores(false);
    }
  }, [token]);

  useEffect(() => {
    void loadUsers();
    void loadStores();
  }, [loadStores, loadUsers]);

  const openAddModal = () => {
    void loadStores();
    setEditingUser(null);
    setForm(emptyForm);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setError('');
    setNotice('');
    setIsModalOpen(true);
  };

  const openEditModal = (user: POSUser) => {
    void loadStores();
    setEditingUser(user);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setForm({
      fullName: user.fullName,
      username: user.username,
      email: user.email,
      phone: user.phone,
      occupation: user.occupation,
      storeId: user.storeId === null ? '' : String(user.storeId),
      password: '',
      confirmPassword: '',
    });
    setError('');
    setNotice('');
    setIsModalOpen(true);
  };

  const saveUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!editingUser && !form.password) {
      setError('A password is required for a new user.');
      return;
    }

    setIsSaving(true);
    setError('');

    try {
      const response = await fetch(
        editingUser ? `/api/users/${editingUser.id}` : '/api/users',
        {
          method: editingUser ? 'PUT' : 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(form),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to save the user.');

      setIsModalOpen(false);
      setEditingUser(null);
      setForm(emptyForm);
      setNotice(editingUser ? 'User updated.' : 'User added.');
      await loadUsers();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save the user.');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteUser = async () => {
    if (!token || !deletingUser) return;
    setError('');

    try {
      const response = await fetch(`/api/users/${deletingUser.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to delete the user.');

      setDeletingUser(null);
      setNotice('User deleted.');
      await loadUsers();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete the user.');
    }
  };

  const closeFormModal = () => {
    setIsModalOpen(false);
    setEditingUser(null);
    setForm(emptyForm);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setError('');
  };

  return (
    <DashboardLayout>
      <div className="p-6">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-white">Users</h1>
            <p className="mt-1 text-gray-400">Manage staff accounts for your POS.</p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white transition hover:bg-blue-500"
          >
            <Plus className="h-5 w-5" />
            Add user
          </button>
        </div>

        {error && !isModalOpen && (
          <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mb-4 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-300">
            {notice}
          </p>
        )}

        <div className="overflow-hidden rounded-xl border border-white/10 bg-white/5">
          {isLoading ? (
            <p className="p-8 text-center text-gray-300">Loading users...</p>
          ) : users.length === 0 ? (
            <div className="p-12 text-center">
              <Users className="mx-auto mb-3 h-12 w-12 text-gray-500" />
              <p className="font-medium text-white">No users added yet</p>
              <p className="mt-1 text-sm text-gray-400">Add staff accounts to your POS.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead className="border-b border-white/10 bg-white/5 text-gray-400">
                  <tr>
                    <th className="px-5 py-4 font-medium">Full name</th>
                    <th className="px-5 py-4 font-medium">Username</th>
                    <th className="px-5 py-4 font-medium">Email</th>
                    <th className="px-5 py-4 font-medium">Phone</th>
                    <th className="px-5 py-4 font-medium">Occupation</th>
                    <th className="px-5 py-4 font-medium">Store / warehouse</th>
                    <th className="px-5 py-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {users.map((user) => (
                    <tr key={user.id} className="text-gray-200">
                      <td className="px-5 py-4 font-medium text-white">{user.fullName}</td>
                      <td className="px-5 py-4">{user.username}</td>
                      <td className="px-5 py-4">{user.email}</td>
                      <td className="px-5 py-4">{user.phone}</td>
                      <td className="px-5 py-4">
                        {occupations.find(({ value }) => value === user.occupation)?.label ?? user.occupation}
                      </td>
                      <td className="px-5 py-4">{user.storeName ?? 'Not assigned'}</td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(user)}
                            aria-label={`Edit ${user.fullName}`}
                            className="rounded-lg p-2 text-gray-300 transition hover:bg-white/10 hover:text-white"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingUser(user)}
                            aria-label={`Delete ${user.fullName}`}
                            className="rounded-lg p-2 text-red-300 transition hover:bg-red-500/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {isModalOpen && (
        <ManagementModal
          title={editingUser ? 'Edit user' : 'Add user'}
          onClose={closeFormModal}
        >
          <form onSubmit={saveUser} className="space-y-4">
            <label className="block text-sm font-medium text-gray-200">
              Full name
              <input
                required
                maxLength={200}
                autoComplete="name"
                value={form.fullName}
                onChange={(event) => setForm({ ...form, fullName: event.target.value })}
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400"
              />
            </label>
            <label className="block text-sm font-medium text-gray-200">
              Username
              <input
                required
                maxLength={150}
                autoComplete="username"
                value={form.username}
                onChange={(event) => setForm({ ...form, username: event.target.value })}
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400"
              />
            </label>
            <label className="block text-sm font-medium text-gray-200">
              Email
              <input
                required
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400"
              />
            </label>
            <label className="block text-sm font-medium text-gray-200">
              Phone
              <input
                required
                type="tel"
                maxLength={40}
                autoComplete="tel"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400"
              />
            </label>
            <label className="block text-sm font-medium text-gray-200">
              Occupation
              <select
                required
                value={form.occupation}
                onChange={(event) => {
                  const selectedOccupation = occupations.find(
                    ({ value }) => value === event.target.value,
                  );
                  if (selectedOccupation) {
                    setForm({ ...form, occupation: selectedOccupation.value });
                  }
                }}
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400"
              >
                <option value="" disabled className="bg-slate-900">
                  Select an occupation
                </option>
                {occupations.map(({ value, label }) => (
                  <option key={value} value={value} className="bg-slate-900">
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-gray-200">
              Store / warehouse
              <select
                required
                value={form.storeId}
                onChange={(event) => setForm({ ...form, storeId: event.target.value })}
                disabled={isLoadingStores || stores.length === 0}
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400 disabled:opacity-60"
              >
                <option value="" disabled className="bg-slate-900">
                  {isLoadingStores ? 'Loading stores...' : 'Select a store or warehouse'}
                </option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id} className="bg-slate-900">
                    {store.name} — {store.location}
                    {store.status === 'INACTIVE' ? ' (Inactive)' : ''}
                  </option>
                ))}
              </select>
              {storeError ? (
                <span role="alert" className="mt-2 block text-sm text-red-300">{storeError}</span>
              ) : stores.length === 0 && !isLoadingStores ? (
                <span className="mt-2 block text-sm text-gray-400">
                  Add a store or warehouse before creating a user.
                </span>
              ) : null}
            </label>
            <label className="block text-sm font-medium text-gray-200">
              {editingUser ? 'New password (optional)' : 'Password'}
              <div className="relative mt-2">
                <input
                  required={!editingUser}
                  minLength={8}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(event) => setForm({ ...form, password: event.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 pr-12 text-white outline-none focus:border-blue-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex items-center px-4 text-gray-300 hover:text-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-400"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </label>
            <label className="block text-sm font-medium text-gray-200">
              Confirm password
              <div className="relative mt-2">
                <input
                  required={!editingUser || Boolean(form.password)}
                  minLength={8}
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={form.confirmPassword}
                  onChange={(event) =>
                    setForm({ ...form, confirmPassword: event.target.value })
                  }
                  className="w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 pr-12 text-white outline-none focus:border-blue-400"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((visible) => !visible)}
                  aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                  aria-pressed={showConfirmPassword}
                  className="absolute inset-y-0 right-0 flex items-center px-4 text-gray-300 hover:text-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-400"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </label>
            {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={closeFormModal}
                className="rounded-lg border border-white/15 px-4 py-2.5 text-gray-200 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving || isLoadingStores || stores.length === 0 || Boolean(storeError)}
                className="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {isSaving ? 'Saving...' : editingUser ? 'Save changes' : 'Add user'}
              </button>
            </div>
          </form>
        </ManagementModal>
      )}

      {deletingUser && (
        <ManagementModal title="Delete user" onClose={() => setDeletingUser(null)}>
          <p className="text-sm text-gray-300">
            Remove <span className="font-semibold text-white">{deletingUser.fullName}</span> from your users?
          </p>
          {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDeletingUser(null)}
              className="rounded-lg border border-white/15 px-4 py-2.5 text-gray-200 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={deleteUser}
              className="rounded-lg bg-red-600 px-4 py-2.5 font-semibold text-white hover:bg-red-500"
            >
              Delete user
            </button>
          </div>
        </ManagementModal>
      )}
    </DashboardLayout>
  );
}

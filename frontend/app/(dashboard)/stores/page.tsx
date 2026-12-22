'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import DashboardLayout from '@/components/layout/dashboard-layout';
import ManagementModal from '@/components/layout/management-modal';
import { useAuth } from '@/contexts/auth-context';

interface StoreBranch {
  id: number;
  name: string;
  location: string;
  phone: string;
  status: 'ACTIVE' | 'INACTIVE';
}

type StoreForm = Omit<StoreBranch, 'id'>;

function isStoreStatus(value: string): value is StoreForm['status'] {
  return value === 'ACTIVE' || value === 'INACTIVE';
}

const emptyForm: StoreForm = {
  name: '',
  location: '',
  phone: '',
  status: 'ACTIVE',
};

export default function StoresPage() {
  const { token } = useAuth();
  const [stores, setStores] = useState<StoreBranch[]>([]);
  const [form, setForm] = useState<StoreForm>(emptyForm);
  const [editingStore, setEditingStore] = useState<StoreBranch | null>(null);
  const [deletingStore, setDeletingStore] = useState<StoreBranch | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadStores = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError('');

    try {
      const response = await fetch('/api/stores', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load stores.');
      setStores(data.stores);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load stores.');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadStores();
  }, [loadStores]);

  const openAddModal = () => {
    setEditingStore(null);
    setForm(emptyForm);
    setIsModalOpen(true);
    setError('');
    setNotice('');
  };

  const openEditModal = (store: StoreBranch) => {
    setEditingStore(store);
    setIsModalOpen(true);
    setForm({
      name: store.name,
      location: store.location,
      phone: store.phone,
      status: store.status,
    });
    setError('');
    setNotice('');
  };

  const saveStore = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setIsSaving(true);
    setError('');

    try {
      const response = await fetch(
        editingStore ? `/api/stores/${editingStore.id}` : '/api/stores',
        {
          method: editingStore ? 'PUT' : 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(form),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to save the store.');

      setEditingStore(null);
      setForm(emptyForm);
      setIsModalOpen(false);
      setNotice(editingStore ? 'Store updated.' : 'Store added.');
      await loadStores();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save the store.');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteStore = async () => {
    if (!token || !deletingStore) return;
    setError('');

    try {
      const response = await fetch(`/api/stores/${deletingStore.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to delete the store.');

      setDeletingStore(null);
      setNotice('Store deleted.');
      await loadStores();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete the store.');
    }
  };

  return (
    <DashboardLayout>
      <div className="p-6">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-white">Stores / Branches</h1>
            <p className="mt-1 text-gray-400">Manage your business locations.</p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white transition hover:bg-blue-500"
          >
            <Plus className="h-5 w-5" />
            Add store / branch
          </button>
        </div>

        {error && (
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
            <p className="p-8 text-center text-gray-300">Loading stores...</p>
          ) : stores.length === 0 ? (
            <div className="p-12 text-center">
              <Building2 className="mx-auto mb-3 h-12 w-12 text-gray-500" />
              <p className="font-medium text-white">No stores added yet</p>
              <p className="mt-1 text-sm text-gray-400">Add your first store or branch to get started.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="border-b border-white/10 bg-white/5 text-gray-400">
                  <tr>
                    <th className="px-5 py-4 font-medium">Store / Branch</th>
                    <th className="px-5 py-4 font-medium">Location</th>
                    <th className="px-5 py-4 font-medium">Phone</th>
                    <th className="px-5 py-4 font-medium">Status</th>
                    <th className="px-5 py-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {stores.map((store) => (
                    <tr key={store.id} className="text-gray-200">
                      <td className="px-5 py-4 font-medium text-white">{store.name}</td>
                      <td className="px-5 py-4">{store.location}</td>
                      <td className="px-5 py-4">{store.phone}</td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          store.status === 'ACTIVE'
                            ? 'bg-green-500/10 text-green-300'
                            : 'bg-gray-500/10 text-gray-300'
                        }`}>
                          {store.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(store)}
                            aria-label={`Edit ${store.name}`}
                            className="rounded-lg p-2 text-gray-300 transition hover:bg-white/10 hover:text-white"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingStore(store)}
                            aria-label={`Delete ${store.name}`}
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
          title={editingStore ? 'Edit store / branch' : 'Add store / branch'}
          onClose={() => {
            setIsModalOpen(false);
            setEditingStore(null);
            setForm(emptyForm);
          }}
        >
          <form onSubmit={saveStore} className="space-y-4">
            <label className="block text-sm font-medium text-gray-200">
              Store / Branch Name
              <input
                required
                maxLength={200}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400"
              />
            </label>
            <label className="block text-sm font-medium text-gray-200">
              Location
              <input
                required
                maxLength={255}
                value={form.location}
                onChange={(event) => setForm({ ...form, location: event.target.value })}
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400"
              />
            </label>
            <label className="block text-sm font-medium text-gray-200">
              Store / Branch Phone
              <input
                required
                maxLength={40}
                type="tel"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400"
              />
            </label>
            <label className="block text-sm font-medium text-gray-200">
              Status
              <select
                value={form.status}
                onChange={(event) => {
                  if (isStoreStatus(event.target.value)) {
                    setForm({ ...form, status: event.target.value });
                  }
                }}
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400"
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </label>
            {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingStore(null);
                  setForm(emptyForm);
                }}
                className="rounded-lg border border-white/15 px-4 py-2.5 text-gray-200 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {isSaving ? 'Saving...' : editingStore ? 'Save changes' : 'Add store'}
              </button>
            </div>
          </form>
        </ManagementModal>
      )}

      {deletingStore && (
        <ManagementModal
          title="Delete store / branch"
          onClose={() => setDeletingStore(null)}
        >
          <p className="text-sm text-gray-300">
            Delete <span className="font-semibold text-white">{deletingStore.name}</span>? This cannot be undone.
          </p>
          {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDeletingStore(null)}
              className="rounded-lg border border-white/15 px-4 py-2.5 text-gray-200 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={deleteStore}
              className="rounded-lg bg-red-600 px-4 py-2.5 font-semibold text-white hover:bg-red-500"
            >
              Delete
            </button>
          </div>
        </ManagementModal>
      )}
    </DashboardLayout>
  );
}

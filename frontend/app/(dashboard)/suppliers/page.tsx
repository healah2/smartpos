'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import DashboardLayout from '@/components/layout/dashboard-layout';
import ManagementModal from '@/components/layout/management-modal';
import { useAuth } from '@/contexts/auth-context';

interface Supplier {
  id: number;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
}

type SupplierForm = Omit<Supplier, 'id'>;

const emptyForm: SupplierForm = {
  name: '',
  company: '',
  email: '',
  phone: '',
  address: '',
};

export default function SuppliersPage() {
  const { token } = useAuth();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [form, setForm] = useState<SupplierForm>(emptyForm);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [deletingSupplier, setDeletingSupplier] = useState<Supplier | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadSuppliers = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError('');

    try {
      const response = await fetch('/api/suppliers', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load suppliers.');
      setSuppliers(data.suppliers);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load suppliers.');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadSuppliers();
  }, [loadSuppliers]);

  const openAddModal = () => {
    setEditingSupplier(null);
    setForm(emptyForm);
    setError('');
    setNotice('');
    setIsModalOpen(true);
  };

  const openEditModal = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setForm({
      name: supplier.name,
      company: supplier.company,
      email: supplier.email,
      phone: supplier.phone,
      address: supplier.address,
    });
    setError('');
    setNotice('');
    setIsModalOpen(true);
  };

  const saveSupplier = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setIsSaving(true);
    setError('');

    try {
      const response = await fetch(
        editingSupplier ? `/api/suppliers/${editingSupplier.id}` : '/api/suppliers',
        {
          method: editingSupplier ? 'PUT' : 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(form),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to save the supplier.');

      setIsModalOpen(false);
      setEditingSupplier(null);
      setForm(emptyForm);
      setNotice(editingSupplier ? 'Supplier updated.' : 'Supplier added.');
      await loadSuppliers();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save the supplier.');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteSupplier = async () => {
    if (!token || !deletingSupplier) return;
    setError('');

    try {
      const response = await fetch(`/api/suppliers/${deletingSupplier.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to delete the supplier.');

      setDeletingSupplier(null);
      setNotice('Supplier deleted.');
      await loadSuppliers();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete the supplier.');
    }
  };

  const closeFormModal = () => {
    setIsModalOpen(false);
    setEditingSupplier(null);
    setForm(emptyForm);
    setError('');
  };

  return (
    <DashboardLayout>
      <div className="p-6">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-white">Suppliers</h1>
            <p className="mt-1 text-gray-400">Manage supplier and company contacts.</p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white transition hover:bg-blue-500"
          >
            <Plus className="h-5 w-5" />
            Add supplier
          </button>
        </div>

        {error && !isModalOpen && !deletingSupplier && (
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
            <p className="p-8 text-center text-gray-300">Loading suppliers...</p>
          ) : suppliers.length === 0 ? (
            <div className="p-12 text-center">
              <Building2 className="mx-auto mb-3 h-12 w-12 text-gray-500" />
              <p className="font-medium text-white">No suppliers added yet</p>
              <p className="mt-1 text-sm text-gray-400">Add supplier details to keep your contacts organized.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="border-b border-white/10 bg-white/5 text-gray-400">
                  <tr>
                    <th className="px-5 py-4 font-medium">Supplier name</th>
                    <th className="px-5 py-4 font-medium">Company</th>
                    <th className="px-5 py-4 font-medium">Email</th>
                    <th className="px-5 py-4 font-medium">Phone</th>
                    <th className="px-5 py-4 font-medium">Address</th>
                    <th className="px-5 py-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {suppliers.map((supplier) => (
                    <tr key={supplier.id} className="text-gray-200">
                      <td className="px-5 py-4 font-medium text-white">{supplier.name}</td>
                      <td className="px-5 py-4">{supplier.company}</td>
                      <td className="px-5 py-4">{supplier.email}</td>
                      <td className="px-5 py-4">{supplier.phone}</td>
                      <td className="max-w-64 truncate px-5 py-4">{supplier.address}</td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(supplier)}
                            aria-label={`Edit ${supplier.name}`}
                            className="rounded-lg p-2 text-gray-300 transition hover:bg-white/10 hover:text-white"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingSupplier(supplier)}
                            aria-label={`Delete ${supplier.name}`}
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
          title={editingSupplier ? 'Edit supplier' : 'Add supplier'}
          onClose={closeFormModal}
        >
          <form onSubmit={saveSupplier} className="space-y-4">
            <label className="block text-sm font-medium text-gray-200">
              Supplier name
              <input
                required
                maxLength={200}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400"
              />
            </label>
            <label className="block text-sm font-medium text-gray-200">
              Company
              <input
                required
                maxLength={200}
                value={form.company}
                onChange={(event) => setForm({ ...form, company: event.target.value })}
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
              Address
              <textarea
                required
                rows={3}
                value={form.address}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
                className="mt-2 w-full resize-y rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400"
              />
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
                disabled={isSaving}
                className="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {isSaving ? 'Saving...' : editingSupplier ? 'Save changes' : 'Add supplier'}
              </button>
            </div>
          </form>
        </ManagementModal>
      )}

      {deletingSupplier && (
        <ManagementModal title="Delete supplier" onClose={() => setDeletingSupplier(null)}>
          <p className="text-sm text-gray-300">
            Remove <span className="font-semibold text-white">{deletingSupplier.name}</span> from your suppliers?
          </p>
          {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDeletingSupplier(null)}
              className="rounded-lg border border-white/15 px-4 py-2.5 text-gray-200 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={deleteSupplier}
              className="rounded-lg bg-red-600 px-4 py-2.5 font-semibold text-white hover:bg-red-500"
            >
              Delete supplier
            </button>
          </div>
        </ManagementModal>
      )}
    </DashboardLayout>
  );
}

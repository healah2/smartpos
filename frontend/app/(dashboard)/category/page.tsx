'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import DashboardLayout from '@/components/layout/dashboard-layout';
import ManagementModal from '@/components/layout/management-modal';
import { useAuth } from '@/contexts/auth-context';

interface Category {
  id: number;
  name: string;
}

export default function CategoryPage() {
  const { token } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadCategories = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError('');

    try {
      const response = await fetch('/api/categories', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load categories.');
      setCategories(data.categories);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load categories.');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const openAddModal = () => {
    setEditingCategory(null);
    setName('');
    setError('');
    setNotice('');
    setIsModalOpen(true);
  };

  const openEditModal = (category: Category) => {
    setEditingCategory(category);
    setName(category.name);
    setError('');
    setNotice('');
    setIsModalOpen(true);
  };

  const saveCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setIsSaving(true);
    setError('');

    try {
      const response = await fetch(
        editingCategory ? `/api/categories/${editingCategory.id}` : '/api/categories',
        {
          method: editingCategory ? 'PUT' : 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ name }),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to save the category.');

      setIsModalOpen(false);
      setEditingCategory(null);
      setName('');
      setNotice(editingCategory ? 'Category updated.' : 'Category added.');
      await loadCategories();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save the category.');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteCategory = async () => {
    if (!token || !deletingCategory) return;
    setError('');

    try {
      const response = await fetch(`/api/categories/${deletingCategory.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to delete the category.');

      setDeletingCategory(null);
      setNotice('Category deleted.');
      await loadCategories();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete the category.');
    }
  };

  const closeFormModal = () => {
    setIsModalOpen(false);
    setEditingCategory(null);
    setName('');
    setError('');
  };

  return (
    <DashboardLayout>
      <div className="p-6">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-white">Categories</h1>
            <p className="mt-1 text-gray-400">Organize products by category.</p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white transition hover:bg-blue-500"
          >
            <Plus className="h-5 w-5" />
            Add category
          </button>
        </div>

        {error && !isModalOpen && !deletingCategory && (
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
            <p className="p-8 text-center text-gray-300">Loading categories...</p>
          ) : categories.length === 0 ? (
            <div className="p-12 text-center">
              <Tags className="mx-auto mb-3 h-12 w-12 text-gray-500" />
              <p className="font-medium text-white">No categories added yet</p>
              <p className="mt-1 text-sm text-gray-400">Add a category to organize your products.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-white/5 text-gray-400">
                  <tr>
                    <th className="px-5 py-4 font-medium">Category name</th>
                    <th className="px-5 py-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {categories.map((category) => (
                    <tr key={category.id} className="text-gray-200">
                      <td className="px-5 py-4 font-medium text-white">{category.name}</td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(category)}
                            aria-label={`Edit ${category.name}`}
                            className="rounded-lg p-2 text-gray-300 transition hover:bg-white/10 hover:text-white"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeletingCategory(category);
                              setError('');
                            }}
                            aria-label={`Delete ${category.name}`}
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
          title={editingCategory ? 'Edit category' : 'Add category'}
          onClose={closeFormModal}
        >
          <form onSubmit={saveCategory} className="space-y-4">
            <label className="block text-sm font-medium text-gray-200">
              Category name
              <input
                autoFocus
                required
                maxLength={150}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400"
                placeholder="Enter category name"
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
                {isSaving ? 'Saving...' : editingCategory ? 'Save changes' : 'Save category'}
              </button>
            </div>
          </form>
        </ManagementModal>
      )}

      {deletingCategory && (
        <ManagementModal
          title="Delete category"
          onClose={() => setDeletingCategory(null)}
        >
          <p className="text-sm text-gray-300">
            Delete <span className="font-semibold text-white">{deletingCategory.name}</span>?
          </p>
          {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setDeletingCategory(null)}
              className="rounded-lg border border-white/15 px-4 py-2.5 text-gray-200 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={deleteCategory}
              className="rounded-lg bg-red-600 px-4 py-2.5 font-semibold text-white hover:bg-red-500"
            >
              Delete category
            </button>
          </div>
        </ManagementModal>
      )}
    </DashboardLayout>
  );
}

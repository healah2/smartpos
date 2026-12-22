'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Image from 'next/image';
import { Boxes, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import DashboardLayout from '@/components/layout/dashboard-layout';
import ManagementModal from '@/components/layout/management-modal';
import { useAuth } from '@/contexts/auth-context';

interface LookupOption {
  id: number;
  name: string;
}

interface Product {
  id: number;
  batch: string;
  name: string;
  imageUrl: string | null;
  description: string;
  costPrice: string;
  sellingPrice: string;
  quantity: number;
  initialQuantity: number;
  supplierId: number;
  supplierName: string;
  categoryId: number;
  categoryName: string;
  storeId: number;
  storeName: string;
  manufactureDate: string;
  expiryDate: string;
}

interface ProductForm {
  batch: string;
  name: string;
  description: string;
  costPrice: string;
  sellingPrice: string;
  quantity: string;
  supplierId: string;
  categoryId: string;
  storeId: string;
  manufactureDate: string;
  expiryDate: string;
}

interface StockProduct {
  id: number;
  batch: string;
  name: string;
  quantity: number;
  costPrice: string;
  sellingPrice: string;
  storeName: string;
}

interface InventoryAlertItem { id: number; name: string; batch: string; quantity: number; expiryDate: string; storeName: string }

const emptyForm: ProductForm = {
  batch: '',
  name: '',
  description: '',
  costPrice: '',
  sellingPrice: '',
  quantity: '',
  supplierId: '',
  categoryId: '',
  storeId: '',
  manufactureDate: '',
  expiryDate: '',
};

const inputClassName =
  'mt-2 w-full rounded-lg border border-white/15 bg-slate-950/30 px-4 py-3 text-white outline-none focus:border-blue-400';

function getStockPercentage(product: Product) {
  return product.initialQuantity > 0
    ? (product.quantity / product.initialQuantity) * 100
    : 0;
}

function getStockStatusColor(percentage: number) {
  if (percentage < 20) return 'bg-red-500';
  if (percentage < 50) return 'bg-yellow-400';
  return 'bg-green-500';
}

export default function ProductsPage() {
  const { token, user } = useAuth();
  const canManageProducts = user?.role === 'ADMIN' || user?.occupation === 'STOCKKEEPER';
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<LookupOption[]>([]);
  const [categories, setCategories] = useState<LookupOption[]>([]);
  const [stores, setStores] = useState<LookupOption[]>([]);
  const [alerts, setAlerts] = useState<{ lowStock: InventoryAlertItem[]; expiring: InventoryAlertItem[]; expired: InventoryAlertItem[] }>({ lowStock: [], expiring: [], expired: [] });
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isStockModalOpen, setIsStockModalOpen] = useState(false);
  const [stockBatch, setStockBatch] = useState('');
  const [stockMatches, setStockMatches] = useState<StockProduct[]>([]);
  const [selectedStockProduct, setSelectedStockProduct] = useState<StockProduct | null>(null);
  const [quantityToAdd, setQuantityToAdd] = useState('');
  const [stockCostPrice, setStockCostPrice] = useState('');
  const [stockSellingPrice, setStockSellingPrice] = useState('');
  const [isSearchingStock, setIsSearchingStock] = useState(false);
  const [isUpdatingStock, setIsUpdatingStock] = useState(false);
  const [stockError, setStockError] = useState('');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [duplicateProduct, setDuplicateProduct] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadProducts = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError('');

    try {
      const headers = { Authorization: `Bearer ${token}` };
      if (!canManageProducts) {
        const response = await fetch('/api/products', { headers, cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to load products.');
        setProducts(data.products);
        return;
      }

      const [productsResponse, suppliersResponse, categoriesResponse, storesResponse] =
        await Promise.all([
          fetch('/api/products', { headers, cache: 'no-store' }),
          fetch('/api/suppliers', { headers, cache: 'no-store' }),
          fetch('/api/categories', { headers, cache: 'no-store' }),
          fetch('/api/stores', { headers, cache: 'no-store' }),
        ]);
      const [productsData, suppliersData, categoriesData, storesData] = await Promise.all([
        productsResponse.json(),
        suppliersResponse.json(),
        categoriesResponse.json(),
        storesResponse.json(),
      ]);

      for (const [response, data] of [
        [productsResponse, productsData],
        [suppliersResponse, suppliersData],
        [categoriesResponse, categoriesData],
        [storesResponse, storesData],
      ] as const) {
        if (!response.ok) throw new Error(data.error || 'Unable to load product data.');
      }

      setProducts(productsData.products);
      setSuppliers(suppliersData.suppliers);
      setCategories(categoriesData.categories);
      setStores(storesData.stores);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load product data.');
    } finally {
      setIsLoading(false);
    }
  }, [token, canManageProducts]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (!token || !canManageProducts) return;
    fetch('/api/inventory/alerts', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Unable to load inventory alerts.'); setAlerts(data); })
      .catch((alertError) => console.error('Unable to load inventory alerts:', alertError));
  }, [token, canManageProducts]);

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(editingProduct?.imageUrl || null);
      return;
    }
    const previewUrl = URL.createObjectURL(imageFile);
    setImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [imageFile, editingProduct]);

  const openAddModal = () => {
    setEditingProduct(null);
    setDuplicateProduct(null);
    setForm(emptyForm);
    setImageFile(null);
    setError('');
    setNotice('');
    setIsModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setDuplicateProduct(null);
    setImageFile(null);
    setForm({
      batch: product.batch,
      name: product.name,
      description: product.description,
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
      quantity: String(product.quantity),
      supplierId: String(product.supplierId),
      categoryId: String(product.categoryId),
      storeId: String(product.storeId),
      manufactureDate: product.manufactureDate,
      expiryDate: product.expiryDate,
    });
    setError('');
    setNotice('');
    setIsModalOpen(true);
  };

  const saveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setIsSaving(true);
    setError('');

    try {
      const productData = new FormData();
      for (const [key, value] of Object.entries(form)) productData.append(key, value);
      if (imageFile) productData.append('image', imageFile);

      const response = await fetch(
        editingProduct ? `/api/products/${editingProduct.id}` : '/api/products',
        {
          method: editingProduct ? 'PUT' : 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: productData,
        },
      );
      const data = await response.json();
      if (!response.ok) {
        if (data.duplicateProduct) {
          setDuplicateProduct(data.duplicateProduct as Product);
          setError('');
          return;
        }
        throw new Error(data.error || 'Unable to save the product.');
      }

      setIsModalOpen(false);
      setEditingProduct(null);
      setForm(emptyForm);
      setImageFile(null);
      setDuplicateProduct(null);
      setNotice(data.stockUpdated
        ? `Stock quantity increased by ${data.addedQuantity}.`
        : editingProduct ? 'Product updated.' : 'Product added.');
      await loadProducts();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save the product.');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteProduct = async () => {
    if (!token || !deletingProduct) return;
    setError('');

    try {
      const response = await fetch(`/api/products/${deletingProduct.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to delete the product.');

      setDeletingProduct(null);
      setNotice('Product deleted.');
      await loadProducts();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete the product.');
    }
  };

  const closeFormModal = () => {
    setIsModalOpen(false);
    setEditingProduct(null);
    setDuplicateProduct(null);
    setForm(emptyForm);
    setImageFile(null);
    setError('');
  };

  const updateForm = (field: keyof ProductForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const editDuplicateProduct = () => {
    if (!duplicateProduct) return;
    const existing = duplicateProduct;
    setEditingProduct(existing);
    setForm((current) => ({
      ...current,
      quantity: String(existing.quantity + (Number.parseInt(current.quantity, 10) || 0)),
    }));
    setDuplicateProduct(null);
    setError('');
  };

  const openStockModal = () => {
    setStockBatch('');
    setStockMatches([]);
    setSelectedStockProduct(null);
    setQuantityToAdd('');
    setStockCostPrice('');
    setStockSellingPrice('');
    setStockError('');
    setIsStockModalOpen(true);
  };

  const findStockProduct = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (!token) return;
    setIsSearchingStock(true);
    setStockError('');
    setSelectedStockProduct(null);
    try {
      const response = await fetch(`/api/products/stock?batch=${encodeURIComponent(stockBatch.trim())}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to find this batch.');
      setStockMatches(data.products as StockProduct[]);
      if (!data.products.length) {
        setStockError('No product was found for that batch. Check the batch and try again.');
      } else if (data.products.length === 1) {
        chooseStockProduct(data.products[0]);
      }
    } catch (findError) {
      setStockError(findError instanceof Error ? findError.message : 'Unable to find this batch.');
    } finally {
      setIsSearchingStock(false);
    }
  };

  const chooseStockProduct = (product: StockProduct) => {
    setSelectedStockProduct(product);
    setQuantityToAdd('');
    setStockCostPrice(product.costPrice);
    setStockSellingPrice(product.sellingPrice);
    setStockError('');
  };

  const updateStock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !selectedStockProduct) return;
    setIsUpdatingStock(true);
    setStockError('');
    try {
      const response = await fetch('/api/products/stock', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: selectedStockProduct.id,
          quantityToAdd,
          costPrice: stockCostPrice,
          sellingPrice: stockSellingPrice,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to update stock.');
      setIsStockModalOpen(false);
      setNotice(`Stock updated for ${data.product.name}. Added ${data.addedQuantity} unit(s).`);
      await loadProducts();
    } catch (updateError) {
      setStockError(updateError instanceof Error ? updateError.message : 'Unable to update stock.');
    } finally {
      setIsUpdatingStock(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="p-6">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-white">Stock Inventory</h1>
            <p className="mt-1 text-gray-400">Manage product details and inventory.</p>
          </div>
          {canManageProducts && (
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={openStockModal} className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-3 font-semibold text-white transition hover:bg-white/10">
                <Boxes className="h-5 w-5" />Update stock
              </button>
              <button type="button" onClick={openAddModal} className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white transition hover:bg-blue-500">
                <Plus className="h-5 w-5" />Add product
              </button>
            </div>
          )}
        </div>

        {canManageProducts && <div className="mb-5 grid gap-3 md:grid-cols-3">
          {([
            ['Low stock', alerts.lowStock, 'text-amber-200'],
            ['Expiring within 30 days', alerts.expiring, 'text-orange-200'],
            ['Expired stock', alerts.expired, 'text-red-200'],
          ] as const).map(([label, entries, color]) => <section key={label} className="rounded-xl border border-white/10 bg-white/5 p-4"><div className="flex items-center justify-between"><h2 className={`font-semibold ${color}`}>{label}</h2><span className="rounded-full bg-white/10 px-2 py-0.5 text-sm text-white">{entries.length}</span></div>{entries.length ? <ul className="mt-3 max-h-36 space-y-2 overflow-y-auto text-xs text-gray-300">{entries.slice(0, 8).map((entry) => <li key={`${entry.id}-${label}`} className="flex justify-between gap-2"><span>{entry.name} · {entry.batch} · {entry.storeName}</span><span className="whitespace-nowrap">{label === 'Low stock' ? `${entry.quantity} left` : entry.expiryDate}</span></li>)}</ul> : <p className="mt-3 text-sm text-gray-500">No alerts.</p>}</section>)}
        </div>}

        {error && !isModalOpen && !deletingProduct && (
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
            <p className="p-8 text-center text-gray-300">Loading products...</p>
          ) : products.length === 0 ? (
            <div className="p-12 text-center">
              <Package className="mx-auto mb-3 h-12 w-12 text-gray-500" />
              <p className="font-medium text-white">No products added yet</p>
              <p className="mt-1 text-sm text-gray-400">Add products to start managing your inventory.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1200px] text-left text-sm">
                <thead className="border-b border-white/10 bg-white/5 text-gray-400">
                  <tr>
                    <th className="px-5 py-4 font-medium">Batch</th>
                    <th className="px-5 py-4 font-medium">Product</th>
                    {canManageProducts && <th className="px-5 py-4 font-medium">Supplier</th>}
                    <th className="px-5 py-4 font-medium">Category</th>
                    <th className="px-5 py-4 font-medium">Store / branch</th>
                    {canManageProducts && <th className="px-5 py-4 font-medium">Cost price</th>}
                    <th className="px-5 py-4 font-medium">Selling price</th>
                    <th className="px-5 py-4 font-medium">Quantity</th>
                    {canManageProducts && <th className="px-5 py-4 font-medium">Stock status</th>}
                    <th className="px-5 py-4 font-medium">Expiry</th>
                    {canManageProducts && (
                      <th className="px-5 py-4 text-right font-medium">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {products.map((product) => {
                    const stockPercentage = getStockPercentage(product);
                    const displayedPercentage = Math.round(stockPercentage);
                    const barPercentage = Math.min(100, Math.max(0, stockPercentage));

                    return (
                      <tr key={product.id} className="text-gray-200">
                        <td className="px-5 py-4">{product.batch}</td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            {product.imageUrl ? <Image src={product.imageUrl} alt={product.name} width={48} height={48} unoptimized className="h-12 w-12 rounded-lg border border-white/10 object-cover" /> : <div className="h-12 w-12 rounded-lg bg-white/5" aria-hidden="true" />}
                            <div><p className="font-medium text-white">{product.name}</p><p className="mt-1 max-w-48 truncate text-xs text-gray-400">{product.description}</p></div>
                          </div>
                        </td>
                        {canManageProducts && <td className="px-5 py-4">{product.supplierName}</td>}
                        <td className="px-5 py-4">{product.categoryName}</td>
                        <td className="px-5 py-4">{product.storeName}</td>
                        {canManageProducts && <td className="px-5 py-4">{product.costPrice}</td>}
                        <td className="px-5 py-4">{product.sellingPrice}</td>
                        <td className="px-5 py-4">{product.quantity}</td>
                        {canManageProducts && <td className="px-5 py-4">
                          <div
                            className="relative h-5 w-28 overflow-hidden rounded-full bg-white/10"
                            role="progressbar"
                            aria-label={`${product.name} stock`}
                            aria-valuenow={Math.min(100, displayedPercentage)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuetext={`${displayedPercentage}% of initial stock`}
                          >
                            <div
                              className={`h-full transition-[width] duration-300 ${getStockStatusColor(stockPercentage)}`}
                              style={{ width: `${barPercentage}%` }}
                            />
                            <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-white">
                              {displayedPercentage}%
                            </span>
                          </div>
                        </td>}
                        <td className="px-5 py-4">{product.expiryDate}</td>
                        {canManageProducts && (
                          <td className="px-5 py-4">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openEditModal(product)}
                                aria-label={`Edit ${product.name}`}
                                className="rounded-lg p-2 text-gray-300 transition hover:bg-white/10 hover:text-white"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeletingProduct(product);
                                  setError('');
                                }}
                                aria-label={`Delete ${product.name}`}
                                className="rounded-lg p-2 text-red-300 transition hover:bg-red-500/10"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {isModalOpen && (
        <ManagementModal
          title={editingProduct ? 'Edit product' : 'Add product'}
          onClose={closeFormModal}
        >
          <form onSubmit={saveProduct} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-gray-200">
                Product batch
                <input required maxLength={100} value={form.batch} onChange={(event) => updateForm('batch', event.target.value)} className={inputClassName} />
              </label>
              <label className="block text-sm font-medium text-gray-200">
                Product name
                <input required maxLength={200} value={form.name} onChange={(event) => updateForm('name', event.target.value)} className={inputClassName} />
              </label>
            </div>
            <label className="block text-sm font-medium text-gray-200">
              Product description
              <textarea required rows={3} value={form.description} onChange={(event) => updateForm('description', event.target.value)} className={`${inputClassName} resize-y`} />
            </label>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
              <label className="block text-sm font-medium text-gray-200">
                Product image {editingProduct ? '(optional)' : ''}
                <input
                  required={!editingProduct}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const selected = event.target.files?.[0] || null;
                    if (selected && !['image/jpeg', 'image/png', 'image/webp'].includes(selected.type)) {
                      setError('Choose a JPEG, PNG, or WebP image.');
                      event.target.value = '';
                      setImageFile(null);
                      return;
                    }
                    if (selected && selected.size > 5 * 1024 * 1024) {
                      setError('Product images must be 5 MB or smaller.');
                      event.target.value = '';
                      setImageFile(null);
                      return;
                    }
                    setError('');
                    setImageFile(selected);
                  }}
                  className="mt-2 block w-full text-sm text-gray-300 file:mr-4 file:rounded-lg file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:font-medium file:text-white hover:file:bg-blue-500"
                />
                <span className="mt-2 block text-xs text-gray-500">JPEG, PNG, or WebP · up to 5 MB</span>
              </label>
              {imagePreview && <Image src={imagePreview} alt="Product image preview" width={144} height={144} unoptimized className="mt-4 h-36 w-36 rounded-xl border border-white/10 object-cover" />}
            </div>
            {duplicateProduct && (
              <div role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
                <p className="text-sm text-amber-100">
                  {duplicateProduct.name} · batch {duplicateProduct.batch} already exists at {duplicateProduct.storeName}, but some details differ. Review the existing entry to update its details and add this quantity.
                </p>
                <button type="button" onClick={editDuplicateProduct} className="mt-3 rounded-lg bg-amber-500/20 px-3 py-2 text-sm font-semibold text-amber-100 hover:bg-amber-500/30">Edit existing stock entry</button>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-gray-200">
                Cost price
                <input required type="number" min="0" step="0.01" value={form.costPrice} onChange={(event) => updateForm('costPrice', event.target.value)} className={inputClassName} />
              </label>
              <label className="block text-sm font-medium text-gray-200">
                Selling price
                <input required type="number" min="0.01" step="0.01" value={form.sellingPrice} onChange={(event) => updateForm('sellingPrice', event.target.value)} className={inputClassName} />
              </label>
              <label className="block text-sm font-medium text-gray-200">
                Quantity
                <input required type="number" min="0" step="1" value={form.quantity} onChange={(event) => updateForm('quantity', event.target.value)} className={inputClassName} />
              </label>
              <label className="block text-sm font-medium text-gray-200">
                Supplier
                <select required value={form.supplierId} onChange={(event) => updateForm('supplierId', event.target.value)} className={inputClassName}>
                  <option value="">Select a supplier</option>
                  {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id} className="bg-slate-900">{supplier.name}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium text-gray-200">
                Category
                <select required value={form.categoryId} onChange={(event) => updateForm('categoryId', event.target.value)} className={inputClassName}>
                  <option value="">Select a category</option>
                  {categories.map((category) => <option key={category.id} value={category.id} className="bg-slate-900">{category.name}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium text-gray-200">
                Store / branch
                <select required value={form.storeId} onChange={(event) => updateForm('storeId', event.target.value)} className={inputClassName}>
                  <option value="">Select a store / branch</option>
                  {stores.map((store) => <option key={store.id} value={store.id} className="bg-slate-900">{store.name}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium text-gray-200">
                Manufacture date
                <input required type="date" value={form.manufactureDate} onChange={(event) => updateForm('manufactureDate', event.target.value)} className={inputClassName} />
              </label>
              <label className="block text-sm font-medium text-gray-200">
                Expiry date
                <input required type="date" min={form.manufactureDate || undefined} value={form.expiryDate} onChange={(event) => updateForm('expiryDate', event.target.value)} className={inputClassName} />
              </label>
            </div>
            {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={closeFormModal} className="rounded-lg border border-white/15 px-4 py-2.5 text-gray-200 hover:bg-white/5">
                Cancel
              </button>
              <button type="submit" disabled={isSaving} className="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-60">
                {isSaving ? 'Saving...' : editingProduct ? 'Save changes' : 'Add product'}
              </button>
            </div>
          </form>
        </ManagementModal>
      )}

      {isStockModalOpen && (
        <ManagementModal title="Update stock" onClose={() => setIsStockModalOpen(false)}>
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="block flex-1 text-sm font-medium text-gray-200">Product batch
                <input required maxLength={100} value={stockBatch} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void findStockProduct(); } }} onChange={(event) => { setStockBatch(event.target.value); setStockMatches([]); setSelectedStockProduct(null); }} placeholder="Enter batch number" className={inputClassName} />
              </label>
              <button type="button" onClick={() => void findStockProduct()} disabled={isSearchingStock || !stockBatch.trim()} className="rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-500 disabled:opacity-50">{isSearchingStock ? 'Searching...' : 'Find product'}</button>
            </div>

            {stockMatches.length > 1 && !selectedStockProduct && (
              <div className="space-y-2 rounded-lg border border-white/10 p-3">
                <p className="text-sm text-gray-300">This batch exists at more than one store. Choose the stock entry to update:</p>
                {stockMatches.map((product) => (
                  <button key={product.id} type="button" onClick={() => chooseStockProduct(product)} className="flex w-full items-center justify-between gap-3 rounded-lg bg-white/5 px-3 py-2 text-left hover:bg-white/10"><span><span className="block font-medium text-white">{product.name}</span><span className="text-xs text-gray-400">{product.storeName} · {product.batch}</span></span><span className="text-xs text-gray-300">{product.quantity} in stock</span></button>
                ))}
              </div>
            )}

            {selectedStockProduct && (
              <form onSubmit={updateStock} className="space-y-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <div className="rounded-lg bg-white/5 p-3"><p className="text-xs uppercase tracking-wide text-gray-500">Product</p><p className="mt-1 font-semibold text-white">{selectedStockProduct.name}</p><p className="mt-1 text-xs text-gray-400">Batch {selectedStockProduct.batch} · {selectedStockProduct.storeName}</p></div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-white/10 p-3"><p className="text-sm text-gray-400">Current quantity</p><p className="mt-1 text-lg font-semibold text-white">{selectedStockProduct.quantity}</p></div>
                  <label className="block text-sm font-medium text-gray-200">Quantity to add
                    <input required type="number" min="1" step="1" value={quantityToAdd} onChange={(event) => setQuantityToAdd(event.target.value)} className={inputClassName} />
                  </label>
                  <label className="block text-sm font-medium text-gray-200">Cost price
                    <input required type="number" min="0" step="0.01" value={stockCostPrice} onChange={(event) => setStockCostPrice(event.target.value)} className={inputClassName} />
                  </label>
                  <label className="block text-sm font-medium text-gray-200">Selling price
                    <input required type="number" min="0.01" step="0.01" value={stockSellingPrice} onChange={(event) => setStockSellingPrice(event.target.value)} className={inputClassName} />
                  </label>
                </div>
                <p className="text-sm text-gray-400">Quantity after update: <span className="font-semibold text-white">{selectedStockProduct.quantity + (Number.parseInt(quantityToAdd, 10) || 0)}</span></p>
                {stockError && <p role="alert" className="text-sm text-red-300">{stockError}</p>}
                <div className="flex justify-end gap-3 border-t border-white/10 pt-4"><button type="button" onClick={() => { setSelectedStockProduct(null); setQuantityToAdd(''); setStockError(''); }} className="rounded-lg border border-white/15 px-4 py-2.5 text-gray-200 hover:bg-white/5">Choose another</button><button type="submit" disabled={isUpdatingStock || !quantityToAdd} className="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50">{isUpdatingStock ? 'Updating...' : 'Update stock'}</button></div>
              </form>
            )}
            {stockError && !selectedStockProduct && <p role="alert" className="text-sm text-red-300">{stockError}</p>}
          </div>
        </ManagementModal>
      )}

      {deletingProduct && (
        <ManagementModal title="Delete product" onClose={() => setDeletingProduct(null)}>
          <p className="text-sm text-gray-300">
            Delete <span className="font-semibold text-white">{deletingProduct.name}</span> from inventory?
          </p>
          {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={() => setDeletingProduct(null)} className="rounded-lg border border-white/15 px-4 py-2.5 text-gray-200 hover:bg-white/5">
              Cancel
            </button>
            <button type="button" onClick={deleteProduct} className="rounded-lg bg-red-600 px-4 py-2.5 font-semibold text-white hover:bg-red-500">
              Delete product
            </button>
          </div>
        </ManagementModal>
      )}
    </DashboardLayout>
  );
}

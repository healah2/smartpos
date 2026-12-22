'use client';

import Link from 'next/link';
import {
  Barcode,
  ClipboardList,
  FileBarChart,
  Package,
  Store,
  Tags,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import type { POSOccupation } from '@/types';
import { useAuth } from '@/contexts/auth-context';

const dashboards: Record<
  POSOccupation,
  {
    description: string;
    links: { label: string; href: string; icon: LucideIcon }[];
  }
> = {
  MANAGER: {
    description: 'Manage stores, suppliers, categories, orders, and reports.',
    links: [
      { label: 'Stores', href: '/stores', icon: Store },
      { label: 'Suppliers', href: '/suppliers', icon: Truck },
      { label: 'Categories', href: '/category', icon: Tags },
      { label: 'Orders', href: '/orders', icon: ClipboardList },
      { label: 'Reports', href: '/reports', icon: FileBarChart },
    ],
  },
  STOCKKEEPER: {
    description: 'Manage inventory and supporting supplier and category records.',
    links: [
      { label: 'Stock Inventory', href: '/products', icon: Package },
      { label: 'Barcode Scanner', href: '/barcode-scanner', icon: Barcode },
      { label: 'Suppliers', href: '/suppliers', icon: Truck },
      { label: 'Categories', href: '/category', icon: Tags },
      { label: 'Orders', href: '/orders', icon: ClipboardList },
      { label: 'Reports', href: '/reports', icon: FileBarChart },
    ],
  },
  CASHIER: {
    description: 'Look up products and open order tools.',
    links: [
      { label: 'Product Lookup', href: '/products', icon: Package },
      { label: 'Barcode Scanner', href: '/barcode-scanner', icon: Barcode },
      { label: 'Orders', href: '/orders', icon: ClipboardList },
    ],
  },
};

const occupationLabels: Record<POSOccupation, string> = {
  MANAGER: 'Manager',
  STOCKKEEPER: 'Stockkeeper',
  CASHIER: 'Cashier',
};

export default function StaffDashboard({ occupation }: { occupation: POSOccupation }) {
  const { user } = useAuth();
  const dashboard = dashboards[occupation];
  const storeName = user?.storeName?.trim() || 'Unassigned store';

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-white">
          {occupationLabels[occupation]} - {storeName}
        </h1>
        <p className="mt-1 text-gray-400">{dashboard.description}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {dashboard.links.map(({ label, href, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="flex items-center gap-4 rounded-xl border border-white/10 bg-white/5 p-5 text-white transition hover:border-blue-400/50 hover:bg-white/10"
          >
            <Icon className="h-8 w-8 text-blue-300" aria-hidden="true" />
            <span className="font-semibold">{label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import {
  canAccessPosPage,
  getOccupationDashboardHref,
  getPOSOccupation,
} from '@/lib/pos-permissions';
import {
  CreditCard,
  Building2,
  FileBarChart,
  LayoutDashboard,
  LogOut,
  Package,
  ScanBarcode,
  ShoppingCart,
  ShoppingBasket,
  Store,
  Tags,
  Truck,
  Users,
  X,
} from 'lucide-react';

const navigationItems = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'POS', href: '/pos', icon: ShoppingBasket },
  { name: 'Stores', href: '/stores', icon: Store },
  { name: 'Users', href: '/users', icon: Users },
  { name: 'Suppliers', href: '/suppliers', icon: Truck },
  { name: 'Deliveries', href: '/deliveries', icon: Truck },
  { name: 'Category', href: '/category', icon: Tags },
  { name: 'Stock Inventory', href: '/products', icon: Package },
  { name: 'Barcode Scanner', href: '/barcode-scanner', icon: ScanBarcode },
  { name: 'Orders', href: '/orders', icon: ShoppingCart },
  { name: 'Reports', href: '/reports', icon: FileBarChart },
  { name: 'Creditors', href: '/creditors', icon: CreditCard },
  { name: 'Profile', href: '/profile', icon: Building2 },
];

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
  const { user, token, logout } = useAuth();
  const pathname = usePathname();
  const [companyName, setCompanyName] = useState<string | null>(null);
  const [companyLogoUrl, setCompanyLogoUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    let isCurrent = true;
    const loadCompanyBranding = async () => {
      try {
        const response = await fetch('/api/company-profile', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Unable to load company branding.');
        }

        if (isCurrent) {
          setCompanyName(
            typeof data.profile?.name === 'string' && data.profile.name.trim()
              ? data.profile.name.trim()
              : null,
          );
          setCompanyLogoUrl(
            typeof data.profile?.logoUrl === 'string' ? data.profile.logoUrl : null,
          );
        }
      } catch (brandingError) {
        if (isCurrent) {
          console.error('Unable to load company branding:', brandingError);
        }
      }
    };

    void loadCompanyBranding();
    return () => {
      isCurrent = false;
    };
  }, [token]);

  if (!user) return null;

  const occupation = getPOSOccupation(user);
  const navigation = navigationItems
    .map((item) =>
      item.name === 'Dashboard' && occupation
        ? { ...item, href: getOccupationDashboardHref(occupation) }
        : item,
    )
    .filter((item) => canAccessPosPage(user, item.href));

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-50 flex min-h-screen w-64 flex-col border-r border-white/10 bg-slate-900/90 backdrop-blur-sm transition-transform duration-300 ease-in-out lg:static ${
        isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      }`}
    >
      <div className="absolute right-4 top-4 lg:hidden">
        <button
          onClick={onClose}
          aria-label="Close navigation"
          className="rounded-lg p-2 transition-colors hover:bg-white/10"
        >
          <X className="h-6 w-6 text-white" />
        </button>
      </div>

      <div className="border-b border-white/10 p-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-blue-600">
            {companyLogoUrl ? (
              <Image
                src={companyLogoUrl}
                alt={`${companyName || 'Company'} logo`}
                width={40}
                height={40}
                unoptimized
                className="h-full w-full object-contain"
              />
            ) : (
              <Store className="h-6 w-6 text-white" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-white">
              {companyName || 'Smart Pos'}
            </h1>
            <p className="text-xs text-gray-400">Store management</p>
          </div>
        </div>

        <div className="rounded-lg bg-white/5 p-3">
          <div className="mb-1 flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-green-500" />
            <p className="text-sm font-semibold text-white">
              {user.firstName} {user.lastName}
            </p>
          </div>
          <p className="text-xs text-gray-400">
            {user.occupation ? user.rank : user.role === 'ADMIN' ? 'Administrator' : user.rank}
          </p>
          <p className="mt-1 text-xs text-gray-500">{user.email}</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto p-4" aria-label="POS navigation">
        <ul className="space-y-1">
          {navigation.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href ||
              (item.href !== '/dashboard' && pathname.startsWith(`${item.href}/`));

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onClose}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded-lg px-4 py-3 transition-all ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-gray-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="text-sm font-medium">{item.name}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-white/10 p-4">
        <button
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-gray-300 transition-all hover:bg-red-500/10 hover:text-red-400"
        >
          <LogOut className="h-5 w-5" />
          <span className="text-sm font-medium">Log out</span>
        </button>
      </div>
    </aside>
  );
}

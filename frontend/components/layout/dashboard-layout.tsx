'use client';

import { useAuth } from '@/contexts/auth-context';
import { useRouter } from 'next/navigation';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import Sidebar from '@/components/layout/sidebar';
import { Bell, Clock3, Search, Menu } from 'lucide-react';
import {
  canAccessPosPage,
  getOccupationDashboardHref,
  getPOSOccupation,
} from '@/lib/pos-permissions';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState('');
  const occupation = user ? getPOSOccupation(user) : null;
  const redirectPath = occupation
    ? getOccupationDashboardHref(occupation)
    : user?.role === 'ADMIN'
      ? '/dashboard'
      : '/login';
  const isDefaultStaffDashboard = Boolean(occupation && pathname === '/dashboard');
  const canRenderPage = user ? canAccessPosPage(user, pathname) : false;

  useEffect(() => {
    const updateClock = () => {
      setCurrentTime(new Intl.DateTimeFormat('en-KE', {
        timeZone: 'Africa/Nairobi',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }).format(new Date()));
    };

    updateClock();
    const intervalId = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (!isLoading && !user) {
      router.push('/login');
    } else if (!isLoading && user && (isDefaultStaffDashboard || !canRenderPage)) {
      router.replace(redirectPath);
    }
  }, [user, isLoading, isDefaultStaffDashboard, canRenderPage, redirectPath, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-900 via-blue-800 to-indigo-900">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-white border-t-transparent" />
      </div>
    );
  }

  if (!user || isDefaultStaffDashboard || !canRenderPage) {
    return null;
  }

  return (
    <div className="flex h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900">
      {/* Mobile Overlay */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}
      
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="bg-slate-900/50 backdrop-blur-sm border-b border-white/10 px-4 lg:px-6 py-4">
          <div className="flex items-center justify-between">
            {/* Mobile Menu Button */}
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <Menu className="h-6 w-6 text-white" />
            </button>

            {/* Search Bar */}
            <div className="flex-1 max-w-2xl ml-4 lg:ml-0">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search products, orders, suppliers..."
                  className="w-full pl-10 pr-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                />
              </div>
            </div>

            {/* Right Side - Notifications & User */}
            <div className="flex items-center gap-4 ml-6">
              <button className="relative p-2 hover:bg-white/5 rounded-lg transition-colors">
                <Bell className="h-6 w-6 text-gray-300" />
                <span className="absolute top-1 right-1 bg-red-500 h-2 w-2 rounded-full"></span>
              </button>

              <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-sm text-gray-200 sm:px-3" aria-label="Current time in Nairobi">
                <Clock3 className="h-4 w-4 text-blue-300" aria-hidden="true" />
                <time className="tabular-nums">{currentTime || '--:--:--'}</time>
                <span className="hidden text-xs text-gray-400 sm:inline">EAT</span>
              </div>
              
              <div className="text-right">
                <p className="text-sm font-semibold text-white">
                  {user.firstName} {user.lastName}
                </p>
                <p className="text-xs text-gray-400">
                  {user.email}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

'use client';

import POSDashboard from './pos-dashboard';
import StaffDashboard from './staff-dashboard';
import { useAuth } from '@/contexts/auth-context';
import { getPOSOccupation } from '@/lib/pos-permissions';

export default function DashboardRouter() {
  const { user } = useAuth();
  const occupation = user ? getPOSOccupation(user) : null;
  if (occupation) return <StaffDashboard occupation={occupation} />;
  return <POSDashboard />;
}

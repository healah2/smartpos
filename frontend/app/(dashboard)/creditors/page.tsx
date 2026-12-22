'use client';

import DashboardLayout from '@/components/layout/dashboard-layout';
import POSPagePlaceholder from '@/components/layout/pos-page-placeholder';
import { CreditCard } from 'lucide-react';

export default function CreditorsPage() {
  return (
    <DashboardLayout>
      <POSPagePlaceholder title="Creditors" description="Manage credit accounts and outstanding balances" icon={CreditCard} />
    </DashboardLayout>
  );
}

'use client';

import DashboardLayout from '@/components/layout/dashboard-layout';
import POSPagePlaceholder from '@/components/layout/pos-page-placeholder';
import { ScanBarcode } from 'lucide-react';

export default function BarcodeScannerPage() {
  return (
    <DashboardLayout>
      <POSPagePlaceholder title="Barcode Scanner" description="Scan products and search inventory" icon={ScanBarcode} />
    </DashboardLayout>
  );
}

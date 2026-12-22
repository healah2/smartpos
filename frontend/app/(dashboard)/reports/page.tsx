'use client';

import { useEffect, useMemo, useState } from 'react';
import { BarChart3, CalendarDays, ReceiptText, TrendingUp } from 'lucide-react';
import DashboardLayout from '@/components/layout/dashboard-layout';
import { useAuth } from '@/contexts/auth-context';

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

interface SalesBucket {
  label: string;
  revenue: string;
  taxTotal: string;
  transactions: number;
}

interface SalesReport {
  period: ReportPeriod;
  periodLabel: string;
  totalRevenue: string;
  totalTax: string;
  transactionCount: number;
  buckets: SalesBucket[];
}

const periods: Array<{ value: ReportPeriod; label: string }> = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

const money = (value: number | string) =>
  `KES ${Number(value).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ReportsPage() {
  const { token } = useAuth();
  const [period, setPeriod] = useState<ReportPeriod>('daily');
  const [report, setReport] = useState<SalesReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    let isCurrent = true;
    const loadReport = async () => {
      setIsLoading(true);
      setError('');
      try {
        const response = await fetch(`/api/reports/sales?period=${period}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to load sales report.');
        if (isCurrent) setReport(data as SalesReport);
      } catch (loadError) {
        if (isCurrent) setError(loadError instanceof Error ? loadError.message : 'Unable to load sales report.');
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };
    void loadReport();
    return () => { isCurrent = false; };
  }, [token, period]);

  const highestRevenue = useMemo(
    () => Math.max(1, ...(report?.buckets.map((bucket) => Number(bucket.revenue)) || [0])),
    [report],
  );

  return (
    <DashboardLayout>
      <div className="p-4 sm:p-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-300">Sales performance</p>
            <h1 className="mt-1 text-3xl font-bold text-white">Reports</h1>
            <p className="mt-1 text-gray-400">Sales revenue and demo tax totals by time period.</p>
          </div>
          <div className="flex flex-wrap gap-2 rounded-xl border border-white/10 bg-white/5 p-1.5" aria-label="Report period">
            {periods.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={period === item.value}
                onClick={() => setPeriod(item.value)}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition ${period === item.value ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-white/10 hover:text-white'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {error && <p role="alert" className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

        {isLoading && !report ? (
          <div className="rounded-xl border border-white/10 bg-white/5 p-12 text-center text-gray-300">Loading sales report...</div>
        ) : report && (
          <>
            <div className="mb-5 flex items-center gap-2 text-sm text-gray-400"><CalendarDays className="h-4 w-4" />{report.periodLabel}</div>
            <div className="mb-5 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-white/5 p-5">
                <div className="flex items-center justify-between"><p className="text-sm text-gray-400">Total payout</p><TrendingUp className="h-5 w-5 text-green-300" /></div>
                <p className="mt-3 text-2xl font-bold text-white">{money(report.totalRevenue)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-5">
                <div className="flex items-center justify-between"><p className="text-sm text-gray-400">Demo tax</p><BarChart3 className="h-5 w-5 text-blue-300" /></div>
                <p className="mt-3 text-2xl font-bold text-white">{money(report.totalTax)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-5">
                <div className="flex items-center justify-between"><p className="text-sm text-gray-400">Transactions</p><ReceiptText className="h-5 w-5 text-purple-300" /></div>
                <p className="mt-3 text-2xl font-bold text-white">{report.transactionCount.toLocaleString()}</p>
              </div>
            </div>

            <section className="rounded-xl border border-white/10 bg-white/5 p-4 sm:p-6" aria-labelledby="sales-chart-title">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div><h2 id="sales-chart-title" className="text-lg font-semibold text-white">Sales by {period === 'daily' ? 'hour' : period === 'yearly' ? 'month' : 'day'}</h2><p className="mt-1 text-sm text-gray-400">Total payouts, including the temporary demo tax.</p></div>
                {isLoading && <span className="text-xs text-blue-200">Refreshing...</span>}
              </div>
              {report.transactionCount === 0 ? (
                <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-white/10 text-sm text-gray-400">No sales recorded for this period yet.</div>
              ) : (
                <div className="overflow-x-auto pb-2">
                  <div role="img" aria-label={`${period} sales bar chart`} className={`flex h-72 min-w-max items-stretch gap-2 border-b border-white/15 px-2 pt-4 ${period === 'monthly' ? 'min-w-[950px]' : period === 'daily' ? 'min-w-[850px]' : 'min-w-[600px]'}`}>
                    {report.buckets.map((bucket) => {
                      const revenue = Number(bucket.revenue);
                      const barHeight = revenue > 0 ? Math.max(3, revenue / highestRevenue * 100) : 0;
                      return (
                        <div key={bucket.label} className="flex h-full min-w-6 flex-1 flex-col items-center justify-end gap-2" title={`${bucket.label}: ${money(revenue)} · ${bucket.transactions} transactions`}>
                          <div className="flex w-full flex-1 items-end justify-center">
                            <div className="w-full max-w-8 rounded-t-md bg-gradient-to-t from-blue-600 to-cyan-300 transition-[height] duration-300" style={{ height: `${barHeight}%` }} aria-hidden="true" />
                          </div>
                          <span className="h-5 whitespace-nowrap text-[10px] text-gray-400">{bucket.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

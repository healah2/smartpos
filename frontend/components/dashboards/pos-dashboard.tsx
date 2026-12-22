'use client';

import {
  Store,
  Users,
  Package,
  ShoppingCart,
  CreditCard,
  TrendingUp,
} from 'lucide-react';

const cards = [
  { label: 'Stores', value: '0', icon: Store, color: 'text-blue-400' },
  { label: 'Users', value: '0', icon: Users, color: 'text-green-400' },
  { label: 'Products', value: '0', icon: Package, color: 'text-purple-400' },
  { label: 'Orders Today', value: '0', icon: ShoppingCart, color: 'text-orange-400' },
];

export default function POSDashboard() {
  return (
    <div className="p-6">
      <div className="mb-6">
        <p className="text-sm font-semibold text-blue-300">POS Administration</p>
        <h1 className="mt-1 text-3xl font-bold text-white">Dashboard</h1>
        <p className="mt-1 text-gray-400">Overview of your point-of-sale operations</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-white/10 bg-white/5 p-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">{card.label}</p>
                  <p className="mt-2 text-3xl font-bold text-white">{card.value}</p>
                </div>
                <Icon className={`h-9 w-9 ${card.color}`} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="rounded-xl border border-white/10 bg-white/5 p-6">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">Sales Overview</h2>
              <p className="text-sm text-gray-400">Recent sales performance</p>
            </div>
            <TrendingUp className="h-6 w-6 text-green-400" />
          </div>
          <div className="flex h-52 items-center justify-center rounded-lg border border-dashed border-white/10 text-sm text-gray-500">
            Sales data will appear here
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/5 p-6">
          <div className="mb-6 flex items-center gap-3">
            <CreditCard className="h-6 w-6 text-yellow-400" />
            <div>
              <h2 className="text-lg font-semibold text-white">Credit Summary</h2>
              <p className="text-sm text-gray-400">Outstanding customer credit</p>
            </div>
          </div>
          <p className="text-3xl font-bold text-white">KES 0.00</p>
          <p className="mt-2 text-sm text-gray-500">0 active creditors</p>
        </div>
      </div>
    </div>
  );
}

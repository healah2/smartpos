'use client';

import type { LucideIcon } from 'lucide-react';

interface POSPagePlaceholderProps {
  title: string;
  description: string;
  icon: LucideIcon;
}

export default function POSPagePlaceholder({
  title,
  description,
  icon: Icon,
}: POSPagePlaceholderProps) {
  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-white">{title}</h1>
        <p className="mt-1 text-gray-400">{description}</p>
      </div>
      <div className="rounded-xl border border-white/10 bg-white/5 p-12 text-center">
        <Icon className="mx-auto mb-4 h-14 w-14 text-gray-500" />
        <h2 className="text-xl font-semibold text-white">{title}</h2>
        <p className="mt-2 text-sm text-gray-400">
          This module is ready for its POS management features.
        </p>
      </div>
    </div>
  );
}

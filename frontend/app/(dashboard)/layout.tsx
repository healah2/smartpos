import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'POS Dashboard',
  description: 'Point of sale and inventory management dashboard',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
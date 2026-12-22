/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  turbopack: {
    root: process.cwd(),
  },
  async redirects() {
    const retiredRoutes = [
      '/analytics',
      '/audit-logs',
      '/cases/:path*',
      '/counties/:path*',
      '/court-cases/:path*',
      '/duty-roster/:path*',
      '/ob-entries/:path*',
      '/officers/:path*',
      '/settings/:path*',
      '/stations/:path*',
      '/traffic/:path*',
    ];

    return retiredRoutes.map((source) => ({
      source,
      destination: '/dashboard',
      permanent: false,
    }));
  },
};

export default nextConfig;

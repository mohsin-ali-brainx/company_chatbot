import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        // The widget page is embedded via <iframe> on customer websites.
        // v1 = open embedding (any origin). Tighten to an allowlist in Phase 2.
        source: '/embed/:path*',
        headers: [{ key: 'Content-Security-Policy', value: 'frame-ancestors *;' }],
      },
    ];
  },
};

export default nextConfig;

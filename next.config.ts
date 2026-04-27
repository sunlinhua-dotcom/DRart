import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // 默认 1MB,但生图回写 + base64 dataURI 经常 4~10MB
      bodySizeLimit: '15mb',
    },
  },
};

export default nextConfig;

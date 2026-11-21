import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Lint runs once from the repo root (npm run lint / CI), so skip the duplicate run in next build.
  eslint: { ignoreDuringBuilds: true },
  images: {
    // GitHub avatars are rendered with next/image in the navbar.
    remotePatterns: [{ protocol: 'https', hostname: 'avatars.githubusercontent.com' }],
  },
};

export default nextConfig;

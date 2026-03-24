import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';

const nextConfig: NextConfig = {
  // Keep web dev output separate from production build output.
  // This avoids stale chunk filename collisions when build and dev run in the same workspace.
  distDir: isDev ? '.next-dev' : '.next',
  transpilePackages: ['@spectra/shared'],
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },
  // Type checking is handled separately by `tsc --noEmit` (via `pnpm typecheck`).
  // Disabling here avoids false positives from dual @types/react versions in the monorepo
  // (web uses React 19, mobile uses React 18).
  typescript: {
    ignoreBuildErrors: true,
  },
  // Linting is handled separately by `next lint` (via `pnpm lint`).
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;

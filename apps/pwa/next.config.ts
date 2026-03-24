import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@spectra/shared'],
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },
  // Type checking is handled separately by `tsc --noEmit` (via `pnpm typecheck`).
  // Disabling here avoids false positives from dual @types/react versions in the monorepo.
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;

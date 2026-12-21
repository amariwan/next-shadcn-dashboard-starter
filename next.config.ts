import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs/config';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

// Define the base Next.js configuration
const baseConfig: NextConfig = {
  ...(process.env.BUILD_STANDALONE === 'true' ? { output: 'standalone' as const } : {}),
  // Development-only: browser suites address the dev server via 127.0.0.1.
  // Without this, Next blocks its dev resources and the page never hydrates.
  allowedDevOrigins: ['127.0.0.1'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()'
          }
        ]
      }
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'api.slingacademy.com',
        port: ''
      }
    ]
  },
  transpilePackages: ['geist'],
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production'
  }
};

let configWithPlugins = baseConfig;

// Conditionally enable Sentry configuration
if (!process.env.NEXT_PUBLIC_SENTRY_DISABLED) {
  configWithPlugins = withSentryConfig(configWithPlugins, {
    ...(process.env.NEXT_PUBLIC_SENTRY_ORG ? { org: process.env.NEXT_PUBLIC_SENTRY_ORG } : {}),
    ...(process.env.NEXT_PUBLIC_SENTRY_PROJECT
      ? { project: process.env.NEXT_PUBLIC_SENTRY_PROJECT }
      : {}),
    // Only print logs for uploading source maps in CI
    silent: !process.env.CI,

    // Upload a larger set of source maps for prettier stack traces (increases build time)
    widenClientFileUpload: true,

    // The Sentry tunnel is served by serveTunnelIntegration() on the server and
    // enabled with `tunnel: true` in the browser init (tunnelRoute is deprecated).

    // Disable Sentry telemetry
    telemetry: false,

    // Sentry v11: top-level option (works for both webpack and Turbopack)
    reactComponentAnnotation: {
      enabled: true
    },

    // Disable source map upload when org/project are not configured
    sourcemaps: {
      upload: Boolean(process.env.NEXT_PUBLIC_SENTRY_ORG && process.env.NEXT_PUBLIC_SENTRY_PROJECT)
    }
  });
}

const nextConfig = withNextIntl(configWithPlugins);
export default nextConfig;

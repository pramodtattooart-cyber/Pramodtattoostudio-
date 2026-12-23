import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

export default function nextConfig(phase: string): NextConfig {
  const isDevServer = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    distDir: isDevServer ? '.next-dev' : '.next',
    productionBrowserSourceMaps: false,
    serverExternalPackages: [
      'firebase-admin',
      '@google/genai',
      'genkit',
      '@genkit-ai/googleai',
      '@genkit-ai/next',
    ],
    outputFileTracingExcludes: {
      '*': [
        'node_modules/@genkit-ai/**',
        'node_modules/genkit*/**',
        'node_modules/@google-cloud/**',
        'node_modules/@opentelemetry/**',
        'node_modules/@grpc/**',
        'node_modules/recharts/**',
        'node_modules/xlsx/**',
        'node_modules/jspdf*/**',
        'node_modules/slick-carousel/**',
        'public/images/**',
      ],
    },
    onDemandEntries: {
      maxInactiveAge: 10 * 1000,
      pagesBufferLength: 1,
    },
    experimental: {
      webpackMemoryOptimizations: false,
      webpackBuildWorker: false,
      parallelServerCompiles: false,
      parallelServerBuildTraces: false,
      serverMinification: false,
      preloadEntriesOnStart: false,
      cpus: 4,
      staticGenerationMaxConcurrency: 4,
      optimizePackageImports: [
        'lucide-react',
        'recharts',
        'date-fns',
        'lodash',
        'firebase/firestore',
        'firebase/auth',
        'firebase/storage',
        '@radix-ui/react-accordion',
        '@radix-ui/react-alert-dialog',
        '@radix-ui/react-avatar',
        '@radix-ui/react-checkbox',
        '@radix-ui/react-dialog',
        '@radix-ui/react-dropdown-menu',
        '@radix-ui/react-label',
        '@radix-ui/react-popover',
        '@radix-ui/react-radio-group',
        '@radix-ui/react-scroll-area',
        '@radix-ui/react-select',
        '@radix-ui/react-separator',
        '@radix-ui/react-slider',
        '@radix-ui/react-switch',
        '@radix-ui/react-tabs',
        '@radix-ui/react-toast',
        '@radix-ui/react-tooltip',
      ],
    },
    webpack: (config, { isServer, dev }) => {
      if (dev) {
        // Keep webpack dev cache bounded in memory instead of writing large pack files to RAM-backed tmpfs.
        config.cache = { type: 'memory', maxGenerations: 1 };
      } else {
        // Bound webpack memory generations during production builds while letting Next persist .next/cache on disk.
        if (config.cache && typeof config.cache === 'object') {
          config.cache.maxMemoryGenerations = 1;
        }
      }
      if (isServer) {
        // Client Firebase SDK is never executed with gRPC on the server;
        // stubbing gRPC in webpack server bundles cuts ~3MB from every SSR page chunk and slashes trace time.
        config.resolve = config.resolve || {};
        config.resolve.alias = {
          ...(config.resolve.alias || {}),
          '@grpc/grpc-js': false,
          '@grpc/proto-loader': false,
        };
      }
      return config;
    },
    typescript: {
      ignoreBuildErrors: true,
    },
    eslint: {
      ignoreDuringBuilds: true,
    },
    images: {
      unoptimized: true,
      remotePatterns: [
        {
          protocol: 'https',
          hostname: 'placehold.co',
          port: '',
          pathname: '/**',
        },
        {
          protocol: 'https',
          hostname: 'picsum.photos',
          port: '',
          pathname: '/**',
        },
      ],
    },
  };
}

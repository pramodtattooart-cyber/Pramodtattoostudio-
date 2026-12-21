import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

export default function nextConfig(phase: string): NextConfig {
  const isDevServer = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    distDir: isDevServer ? '.next-dev' : '.next',
    output: 'standalone',
    productionBrowserSourceMaps: false,
    serverExternalPackages: ['firebase-admin'],
    outputFileTracingExcludes: {
      '*': [
        'node_modules/@swc/core*',
        'node_modules/@esbuild*',
        'node_modules/esbuild*',
        'node_modules/typescript*',
        'node_modules/eslint*',
        'node_modules/caniuse-lite/**',
        'node_modules/genkit*',
        'node_modules/@genkit-ai/**',
        'node_modules/@opentelemetry/sdk-*/**',
        'node_modules/@opentelemetry/exporter-*/**',
        'node_modules/@opentelemetry/otlp-*/**',
        'node_modules/@google-cloud/**',
        'node_modules/google-gax/**',
        'node_modules/@grpc/**',
        'node_modules/protobufjs/**',
        'node_modules/firebase-admin/lib/firestore/**',
        'node_modules/firebase-admin/lib/storage/**',
        'node_modules/firebase-admin/lib/messaging/**',
        'node_modules/firebase-admin/lib/database/**',
        'node_modules/firebase-admin/lib/machine-learning/**',
        'node_modules/firebase-admin/lib/remote-config/**',
        'node_modules/firebase-admin/lib/security-rules/**',
        'node_modules/tailwindcss*',
        'node_modules/@img/sharp*',
        'node_modules/sharp*',
        'node_modules/xlsx/**',
        'node_modules/jspdf*/**',
        'node_modules/recharts/**',
        'node_modules/lucide-react/**',
        'node_modules/@radix-ui/**',
        'node_modules/date-fns/**',
        'node_modules/react-day-picker/**',
        'node_modules/react-slick/**',
        'node_modules/slick-carousel/**',
        'node_modules/react-signature-canvas/**',
        'node_modules/qrcode.react/**',
        'node_modules/react-qr-code/**',
        'node_modules/lodash/**',
        'public/**',
        '.next/cache/**',
        '.next-dev/**',
        '.git/**',
      ],
    },
    onDemandEntries: {
      maxInactiveAge: 10 * 1000,
      pagesBufferLength: 1,
    },
    experimental: {
      webpackMemoryOptimizations: true,
      webpackBuildWorker: false,
      parallelServerCompiles: false,
      parallelServerBuildTraces: false,
      serverMinification: false,
      preloadEntriesOnStart: false,
      cpus: 1,
      staticGenerationMaxConcurrency: 1,
      optimizePackageImports: [
        'lucide-react',
        'recharts',
        'date-fns',
        'lodash',
        'firebase/firestore',
        'firebase/auth',
        'firebase/storage',
        '@radix-ui/react-dialog',
        '@radix-ui/react-select',
        '@radix-ui/react-dropdown-menu',
        '@radix-ui/react-tabs',
      ],
    },
    webpack: (config, { isServer, dev }) => {
      if (!dev) {
        // Avoid serializing huge webpack pack caches in RAM inside 4GB swapless containers.
        config.cache = false;
      } else {
        // Keep webpack dev cache bounded in memory instead of writing large pack files to RAM-backed tmpfs.
        config.cache = { type: 'memory', maxGenerations: 1 };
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

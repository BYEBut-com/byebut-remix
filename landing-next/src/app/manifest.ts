import { MetadataRoute } from 'next';

/**
 * PWA Web App Manifest
 * Defines how the dashboard appears when installed as a PWA
 * Reference: https://nextjs.org/docs/app/api-reference/file-conventions/metadata/manifest
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ByeBut Unified Platform Dashboard',
    short_name: 'ByeBut Dashboard',
    description: 'Comprehensive digital wellness monitoring, carbon footprint tracking, and NFT marketplace',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#0F172A',
    theme_color: '#3B82F6',
    orientation: 'portrait-primary',
    icons: [
      {
        src: '/icons/icon-72x72.png',
        sizes: '72x72',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-96x96.png',
        sizes: '96x96',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-128x128.png',
        sizes: '128x128',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-144x144.png',
        sizes: '144x144',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-152x152.png',
        sizes: '152x152',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-384x384.png',
        sizes: '384x384',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Dashboard',
        short_name: 'Dashboard',
        description: 'Open dashboard overview',
        url: '/dashboard',
        icons: [{ src: '/icons/shortcut-dashboard.png', sizes: '96x96' }],
      },
      {
        name: 'Carbon Tracking',
        short_name: 'Carbon',
        description: 'View carbon footprint',
        url: '/dashboard/carbon',
        icons: [{ src: '/icons/shortcut-carbon.png', sizes: '96x96' }],
      },
      {
        name: 'Marketplace',
        short_name: 'NFTs',
        description: 'Browse NFT marketplace',
        url: '/dashboard/marketplace',
        icons: [{ src: '/icons/shortcut-marketplace.png', sizes: '96x96' }],
      },
      {
        name: 'Add Device',
        short_name: 'Add Device',
        description: 'Register new device',
        url: '/dashboard/devices/add',
        icons: [{ src: '/icons/shortcut-add-device.png', sizes: '96x96' }],
      },
    ],
    screenshots: [
      {
        src: '/screenshots/dashboard-wide.png',
        sizes: '1280x720',
        type: 'image/png',
        form_factor: 'wide',
        label: 'Dashboard overview with widgets',
      },
      {
        src: '/screenshots/dashboard-narrow.png',
        sizes: '750x1334',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'Mobile dashboard view',
      },
    ],
    categories: ['productivity', 'lifestyle', 'health'],
    lang: 'en',
    dir: 'ltr',
  };
}

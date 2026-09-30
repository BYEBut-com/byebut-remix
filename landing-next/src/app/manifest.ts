import type { MetadataRoute } from 'next';

/**
 * PWA Web App Manifest (Task 4.1)
 * Next.js App Router auto-serves this at /manifest.webmanifest
 *
 * Design ref: §5.2 PWA Manifest
 * Requirements: 11.1, 11.2
 *
 * Installable on:
 * - Mobile devices (iOS 16.4+, Android Chrome)
 * - Desktop (Windows, macOS, Linux via Chrome/Edge)
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ByeBut Dashboard - Digital Wellness Platform',
    short_name: 'ByeBut',
    description:
      'Multi-tenant dashboard for digital wellness, carbon tracking, and parental controls',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#0D1117',
    theme_color: '#10B981',
    orientation: 'portrait-primary',
    scope: '/',

    /**
     * Icon sizes for PWA installation (Requirement 11.2)
     * - 72–152: smaller/maskable variants for Android legacy + adaptive icons
     * - 192–512: standard 'any' purpose for modern installs and splash screens
     */
    icons: [
      {
        src: '/byebut-icon-official.png',
        sizes: '72x72',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/byebut-icon-official.png',
        sizes: '96x96',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/byebut-icon-official.png',
        sizes: '128x128',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/byebut-icon-official.png',
        sizes: '144x144',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/byebut-icon-official.png',
        sizes: '152x152',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/byebut-icon-official.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/byebut-icon-official.png',
        sizes: '384x384',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/byebut-icon-official.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],

    /**
     * Quick-access shortcuts from the home screen long-press menu.
     * Android (Chrome) and some desktop browsers surface these.
     */
    shortcuts: [
      {
        name: 'Dashboard',
        url: '/dashboard',
        description: 'View dashboard overview',
        icons: [{ src: '/byebut-icon-official.png', sizes: '96x96' }],
      },
      {
        name: 'Carbon Footprint',
        url: '/dashboard/carbon',
        description: 'Track CO₂ savings',
        icons: [{ src: '/byebut-icon-official.png', sizes: '96x96' }],
      },
      {
        name: 'Marketplace',
        url: '/dashboard/marketplace',
        description: 'Browse NFT marketplace',
        icons: [{ src: '/byebut-icon-official.png', sizes: '96x96' }],
      },
      {
        name: 'Add Device',
        url: '/dashboard/onboarding/add-devices',
        description: 'Quick device onboarding',
        icons: [{ src: '/byebut-icon-official.png', sizes: '96x96' }],
      },
    ],


    categories: ['productivity', 'utilities', 'lifestyle', 'education'],
    prefer_related_applications: false,
  };
}

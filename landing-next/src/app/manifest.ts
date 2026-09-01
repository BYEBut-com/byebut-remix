import { MetadataRoute } from 'next';

/**
 * PWA Web App Manifest (Task 4.1)
 * Defines how ByeBut appears when installed as a Progressive Web App
 * Reference: https://nextjs.org/docs/app/api-reference/file-conventions/metadata/manifest
 * 
 * Installable on:
 * - Mobile devices (iOS 16.4+, Android Chrome)
 * - Desktop (Windows, macOS, Linux)
 * 
 * Verified with Lighthouse PWA audit
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ByeBut - Digital Wellness',
    short_name: 'ByeBut',
    description: 'Control parental y bienestar digital para familias',
    start_url: '/dashboard',
    display: 'standalone',
    orientation: 'portrait',
    theme_color: '#1e40af',
    background_color: '#ffffff',
    
    /**
     * Icon sizes for PWA installation
     * - 72x72, 96x96, 128x128: Android small/medium
     * - 192x192: Standard icon (maskable for OS-specific appearance)
     * - 512x512: Splash screen and store listings (maskable)
     */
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
        src: '/icons/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    
    /**
     * Quick access shortcuts from home screen
     * Available on Android (iOS 16.4+ partial support)
     */
    shortcuts: [
      {
        name: 'Dashboard',
        short_name: 'Dashboard',
        description: 'Acceder al panel de control principal',
        url: '/dashboard',
        icons: [{ src: '/icons/shortcut-dashboard.png', sizes: '96x96', type: 'image/png' }],
      },
      {
        name: 'Carbon Tracking',
        short_name: 'Carbon',
        description: 'Monitorear huella de carbono digital',
        url: '/carbon',
        icons: [{ src: '/icons/shortcut-carbon.png', sizes: '96x96', type: 'image/png' }],
      },
      {
        name: 'NFT Marketplace',
        short_name: 'Marketplace',
        description: 'Explorar mercado de NFTs',
        url: '/marketplace',
        icons: [{ src: '/icons/shortcut-marketplace.png', sizes: '96x96', type: 'image/png' }],
      },
      {
        name: 'Add Device',
        short_name: 'Add Device',
        description: 'Registrar nuevo dispositivo',
        url: '/devices/register',
        icons: [{ src: '/icons/shortcut-add-device.png', sizes: '96x96', type: 'image/png' }],
      },
    ],
    
    /**
     * Screenshots for app store and install prompts
     * - mobile: 540x720 for narrow form factor (phones)
     * - desktop: 1280x720 for wide form factor (tablets/desktops)
     */
    screenshots: [
      {
        src: '/screenshots/dashboard-mobile.png',
        sizes: '540x720',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'Vista móvil del dashboard',
      },
      {
        src: '/screenshots/dashboard-desktop.png',
        sizes: '1280x720',
        type: 'image/png',
        form_factor: 'wide',
        label: 'Vista escritorio del dashboard',
      },
    ],
    
    categories: ['productivity', 'lifestyle', 'health'],
    lang: 'es',
    dir: 'ltr',
  };
}

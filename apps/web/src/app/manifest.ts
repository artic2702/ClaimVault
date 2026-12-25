import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/dashboard',
    name: 'ClaimVault',
    short_name: 'ClaimVault',
    description:
      'Keep your household’s purchases, bills and warranties in one place',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#f5f5f4',
    theme_color: '#ffffff',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}

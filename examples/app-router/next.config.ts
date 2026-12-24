import withPWAAuto from 'next-pwa-auto';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {};

export default withPWAAuto({
  manifest: { theme_color: '#166534' },
  workbox: { skipWaiting: false },
})(nextConfig);

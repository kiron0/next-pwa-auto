import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import PWAHead from 'next-pwa-auto/head';
import { UpdateBanner } from './update-banner';
import './globals.css';

export const metadata: Metadata = { title: 'Trail Notes' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <PWAHead />
      </head>
      <body>
        <UpdateBanner />
        {children}
      </body>
    </html>
  );
}

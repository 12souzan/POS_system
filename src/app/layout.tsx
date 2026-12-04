import './globals.css';
import type { Metadata, Viewport } from 'next';
import { AuthProvider } from '@/lib/auth';
import { SettingsProvider } from '@/lib/settings';

export const metadata: Metadata = { title: 'POS System' };

// viewportFit 'cover' lets the POS cart bar sit above the iPhone home indicator (safe-area-inset-bottom).
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><SettingsProvider><AuthProvider>{children}</AuthProvider></SettingsProvider></body>
    </html>
  );
}

import './globals.css';
import type { Metadata } from 'next';
import { AuthProvider } from '@/lib/auth';
import { SettingsProvider } from '@/lib/settings';

export const metadata: Metadata = { title: 'POS System' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><SettingsProvider><AuthProvider>{children}</AuthProvider></SettingsProvider></body>
    </html>
  );
}

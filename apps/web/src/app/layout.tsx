import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Navbar } from '@/components/Navbar';
import { SITE_URL } from '@/lib/api';
import './globals.css';

export const metadata: Metadata = {
  // Makes relative OpenGraph/canonical URLs absolute on the share page.
  metadataBase: new URL(SITE_URL),
  title: 'RepoScope',
  description: 'LLM-powered health scores for open-source GitHub repositories.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        <Navbar />
        {children}
      </body>
    </html>
  );
}

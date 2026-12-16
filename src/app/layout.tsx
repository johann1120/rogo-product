import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './site.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: { default: 'Rogo Product', template: '%s · Rogo Product' } };

export default async function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

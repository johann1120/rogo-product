import { headers } from 'next/headers';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './site.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: { default: 'Rogo Product', template: '%s · Rogo Product' } };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const proof = (await headers()).get('x-rogo-session-proof');
  return <html lang="en"><head>{proof && <meta name="rogo-write" content={proof} />}</head><body>{children}</body></html>;
}

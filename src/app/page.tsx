import { redirect } from 'next/navigation';
import { resolvePlace } from './resolve';
import { workUrl } from '@/domains/work-items/features/links';
import { PageState } from './page-state';

export default async function Home() {
  const resolved = await resolvePlace().catch(error => ({ error }));
  if ('error' in resolved) return <PageState error={resolved.error} />;
  redirect(workUrl(resolved.place.key));
}

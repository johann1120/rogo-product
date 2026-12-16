import { redirect } from 'next/navigation';
import { resolvePlace } from '../../resolve';
import { requestUrl } from '@/domains/work-items/features/links';
import { PageState } from '../../page-state';

export default async function Legacy({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const resolved = await resolvePlace().catch(error => ({ error }));
  if ('error' in resolved) return <PageState error={resolved.error} />;
  redirect(requestUrl(resolved.place.key, id));
}

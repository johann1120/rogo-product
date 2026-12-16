import { requestView } from '@/app/request-view';
import type { Route } from '@/app/resolve';

export default async function Request({ params }: { params: Promise<Route & { id: string }> }) {
  return requestView(await params);
}

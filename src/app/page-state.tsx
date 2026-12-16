import { Freshness } from '@/shared/ui/freshness';
import { pageError } from '@/shared/primitives/errors';
import { workUrl } from '@/domains/work-items/features/links';

export function PageState({ error, place }: { error: unknown; place?: string }) {
  const { message, code, retryAt } = pageError(error);
  return <>
     {code === 'UNAVAILABLE' ? <Freshness at={new Date().toISOString()} /> : <h1 className="title">{message}</h1>}
    {retryAt && <p>Try again at <time dateTime={retryAt}>{retryAt}</time>.</p>}
    <a className="text-action" href={place ? workUrl(place) : '/'}>Back to Work</a>
  </>;
}

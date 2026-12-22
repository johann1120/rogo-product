import { resolvePlace, type Route } from '@/app/resolve';
import { PageState } from '@/app/page-state';
import { ReviewView } from '@/domains/intake/features/review/review';
import { requestUrl } from '@/domains/work-items/features/links';

export default async function IntakeReview({ params }: { params: Promise<Route & { id: string }> }) {
  const { place, id } = await params;
  try {
    const { work, intake } = await resolvePlace(place);
    const [item, reviews] = await Promise.all([work.request(id), intake.review(id)]);
    return <>
      <a href={requestUrl(place, id)} className="review-back">‹ Back to the request</a>
      <p className="muted">{item.kind} {item.number ?? item.reference}</p>
      <h1 className="title">Intake review</h1>
      <p className="muted">{item.title}</p>
      <ReviewView reviews={reviews} />
    </>;
  } catch (error) {
    return <PageState error={error} place={place} />;
  }
}

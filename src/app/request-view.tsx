import { questionLead } from '@/domains/intake/core/services/answers';
import { Questions } from '@/domains/intake/features/questions';
import { answer } from '@/app/answers';
import { Updates } from '@/domains/work-items/features/request/updates';
import { EditRequest } from '@/domains/work-items/features/edit/edit-request';
import { edit, note, attach, control } from '@/app/work-actions';
import { RequestControls } from '@/domains/work-items/features/request/controls';
import { RequestPage } from '@/domains/work-items/features/request/request-page';
import { RequestProgress } from '@/domains/progress/features/workflow/request-progress';
import { resolvePlace, relatedRows, type Route } from '@/app/resolve';
import { PageState } from '@/app/page-state';
import { reviewUrl } from '@/domains/work-items/features/links';
import { SiteError } from '@/shared/primitives/errors';

export async function requestView({ id, place }: Route & { id: string }, interactive = true, area: string | null = null) {
  try {
    const { work, progress, areas, intake, controls, place: current } = await resolvePlace(place);
    const item = await work.request(id);
    const [flows, { matches, notice }] = await Promise.all([progress.workflows(id), relatedRows(work, [id])]);
    const batch = interactive && current.can.canAnswerQuestions && await intake.read(id);
    const reviewed = interactive && await intake.review(id).then(reviews => reviews.length > 0, error => {
      if (error instanceof SiteError && error.code !== 'UNAVAILABLE') throw error;
      return false;
    });
    const offers = interactive && current.can.canControlWork ? await controls.read(id).catch(() => null) : null;
    const updates = interactive ? <>
      {current.can.canCreate && item.version && item.status.bucket === 'open' &&
        <EditRequest key={"edit-" + id} areas={areas} initial={{ title: item.title, text: item.text, areas: item.areas, version: item.version }}
          saveAction={edit.bind(null, place, id)} />}
      <Updates key={id} id={id} place={place} notes={item.notes} files={item.files}
      noteAction={current.can.canAddNotes ? note.bind(null, place, id) : undefined}
      attachAction={current.can.canAddFiles ? attach.bind(null, place, id) : undefined} /></> : undefined;
    return <RequestPage place={place} area={area} row={item} lead={batch ? questionLead(batch) : undefined}
      updates={updates} areas={areas} {...matches[id] ?? { similar: [], nearby: [] }}
      controls={offers && <RequestControls key={offers.version} initial={offers} act={control.bind(null, place, id)} />}>
      {notice && <p className="muted" role="status">{notice}</p>}
      {reviewed && <p><a className="text-action" href={reviewUrl(place, id)}>Intake review</a></p>}
      {batch && <Questions batch={batch} answerAction={answer.bind(null, place, id)} />}
      <RequestProgress status={item.status} flows={flows}
        asked={{ name: item.creator?.name ?? 'Unknown', date: item.asked, text: item.text }} />
    </RequestPage>;
  } catch (error) {
    return <PageState error={error} place={place} />;
  }
}

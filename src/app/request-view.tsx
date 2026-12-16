import { Talk } from '@/domains/assistant/features/talk';
import { Questions } from '@/domains/intake/features/questions';
import { answer } from '@/app/answers';
import { Updates } from '@/domains/work-items/features/request/updates';
import { note, attach } from '@/app/work-actions';
import { RequestPage } from '@/domains/work-items/features/request/request-page';
import { Workflow } from '@/domains/progress/features/workflow/workflow';
import { resolvePlace, relatedRows, type Route } from '@/app/resolve';
import { PageState } from '@/app/page-state';

export async function requestView({ id, place }: Route & { id: string }, interactive = true) {
  try {
    const { work, progress, areas, intake, place: current } = await resolvePlace(place);
    const item = await work.request(id);
    const [flows, { matches, notice }] = await Promise.all([progress.workflows(id), relatedRows(work, [id])]);
    const batch = interactive && current.can.canAnswerQuestions && await intake.read(id);
    const updates = interactive ? <Updates key={id} id={id} place={place} notes={item.notes} files={item.files}
      noteAction={current.can.canAddNotes ? note.bind(null, place, id) : undefined}
      attachAction={current.can.canAddFiles ? attach.bind(null, place, id) : undefined} /> : undefined;
    return <RequestPage place={place} row={item} lead={batch ? batch.questions.length === 1
      ? 'One question needs your answer.' : batch.questions.length + ' questions need your answers.' : undefined}
      updates={updates} areas={areas} {...matches[id] ?? { similar: [], nearby: [] }}>
      {notice && <p className="muted" role="status">{notice}</p>}
      {interactive && current.can.canTalkToAgent && <Talk subject={{ kind: 'request', id }}>Ask about this request</Talk>}
      {batch && <Questions batch={batch} answerAction={answer.bind(null, place, id)} />}
      {flows.map((flow, index) => <section key={index}>
        {flows.length > 1 && <h2>Workflow {index + 1} · {flow.status.label}</h2>}
        <Workflow workflow={flow} asked={{ name: item.creator?.name ?? 'Unknown', date: item.asked, text: item.text }} />
      </section>)}
    </RequestPage>;
  } catch (error) {
    return <PageState error={error} place={place} />;
  }
}

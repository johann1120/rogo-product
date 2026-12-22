import type {
  Me, SiteIntakeReview, SiteRequestDetail, SiteRequestKind, SiteRequestQuestions, SiteStationId,
} from '@/shared/core-api';
import type { Ids, Role } from '../contracts/fixture';
import type { Publish } from './fake-events';
import type { FakeFiles } from './fake-files';
import { multipartStatus, stations, status, workflow } from './fake-progress';
import { receipts, refuse, type Handlers, type Scope } from './fake-wire';

function pending(at: string): SiteRequestQuestions {
  return {
    version: 'spanish-1',
    questions: [
      {
        id: 'labels', text: 'Which parts need Spanish?', source: 'intake', askedAt: at, why: null,
        choices: [{ id: 'only', label: 'Labels only', detail: null }, { id: 'all', label: 'All text', detail: null }],
      },
      {
        id: 'fallback', text: 'What if a translation is missing?', source: 'delivery', askedAt: at, why: null,
        choices: [{ id: 'english', label: 'Show the English text', detail: null }, { id: 'hide', label: 'Hide it', detail: null }],
      },
    ],
  };
}

function review(id: string, answers: boolean, answered: boolean): SiteIntakeReview {
  return {
    member: { id, title: 'Add Spanish labels to the detail view', number: 'RQ-133' },
    stage: { steps: ['Reading the code', 'Questions', 'Review', 'Approved'], current: answered ? 2 : 1 },
    intake: { state: answered ? 'submitted' : 'questions' },
    version: { number: answered ? 3 : 2, state: answered ? 'submitted' : 'draft' },
    verdict: { outcome: 'proceed', reason: ['One change covers it.'] },
    understood: ['Readers who set Spanish see Spanish labels.'],
    changeRequests: [{
      key: 'C1', project: 'Card app', title: 'Spanish labels',
      requirements: [{
        id: 'R1', title: 'Labels follow the language', statement: ['Every label is shown in the reader’s language.'],
        acceptanceCriteria: [{ id: 'R1-AC1', criterion: 'With Spanish set, labels read in Spanish.' }], from: 'DW1',
      }],
      scope: { in: ['Labels on the detail view'], out: ['The card list'] },
      components: [{ key: 'cards', label: 'Card layout', primary: true }],
      constraints: [{ constraint: 'English stays the default', why: ['Most readers set no language.'] }],
    }],
    decisions: [{ decision: 'Which languages', chosen: 'Spanish only', reason: 'The request names Spanish.', source: 'you' }],
    changes: answered
      ? { 'C1.scope': { by: 'answer', ...(answers && { question: 'Q1' }) } }
      : { 'C1.scope': { by: answers ? 'needs' : 'delivery' } },
  };
}

type Extra = { review?: string; decorate?: (scope: Scope, data: SiteRequestDetail) => void };

export function requestHandlers(ids: Ids, people: Record<Role, Me['person']>, files: FakeFiles, publish: Publish,
  rows = new Map<string, SiteRequestDetail>(), extra: Extra = {}): Handlers {
  const at = new Date().toISOString();
  const replay = receipts();
  const empty = { version: 'empty', questions: [] };
  let batch = pending(at);

  function seed(id: string, title: string, number: string, by: Role, kind: SiteRequestKind, station: SiteStationId) {
    rows.set(id, {
      id, title, number, kind, text: title + '.', createdBy: { ...people[by], me: false },
      areaIds: [id === ids.waiting ? ids.destination : ids.area], projectIds: [ids.project],
      components: id === ids.waiting ? [] : [{ projectId: ids.project, key: 'cards' }],
      createdAt: at, updatedAt: at, doneAt: station === 'done' ? at : null,
      status: id === ids.multipart ? multipartStatus(at) : status(station, at), files: [], notes: [],
    });
  }
  seed(ids.request, 'Interest rate is cut off on narrow cards', 'RQ-128', 'requester', 'bug', 'design_review');
  seed(ids.activeMatch, 'Long product names overlap the rate', 'RQ-112', 'requester', 'bug', 'build');
  seed(ids.pastMatch, 'Show two key facts side by side on wide cards', 'RQ-097', 'owner', 'request', 'done');
  seed(ids.nearby, 'Show the account fee on the card', 'RQ-141', 'owner', 'request', 'plan');
  seed(ids.multipart, 'Export monthly statements', 'RQ-156', 'owner', 'request', 'build');
  seed(ids.waiting, 'Add Spanish labels to the detail view', 'RQ-133', 'owner', 'request', 'intake');
  if (extra.review) seed(extra.review, 'Show the fee in the export', 'RQ-125', 'owner', 'request', 'final_review');

  function visible({ project }: Scope, row: SiteRequestDetail) {
    return !project || row.projectIds.includes(project);
  }
  function find(input: Scope) {
    const item = rows.get(input.id);
    if (!item || !visible(input, item)) refuse('NOT_FOUND');
    return item;
  }
  function shown({ actor, role }: Scope, row: SiteRequestDetail) {
    const data = structuredClone(row);
    data.createdBy.me = data.createdBy.id === people[actor].id;
    for (const note of data.notes) note.createdBy.me = note.createdBy.id === people[actor].id;
    if (row.id === ids.waiting && batch.questions.length) {
      data.status.waitingOn = role === 'viewer' ? 'delivery' : 'you';
    }
    extra.decorate?.({ actor, role } as Scope, data);
    return data;
  }
  function list(scope: Scope) {
    return [...rows.values()].filter(row => visible(scope, row)).map(row => shown(scope, row));
  }
  function similar(scope: Scope, exclude?: string) {
    return list(scope).filter(row => row.id !== exclude && [ids.activeMatch, ids.pastMatch].includes(row.id))
      .map(row => ({ ...row, reason: 'Also concerns the size of the card.' }));
  }
  function changed(row: SiteRequestDetail) {
    publish({ type: 'request.changed', id: row.id }, row.projectIds[0]);
  }
  return {
    components: () => ({ data: { projects: [
      { projectId: ids.project, name: 'Card app', components: [{ key: 'cards', label: 'Card layout' }] },
      { projectId: ids.otherProject, name: 'Data feed', components: [] },
    ] } }),
    requests: scope => ({ data: { requests: list(scope), olderDone: null } }),
    request: scope => ({ data: shown(scope, find(scope)) }),
    progressStations: () => ({ data: { stations } }),
    requestWorkflow: scope => ({ data: workflow(shown(scope, find(scope)).status) }),
    similarRequests: scope => ({ data: { similar: similar(scope) } }),
    relatedRequests(scope) {
      const related = scope.body.ids.filter(id => rows.has(id) && visible(scope, rows.get(id)!)).map(id => ({
        id, similar: similar(scope, id), inFlight: list(scope).filter(row => row.id === ids.nearby && row.id !== id),
      }));
      return { data: { related } };
    },
    createRequest(scope) {
      const { actor, body, project } = scope;
      const projectId = body.projectId ?? project ?? ids.project;
      if (![ids.project, ids.otherProject].includes(projectId) || (project && project !== projectId)) refuse('NOT_FOUND');
      return replay(actor, 'createRequest', body, () => {
        const { title, text, kind } = body;
        const id = crypto.randomUUID();
        const item: SiteRequestDetail = {
          id, title, kind, text, version: '1', projectIds: [projectId], createdBy: { ...people[actor], me: true },
          number: kind === 'idea' ? null : 'RQ-' + (150 + rows.size), areaIds: kind === 'idea' ? [] : body.areaIds,
          ...(kind === 'bug' && { severity: body.severity, expected: body.expected }),
          status: status(null, at), createdAt: at, updatedAt: at, doneAt: null, files: [], notes: [],
        };
        rows.set(id, item);
        publish({ type: 'request.created', id }, projectId);
        return { data: item };
      });
    },
    editRequest(scope) {
      const item = find(scope);
      const { actor, body } = scope;
      return replay(actor, 'edit:' + item.id, body, () => {
        if (body.version !== item.version) refuse('INVALID', 'stale_version');
        Object.assign(item, { title: body.title, text: body.text, areaIds: body.areaIds, version: crypto.randomUUID() });
        changed(item);
        return { data: item };
      });
    },
    addNote(scope) {
      const item = find(scope);
      const { actor, body } = scope;
      return replay(actor, 'note:' + item.id, body, () => {
        const note = { id: crypto.randomUUID(), text: body.text, createdAt: at, createdBy: { ...people[actor], me: true } };
        item.notes.push(note);
        changed(item);
        return { data: note };
      });
    },
    addFile(scope) {
      const item = find(scope);
      const { name, contentType } = scope.query;
      const count = item.files.length;
      const data = files.attach(item, name, contentType, scope.body);
      if (item.files.length !== count) changed(item);
      return { data };
    },
    questions: scope => ({ data: find(scope).id === ids.waiting ? batch : empty }),
    intakeReview: scope => ({ data: { reviews: find(scope).id === ids.reviewed
      ? [review(ids.reviewed, scope.role !== 'viewer', !batch.questions.length)] : [] } }),
    answerQuestions(scope) {
      const item = find(scope);
      const { actor, body } = scope;
      return replay(actor, 'answer:' + item.id, body, () => {
        if (item.id !== ids.waiting || body.version !== batch.version || !batch.questions.length) refuse('INVALID', 'stale_version');
        if (body.answers.length !== batch.questions.length) refuse('INVALID', 'partial_answers');
        for (const question of batch.questions) {
          const answer = body.answers.find(entry => entry.questionId === question.id);
          if (!answer) refuse('INVALID', 'partial_answers');
          if (answer.choiceId && !question.choices.some(choice => choice.id === answer.choiceId)) refuse('INVALID', 'unknown_choice');
        }
        batch = empty;
        changed(item);
        return { data: empty };
      });
    },
  };
}

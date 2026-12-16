import { expect, it, vi } from 'vitest';
import { apiAssistant } from '@/domains/assistant/infrastructure/api/assistant';
import {
  createSiteApi, siteConversationEventSchema, siteConversationStateSchema, siteConversationSubjectSchema,
  siteMessageReplySchema, siteProposalOutcomeSchema,
} from '@/shared/core-api';
import { fakeCore } from './core/fake-core';

const place = { productId: 'p', projectId: 'selected', can: { canTalkToAgent: true } };
const baseUrl = 'https://core.test';
const path = baseUrl + '/site/v1/products/p/conversations';
const thread = {
  id: 'chat', title: 'Cards', subject: { kind: 'product' }, state: 'working', startedAt: 'then', lastActivityAt: 'now',
};

it('maps every subject and state, sending a product subject without an id or selected project', async () => {
  const states = { thinking: 'Thinking', working: 'Working', waiting_for_you: 'Waiting for you', ended: 'Ended' };
  const subjects = [{ kind: 'product', id: 'p' }, { kind: 'area', id: 'a' }, { kind: 'request', id: 'r' }] as const;
  expect(siteConversationSubjectSchema.options.map(option => option.shape.kind.value)).toEqual(subjects.map(item => item.kind));
  expect(siteConversationStateSchema.options).toEqual(Object.keys(states));
  for (const state of siteConversationStateSchema.options) {
    for (const subject of subjects) {
      const sent = subject.kind === 'product' ? { kind: 'product' } : subject;
      const api = createSiteApi({ baseUrl, headers: () => ({}), fetch: async (url, init) => {
        expect(String(url)).toBe(path);
        expect(JSON.parse(String(init?.body))).toEqual({ subject: sent });
        return Response.json({ data: { ...thread, subject: sent, state } });
      } });
      expect(await apiAssistant(api, place).open('browser-id', subject))
        .toEqual({ id: thread.id, title: thread.title, subject, state: states[state] });
    }
  }
});

it('maps all events and proposal outcomes, following the page cursor through filtered events', async () => {
  const questions = [{ id: 'where', text: 'Where?', choices: [] }];
  const answers = [{ questionId: 'where', text: 'At home' }, { questionId: 'rate', choiceId: 'fees' }];
  const card = { id: 'card', summary: 'Show rate', reason: 'Requested', before: 'Old', after: 'New' };
  const events = [
    { type: 'message', text: 'Show rate', clientId: 'browser' }, { type: 'answer', text: 'How?' },
    { type: 'image', fileId: 'preview', label: 'Preview' }, { type: 'question', questions },
    { type: 'question.answered', answers, complete: false }, { type: 'proposal', ...card },
    { type: 'proposal.decided', id: 'card', outcome: 'accepted' }, { type: 'proposal.undoable', id: 'card' },
    { type: 'state', state: 'thinking' },
  ];
  expect(siteConversationEventSchema.options.map(option => option.shape.type.value)).toEqual(events.map(item => item.type));
  const outcomes = ['accepted', 'dismissed', 'undone', 'expired', 'failed'];
  expect(siteProposalOutcomeSchema.options).toEqual(outcomes);
  const remaining = outcomes.slice(1).map(outcome => ({ type: 'proposal.decided', id: 'card', outcome }));
  const paths: string[] = [];
  const api = createSiteApi({ baseUrl, headers: () => ({}), fetch: async url => {
    if (String(url) === path) return Response.json({ data: { conversations: [thread] } });
    paths.push(String(url));
    const first = paths.length === 1;
    const page = first ? events : [{ type: 'unknown' }, ...remaining];
    return Response.json({ data: {
      events: page.map((item, index) => ({ id: 'event', ...item, seq: index + (first ? 5 : 21), at: 'then' })),
      cursor: first ? 20 : 28, more: first, state: first ? 'thinking' : 'waiting_for_you',
    } });
  } });
  expect(await apiAssistant(api, place).events('chat', 4)).toEqual({
    cursor: 28,
    thread: { id: thread.id, title: 'Cards', subject: { kind: 'product', id: 'p' }, state: 'Waiting for you' },
    events: [
      { sequence: 5, message: { author: 'You', text: 'Show rate' } },
      { sequence: 6, message: { author: 'Agent', text: 'How?' } },
      { sequence: 7, images: [{ fileId: 'preview', label: 'Preview' }] },
      { sequence: 8, question: { id: 'event', questions } },
      { sequence: 9, answered: { id: 'event', answers, complete: false } },
      { sequence: 10, proposal: { ...card, status: 'pending', canUndo: false } },
      { sequence: 11, decision: { id: 'card', outcome: 'accepted' } },
      { sequence: 12, undoable: 'card' },
      ...outcomes.slice(1).map((outcome, index) => ({ sequence: index + 22, decision: { id: 'card', outcome } })),
    ],
  });
  expect(paths).toEqual([path + '/chat/events?after=4', path + '/chat/events?after=20']);
});

it('uses a client id for messages only, and addresses decisions by proposal id', async () => {
  const outcomes = siteMessageReplySchema.shape.data.shape.outcome.options;
  expect(outcomes).toEqual(['sent', 'duplicate']);
  const writes: unknown[] = [];
  const api = createSiteApi({ baseUrl, headers: () => ({}), fetch: async (url, init) => {
    writes.push([init?.method, String(url), init?.body && JSON.parse(String(init.body))]);
    return Response.json({ data: { done: true, outcome: outcomes[writes.length - 1] } });
  } });
  const port = apiAssistant(api, place);
  const reply = { questionId: 'batch', answers: [{ questionId: 'pick', choiceId: 'rate' }] };
  await port.send('browser', 'chat', 'Show it');
  await port.send('browser', 'chat', 'Show it');
  await port.answer('first', 'chat', reply);
  await port.accept('second', 'chat', 'p1');
  await port.dismiss('third', 'chat', 'p2');
  await port.undo('fourth', 'chat', 'p1');
  await port.close('last', 'chat');
  const base = path + '/chat/';
  expect(writes).toEqual([
    ...outcomes.map(() => ['POST', base + 'messages', { clientId: 'browser', text: 'Show it' }]),
    ['POST', base + 'answers', reply],
    ...['proposals/p1/accept', 'proposals/p2/dismiss', 'proposals/p1/undo', 'close'].map(part => ['POST', base + part, undefined]),
  ]);
});

it('checks image membership and ownership before downloading, even for another thread of the same person', async () => {
  const fake = fakeCore();
  const product = { productId: fake.ids.product, can: { canTalkToAgent: true } };
  const person = (role: 'requester' | 'owner') => {
    const api = createSiteApi({ baseUrl, fetch: fake.fetch, headers: () => ({ 'cf-access-jwt-assertion': fake.token(role) }) });
    const download = vi.fn(api.download);
    return { port: apiAssistant({ ...api, download }, product), download };
  };
  const { port, download } = person('requester');
  const { id } = await port.open('a', { kind: 'area', id: fake.ids.area });
  const other = await port.open('b', { kind: 'request', id: fake.ids.request });
  await port.send('c', id, 'Show rate');
  const question = (await port.events(id, 0)).events.find(item => item.question)!.question!;
  await port.answer('d', id, { questionId: question.id, answers: [
    { questionId: 'rate', choiceId: 'fees' }, { questionId: 'where', text: 'On my phone' },
  ] });
  const { fileId } = (await port.events(id, 0)).events.find(item => item.images)!.images![0]!;
  await expect(port.image(other.id, fileId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  expect(download).not.toHaveBeenCalled();
  const peer = person('owner');
  await expect(peer.port.image(id, fileId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  expect(peer.download).not.toHaveBeenCalled();
  const image = await port.image(id, fileId);
  expect(image.contentType).toBe('image/png');
  expect(image.data.length).toBeGreaterThan(0);
  expect(download).toHaveBeenCalledOnce();
});

it('finds a later image by its file id, refuses other content and stops on a stalled page', async () => {
  let stalled = false;
  const paths: string[] = [];
  const api = createSiteApi({ baseUrl, headers: () => ({}), fetch: async url => {
    paths.push(String(url));
    if (String(url).endsWith('/files/picture')) return new Response('private text');
    const first = String(url).endsWith('after=0');
    return Response.json({ data: {
      events: first ? [] : [{ type: 'image', id: 'event', label: 'Card', fileId: 'picture', seq: 12, at: 'now' }],
      cursor: stalled ? 0 : first ? 11 : 12, more: first && paths.length < 5, state: 'waiting_for_you',
    } });
  } });
  const port = apiAssistant(api, place);
  await expect(port.image('chat', 'picture')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  expect(paths).toEqual([
    path + '/chat/events?after=0', path + '/chat/events?after=11', baseUrl + '/site/v1/products/p/files/picture',
  ]);
  stalled = true;
  await expect(port.image('chat', 'picture')).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  expect(paths).toHaveLength(4);
});

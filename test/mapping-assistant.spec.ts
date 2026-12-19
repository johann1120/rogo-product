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

it('maps every state of the current conversation and every subject of earlier ones', async () => {
  const states = { thinking: 'Thinking', working: 'Working', waiting_for_you: 'Waiting for you', ended: 'Ended' };
  const subjects = [{ kind: 'product', id: 'p' }, { kind: 'area', id: 'a' }, { kind: 'request', id: 'r' }] as const;
  expect(siteConversationSubjectSchema.options.map(option => option.shape.kind.value)).toEqual(subjects.map(item => item.kind));
  expect(siteConversationStateSchema.options).toEqual(Object.keys(states));
  for (const state of siteConversationStateSchema.options) {
    const api = createSiteApi({ baseUrl, headers: () => ({}), fetch: async url => {
      expect(String(url)).toBe(baseUrl + '/site/v1/products/p/conversation');
      return Response.json({ data: { ...thread, state } });
    } });
    expect(await apiAssistant(api, place).current())
      .toEqual({ id: thread.id, title: thread.title, pinned: false, subject: { kind: 'product', id: 'p' }, state: states[state] });
  }
  const api = createSiteApi({ baseUrl, headers: () => ({}), fetch: async () => Response.json({ data: {
    conversations: subjects.map((subject, index) => ({
      ...thread, id: 'c' + index, state: 'ended', subject: subject.kind === 'product' ? { kind: 'product' } : subject,
    })),
  } }) });
  expect((await apiAssistant(api, place).history()).threads)
    .toEqual(subjects.map((subject, index) => ({ id: 'c' + index, title: thread.title, pinned: false, subject, state: 'Ended' })));
});

it('finds an earlier conversation on a later page of Core’s list before reading its events', async () => {
  const urls: string[] = [];
  const api = createSiteApi({ baseUrl, headers: () => ({}), fetch: async url => {
    urls.push(String(url));
    if (String(url).includes('/events')) return Response.json({ data: { events: [], cursor: 0, more: false, state: 'ended' } });
    const first = !String(url).includes('before=');
    return Response.json({ data: {
      conversations: [{ ...thread, id: first ? 'now' : 'old', state: first ? 'working' : 'ended' }],
      older: first ? 'next' : null,
    } });
  } });
  const port = apiAssistant(api, place);
  expect((await port.events('old', 0)).thread).toMatchObject({ id: 'old', state: 'Ended' });
  expect(urls).toEqual([path, path + '?before=next', path + '/old/events?after=0']);
  await expect(port.events('missing', 0)).rejects.toMatchObject({ code: 'NOT_FOUND' });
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
    thread: { id: thread.id, title: 'Cards', pinned: false, subject: { kind: 'product', id: 'p' }, state: 'Waiting for you' },
    events: [
      { sequence: 5, at: 'then', message: { author: 'You', text: 'Show rate' } },
      { sequence: 6, at: 'then', message: { author: 'Agent', text: 'How?' } },
      { sequence: 7, at: 'then', images: [{ fileId: 'preview', label: 'Preview' }] },
      { sequence: 8, at: 'then', question: { id: 'event', questions } },
      { sequence: 9, at: 'then', answered: { id: 'event', answers, complete: false } },
      { sequence: 10, at: 'then', proposal: { ...card, status: 'pending', canUndo: false } },
      { sequence: 11, at: 'then', decision: { id: 'card', outcome: 'accepted' } },
      { sequence: 12, at: 'then', undoable: 'card' },
      ...outcomes.slice(1).map((outcome, index) => ({ sequence: index + 22, at: 'then', decision: { id: 'card', outcome } })),
    ],
  });
  expect(paths).toEqual([path + '/chat/events?after=4', path + '/chat/events?after=20']);
});

it('maps what a message was sent with, the files the agent made, the summarised marker and a turn not answered', async () => {
  const sent = { id: 'f1', name: 'notes.md', contentType: 'text/markdown', bytes: 4, createdAt: 'then' };
  const made = { id: 'f2', key: 'k', name: 'Requests', format: 'csv', version: 2, bytes: 10 };
  const api = createSiteApi({ baseUrl, headers: () => ({}), fetch: async url => {
    if (String(url) === path) return Response.json({ data: { conversations: [thread] } });
    return Response.json({ data: { cursor: 3, more: false, state: 'waiting_for_you', events: [
      { type: 'message', id: 'm', text: 'Here', viewing: ['Area Cards'], files: [sent], seq: 1, at: 'one' },
      { type: 'answer', id: 'a', text: 'Requests', file: made, seq: 2, at: 'two' },
      { type: 'answer', id: 'b', text: 'Earlier', summarised: { upToSeq: 40 }, seq: 3, at: 'three' },
      { type: 'answer', id: 'c', text: 'The agent could not answer just now.', notAnswered: true, seq: 4, at: 'four' },
    ] } });
  } });
  expect((await apiAssistant(api, place).events('chat', 0)).events).toEqual([
    { sequence: 1, at: 'one', message: { author: 'You', text: 'Here' }, viewing: ['Area Cards'],
      files: [{ id: 'f1', name: 'notes.md', contentType: 'text/markdown', bytes: 4 }] },
    { sequence: 2, at: 'two', file: made },
    { sequence: 3, at: 'three', message: { author: 'Agent', text: 'Earlier' }, summarised: { upTo: 40, at: 'three' } },
    { sequence: 4, at: 'four', notice: 'The agent could not answer just now.' },
  ]);
});

it('sends what the person is viewing and the files with a message, and leaves both out when empty', async () => {
  const bodies: unknown[] = [];
  const api = createSiteApi({ baseUrl, headers: () => ({}), fetch: async (_url, init) => {
    bodies.push(JSON.parse(String(init?.body)));
    return Response.json({ data: { outcome: 'sent' } });
  } });
  const port = apiAssistant(api, place);
  const fileId = crypto.randomUUID();
  await port.send('one', 'chat', 'Look', [{ kind: 'area', id: 'cards' }], [fileId, fileId]);
  await port.send('two', 'chat', 'Plain', [], []);
  await port.send('three', 'chat', 'Steer', [], [], 'now');
  await port.send('four', 'chat', 'Later', [], [], 'next');
  expect(bodies).toEqual([
    { clientId: 'one', text: 'Look', viewing: [{ kind: 'area', id: 'cards' }], fileIds: [fileId] },
    { clientId: 'two', text: 'Plain' },
    { clientId: 'three', text: 'Steer', priority: 'now' },
    { clientId: 'four', text: 'Later', priority: 'next' },
  ]);
  await expect(port.send('five', 'chat', 'Odd', [], [], 'soon' as 'now')).rejects.toMatchObject({ code: 'INVALID' });
  await expect(port.send('three', 'chat', 'Too much', Array.from({ length: 4 }, () => ({ kind: 'area' as const, id: 'a' }))))
    .rejects.toMatchObject({ code: 'INVALID' });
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
  await port.stop('chat');
  const base = path + '/chat/';
  expect(writes).toEqual([
    ...outcomes.map(() => ['POST', base + 'messages', { clientId: 'browser', text: 'Show it' }]),
    ['POST', base + 'answers', reply],
    ...['proposals/p1/accept', 'proposals/p2/dismiss', 'proposals/p1/undo', 'stop'].map(part => ['POST', base + part, undefined]),
  ]);
});

it('downloads through the thread’s own file route, which refuses another thread and another person', async () => {
  const fake = fakeCore();
  const product = { productId: fake.ids.product, can: { canTalkToAgent: true } };
  const person = (role: 'requester' | 'owner') => {
    const api = createSiteApi({ baseUrl, fetch: fake.fetch, headers: () => ({ 'cf-access-jwt-assertion': fake.token(role) }) });
    const downloadThreadFile = vi.fn(api.downloadThreadFile);
    return { api, port: apiAssistant({ ...api, downloadThreadFile }, product), downloadThreadFile };
  };
  const { api, port, downloadThreadFile } = person('requester');
  const { data: other } = await api.call('openConversation', {
    params: { productId: fake.ids.product }, body: { subject: { kind: 'request', id: fake.ids.request } },
  });
  const { id } = await port.current();
  await port.send('c', id, 'Show rate');
  const question = (await port.events(id, 0)).events.find(item => item.question)!.question!;
  await port.answer('d', id, { questionId: question.id, answers: [
    { questionId: 'rate', choiceId: 'fees' }, { questionId: 'where', text: 'On my phone' },
  ] });
  const { fileId } = (await port.events(id, 0)).events.find(item => item.images)!.images![0]!;
  await expect(port.file(other.id, fileId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  const peer = person('owner');
  await expect(peer.port.file(id, fileId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  const image = await port.file(id, fileId);
  expect(image.contentType).toBe('image/png');
  expect(image.data.length).toBeGreaterThan(0);
  expect(downloadThreadFile).toHaveBeenLastCalledWith({ params: { productId: fake.ids.product, id, fileId } });
  expect(await port.files(id)).toEqual([expect.objectContaining({ kind: 'image', id: fileId, label: 'Card on a phone', from: 'agent' })]);
  await expect(apiAssistant(api, { ...product, can: { canTalkToAgent: false } }).file(id, fileId)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
});

it('lists and downloads a thread’s files by the thread and file ids, without walking its events', async () => {
  const paths: string[] = [];
  const listed = [
    { kind: 'upload', id: 'u', name: 'notes.md', contentType: 'text/markdown', bytes: 4, from: 'person', at: 'two' },
    { kind: 'mockup', id: 'm', name: 'Card.html', title: 'Card', bytes: 90, from: 'agent', at: 'one' },
  ];
  const api = createSiteApi({ baseUrl, headers: () => ({}), fetch: async url => {
    paths.push(String(url));
    if (String(url).endsWith('/files/picture')) {
      return new Response('private text', { headers: { 'content-disposition': "attachment; filename*=UTF-8''card.png" } });
    }
    return Response.json({ data: { files: listed } });
  } });
  const port = apiAssistant(api, place);
  const found = await port.file('chat', 'picture');
  expect(found.name).toBe('card.png');
  expect(new TextDecoder().decode(found.data)).toBe('private text');
  expect(await port.files('ended')).toEqual(listed);
  expect(paths).toEqual([path + '/chat/files/picture', path + '/ended/files']);
});

it('pages earlier conversations with Core’s cursor, ended ones only', async () => {
  const urls: string[] = [];
  const ended = (id: string) => ({ ...thread, id, state: 'ended' });
  const api = createSiteApi({ baseUrl, headers: () => ({}), fetch: async url => {
    urls.push(String(url));
    const first = urls.length === 1;
    return Response.json({ data: {
      conversations: first ? [{ ...thread, id: 'now', current: true }, ended('a')] : [ended('b')],
      older: first ? 'next_page-1' : null,
    } });
  } });
  const port = apiAssistant(api, place);
  const first = await port.history();
  expect([first.threads.map(item => item.id), first.older]).toEqual([['a'], 'next_page-1']);
  const second = await port.history(first.older!);
  expect([second.threads.map(item => item.id), second.older]).toEqual([['b'], null]);
  expect(urls).toEqual([path, path + '?before=next_page-1']);
  await expect(port.history('not a cursor')).rejects.toMatchObject({ code: 'INVALID' });
});

it('sends a name, a cleared name and a pin as Core’s update body, and the search words as q on the first page only', async () => {
  const calls: { url: string; method: string; body?: unknown }[] = [];
  const api = createSiteApi({ baseUrl, headers: () => ({}), fetch: async (url, init) => {
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ url: String(url), method: init?.method ?? 'GET', ...(body !== undefined && { body }) });
    if (init?.method === 'PATCH') {
      return Response.json({ data: { ...thread, state: 'ended', ...(body.name && { name: body.name }), ...(body.pinned && { pinned: true }) } });
    }
    const first = !String(url).includes('before=');
    return Response.json({ data: {
      conversations: [{ ...thread, id: first ? 'now' : 'old', state: first ? 'working' : 'ended' }, { ...thread, id: 'named', state: 'ended', name: 'Fees' }],
      older: first ? 'next' : null,
      ...(first && { pinned: [{ ...thread, id: 'held', state: 'ended', pinned: true }, { ...thread, id: 'open', state: 'working', pinned: true }] }),
    } });
  } });
  const port = apiAssistant(api, place);
  expect(await port.rename('chat', '  Fees on phones ')).toEqual({
    id: 'chat', title: 'Cards', name: 'Fees on phones', pinned: false, subject: { kind: 'product', id: 'p' }, state: 'Ended',
  });
  expect((await port.rename('chat', null)).name).toBeUndefined();
  expect((await port.pin('chat', true)).pinned).toBe(true);
  await port.pin('chat', false);
  const first = await port.history(undefined, '  fees ');
  expect(first.threads.map(item => [item.id, item.name])).toEqual([['named', 'Fees']]);
  expect(first.pinned).toEqual([{ id: 'held', title: 'Cards', pinned: true, subject: { kind: 'product', id: 'p' }, state: 'Ended' }]);
  const later = await port.history('next', 'fees');
  expect(later.pinned).toEqual([]);
  await port.history();
  expect(calls).toEqual([
    { url: path + '/chat', method: 'PATCH', body: { name: 'Fees on phones' } },
    { url: path + '/chat', method: 'PATCH', body: { name: null } },
    { url: path + '/chat', method: 'PATCH', body: { pinned: true } },
    { url: path + '/chat', method: 'PATCH', body: { pinned: false } },
    { url: path + '?q=fees', method: 'GET' },
    { url: path + '?before=next&q=fees', method: 'GET' },
    { url: path, method: 'GET' },
  ]);
  await expect(port.rename('chat', ' ')).rejects.toMatchObject({ code: 'INVALID' });
  await expect(port.history(undefined, 'x'.repeat(101))).rejects.toMatchObject({ code: 'INVALID' });
  expect(calls).toHaveLength(7);
  await expect(apiAssistant(api, { ...place, can: { canTalkToAgent: false } }).pin('chat', true)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
});

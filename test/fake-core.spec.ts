import { describe, expect, it } from 'vitest';
import { createSiteApi, readSiteEvents, SITE_API_PREFIX } from '@/shared/core-api';
import { fakeCore } from './core/fake-core';
import { checkedReply } from './core/fake-wire';

function setup() {
  const fake = fakeCore();
  const baseUrl = 'https://core.test';
  const headers = () => ({ 'cf-access-jwt-assertion': fake.token() });
  const options = { baseUrl, headers, fetch: fake.fetch };
  const url = baseUrl + SITE_API_PREFIX;
  const params = { productId: fake.ids.product, id: fake.ids.request };
  return { fake, api: createSiteApi(options), options, url, params };
}

describe('Core test transport', () => {
  it('rejects unknown routes and checks method, query and body against the copy', async () => {
    const { fake, api, url, params } = setup();
    await expect(fake.fetch(url + '/oops')).rejects.toThrow(/route/i);
    await expect(fake.fetch(url + '/me', { method: 'DELETE' })).rejects.toThrow(/route/i);
    await expect(api.call('requests', { params, query: { done: 'wrong' } })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(api.call('areas', { params, query: { unexpected: 'yes' } })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(api.call('createRequest', { params, body: { title: 'Missing fields' } })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(api.call('me', { body: { extra: true } })).rejects.toThrow();
    await expect(api.call('rememberPlace', { body: { ...params, projectId: null } })).rejects.toMatchObject({ code: 'INVALID' });
  });

  it('fails at the stand-in when a fixture breaks the copied reply schema', () => {
    expect(() => checkedReply('areas', { data: [{ name: 'Cards' }] })).toThrow();
    expect(() => checkedReply('file', { data: 'text' })).toThrow();
    expect(() => checkedReply('file', Response.json({ data: 'text' }))).toThrow();
  });

  it('accepts raw bytes only and keeps repeated uploads and downloads byte-for-byte', async () => {
    const { api, params } = setup();
    const query = { name: 'fees.txt', contentType: 'text/plain' };
    await expect(api.call('addFile', { params, query, body: { bytes: 'wrong' } })).rejects.toMatchObject({ code: 'INVALID' });
    const data = new TextEncoder().encode('5%\n');
    const upload = await api.upload({ params, query, data });
    expect(await api.upload({ params, query, data })).toEqual(upload);
    expect(await api.download({ params: { ...params, id: upload.id } })).toEqual({ ...query, data });
  });

  it('scopes calls by role and project, including a live permission change', async () => {
    const { fake, api, params } = setup();
    await expect(api.call('request', { params, query: { project: fake.ids.otherProject } })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await api.me()).places[0]?.can.canTalkToAgent).toBe(true);
    await fake.revoke();
    expect(await api.call('conversations', { params })).toEqual({ data: { conversations: [], older: null } });
    await expect(api.call('conversationEvents', { params: { ...params, id: fake.ids.missing } })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await fake.reset();
    expect((await api.me()).places[0]?.can.canTalkToAgent).toBe(true);
  });

  it('exposes the scripted private conversation and its image only to its owner', async () => {
    const { api, fake, options, params } = setup();
    const subject = { kind: 'request', id: params.id };
    const thread = (await api.call('openConversation', { params, query: { project: fake.ids.project }, body: { subject } })).data;
    const other = (await api.call('openConversation', { params, query: { project: fake.ids.otherProject }, body: { subject: { kind: 'product' } } })).data;
    expect((await api.call('conversations', { params, query: { project: fake.ids.project } })).data.conversations).toContainEqual(other);
    const address = { ...params, id: thread.id };
    const body = { text: 'Show the rate', clientId: crypto.randomUUID() };
    await api.call('sendConversationMessage', { params: address, body });
    const { events } = (await api.call('conversationEvents', { params: address })).data;
    const question = events.find(item => item.type === 'question')!;
    const answers = [{ questionId: 'rate', choiceId: 'rate' }, { questionId: 'where', text: 'On my phone' }];
    await api.call('answerConversation', { params: address, body: { questionId: question.id, answers } });
    const page = (await api.call('conversationEvents', { params: address, query: { after: String(question.seq) } })).data;
    const image = page.events.find(item => item.type === 'image')!;
    const proposal = page.events.find(item => item.type === 'proposal')!;
    const file = { params: { ...params, id: image.fileId } };
    expect((await api.download(file)).contentType).toBe('image/png');
    const peer = createSiteApi({ ...options, headers: () => ({ 'cf-access-jwt-assertion': fake.token('owner') }) });
    await expect(peer.download(file)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const decision = { params: { ...address, pid: proposal.id } };
    await api.call('acceptProposal', decision);
    await api.call('undoProposal', decision);
    expect((await api.call('conversationEvents', { params: address, query: { after: String(page.cursor) } })).data.events)
      .toMatchObject([{ outcome: 'accepted' }, { type: 'proposal.undoable' }, { outcome: 'undone' }]);
  });

  it('replays and follows changes through the reader with the cursor of each event', async () => {
    const { fake, api, params, options } = setup();
    const after = (await api.call('events', { params, query: { wait: '0' } })).data.cursor;
    await fake.emit();
    const control = new AbortController();
    const cursors: string[] = [];
    await readSiteEvents(options, {
      ...params, after, signal: control.signal, onReread: () => control.abort(),
      onEvent: (_, cursor) => {
        cursors.push(cursor);
        if (cursors.length === 1) void fake.emit();
        else control.abort();
      },
    });
    expect(cursors).toHaveLength(2);
    expect(new Set([after, ...cursors]).size).toBe(3);
  });
});

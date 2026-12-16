import { expect, it, vi } from 'vitest';
import { apiWrites } from '@/domains/work-items/infrastructure/api/writes';
import { kinds } from '@/domains/work-items/core/services/validation';
import { createSiteApi, siteCreateRequestBodySchema, siteRequestKindSchema } from '@/shared/core-api';
import { fakeCore } from './core/fake-core';

function setup() {
  const core = fakeCore();
  const { ids } = core;
  const place = { productId: ids.product, projectId: ids.project };
  const sent: Request[] = [];
  const api = createSiteApi({
    baseUrl: 'https://core.test', headers: () => ({ 'cf-access-jwt-assertion': core.token() }),
    fetch: async (input, init) => {
      sent.push(new Request(input, init));
      return core.fetch(input, init);
    },
  });
  const work = {
    async request(id: string) {
      const params = { productId: ids.product, id };
      return (await api.call('request', { params, query: { project: ids.project } })).data;
    },
  };
  return { ...apiWrites(api, place, work), api, core, ids, sent };
}

it('sends every draft kind, the selected project, the operation id and only a bug’s expected result', async () => {
  const { writes, sent, ids } = setup();
  const words = { request: 'Request', bug: 'Bug', idea: 'Idea' } as const;
  const shape = siteCreateRequestBodySchema.shape;
  expect(Object.keys(words)).toEqual(shape.kind.options);
  expect(shape.kind.options).toEqual(siteRequestKindSchema.options);
  expect(Object.values(words).sort()).toEqual(Object.keys(kinds).sort());
  expect(shape.severity.unwrap().options).toEqual(['critical', 'high', 'medium', 'low']);
  for (const kind of shape.kind.options) {
    const opId = crypto.randomUUID();
    const id = await writes.create(opId, {
      kind: words[kind], title: ' Card ', text: ' Rate ', expected: ' Visible ', areas: [ids.area], projectId: ids.project,
    });
    expect(id).toBeTruthy();
    const request = sent.shift()!;
    expect(request.url).toBe('https://core.test/site/v1/products/' + ids.product + '/requests?project=' + ids.project);
    expect(await request.json()).toEqual({
      opId, kind, title: 'Card', text: 'Rate', areaIds: [ids.area], projectId: ids.project,
      ...(kind === 'bug' && { expected: 'Visible' }),
    });
  }
});

it('sends the note operation and keeps its recorded author, including the current-person flag', async () => {
  const { writes, sent, ids, core } = setup();
  const opId = crypto.randomUUID();
  const note = await writes.note(opId, ids.request, ' More detail ');
  expect(await sent[0]!.json()).toEqual({ opId, text: 'More detail' });
  expect(note).toMatchObject({ text: 'More detail', createdBy: { me: true, id: expect.any(String), name: expect.any(String) } });
  await core.revoke();
  await expect(writes.note(crypto.randomUUID(), ids.request, 'More')).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
});

it('sends bytes without an operation id, replays by content and checks request membership before download', async () => {
  const { api, writes, files, ids, sent } = setup();
  const upload = { name: 'tést card.png', contentType: 'image/png', data: new Uint8Array([0, 255, 128]) };
  const metadata = await writes.attach(crypto.randomUUID(), ids.request, upload);
  expect(await writes.attach(crypto.randomUUID(), ids.request, upload)).toEqual(metadata);
  expect(Object.fromEntries(new URL(sent[0]!.url).searchParams)).toEqual({
    name: upload.name, contentType: upload.contentType, project: ids.project,
  });
  const download = vi.spyOn(api, 'download');
  await expect(files.read(ids.waiting, metadata.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  expect(download).not.toHaveBeenCalled();
  expect(await files.read(ids.request, metadata.id)).toEqual(upload);
  expect(download).toHaveBeenCalledWith({ params: { productId: ids.product, id: metadata.id }, query: { project: ids.project } });
  download.mockResolvedValueOnce({ contentType: upload.contentType, data: upload.data });
  expect(await files.read(ids.request, metadata.id)).toEqual(upload);
});

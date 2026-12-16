import { expect, it } from 'vitest';
import type { Fixture } from './fixture';

export function personContract({ connect, ids }: Fixture<'identity'>) {
  it('identifies the person, keeps an authorized choice and refuses an unknown one', async () => {
    const { identity } = await connect();
    const current = await identity.current();
    expect(current.person.id).toBeTruthy();
    const product = current.places.find(place => place.productId === ids.product)!;
    expect(product.name).toBeTruthy();
    expect(Object.keys(product.can)).toHaveLength(7);
    expect(product.projects.find(p => p.projectId === ids.project)?.can).toBeTruthy();
    expect(await identity.current()).toEqual(current);
    const remembered = { productId: ids.product, projectId: ids.project };
    await identity.remember(remembered);
    expect((await identity.current()).lastPlace).toEqual(remembered);
    await expect(identity.remember({ productId: ids.missing, projectId: null })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
}

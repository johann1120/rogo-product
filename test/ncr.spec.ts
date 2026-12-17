import { expect, it } from 'vitest';
import { NewRequest } from '@/domains/work-items/features/create/new-request';
import { defaults } from '@clients/default/config';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CustomerConfig } from '@/platform/customization/contracts/site';
import { registry } from '@/platform/customization/registry/site';
import { resolveExtensions } from '@/platform/customization/resolver/site';
import { sampleIdentity } from '@/platform/authentication/sample';
import { selectPlace } from '@/platform/authentication/places';

const config = fileURLToPath(new URL('../clients/soltech/customers/ncr/config.ts', import.meta.url));

it.runIf(existsSync(config))('applies Nexus settings inside NCR only and preserves the shared controls', async () => {
  const { selected }: { selected: CustomerConfig } = await import(config);
  const base = defaults(NewRequest);
  const site = registry(base, selected);
  const place = { ...selectPlace(await sampleIdentity().current()), customer: 'NCR', product: 'nexus' };
  for (const product of ['nexus', 'Nexus', 'Another']) {
    expect(resolveExtensions(site, { ...place, product }).createForm).toBe(NewRequest);
  }
  expect(resolveExtensions(site, place)).toMatchObject({
    navigation: 'NCR · Nexus', workTitle: 'Nexus work', createLabel: base.createLabel,
    theme: { '--pine': 'var(--ncr-action)' },
  });
  expect(resolveExtensions(site, { ...place, product: 'Another' }).navigation).toBe('NCR');
  expect(resolveExtensions(site, { ...place, customer: 'Another' })).toEqual(base);
});

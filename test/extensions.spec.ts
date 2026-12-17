import { expect, it } from 'vitest';
import { defaults } from '@clients/default/config';
import { registry } from '@/platform/customization/registry/site';
import { resolveExtensions } from '@/platform/customization/resolver/site';
import { sampleIdentity } from '@/platform/authentication/sample';
import { selectPlace } from '@/platform/authentication/places';
import { frameHeaders, siteBuild } from '../tools/site-build';

const original = () => null;
const custom = () => null;
const base = defaults(original);
const me = await sampleIdentity().current();
const place = selectPlace(me);
const customer = {
  customer: place.customer,
  client: { navigation: 'Client', workTitle: 'Client work' },
  settings: { workTitle: 'Customer work', vocabulary: 'helper' },
  products: {
    [place.product]: {
      settings: { createForm: custom, workTitle: 'Product work' },
      projects: { one: { workTitle: 'Project work' } },
    },
  },
};

it.each([undefined, customer])('applies the same contract to each build %#', selected => {
  const site = registry(base, selected);
  const active = resolveExtensions(site, place, 'one');
  expect(active.createForm).toBe(selected ? custom : original);
  expect(active.guidance(active.vocabulary)).toBe(selected ? 'Ask the helper' : 'Ask the agent');
  expect(active.workTitle).toBe(selected ? 'Project work' : 'Work');
  expect(active.navigation).toBe(selected ? 'Client' : 'Rogo Product');
  expect(active.openLabel).toBe(base.openLabel);
  expect(resolveExtensions(site, place, 'other').workTitle).toBe(selected ? 'Product work' : 'Work');
  const next = resolveExtensions(site, selectPlace(me, 'catalog'));
  expect(next.workTitle).toBe(selected ? 'Customer work' : 'Work');
  expect(next.createForm).toBe(original);
  expect(resolveExtensions(site, { ...place, customer: 'Sibling' }, 'one')).toEqual(base);
});

it('removes overrides without retaining a previous selection', () => {
  expect(resolveExtensions(registry(base, customer), place).createForm).toBe(custom);
  expect(resolveExtensions(registry(base, { ...customer, products: {} }), place).createForm).toBe(original);
  expect(resolveExtensions(registry(base), place)).toEqual(base);
  expect(() => selectPlace(me, 'unknown')).toThrow();
  expect(siteBuild().folder).toMatch(/clients\/default$/);
  expect(() => siteBuild('../other')).toThrow();
});

it('permits only the embed view to name an exact parent', () => {
  const deny = { source: '/:path*', headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }] };
  expect(siteBuild().headers).toEqual([deny]);
  const parent = 'https://portal.example';
  expect(frameHeaders({ parent })).toEqual([deny, {
    source: '/embed/:place/work', headers: [{ key: 'Content-Security-Policy', value: 'frame-ancestors ' + parent }],
  }]);
  for (const value of ['http://a.test', 'https://*.test', parent + '/path', parent + ';', 'https://user@a.test', parent + ' ' + parent]) {
    expect(() => frameHeaders({ parent: value })).toThrow();
  }
});

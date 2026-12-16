import type { CurrentPerson, PlaceId, Product, Role, Switches } from './current-person';
import { placeKey, selectPlace } from './places';
import { SiteError } from '@/shared/primitives/errors';

function switches(role: Role | null): Switches {
  const owner = role === 'product_owner';
  const edit = owner || role === 'requester';
  return {
    canCreate: edit, canAddNotes: edit, canAddFiles: edit, canAnswerQuestions: edit,
    canTalkToAgent: edit, canManageAreas: owner, canOrderWork: owner,
  };
}

const people = {
  requester: ['p2', 'Alex Chen', 'requester'],
  viewer: ['p3', 'Tom Okafor', 'viewer'],
  owner: ['p1', 'Maria Alvarez', 'product_owner'],
  mixed: ['p4', 'Dev Patel', 'requester'],
  project: ['p5', 'Lena Fischer', null],
} as const;

export type Profile = keyof typeof people;
function project(projectId: string, name: string, role: Role) {
  return { projectId, name, role, can: switches(role) };
}

export function sampleIdentity(profile: Profile = 'requester', remembered = new Map<string, PlaceId>()): CurrentPerson {
  const [id, name, role] = people[profile];
  return {
    async current() {
      const places: Product[] = [{
        productId: 'visuals', name: 'Visuals', role, can: switches(role),
        projects: [project('studio', 'Studio', role ?? 'requester'), ...role ? [project('mobile', 'Mobile', role)] : []],
      }];
      if (role) {
        const other = profile === 'mixed' ? 'viewer' : role;
        places.push({ productId: 'catalog', name: 'Catalog', role: other, can: switches(other),
          projects: [project('library', 'Library', other)] });
        places.push({ productId: 'research', name: 'Research', role: other, can: switches(other), projects: [] });
      }
      return {
        person: { id, name }, site: { name: 'Nexus', link: '/' }, places,
        otherSites: [{ name: 'Northwind', link: 'https://northwind.example/' }],
        lastPlace: remembered.get(id) ?? null,
      };
    },
    async remember(value) {
      const { productId, projectId } = selectPlace(await this.current(), placeKey(value));
      remembered.set(id, { productId, projectId });
    },
  };
}

export function currentIdentity(remembered: Map<string, PlaceId>) {
  const profile = process.env.PRODUCT_SAMPLE_PERSON ?? 'requester';
  if (!Object.hasOwn(people, profile)) throw new SiteError('UNAVAILABLE');
  return sampleIdentity(profile as Profile, remembered);
}

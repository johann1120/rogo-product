import type { AreaWrites } from '@/domains/areas/core/ports/area-writes';
import type { Area, Tree } from '@/domains/areas/core/ports/areas';
import type { Assistant } from '@/domains/assistant/core/ports/assistant';
import type { Intake } from '@/domains/intake/core/ports/intake';
import type { Progress } from '@/domains/progress/core/ports/progress';
import type { Layout, Settings } from '@/domains/work-items/core/ports/settings';
import type { Work } from '@/domains/work-items/core/ports/work';
import type { Files, WorkWrites } from '@/domains/work-items/core/ports/writes';
import type { CurrentPerson, Person, Place } from '@/platform/authentication/current-person';
import type { PlaceEvents } from '@/platform/events/port';

export type ResolvedPlace = {
  identity: CurrentPerson;
  me: Person;
  place: Place;
  events: PlaceEvents;
  cursor: string;
  areas: Area[];
  tree: Tree;
  areaWrites: AreaWrites;
  work: Work;
  progress: Progress;
  settings: Settings;
  layout: Layout;
  intake: Intake;
  assistant: Assistant;
  writes: WorkWrites;
  files: Files;
};

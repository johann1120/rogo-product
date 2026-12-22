import type { AreaWrites } from '@/domains/areas/core/ports/area-writes';
import type { Tree } from '@/domains/areas/core/ports/areas';
import type { Assistant } from '@/domains/assistant/core/ports/assistant';
import type { Intake } from '@/domains/intake/core/ports/intake';
import type { Progress } from '@/domains/progress/core/ports/progress';
import type { Layout, Settings } from '@/domains/work-items/core/ports/settings';
import type { Work } from '@/domains/work-items/core/ports/work';
import type { Files, WorkWrites } from '@/domains/work-items/core/ports/writes';
import type { RequestControls, WorkPolicies } from '@/domains/work-items/core/ports/controls';
import type { Proposals } from '@/domains/work-items/core/ports/proposals';
import type { CurrentPerson } from '@/platform/authentication/current-person';
import type { PlaceEvents } from '@/platform/events/port';

export type Ids = {
  product: string;
  multipart: string;
  project: string;
  otherProject: string;
  request: string;
  waiting: string;
  reviewed: string;
  activeMatch: string;
  pastMatch: string;
  nearby: string;
  root: string;
  area: string;
  destination: string;
  missing: string;
};

export type Role = 'requester' | 'owner' | 'viewer';
export type Ports = {
  identity: CurrentPerson;
  work: Work;
  progress: Progress;
  writes: WorkWrites;
  files: Files;
  intake: Intake;
  events: PlaceEvents;
  cursor: string;
  assistant: Assistant;
  tree: Tree;
  settings: Settings;
  layout: Layout;
  areaWrites: AreaWrites;
  controls: RequestControls;
  policies: WorkPolicies;
  proposals: Proposals;
};

export type Fixture<K extends keyof Ports = keyof Ports> = {
  ids: Ids;
  scripted: boolean;
  op(): string;
  connect(role?: Role, productId?: string): Promise<Pick<Ports, K>>;
  emit(): Promise<void>;
  revoke(): Promise<void>;
  reset(): Promise<void>;
};

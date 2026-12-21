import { activeAreas } from '@/domains/areas/core/services/tree';
import type { connection } from '@/platform/connection/connection';
import { apiPerson } from '@/platform/authentication/api';
import { selectPlace } from '@/platform/authentication/places';
import { apiEvents } from '@/platform/events/api';
import { apiWrites } from '@/domains/work-items/infrastructure/api/writes';
import { apiAssistant } from '@/domains/assistant/infrastructure/api/assistant';
import { apiIntake } from '@/domains/intake/infrastructure/api/intake';
import { apiAreas, apiAreaWrites } from '@/domains/areas/infrastructure/api/areas';
import { apiProgress, mapStatus } from '@/domains/progress/infrastructure/api/progress';
import { apiWork } from '@/domains/work-items/infrastructure/api/work';
import { apiLayout, apiSettings } from '@/domains/work-items/infrastructure/api/settings';
import { apiControls, apiPolicies } from '@/domains/work-items/infrastructure/api/controls';
import { apiProposals } from '@/domains/work-items/infrastructure/api/proposals';

export async function corePlace(api: Awaited<ReturnType<typeof connection>>, key?: string) {
  const { call, stream } = api;
  const identity = apiPerson(call);
  const me = await identity.current();
  const place = selectPlace(me, key);
  const events = apiEvents(call, stream, place);
  const { cursor } = await events.after('');
  const tree = await apiAreas(call, place).tree();
  const areas = activeAreas(tree);
  const progress = apiProgress(call, place);
  const work = apiWork(call, place, mapStatus);
  const settings = apiSettings(call, place, areas);
  const layout = apiLayout(call);
  const { writes, files } = apiWrites(api, place, work);
  const areaWrites = apiAreaWrites(call, place);
  const intake = apiIntake(call, place);
  const assistant = apiAssistant(api, place);
  const controls = apiControls(call, place);
  const policies = apiPolicies(call, place);
  const proposals = apiProposals(call, place);
  return {
    identity, me, place, events, cursor, tree, areas, progress, work, settings, layout, writes, files, areaWrites, intake, assistant,
    controls, policies, proposals,
  };
}

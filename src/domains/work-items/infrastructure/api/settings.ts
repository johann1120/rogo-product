import type { SiteApi, SiteConversationSettings, WorkListSettings } from '@/shared/core-api';
import type { ConversationSettings, Layout, ListSettings, Settings } from '../../core/ports/settings';
import { validateLayout, validateSettings } from '../../core/services/settings';

type Place = { productId: string };

const shown = { not_started: 'open', in_flight: 'flight', done: 'done' } as const;
const coreShown = { open: 'not_started', flight: 'in_flight', done: 'done' } as const;

function fromCore(value: WorkListSettings): ListSettings {
  return {
    areas: value.areaIds,
    view: value.status === 'label' ? 'Label' : 'Line',
    who: value.owner === 'mine' ? 'Mine' : 'Everyone',
    density: value.density === 'condensed' ? 'Condensed' : 'Comfortable',
    show: (value.show ?? []).map(bucket => shown[bucket]),
  };
}

function toCore(value: ListSettings): WorkListSettings {
  return {
    groupBy: 'none',
    areaIds: value.areas,
    status: value.view === 'Label' ? 'label' : 'line',
    owner: value.who === 'Mine' ? 'mine' : 'everyone',
    density: value.density === 'Condensed' ? 'condensed' : 'comfortable',
    show: value.show.map(bucket => coreShown[bucket]),
  };
}

const placements = { panels: 'Panels', bar: 'Bar', full: 'Full' } as const;

const replies = { short: 'Short', normal: 'Normal', detailed: 'Detailed' } as const;

function layoutFromCore({ placement, panels, window, replyLength }: SiteConversationSettings): ConversationSettings {
  return { placement: placements[placement], panels, ...(window && { window }), ...(replyLength && { reply: replies[replyLength] }) };
}

const corePlacements = { Panels: 'panels', Bar: 'bar', Full: 'full' } as const;

const coreReplies = { Short: 'short', Normal: 'normal', Detailed: 'detailed' } as const;

function layoutToCore({ placement, panels, window, reply }: ConversationSettings): SiteConversationSettings {
  return { placement: corePlacements[placement], panels, ...(window && { window }), ...(reply && { replyLength: coreReplies[reply] }) };
}

export function apiLayout(call: SiteApi['call']): Layout {
  return {
    async read() {
      const { data } = await call('conversationSettings');
      return validateLayout(layoutFromCore(data));
    },
    async save(value) {
      await call('saveConversationSettings', { body: layoutToCore(validateLayout(value)) });
    },
  };
}

export function apiSettings(call: SiteApi['call'], { productId }: Place, areas: { id: string }[]): Settings {
  const scope = { params: { productId }, query: {} };
  return {
    async read() {
      const { data } = await call('workListSettings', scope);
      return validateSettings(fromCore(data), areas);
    },
    async save(value) {
      const body = toCore(validateSettings(value, areas));
      await call('saveWorkListSettings', { ...scope, body });
    },
  };
}

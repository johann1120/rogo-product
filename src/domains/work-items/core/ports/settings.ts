import type { Grouping } from '../services/groups';

export type ListSettings = {
  areas: string[];
  grouping: Grouping;
  view: 'Label' | 'Line';
  who: 'Mine' | 'Everyone';
};

export const defaults: ListSettings = { areas: [], grouping: 'Area', view: 'Label', who: 'Everyone' };

export interface Settings {
  read(): Promise<ListSettings>;
  save(value: ListSettings): Promise<void>;
}

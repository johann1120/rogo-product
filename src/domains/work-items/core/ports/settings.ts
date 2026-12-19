import type { Bucket } from '../../../progress/core/ports/progress';

export type ListSettings = {
  areas: string[];
  view: 'Label' | 'Line';
  who: 'Mine' | 'Everyone';
  density: Density;
  show: Bucket[];
};

export type Density = 'Comfortable' | 'Condensed';

export const defaults: ListSettings = { areas: [], view: 'Label', who: 'Everyone', density: 'Comfortable', show: [] };

export type Placement = 'Panels' | 'Bar' | 'Full';
export type Panel = { open: boolean; width: number };
export type WindowPlace = { width: number; height: number; left: number; top: number };
export type ReplyLength = 'Short' | 'Normal' | 'Detailed';
export const replyLengths: ReplyLength[] = ['Short', 'Normal', 'Detailed'];
export type ConversationSettings = { placement: Placement; panels: { nav: Panel; dock: Panel }; window?: WindowPlace; reply?: ReplyLength };

export const windowPlace = { minSide: 200, maxSide: 10000, maxEdge: 10000 };

export const panelWidth = { min: 160, max: 960 };

export const conversationDefaults: ConversationSettings = {
  placement: 'Panels',
  panels: { nav: { open: true, width: 260 }, dock: { open: true, width: 400 } },
};

export interface Layout {
  read(): Promise<ConversationSettings>;
  save(value: ConversationSettings): Promise<void>;
}

export interface Settings {
  read(): Promise<ListSettings>;
  save(value: ListSettings): Promise<void>;
}

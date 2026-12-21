export type Bucket = 'flight' | 'open' | 'done';
export type Outcome = 'done' | 'current' | 'ahead' | 'skipped' | 'sent back' | 'side by side';
export type StationState = 'done' | 'current' | 'ahead' | 'skipped' | 'partly done';

export type Activity = {
  name: string;
  outcome: Outcome;
  happened: string;
  decision?: string;
  next?: string;
  meaning: string;
  finished?: string;
  order?: number;
};

export type Station = {
  name: string;
  state: StationState;
  summary: string;
  activities: Activity[];
};

export type Part = {
  id: string;
  title: string;
  waitsFor: string[];
  ended: string[];
  status: Omit<Status, 'parts'>;
};

export type Status = {
  parts?: Part[];
  computedAt: string;
  behind: boolean;
  released: boolean;
  bucket: Bucket;
  label: string;
  current: string | null;
  waitingOn: 'you' | 'delivery' | null;
  changed: string | null;
  summary: string;
  states: StationState[];
  held?: boolean;
  start?: 'you' | 'itself';
};

export type Workflow = {
  partId?: string;
  status: Status;
  started: string | null;
  released?: string;
  stations: Station[];
};

export interface Progress {
  stations(): Promise<string[]>;
  workflows(id: string): Promise<Workflow[]>;
}

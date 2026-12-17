import type { Status } from '../../../progress/core/ports/progress';

export type Creator = { id: string; name: string; me: boolean };
export type Summary = {
  id: string;
  number: string | null;
  title: string;
  kind: 'Bug' | 'Request';
  status: Status;
};
export type FunctionalArea = { projectId: string; key: string };
export type ProjectAreas = { projectId: string; name: string; areas: { key: string; label: string }[] };
export type Row = Summary & {
  version?: string;
  creator: Creator | null;
  areas: string[];
  projectIds: string[];
  functionalAreas: FunctionalArea[];
  asked: string;
  text: string;
  expected?: string;
};
export type Note = { id: string; text: string; createdAt: string; createdBy: Creator };
export type Attachment = { id: string; name: string; contentType: string; bytes: number; createdAt: string };
export type RequestItem = Row & { reference?: string; notes: Note[]; files: Attachment[] };
export type Related = { similar: Summary[]; nearby: Summary[] };
export type WorkPage = { rows: Row[]; olderDone: string | null };

export interface Work {
  projectAreas(): Promise<ProjectAreas[]>;
  similar(text: string): Promise<Summary[]>;
  list(before?: string): Promise<WorkPage>;
  request(id: string): Promise<RequestItem>;
  related(ids: string[]): Promise<Record<string, Related>>;
}

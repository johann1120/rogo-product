import type { Answer } from '@/shared/primitives/answers';

export type Subject = { kind: 'product' | 'area' | 'request'; id: string };

export type Thread = {
  id: string;
  subject: Subject;
  title: string;
  name?: string;
  pinned: boolean;
  state: 'Thinking' | 'Working' | 'Waiting for you' | 'Ended';
};

export type Decision = 'accepted' | 'undone' | 'dismissed' | 'failed' | 'expired';

export type ProposalPart = { title: string; waitsFor: string[] };

export type Proposal = {
  parts?: ProposalPart[];
  id: string;
  summary: string;
  reason: string;
  before?: string;
  after?: string;
  status: 'pending' | Decision;
  canUndo: boolean;
};

export type Reply = { questionId: string; answers: Answer[] };
export type Question = { id: string; text: string; choices: { id: string; label: string }[] };

type Drawing = { label: string; change: 'added' | 'changed' | 'removed' | 'moved' | 'unchanged'; note?: string };
type Region = Drawing & { layout: 'row' | 'column'; items: (Drawing & { type: string })[] };
export type Comparison = { title: string; surface: string; why: string; before: Region[]; after: Region[] };

export type ChangeSize = 'S' | 'M' | 'L';
export type ActivityRow = { person: string; at: string; what: string; size: ChangeSize; request?: string; requestedBy?: string };
export type ActivityTotal = { person: string; changes: number } & Record<ChangeSize, number>;
export type WorkActivity = { title: string; since: string; until: string; rows: ActivityRow[]; totals: ActivityTotal[]; cut: number };

export type DiagramKind = 'flowchart' | 'sequence' | 'state' | 'class' | 'er' | 'timeline' | 'mindmap' | 'journey' | 'gantt';
export type Diagram = { title: string; kind: DiagramKind; source: string };

export type Mockup = { fileId: string; title: string };

export type Viewing = { kind: 'area' | 'request'; id: string };

export type Priority = 'now' | 'next';

export type SentFile = { id: string; name: string; contentType: string; bytes: number };

export type AgentFileFormat = 'markdown' | 'csv' | 'html' | 'docx' | 'pdf' | 'xlsx';

export type AgentFile = {
  id: string;
  key: string;
  name: string;
  format: AgentFileFormat;
  version: number;
  bytes: number;
};

type Listed = { id: string; name: string; bytes: number; from: 'person' | 'agent'; at: string };

export type ConversationFile =
  | Listed & { kind: 'document'; key: string; format: AgentFileFormat; version: number; versions: { id: string; version: number; bytes: number; at: string }[] }
  | Listed & { kind: 'upload'; contentType: string }
  | Listed & { kind: 'image'; label: string }
  | Listed & { kind: 'mockup'; title: string };

export type Upload = { name: string; contentType: string; data: Uint8Array<ArrayBuffer> };

export type Download = { name?: string; contentType: string; data: Uint8Array<ArrayBuffer> };

export type Turn = {
  comparison?: Comparison;
  activity?: WorkActivity;
  diagram?: Diagram;
  mockup?: Mockup;
  sequence: number;
  at?: string;
  viewing?: string[];
  files?: SentFile[];
  file?: AgentFile;
  summarised?: { upTo: number; at: string };
  message?: { author: 'You' | 'Agent'; text: string };
  notice?: string;
  question?: { id: string; questions: Question[] };
  answered?: { id: string; complete: boolean; answers: Answer[] };
  images?: { fileId: string; label: string }[];
  proposal?: Proposal;
  decision?: { id: string; outcome: Decision };
  undoable?: string;
};

export type Updates = { thread: Thread; events: Turn[]; cursor: number };

export type Earlier = { threads: Thread[]; older: string | null; pinned: Thread[] };

export interface Assistant {
  current(): Promise<Thread>;
  start(subject: Subject): Promise<Thread>;
  history(before?: string, q?: string): Promise<Earlier>;
  rename(id: string, name: string | null): Promise<Thread>;
  pin(id: string, pinned: boolean): Promise<Thread>;
  events(id: string, after: number): Promise<Updates>;
  send(op: string, id: string, text: string, viewing?: Viewing[], fileIds?: string[], priority?: Priority): Promise<void>;
  stop(id: string): Promise<void>;
  upload(file: Upload): Promise<SentFile>;
  files(id: string): Promise<ConversationFile[]>;
  file(id: string, fileId: string): Promise<Download>;
  answer(op: string, id: string, reply: Reply): Promise<void>;
  accept(op: string, id: string, proposalId: string): Promise<void>;
  dismiss(op: string, id: string, proposalId: string): Promise<void>;
  undo(op: string, id: string, proposalId: string): Promise<void>;
}

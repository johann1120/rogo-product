import type { Answer } from '@/shared/primitives/answers';

export type Subject = { kind: 'product' | 'area' | 'request'; id: string };

export type Thread = {
  id: string;
  subject: Subject;
  title: string;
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

export type Turn = {
  comparison?: Comparison;
  sequence: number;
  message?: { author: 'You' | 'Agent'; text: string };
  question?: { id: string; questions: Question[] };
  answered?: { id: string; complete: boolean; answers: Answer[] };
  images?: { fileId: string; label: string }[];
  proposal?: Proposal;
  decision?: { id: string; outcome: Decision };
  undoable?: string;
};

export type Updates = { thread: Thread; events: Turn[]; cursor: number };

export interface Assistant {
  open(op: string, subject: Subject): Promise<Thread>;
  list(): Promise<Thread[]>;
  events(id: string, after: number): Promise<Updates>;
  send(op: string, id: string, text: string): Promise<void>;
  answer(op: string, id: string, reply: Reply): Promise<void>;
  accept(op: string, id: string, proposalId: string): Promise<void>;
  dismiss(op: string, id: string, proposalId: string): Promise<void>;
  undo(op: string, id: string, proposalId: string): Promise<void>;
  close(op: string, id: string): Promise<void>;
  image(id: string, image: string): Promise<{ contentType: string; data: Uint8Array<ArrayBuffer> }>;
}

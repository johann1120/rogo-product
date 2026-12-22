import type { Answer } from '@/shared/primitives/answers';

export type Question = {
  id: string;
  source: 'intake' | 'delivery';
  text: string;
  why?: string;
  choices: { id: string; label: string; detail?: string }[];
};

export type Batch = { version: string; questions: Question[] };
export type Submission = {
  operationId: string;
  version: string;
  answers: Answer[];
};

export type ReviewState =
  | 'reading' | 'questions' | 'drafting' | 'revising' | 'submitted' | 'approving' | 'approved' | 'closed' | 'failed';
export type ReviewChange = { by: 'analyst' | 'answer' | 'comment' | 'needs' | 'delivery'; question?: string };
export type ReviewRequirement = {
  id: string; title: string; statement: string[];
  criteria: { id: string; text: string }[];
  from?: string;
};
export type ReviewChangeRequest = {
  key: string; project?: string; title?: string;
  requirements: ReviewRequirement[];
  scope: { in: string[]; out: string[] };
  components: { key: string; label: string; primary: boolean }[];
  constraints: { constraint: string; why: string[] }[];
};
export type ReviewDecision = { decision: string; chosen: string; reason: string; source: 'you' | 'code' | 'assumed' | 'carried' };
export type ReviewVerdict = {
  outcome: 'proceed' | 'needs_epic' | 'duplicate_of' | 'reject' | 'defer';
  reason: string[];
  duplicateOf?: string;
};
export type ReviewPlan = {
  goals: string[]; nonGoals: string[];
  risks: { risk: string; mitigation: string }[];
  waves: string[][];
};
export type Review = {
  member: { id: string; title: string; number?: string };
  steps: string[];
  current: number;
  state: ReviewState;
  version?: { number: number; submitted: boolean };
  verdict?: ReviewVerdict;
  understood: string[];
  changeRequests: ReviewChangeRequest[];
  decisions: ReviewDecision[];
  changes: Record<string, ReviewChange>;
  plan?: ReviewPlan;
};

export interface Intake {
  read(id: string): Promise<Batch | null>;
  review(id: string): Promise<Review[]>;
  answer(id: string, submission: Submission): Promise<void>;
}

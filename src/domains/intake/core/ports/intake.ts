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

export interface Intake {
  read(id: string): Promise<Batch | null>;
  answer(id: string, submission: Submission): Promise<void>;
}

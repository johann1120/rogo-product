'use client';

import { createContext, useContext } from 'react';
import { Switch } from '@/shared/ui/controls';

export type Reply = 'Short' | 'Normal' | 'Detailed';

const options: { value: Reply }[] = [{ value: 'Short' }, { value: 'Normal' }, { value: 'Detailed' }];

export type ReplyLengthState = {
  value: Reply;
  choose: (next: Reply) => void;
  saved: () => Promise<boolean>;
  problem: string;
};

export const ReplyLength = createContext<ReplyLengthState | null>(null);

export function useReplyLength() {
  return useContext(ReplyLength);
}

export function ReplyLengthSwitch() {
  const reply = useContext(ReplyLength);
  if (!reply) return null;
  return <Switch label="Answer length" options={options} value={reply.value} onChange={reply.choose} />;
}

export function ReplyLengthProblem() {
  const reply = useContext(ReplyLength);
  return reply?.problem ? <p role="alert">{reply.problem}</p> : null;
}

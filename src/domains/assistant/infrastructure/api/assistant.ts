import type {
  SiteAnswer, SiteApi, SiteConversation, SiteConversationEvent, SiteConversationState, SiteConversationSubject,
} from '@/shared/core-api';
import { SiteError } from '@/shared/primitives/errors';
import type { Assistant, Reply, Subject, Thread, Turn } from '../../core/ports/assistant';
import { proposalSummary } from '../../core/services/proposals';

const states: Record<SiteConversationState, Thread['state']> = {
  thinking: 'Thinking', working: 'Working', waiting_for_you: 'Waiting for you', ended: 'Ended',
};

function subjectOf({ kind, id }: Subject, productId: string): SiteConversationSubject {
  if (kind !== 'product') return { kind, id };
  if (id !== productId) throw new SiteError('NOT_FOUND');
  return { kind };
}

function threadOf({ id, subject, title, state }: SiteConversation, productId: string): Thread {
  return {
    id, title, state: states[state],
    subject: subject.kind === 'product' ? { kind: subject.kind, id: productId } : subject,
  };
}

function answerOf({ questionId, text, choiceId }: SiteAnswer): Reply['answers'] {
  if (text !== undefined) return [{ questionId, text }];
  return choiceId === undefined ? [] : [{ questionId, choiceId }];
}

type Events = { [Event in SiteConversationEvent as Event['type']]: Event };
type Content = Omit<Turn, 'sequence'>;
const contents: { [K in keyof Events]: (event: Events[K]) => Content | undefined } = {
  message: ({ text }) => ({ message: { author: 'You', text } }),
  answer: ({ text, comparison }) => comparison ? { comparison } : { message: { author: 'Agent', text } },
  image: ({ fileId, label }) => ({ images: [{ fileId, label }] }),
  question: ({ id, questions }) => ({ question: { id, questions } }),
  'question.answered': ({ id, answers, complete }) => ({ answered: { id, answers: answers.flatMap(answerOf), complete } }),
  proposal: ({ id, summary, reason, before, after }) => ({
    proposal: { id, ...proposalSummary(summary), reason, before, after, status: 'pending', canUndo: false },
  }),
  'proposal.decided': ({ id, outcome }) => ({ decision: { id, outcome } }),
  'proposal.undoable': ({ id }) => ({ undoable: id }),
  state: () => undefined,
};

function turnOf<K extends keyof Events>(event: Events[K] & { type: K }): Turn[] {
  const content = contents[event.type](event);
  return content ? [{ sequence: event.seq, ...content }] : [];
}

export function apiAssistant({ call, download }: Pick<SiteApi, 'call' | 'download'>, { productId, can }: { productId: string; can: { canTalkToAgent: boolean } }): Assistant {
  async function list() {
    if (!can.canTalkToAgent) throw new SiteError('NOT_ALLOWED');
    const { data } = await call('conversations', { params: { productId } });
    return data.conversations.map(item => threadOf(item, productId));
  }

  async function* pages(id: string, after: number) {
    for (;;) {
      const { data } = await call('conversationEvents', { params: { productId, id }, query: { after: String(after) } });
      if (data.more && data.cursor <= after) throw new SiteError('UNAVAILABLE');
      yield data;
      if (!data.more) return;
      after = data.cursor;
    }
  }

  function decision(route: 'acceptProposal' | 'dismissProposal' | 'undoProposal') {
    return async (_op: string, id: string, pid: string) => {
      await call(route, { params: { productId, id, pid } });
    };
  }

  return {
    async open(_op, subject) {
      const { data } = await call('openConversation', { params: { productId }, body: { subject: subjectOf(subject, productId) } });
      return threadOf(data, productId);
    },
    list,
    async events(id, after) {
      const thread = (await list()).find(item => item.id === id);
      if (!thread) throw new SiteError('NOT_FOUND');
      const events: Turn[] = [];
      let cursor = after;
      for await (const page of pages(id, after)) {
        events.push(...page.events.flatMap(turnOf));
        thread.state = states[page.state];
        cursor = page.cursor;
      }
      return { thread, events, cursor };
    },
    async send(clientId, id, text) {
      await call('sendConversationMessage', { params: { productId, id }, body: { clientId, text } });
    },
    async answer(_op, id, { questionId, answers }) {
      await call('answerConversation', { params: { productId, id }, body: { questionId, answers } });
    },
    accept: decision('acceptProposal'),
    dismiss: decision('dismissProposal'),
    undo: decision('undoProposal'),
    async close(_op, id) {
      await call('closeConversation', { params: { productId, id } });
    },
    async image(id, image) {
      for await (const page of pages(id, 0)) {
        if (!page.events.some(event => event.type === 'image' && event.fileId === image)) continue;
        const { contentType, data } = await download({ params: { productId, id: image } });
        if (!contentType.startsWith('image/')) throw new SiteError('NOT_FOUND');
        return { contentType, data };
      }
      throw new SiteError('NOT_FOUND');
    },
  };
}

import type {
  SiteAnswer, SiteApi, SiteConversation, SiteConversationEvent, SiteConversationState,
} from '@/shared/core-api';
import { SiteError } from '@/shared/primitives/errors';
import type { Assistant, Reply, Thread, Turn } from '../../core/ports/assistant';
import { validateConversationUpload, validateFileIds, validateViewing } from '../../core/services/conversation';
import { proposalSummary } from '../../core/services/proposals';

const states: Record<SiteConversationState, Thread['state']> = {
  thinking: 'Thinking', working: 'Working', waiting_for_you: 'Waiting for you', ended: 'Ended',
};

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
  message: ({ text, viewing, files }) => ({
    message: { author: 'You', text },
    ...(viewing?.length && { viewing }),
    ...(files?.length && { files: files.map(({ id, name, contentType, bytes }) => ({ id, name, contentType, bytes })) }),
  }),
  answer: ({ text, comparison, activity, diagram, file, summarised, notAnswered, at }) => {
    if (notAnswered) return { notice: text };
    if (comparison) return { comparison };
    if (activity) return { activity };
    if (diagram) return { diagram };
    if (file) return { file };
    return {
      message: { author: 'Agent', text },
      ...(summarised && { summarised: { upTo: summarised.upToSeq, at } }),
    };
  },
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
  return content ? [{ sequence: event.seq, at: event.at, ...content }] : [];
}

export function apiAssistant({ call, download, uploadToConversation }: Pick<SiteApi, 'call' | 'download' | 'uploadToConversation'>, { productId, can }: { productId: string; can: { canTalkToAgent: boolean } }): Assistant {
  async function find(id: string) {
    if (!can.canTalkToAgent) throw new SiteError('NOT_ALLOWED');
    let before: string | undefined;
    for (;;) {
      const { data } = await call('conversations', { params: { productId }, query: before === undefined ? {} : { before } });
      const match = data.conversations.find(item => item.id === id);
      if (match) return threadOf(match, productId);
      if (!data.older || data.older === before) throw new SiteError('NOT_FOUND');
      before = data.older;
    }
  }

  function mentions(events: Turn[], fileId: string) {
    return events.some(turn => turn.file?.id === fileId || turn.files?.some(file => file.id === fileId)
      || turn.images?.some(image => image.fileId === fileId));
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
    async current() {
      if (!can.canTalkToAgent) throw new SiteError('NOT_ALLOWED');
      const { data } = await call('conversation', { params: { productId } });
      return threadOf(data, productId);
    },
    async start(subject) {
      if (!can.canTalkToAgent) throw new SiteError('NOT_ALLOWED');
      const { data } = subject.kind === 'product'
        ? await call('nextConversation', { params: { productId } })
        : await call('openConversation', { params: { productId }, body: { subject } });
      return threadOf(data, productId);
    },
    async history(before) {
      if (!can.canTalkToAgent) throw new SiteError('NOT_ALLOWED');
      if (before !== undefined && !/^[A-Za-z0-9_-]{1,400}$/.test(before)) throw new SiteError('INVALID');
      const { data } = await call('conversations', { params: { productId }, query: before === undefined ? {} : { before } });
      const threads = data.conversations.filter(item => item.state === 'ended').map(item => threadOf(item, productId));
      return { threads, older: data.older ?? null };
    },
    async events(id, after) {
      const thread = await find(id);
      const events: Turn[] = [];
      let cursor = after;
      for await (const page of pages(id, after)) {
        events.push(...page.events.flatMap(turnOf));
        thread.state = states[page.state];
        cursor = page.cursor;
      }
      return { thread, events, cursor };
    },
    async send(clientId, id, text, viewing, fileIds) {
      const seen = validateViewing(viewing);
      const files = validateFileIds(fileIds);
      await call('sendConversationMessage', { params: { productId, id }, body: {
        clientId, text, ...(seen.length && { viewing: seen }), ...(files.length && { fileIds: files }),
      } });
    },
    async upload(file) {
      if (!can.canTalkToAgent) throw new SiteError('NOT_ALLOWED');
      const { name, contentType, data } = validateConversationUpload(file);
      const sent = await uploadToConversation({ params: { productId }, query: { name, contentType }, data });
      return { id: sent.id, name: sent.name, contentType: sent.contentType, bytes: sent.bytes };
    },
    async files(id) {
      const current = await this.current();
      if (current.id !== id) throw new SiteError('NOT_FOUND');
      const { data } = await call('conversationFiles', { params: { productId } });
      return data.files;
    },
    async file(id, fileId) {
      for await (const page of pages(id, 0)) {
        if (!mentions(page.events.flatMap(turnOf), fileId)) continue;
        return download({ params: { productId, id: fileId } });
      }
      throw new SiteError('NOT_FOUND');
    },
    async answer(_op, id, { questionId, answers }) {
      await call('answerConversation', { params: { productId, id }, body: { questionId, answers } });
    },
    accept: decision('acceptProposal'),
    dismiss: decision('dismissProposal'),
    undo: decision('undoProposal'),
  };
}

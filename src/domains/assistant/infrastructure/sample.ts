import { answerLabels } from '@/shared/primitives/answers';
import { SiteError } from '@/shared/primitives/errors';
import type { Once } from '@/shared/primitives/operations';
import type { Assistant, Subject, Thread, Turn } from '../core/ports/assistant';
import { maxMessage, openQuestion, validateReply, validateSubject } from '../core/services/conversation';
import { proposalsOf } from '../core/services/proposals';
import { comparison } from './comparison';
import { messageBudget } from './limits';
import { explain, suggest, type Cue, type Suggestion } from './script';

type Session = {
  person: string;
  place: string;
  thread: Thread;
  events: Turn[];
  pending: Cue[];
  effects: Map<string, { suggestion: Suggestion; requestId?: string }>;
};

export function createAssistantState() {
  return { sessions: new Map<string, Session>(), spend: messageBudget() };
}

type Options = {
  state: ReturnType<typeof createAssistantState>;
  person: string;
  place: string;
  allowed: boolean;
  once: Once;
  describe: (subject: Subject) => { title: string; areas: Suggestion['areas'] };
  create: (proposal: Suggestion, subject: Subject) => string;
  remove: (id: string) => void;
  changed: (id: string, sequence: number) => void;
};

export function sampleAssistant(options: Options): Assistant {
  const { state, person, place, once, describe } = options;
  function authorize() {
    if (!options.allowed) throw new SiteError('NOT_ALLOWED');
  }

  function mine(session: Session) {
    return session.person === person && session.place === place;
  }

  function own(id: string) {
    authorize();
    const session = state.sessions.get(id);
    if (!session || !mine(session)) throw new SiteError('NOT_FOUND');
    describe(session.thread.subject);
    return session;
  }

  function visible() {
    authorize();
    return [...state.sessions.values()].filter(session => {
      if (!mine(session)) return false;
      try {
        describe(session.thread.subject);
        return true;
      } catch (error) {
        if (error instanceof SiteError && error.code === 'NOT_FOUND') return false;
        throw error;
      }
    });
  }

  function append(session: Session, { state, effect, ...turn }: Cue) {
    const sequence = session.events.length + 1;
    if (turn.proposal && effect) session.effects.set(turn.proposal.id, { suggestion: effect });
    session.thread.state = state;
    session.events.push({ sequence, ...turn });
    options.changed(session.thread.id, sequence);
  }

  function write(op: string, command: string, id: string, payload: unknown, act: (session: Session) => void) {
    const session = own(id);
    once(op, 'assistant.' + command, id, payload, () => {
      if (session.thread.state === 'Ended') throw new SiteError('NOT_ALLOWED');
      act(session);
    });
  }

  function decide(command: 'accept' | 'dismiss' | 'undo') {
    return async (op: string, id: string, proposalId: string) => {
      write(op, command, id, proposalId, session => {
        const proposal = proposalsOf(session.events).get(proposalId);
        const effect = session.effects.get(proposalId);
        if (!proposal || !effect) throw new SiteError('NOT_FOUND');
        const state = session.thread.state;
        if (command === 'undo') {
          if (!proposal.canUndo || !effect.requestId) throw new SiteError('NOT_ALLOWED');
          options.remove(effect.requestId);
          delete effect.requestId;
          append(session, { state, decision: { id: proposalId, outcome: 'undone' } });
          return;
        }
        if (proposal.status !== 'pending') throw new SiteError('INVALID');
        if (command === 'dismiss') {
          append(session, { state, decision: { id: proposalId, outcome: 'dismissed' } });
          return;
        }
        effect.requestId = options.create(effect.suggestion, session.thread.subject);
        append(session, { state, decision: { id: proposalId, outcome: 'accepted' } });
        if (effect.suggestion.kind === 'Idea') append(session, { state, undoable: proposalId });
      });
    };
  }

  return {
    async open(op, subject) {
      authorize();
      validateSubject(subject);
      const { title } = describe(subject);
      const result = once(op, 'assistant.open', subject.id, subject, () => {
        const active = visible().filter(({ thread }) => thread.state !== 'Ended');
        const match = active.find(({ thread }) => thread.subject.kind === subject.kind && thread.subject.id === subject.id);
        if (match) return structuredClone(match.thread);
        if (active.length >= 2) {
          const reason = 'Close one of your two open conversations to start another.';
          throw new SiteError('LIMIT_REACHED', reason, undefined, reason);
        }
        const id = crypto.randomUUID();
        const thread: Thread = { id, subject: structuredClone(subject), title, state: 'Waiting for you' };
        const session = { person, place, thread, events: [], pending: [], effects: new Map() };
        state.sessions.set(id, session);
        append(session, { state: thread.state, message: { author: 'Agent', text: 'What would you like to change?' } });
        return structuredClone(thread);
      });
      return structuredClone(result);
    },
    async list() {
      return visible().map(session => structuredClone(session.thread)).reverse();
    },
    async events(id, after) {
      const session = own(id);
      if (!Number.isSafeInteger(after) || after < 0 || after > session.events.length) throw new SiteError('INVALID');
      const cue = session.pending.shift();
      if (cue) append(session, cue);
      return structuredClone({ thread: session.thread, events: session.events.slice(after), cursor: session.events.length });
    },
    async send(op, id, text) {
      write(op, 'send', id, text, session => {
        if (typeof text !== 'string' || !text.trim() || text.length > maxMessage
          || session.pending.length || openQuestion(session.events)) throw new SiteError('INVALID');
        state.spend(person, Date.now());
        session.pending = explain(crypto.randomUUID());
        append(session, { state: 'Thinking', message: { author: 'You', text: text.trim() } });
      });
    },
    async answer(op, id, reply) {
      write(op, 'answer', id, reply, session => {
        validateReply(reply);
        const batch = openQuestion(session.events);
        if (!batch || batch.id !== reply.questionId) throw new SiteError('INVALID');
        const labels = answerLabels(batch.questions, reply.answers);
        const { areas } = describe(session.thread.subject);
        state.spend(person, Date.now());
        session.pending = suggest(labels[0]!, areas, crypto.randomUUID(), crypto.randomUUID());
        append(session, { state: 'Working', answered: { id: batch.id, answers: structuredClone(reply.answers), complete: true } });
      });
    },
    accept: decide('accept'),
    dismiss: decide('dismiss'),
    undo: decide('undo'),
    async close(op, id) {
      write(op, 'close', id, '', session => {
        session.pending = [];
        append(session, { state: 'Ended' });
      });
    },
    async image(id, image) {
      const session = own(id);
      if ((image !== 'before' && image !== 'after') || !session.events.some(turn => turn.images?.some(item => item.fileId === image))) {
        throw new SiteError('NOT_FOUND');
      }
      return { contentType: 'image/svg+xml', data: new TextEncoder().encode(comparison(image)) };
    },
  };
}

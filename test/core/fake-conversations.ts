import {
  SITE_CONVERSATION_EVENTS_PAGE, type SiteConversation, type SiteConversationEvent, type SiteProposalOutcome,
} from '@/shared/core-api';
import type { Role } from '../contracts/fixture';
import type { Publish } from './fake-events';
import type { FakeFiles } from './fake-files';
import { refuse, type Handlers, type Scope } from './fake-wire';

type History = {
  actor: Role;
  thread: SiteConversation;
  events: SiteConversationEvent[];
};
type Unplaced<T> = T extends SiteConversationEvent ? Omit<T, 'seq' | 'at'> : never;
const done = { data: { done: true } };

export function conversationHandlers(files: FakeFiles, publish: Publish): Handlers {
  const threads: History[] = [];
  function mine({ actor }: Scope) {
    return threads.filter(item => item.actor === actor);
  }
  function find(scope: Scope) {
    const found = mine(scope).find(item => item.thread.id === scope.id);
    if (!found) refuse('NOT_FOUND');
    return found;
  }
  function append(item: History, event: Unplaced<SiteConversationEvent>) {
    const seq = item.events.length + 1;
    const at = new Date().toISOString();
    item.thread.lastActivityAt = at;
    item.events.push({ ...event, seq, at });
    publish({ type: 'conversation.event', id: item.thread.id, seq }, undefined, item.actor);
  }
  function decide(scope: Scope, outcome: SiteProposalOutcome) {
    const item = find(scope);
    const id = scope.pid;
    if (!item.events.some(event => event.type === 'proposal' && event.id === id)) refuse('NOT_FOUND');
    append(item, { type: 'proposal.decided', id, outcome });
    if (outcome === 'accepted') append(item, { type: 'proposal.undoable', id });
    return done;
  }

  return {
    conversations: scope => ({ data: { conversations: scope.role === 'viewer' ? [] : mine(scope).map(item => item.thread) } }),
    openConversation(scope) {
      const { subject } = scope.body;
      const held = mine(scope).find(({ thread }) => thread.state !== 'ended'
        && thread.subject.kind === subject.kind && (thread.subject.kind === 'product'
          || (subject.kind !== 'product' && thread.subject.id === subject.id)));
      if (held) return { data: held.thread };
      const startedAt = new Date().toISOString();
      const thread: SiteConversation = {
        id: crypto.randomUUID(), subject, title: 'Ask about this ' + subject.kind,
        state: 'waiting_for_you', startedAt, lastActivityAt: startedAt,
      };
      threads.push({ actor: scope.actor, thread, events: [] });
      return { data: thread };
    },
    conversationEvents(scope) {
      const { thread, events } = find(scope);
      const after = scope.query.after ?? 0;
      const page = events.filter(event => event.seq > after).slice(0, SITE_CONVERSATION_EVENTS_PAGE);
      const cursor = page.at(-1)?.seq ?? after;
      return { data: { state: thread.state, events: page, cursor, more: cursor < events.length } };
    },
    sendConversationMessage(scope) {
      const item = find(scope);
      const { clientId, text } = scope.body;
      const old = item.events.find(event => event.type === 'message' && event.clientId === clientId);
      if (old?.type === 'message') {
        if (old.text !== text) refuse('INVALID', 'operation_reused');
        return { data: { outcome: 'duplicate' } };
      }
      append(item, { type: 'message', id: crypto.randomUUID(), clientId, text });
      append(item, { type: 'answer', id: crypto.randomUUID(), text: 'Which details should stay visible?' });
      append(item, {
        type: 'question', id: crypto.randomUUID(),
        questions: [
          { id: 'rate', text: 'What should fit on the card?', choices: [
            { id: 'rate', label: 'Just the rate' }, { id: 'fees', label: 'Rate and fees' },
          ] },
          { id: 'where', text: 'Where do you see the problem?', choices: [] },
        ],
      });
      return { data: { outcome: 'sent' } };
    },
    answerConversation(scope) {
      const item = find(scope);
      const { questionId, answers } = scope.body;
      if (!item.events.some(event => event.type === 'question' && event.id === questionId)) refuse('NOT_FOUND');
      append(item, { type: 'question.answered', id: questionId, answers, complete: true });
      const fileId = files.image(scope.actor);
      append(item, { type: 'image', id: crypto.randomUUID(), fileId, label: 'Card on a phone' });
      append(item, {
        type: 'proposal', id: crypto.randomUUID(), summary: 'Preview cards at phone width',
        reason: 'See how the rate fits before publishing.', before: 'Desktop only', after: 'Desktop and phone',
      });
      return done;
    },
    acceptProposal: scope => decide(scope, 'accepted'),
    dismissProposal: scope => decide(scope, 'dismissed'),
    undoProposal: scope => decide(scope, 'undone'),
    closeConversation(scope) {
      const item = find(scope);
      item.thread.state = 'ended';
      append(item, { type: 'state', state: 'ended' });
      return done;
    },
  };
}

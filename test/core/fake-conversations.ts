import {
  SITE_CONVERSATION_EVENTS_PAGE, SITE_CONVERSATIONS_PAGE, type SiteAgentFile, type SiteConversation, type SiteConversationEvent,
  type SiteConversationFile, type SiteProposalOutcome, type SiteViewing,
} from '@/shared/core-api';
import type { AgentFileFormat } from '@/domains/assistant/core/ports/assistant';
import { fileFormats } from '@/domains/assistant/core/services/file-formats';
import { exportFormatOf } from '@/domains/assistant/infrastructure/script';
import type { Role } from '../contracts/fixture';
import type { Publish } from './fake-events';
import type { FakeFiles } from './fake-files';
import { refuse, type Handlers, type Scope } from './fake-wire';

type History = {
  actor: Role;
  thread: SiteConversation;
  events: SiteConversationEvent[];
  sent: Map<string, string>;
  made: (SiteAgentFile & { at: string })[];
};
export type Label = (viewing: SiteViewing) => string | undefined;
type Unplaced<T> = T extends SiteConversationEvent ? Omit<T, 'seq' | 'at'> : never;
const done = { data: { done: true } };

const exportCsv = 'Request,Status\r\nRQ-142,In progress\r\n';
const diagram = { title: 'How a request moves', kind: 'flowchart' as const, source: 'flowchart LR\n  A[Ask] --> B[Build]' };
const workActivity = {
  title: 'This week', since: '2026-12-14T00:00:00.000Z', until: '2026-12-18T00:00:00.000Z', cut: 0,
  rows: [
    { person: 'Anna Clarke', at: '2026-12-15T09:40:00.000Z', what: 'Card layout for narrow screens', size: 'M' as const },
    { person: 'Rogo', at: '2026-12-16T11:05:00.000Z', what: 'Show the full rate on narrow cards', size: 'L' as const, request: 'RQ-128', requestedBy: 'Anna Clarke' },
  ],
  totals: [
    { person: 'Anna Clarke', changes: 1, S: 0, M: 1, L: 0 },
    { person: 'Rogo', changes: 1, S: 0, M: 0, L: 1 },
  ],
};

export function conversationHandlers(files: FakeFiles, publish: Publish, label: Label): Handlers {
  const threads: History[] = [];
  function held(scope: Scope) {
    return mine(scope).find(({ thread }) => thread.current && thread.state !== 'ended');
  }
  function start(scope: Scope, subject: SiteConversation['subject'], current: boolean) {
    const startedAt = new Date().toISOString();
    const thread: SiteConversation = {
      id: crypto.randomUUID(), subject, title: current ? 'Visuals' : 'Ask about this ' + subject.kind,
      state: 'waiting_for_you', startedAt, lastActivityAt: startedAt, ...(current && { current }),
    };
    threads.push({ actor: scope.actor, thread, events: [], sent: new Map(), made: [] });
    return thread;
  }
  function make(item: History, name: string, content: string, format: AgentFileFormat = 'csv') {
    const data = new TextEncoder().encode(content);
    const { extension, contentType } = fileFormats[format];
    const { id, bytes } = files.upload(item.actor, name + extension, contentType, data);
    const made = { id, key: crypto.randomUUID(), name, format, version: 1, bytes };
    item.made.push({ ...made, at: new Date().toISOString() });
    return made;
  }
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
    conversations(scope) {
      if (scope.role === 'viewer') return { data: { conversations: [], older: null } };
      const all = mine(scope).map(item => item.thread).toReversed();
      const before = scope.query.before === undefined ? undefined : Buffer.from(scope.query.before, 'base64url').toString();
      const start = before === undefined ? 0 : all.findIndex(thread => thread.id === before) + 1;
      if (before !== undefined && start === 0) refuse('INVALID');
      const page = all.slice(start, start + SITE_CONVERSATIONS_PAGE);
      const older = start + SITE_CONVERSATIONS_PAGE < all.length ? Buffer.from(page.at(-1)!.id).toString('base64url') : null;
      return { data: { conversations: page, older } };
    },
    openConversation(scope) {
      const { subject } = scope.body;
      const held = mine(scope).find(({ thread }) => thread.state !== 'ended'
        && thread.subject.kind === subject.kind && (thread.subject.kind === 'product'
          || (subject.kind !== 'product' && thread.subject.id === subject.id)));
      if (held) return { data: held.thread };
      return { data: start(scope, subject, false) };
    },
    conversation(scope) {
      if (scope.role === 'viewer') refuse('NOT_ALLOWED');
      const found = held(scope);
      if (found) return { data: found.thread };
      for (const item of mine(scope)) {
        if (item.thread.state === 'ended') continue;
        item.thread.state = 'ended';
        append(item, { type: 'state', state: 'ended' });
      }
      return { data: start(scope, { kind: 'product' }, true) };
    },
    nextConversation(scope) {
      if (scope.role === 'viewer') refuse('NOT_ALLOWED');
      for (const item of mine(scope)) {
        if (item.thread.state === 'ended') continue;
        item.thread.state = 'ended';
        delete item.thread.current;
        append(item, { type: 'state', state: 'ended' });
      }
      return { data: start(scope, { kind: 'product' }, true) };
    },
    uploadConversationFile(scope) {
      const { name, contentType } = scope.query;
      return { data: files.upload(scope.actor, name, contentType, scope.body) };
    },
    conversationFiles(scope) {
      const found = held(scope);
      if (!found) return { data: { files: [] } };
      const keys = [...new Set(found.made.map(file => file.key))];
      const list = keys.map((key): SiteConversationFile => {
        const [latest, ...older] = found.made.filter(file => file.key === key).toReversed();
        return { ...latest!, versions: older.map(({ id, version, bytes, at }) => ({ id, version, bytes, at })) };
      });
      return { data: { files: list.toReversed() } };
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
      const { clientId, text, viewing = [], fileIds = [] } = scope.body;
      const digest = JSON.stringify([text, viewing, fileIds]);
      const old = item.sent.get(clientId);
      if (old !== undefined) {
        if (old !== digest) refuse('INVALID', 'operation_reused');
        return { data: { outcome: 'duplicate' } };
      }
      const labels = viewing.map(entry => label(entry) ?? refuse('NOT_FOUND'));
      const sent = fileIds.map(id => files.sent(scope.actor, id));
      item.sent.set(clientId, digest);
      append(item, {
        type: 'message', id: crypto.randomUUID(), clientId, text,
        ...(labels.length && { viewing: labels }), ...(sent.length && { files: sent }),
      });
      if (/\bdraw\b/i.test(text)) {
        append(item, { type: 'answer', id: crypto.randomUUID(), text: diagram.title, diagram });
        return { data: { outcome: 'sent' } };
      }
      if (/\bwhat was done\b/i.test(text)) {
        append(item, { type: 'answer', id: crypto.randomUUID(), text: 'Anna Clarke: 1 change.\nRogo: 1 change, 1 large.' });
        append(item, { type: 'answer', id: crypto.randomUUID(), text: workActivity.title, activity: workActivity });
        return { data: { outcome: 'sent' } };
      }
      if (/\bexport\b/i.test(text)) {
        const format = exportFormatOf(text);
        const content = format === 'csv' ? exportCsv : format === 'pdf' ? '%PDF-1.4\nRequests\n%%EOF\n' : 'PK\u0003\u0004Requests';
        append(item, { type: 'answer', id: crypto.randomUUID(), text: 'Requests', file: make(item, 'Requests', content, format) });
        return { data: { outcome: 'sent' } };
      }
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
      if (item.thread.current && item.thread.state !== 'ended') refuse('NOT_ALLOWED');
      item.thread.state = 'ended';
      append(item, { type: 'state', state: 'ended' });
      return done;
    },
  };
}

import {
  SITE_CONVERSATION_EVENTS_PAGE, SITE_CONVERSATIONS_PAGE, type SiteAgentFile, type SiteConversation, type SiteConversationEvent,
  type SiteConversationFile, type SiteProposalOutcome, type SiteThreadFile, type SiteViewing,
} from '@/shared/core-api';
import type { AgentFileFormat } from '@/domains/assistant/core/ports/assistant';
import { fileFormats } from '@/domains/assistant/core/services/file-formats';
import { exportFormatOf, mockupSample, wantsMockup } from '@/domains/assistant/infrastructure/script';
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
  running?: Unplaced<SiteConversationEvent>;
  held: Held[];
  pinnedAt?: number;
};
type Message = Extract<SiteConversationEvent, { type: 'message' }>;
export type Label = (viewing: SiteViewing) => string | undefined;
type Unplaced<T> = T extends SiteConversationEvent ? Omit<T, 'seq' | 'at'> : never;
type Held = Omit<Message, 'seq' | 'at'>;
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
  let pins = 0;
  function matches({ thread }: History, q: string | undefined) {
    if (q === undefined) return true;
    const words = q.toLowerCase();
    return [thread.name, thread.title].some(text => text?.toLowerCase().includes(words));
  }
  function held(scope: Scope) {
    return mine(scope).find(({ thread }) => thread.current && thread.state !== 'ended');
  }
  function start(scope: Scope, subject: SiteConversation['subject'], current: boolean) {
    const startedAt = new Date().toISOString();
    const thread: SiteConversation = {
      id: crypto.randomUUID(), subject, title: current ? 'Visuals' : 'Ask about this ' + subject.kind,
      state: 'waiting_for_you', startedAt, lastActivityAt: startedAt, ...(current && { current }),
    };
    threads.push({ actor: scope.actor, thread, events: [], sent: new Map(), made: [], held: [] });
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
  function deliver(item: History, message: Held) {
    append(item, message);
    const { text } = message;
    if (/\bslowly\b/i.test(text)) {
      item.thread.state = 'working';
      item.running = { type: 'answer', id: crypto.randomUUID(), text: 'Here it is, step by step.' };
      return;
    }
    if (wantsMockup(text)) {
      const { title, html } = mockupSample;
      const { id: fileId } = files.upload(item.actor, title + '.html', 'text/html', new TextEncoder().encode(html));
      append(item, { type: 'answer', id: crypto.randomUUID(), text: title, mockup: { fileId, title } });
      return;
    }
    if (/\bdraw\b/i.test(text)) {
      append(item, { type: 'answer', id: crypto.randomUUID(), text: diagram.title, diagram });
      return;
    }
    if (/\bwhat was done\b/i.test(text)) {
      append(item, { type: 'answer', id: crypto.randomUUID(), text: 'Anna Clarke: 1 change.\nRogo: 1 change, 1 large.' });
      append(item, { type: 'answer', id: crypto.randomUUID(), text: workActivity.title, activity: workActivity });
      return;
    }
    if (/\bexport\b/i.test(text)) {
      const format = exportFormatOf(text);
      const content = format === 'csv' ? exportCsv : format === 'pdf' ? '%PDF-1.4\nRequests\n%%EOF\n' : 'PK\u0003\u0004Requests';
      append(item, { type: 'answer', id: crypto.randomUUID(), text: 'Requests', file: make(item, 'Requests', content, format) });
      return;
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
  }
  function settle(item: History) {
    const answer = item.running;
    if (answer) {
      delete item.running;
      item.thread.state = 'waiting_for_you';
      append(item, answer);
    }
    while (item.held.length && !item.running) deliver(item, item.held.shift()!);
  }
  function listed(item: History): SiteThreadFile[] {
    const list: SiteThreadFile[] = [];
    const documents = new Map<string, SiteThreadFile & { kind: 'document' }>();
    for (const event of item.events) {
      const { at } = event;
      if (event.type === 'message') {
        for (const sent of event.files ?? []) {
          list.push({ kind: 'upload', id: sent.id, name: sent.name, contentType: sent.contentType, bytes: sent.bytes, from: 'person', at });
        }
      }
      if (event.type === 'image') {
        const found = files.info(event.fileId);
        if (found) list.push({ kind: 'image', id: event.fileId, name: found.name, label: event.label, bytes: found.bytes, from: 'agent', at });
      }
      if (event.type === 'answer' && event.mockup) {
        const found = files.info(event.mockup.fileId);
        if (found) list.push({ kind: 'mockup', id: event.mockup.fileId, name: found.name, title: event.mockup.title, bytes: found.bytes, from: 'agent', at });
      }
      if (event.type === 'answer' && event.file) {
        const { id, key, name, format, version, bytes } = event.file;
        const earlier = documents.get(key);
        const versions = earlier ? [{ id: earlier.id, version: earlier.version, bytes: earlier.bytes, at: earlier.at }, ...earlier.versions] : [];
        documents.set(key, { kind: 'document', id, key, name, format, version, bytes, from: 'agent', at, versions });
      }
    }
    return [...list, ...documents.values()].toReversed().toSorted((a, b) => b.at.localeCompare(a.at));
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
      const { q } = scope.query;
      const found = mine(scope).filter(item => matches(item, q));
      const all = found.map(item => item.thread).toReversed();
      const before = scope.query.before === undefined ? undefined : Buffer.from(scope.query.before, 'base64url').toString();
      const start = before === undefined ? 0 : all.findIndex(thread => thread.id === before) + 1;
      if (before !== undefined && start === 0) refuse('INVALID');
      const page = all.slice(start, start + SITE_CONVERSATIONS_PAGE);
      const older = start + SITE_CONVERSATIONS_PAGE < all.length ? Buffer.from(page.at(-1)!.id).toString('base64url') : null;
      const pinned = before === undefined
        ? found.filter(item => item.pinnedAt !== undefined).toSorted((a, b) => b.pinnedAt! - a.pinnedAt!)
          .slice(0, SITE_CONVERSATIONS_PAGE).map(item => item.thread)
        : [];
      return { data: { conversations: page, older, ...(pinned.length && { pinned }) } };
    },
    updateConversation(scope) {
      if (scope.role === 'viewer') refuse('NOT_ALLOWED');
      const item = find(scope);
      const { name, pinned } = scope.body;
      if (name === null) delete item.thread.name;
      else if (name !== undefined) item.thread.name = name;
      if (pinned === true) {
        item.pinnedAt = ++pins;
        item.thread.pinned = true;
      }
      if (pinned === false) {
        delete item.pinnedAt;
        delete item.thread.pinned;
      }
      return { data: item.thread };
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
    threadFiles(scope) {
      return { data: { files: listed(find(scope)) } };
    },
    threadFile(scope) {
      const item = find(scope);
      const { fileId } = scope;
      if (!fileId || !listed(item).some(file => file.id === fileId || (file.kind === 'document' && file.versions.some(version => version.id === fileId)))) {
        refuse('NOT_FOUND');
      }
      return files.file({ ...scope, id: fileId });
    },
    conversationEvents(scope) {
      const item = find(scope);
      settle(item);
      const { thread, events } = item;
      const after = scope.query.after ?? 0;
      const page = events.filter(event => event.seq > after).slice(0, SITE_CONVERSATION_EVENTS_PAGE);
      const cursor = page.at(-1)?.seq ?? after;
      return { data: { state: thread.state, events: page, cursor, more: cursor < events.length } };
    },
    sendConversationMessage(scope) {
      const item = find(scope);
      const { clientId, text, viewing = [], fileIds = [], priority } = scope.body;
      const digest = JSON.stringify(priority ? [text, viewing, fileIds, priority] : [text, viewing, fileIds]);
      const old = item.sent.get(clientId);
      if (old !== undefined) {
        if (old !== digest) refuse('INVALID', 'operation_reused');
        return { data: { outcome: 'duplicate' } };
      }
      const labels = viewing.map(entry => label(entry) ?? refuse('NOT_FOUND'));
      const sent = fileIds.map(id => files.sent(scope.actor, id));
      item.sent.set(clientId, digest);
      const message: Held = {
        type: 'message', id: crypto.randomUUID(), clientId, text,
        ...(labels.length && { viewing: labels }), ...(sent.length && { files: sent }),
      };
      if (item.running) {
        if (priority === 'next') {
          item.held.push(message);
          return { data: { outcome: 'sent' } };
        }
        delete item.running;
      }
      deliver(item, message);
      return { data: { outcome: 'sent' } };
    },
    stopConversation(scope) {
      const item = find(scope);
      if (!item.running) return done;
      delete item.running;
      item.thread.state = 'waiting_for_you';
      append(item, { type: 'answer', id: crypto.randomUUID(), text: 'Stopped', notAnswered: true });
      return done;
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

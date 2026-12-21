import { answerLabels } from '@/shared/primitives/answers';
import { SiteError } from '@/shared/primitives/errors';
import type { Once } from '@/shared/primitives/operations';
import type { AgentFile, Assistant, ConversationFile, Subject, Thread, Turn, Viewing } from '../core/ports/assistant';
import {
  matchesConversation, maxMessage, openQuestion, validateConversationName, validateConversationQuery, validateConversationUpload,
  validateFileIds, validatePriority, validateReply, validateViewing,
} from '../core/services/conversation';
import { fileFormats, fileNameOf } from '../core/services/file-formats';
import { proposalsOf } from '../core/services/proposals';
import { comparison } from './comparison';
import { messageBudget } from './limits';
import {
  activitySample, command, diagramSample, exportFormatOf, exported, explain, mockupSample, suggest, wantsActivity, wantsDiagram, wantsExport, wantsMockup,
  type Action, type Cue, type Exported, type Suggestion,
} from './script';

type Session = {
  person: string;
  place: string;
  current?: boolean;
  pinnedAt?: number;
  thread: Thread;
  events: Turn[];
  pending: Cue[];
  held: Held[];
  effects: Map<string, { suggestion?: Suggestion; action?: Action; undo?: Action; requestId?: string }>;
};

type Held = { text: string; labels: string[]; sent: Turn['files'] };

type Stored = {
  person: string;
  place: string;
  name: string;
  contentType: string;
  data: Uint8Array<ArrayBuffer>;
  at: string;
  made?: AgentFile;
};

export const historyPage = 50;

export function createAssistantState() {
  return { sessions: new Map<string, Session>(), files: new Map<string, Stored>(), spend: messageBudget(), pins: 0 };
}

function latestFirst(a: { at: string; version: number }, b: { at: string; version: number }) {
  return b.at.localeCompare(a.at) || b.version - a.version;
}

type Options = {
  state: ReturnType<typeof createAssistantState>;
  person: string;
  place: string;
  productId: string;
  allowed: boolean;
  areas: Suggestion['areas'];
  once: Once;
  describe: (subject: Subject) => { title: string; areas: Suggestion['areas'] };
  create: (proposal: Suggestion, subject: Subject) => string;
  remove: (id: string) => void;
  changed: (id: string, sequence: number) => void;
  owner?: {
    reply: (text: string, subject: Subject) => Cue[] | undefined;
    act: (action: Action, operation: string) => Action | undefined;
  };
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
    if (turn.proposal && effect) {
      session.effects.set(turn.proposal.id, effect.kind === 'Action' ? { action: effect } : { suggestion: effect });
    }
    session.thread.state = state;
    session.events.push({ sequence, at: new Date().toISOString(), ...turn });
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
          if (proposal.canUndo && effect.undo && options.owner) {
            options.owner.act(effect.undo, op);
            delete effect.undo;
            append(session, { state, decision: { id: proposalId, outcome: 'undone' } });
            return;
          }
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
        if (effect.action) {
          if (!options.owner) throw new SiteError('NOT_ALLOWED');
          const undo = options.owner.act(effect.action, op);
          append(session, { state, decision: { id: proposalId, outcome: 'accepted' } });
          if (undo) {
            effect.undo = undo;
            append(session, { state, undoable: proposalId });
          }
          return;
        }
        effect.requestId = options.create(effect.suggestion!, session.thread.subject);
        append(session, { state, decision: { id: proposalId, outcome: 'accepted' } });
        append(session, { state, undoable: proposalId });
      });
    };
  }

  function start(subject: Subject, greet = true) {
    const id = crypto.randomUUID();
    const thread: Thread = { id, subject: structuredClone(subject), title: describe(subject).title, pinned: false, state: 'Waiting for you' };
    const session: Session = { person, place, current: true, thread, events: [], pending: [], held: [], effects: new Map() };
    state.sessions.set(id, session);
    if (greet) append(session, { state: thread.state, message: { author: 'Agent', text: 'What would you like to change?' } });
    return session;
  }

  function labelOf({ kind, id }: Viewing) {
    const { title } = describe({ kind, id });
    return (kind === 'area' ? 'Area ' : 'Request ') + title;
  }

  function sentFiles(ids: string[]) {
    return ids.map(id => {
      const stored = state.files.get(id);
      if (!stored || stored.person !== person || stored.place !== place || stored.made) throw new SiteError('NOT_FOUND');
      return { id, name: stored.name, contentType: stored.contentType, bytes: stored.data.byteLength };
    });
  }

  function make({ name, format, content }: Exported): AgentFile {
    const data = new TextEncoder().encode(content);
    const id = crypto.randomUUID();
    const made: AgentFile = { id, key: crypto.randomUUID(), name, format, version: 1, bytes: data.byteLength };
    const { contentType } = fileFormats[format];
    state.files.set(id, { person, place, name: fileNameOf(made), contentType, data, at: new Date().toISOString(), made });
    return made;
  }

  function mentions(session: Session, fileId: string) {
    return session.events.some(turn => turn.file?.id === fileId || turn.files?.some(file => file.id === fileId) || turn.mockup?.fileId === fileId);
  }

  function shown(session: Session, fileId: string): fileId is 'before' | 'after' {
    return (fileId === 'before' || fileId === 'after') && session.events.some(turn => turn.images?.some(item => item.fileId === fileId));
  }

  function deliver(session: Session, { text, labels, sent }: Held) {
    state.spend(person, Date.now());
    const reply = options.owner?.reply(text, session.thread.subject) ?? command(text, {
      areas: options.areas, subjectAreas: describe(session.thread.subject).areas, drafts: drafts(session), id: () => crypto.randomUUID(),
    });
    if (reply) {
      session.pending = reply;
    } else if (wantsMockup(text)) {
      const { title, html } = mockupSample;
      const { id: fileId } = make({ name: title, format: 'html', content: html });
      session.pending = [
        { state: 'Working', message: { author: 'Agent', text: 'Here is the savings card at phone width, before and after.' } },
        { state: 'Waiting for you', mockup: { fileId, title } },
      ];
    } else if (wantsDiagram(text)) {
      session.pending = [{ state: 'Waiting for you', diagram: structuredClone(diagramSample) }];
    } else if (wantsActivity(text)) {
      const activity = activitySample();
      const lines = activity.totals.map(total => total.person + ': ' + total.changes + (total.changes === 1 ? ' change' : ' changes') + (total.L ? ', ' + total.L + ' large' : '') + '.');
      session.pending = [
        { state: 'Working', message: { author: 'Agent', text: lines.join('\n') } },
        { state: 'Waiting for you', activity },
      ];
    } else if (wantsExport(text)) {
      const format = exportFormatOf(text);
      const file = exported(format);
      session.pending = file
        ? [{ state: 'Waiting for you', message: { author: 'Agent', text: file.name }, file: make(file) }]
        : [{ state: 'Waiting for you', message: { author: 'Agent', text: 'This sample makes Markdown, CSV, web page and PDF files. Ask for one of those.' } }];
    } else {
      session.pending = explain(crypto.randomUUID());
    }
    append(session, {
      state: 'Thinking', message: { author: 'You', text: text.trim() },
      ...(labels.length && { viewing: labels }), ...(sent?.length && { files: sent }),
    });
  }

  function flush(session: Session) {
    if (session.thread.state === 'Ended' || session.pending.length || openQuestion(session.events)) return;
    const next = session.held.shift();
    if (next) deliver(session, next);
  }

  function drafts(session: Session) {
    return [...proposalsOf(session.events).values()].flatMap(proposal => {
      const effect = session.effects.get(proposal.id);
      return effect?.suggestion && (proposal.status === 'pending' || proposal.status === 'dismissed')
        ? [{ proposal, effect: effect.suggestion }] : [];
    });
  }

  return {
    async current() {
      authorize();
      const mineNow = visible();
      const held = mineNow.find(session => session.current && session.thread.state !== 'Ended');
      if (held) return structuredClone(held.thread);
      for (const session of mineNow) {
        if (session.thread.state === 'Ended') continue;
        session.pending = [];
        session.held = [];
        append(session, { state: 'Ended' });
      }
      return structuredClone(start({ kind: 'product', id: options.productId }).thread);
    },
    async start(subject) {
      authorize();
      for (const session of visible()) {
        if (session.thread.state === 'Ended') continue;
        session.pending = [];
        session.held = [];
        session.current = false;
        append(session, { state: 'Ended' });
      }
      return structuredClone(start(subject, false).thread);
    },
    async history(before, q) {
      const words = validateConversationQuery(q);
      const ended = visible().filter(session => session.thread.state === 'Ended' && matchesConversation(session.thread, words)).reverse();
      const start = before === undefined ? 0 : ended.findIndex(session => session.thread.id === before) + 1;
      if (start < 0 || (before !== undefined && start === 0)) throw new SiteError('INVALID');
      const page = ended.slice(start, start + historyPage);
      const older = start + historyPage < ended.length ? page.at(-1)!.thread.id : null;
      const pinned = before === undefined
        ? ended.filter(session => session.pinnedAt !== undefined).toSorted((a, b) => b.pinnedAt! - a.pinnedAt!).slice(0, historyPage)
        : [];
      return { threads: page.map(session => structuredClone(session.thread)), older, pinned: pinned.map(session => structuredClone(session.thread)) };
    },
    async rename(id, name) {
      const session = own(id);
      const named = validateConversationName(name);
      if (named === null) delete session.thread.name;
      else session.thread.name = named;
      return structuredClone(session.thread);
    },
    async pin(id, pinned) {
      const session = own(id);
      if (typeof pinned !== 'boolean') throw new SiteError('INVALID');
      if (pinned) session.pinnedAt = ++state.pins;
      else delete session.pinnedAt;
      session.thread.pinned = pinned;
      return structuredClone(session.thread);
    },
    async upload(file) {
      authorize();
      const { name, contentType, data } = validateConversationUpload(file);
      const id = crypto.randomUUID();
      state.files.set(id, { person, place, name, contentType, data: data.slice(), at: new Date().toISOString() });
      return { id, name, contentType, bytes: data.byteLength };
    },
    async files(id) {
      const session = own(id);
      const listed: ConversationFile[] = [];
      const documents = new Map<string, (AgentFile & { at: string })[]>();
      for (const turn of session.events) {
        const at = turn.at ?? '';
        for (const sent of turn.files ?? []) {
          listed.push({ kind: 'upload', id: sent.id, name: sent.name, contentType: sent.contentType, bytes: sent.bytes, from: 'person', at });
        }
        for (const image of turn.images ?? []) {
          const bytes = shown(session, image.fileId) ? new TextEncoder().encode(comparison(image.fileId)).byteLength : 0;
          listed.push({ kind: 'image', id: image.fileId, name: image.fileId + '.svg', label: image.label, bytes, from: 'agent', at });
        }
        const mockup = turn.mockup && state.files.get(turn.mockup.fileId);
        if (turn.mockup && mockup) {
          listed.push({ kind: 'mockup', id: turn.mockup.fileId, name: mockup.name, title: turn.mockup.title, bytes: mockup.data.byteLength, from: 'agent', at });
        }
        const made = turn.file && state.files.get(turn.file.id)?.made;
        if (made) documents.set(made.key, [...documents.get(made.key) ?? [], { ...made, at }]);
      }
      for (const versions of documents.values()) {
        const [latest, ...older] = versions.toSorted(latestFirst);
        listed.push({ kind: 'document', ...latest!, from: 'agent', versions: older.map(({ id, version, bytes, at }) => ({ id, version, bytes, at })) });
      }
      return listed.toReversed().toSorted((a, b) => b.at.localeCompare(a.at));
    },
    async file(id, fileId) {
      const session = own(id);
      if (shown(session, fileId)) {
        return { name: fileId + '.svg', contentType: 'image/svg+xml', data: new TextEncoder().encode(comparison(fileId)) };
      }
      const stored = state.files.get(fileId);
      if (!stored || !mentions(session, fileId)) throw new SiteError('NOT_FOUND');
      return { name: stored.name, contentType: stored.contentType, data: stored.data.slice() };
    },
    async events(id, after) {
      const session = own(id);
      if (!Number.isSafeInteger(after) || after < 0 || after > session.events.length) throw new SiteError('INVALID');
      const cue = session.pending.shift();
      if (cue) append(session, cue);
      else flush(session);
      return structuredClone({ thread: session.thread, events: session.events.slice(after), cursor: session.events.length });
    },
    async send(op, id, text, viewing, fileIds, priority) {
      const seen = validateViewing(viewing);
      const files = validateFileIds(fileIds);
      const order = validatePriority(priority);
      const payload = { text, viewing: seen, fileIds: files, ...(order && { priority: order }) };
      write(op, 'send', id, payload, session => {
        const labels = seen.map(labelOf);
        const sent = sentFiles(files);
        if (typeof text !== 'string' || !text.trim() || text.length > maxMessage) throw new SiteError('INVALID');
        const held = { text, labels, sent };
        const asking = !!openQuestion(session.events);
        if (asking || session.pending.length || session.held.length) {
          if (order === 'next' || (order === 'now' && asking)) {
            session.held.push(held);
            return;
          }
          if (order !== 'now') throw new SiteError('INVALID');
          session.pending = [];
        }
        deliver(session, held);
      });
    },
    async stop(id) {
      const session = own(id);
      if (session.thread.state === 'Ended' || !session.pending.length) return;
      session.pending = [];
      append(session, { state: 'Waiting for you', notice: 'Stopped' });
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
  };
}

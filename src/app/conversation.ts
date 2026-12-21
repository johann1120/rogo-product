import type { Area } from '@/domains/areas/core/ports/areas';
import type { Place } from '@/platform/authentication/current-person';
import { sampleAssistant, type createAssistantState } from '@/domains/assistant/infrastructure/sample';
import { sampleSubjects } from '@/domains/assistant/infrastructure/subjects';
import type { RecordItem } from '@/domains/work-items/infrastructure/sample';
import type { sampleWrites } from '@/domains/work-items/infrastructure/writes';
import type { Once } from '@/shared/primitives/operations';
import type { Subject } from '@/domains/assistant/core/ports/assistant';
import type { Action, Cue } from '@/domains/assistant/infrastructure/script';
import { CONTROLS, type ControlName, type ControlResult, type Controls } from '@/domains/work-items/core/ports/controls';
import type { Proposal } from '@/domains/work-items/core/ports/proposals';
import { SiteError } from '@/shared/primitives/errors';

type Options = {
  state: ReturnType<typeof createAssistantState>;
  person: string;
  place: Place;
  areas: Area[];
  once: Once;
  find: (id: string) => RecordItem | undefined;
  changes: Pick<ReturnType<typeof sampleWrites>, 'insert' | 'remove'>;
  changed: (id: string, sequence: number) => void;
  owner?: ReturnType<typeof ownerCards>;
};

export function conversation({ state, person, place, areas, once, find, changes, changed, owner }: Options) {
  const { describe, prepare } = sampleSubjects(place, areas, find);
  return sampleAssistant({
    state, person, place: place.key, productId: place.productId, allowed: place.can.canTalkToAgent, once, describe, changed,
    areas: areas.map(({ id, name }) => ({ id, name })),
    create(proposal) {
      const { draft, files } = prepare(proposal);
      return changes.insert(draft, files, proposal.parts);
    },
    remove: changes.remove,
    owner,
  });
}

type OwnerOptions = {
  allowed: boolean;
  title: (id: string) => string | undefined;
  controls: { now(id: string): Controls; apply(operationId: string, id: string, name: ControlName, version: string): ControlResult };
  proposals: { pending(): Proposal[]; decideNow(operationId: string, id: string, accept: boolean): Proposal };
};

const cards: Record<ControlName, (title: string, preview: string | null) => { summary: string; reason: string }> = {
  start: title => ({ summary: 'Start “' + title + '”', reason: 'The work starts now.' }),
  hold: title => ({ summary: 'Put “' + title + '” on hold', reason: 'Nothing moves on it until it is resumed.' }),
  resume: title => ({ summary: 'Resume “' + title + '”', reason: 'It carries on from where it stopped.' }),
  cancel: title => ({ summary: 'Cancel “' + title + '”. This cannot be undone', reason: 'Its work stops for good.' }),
  release: (title, preview) => ({ summary: 'Release “' + title + '”. This cannot be undone',
    reason: preview ? 'Try the preview first: ' + preview : 'The finished change is merged.' }),
};
const inverse: Partial<Record<ControlName, ControlName>> = { hold: 'resume', resume: 'hold' };

function say(text: string): Cue[] {
  return [{ state: 'Waiting for you', message: { author: 'Agent', text } }];
}

function card(summary: string, reason: string, effect: Action): Cue[] {
  return [{ state: 'Waiting for you', proposal: { id: crypto.randomUUID(), summary, reason, status: 'pending', canUndo: false }, effect }];
}

export function ownerCards({ allowed, title, controls, proposals }: OwnerOptions) {
  function control(name: ControlName, subject: Subject): Cue[] {
    const named = subject.kind === 'request' ? title(subject.id) : undefined;
    if (!named) return say('Open the request first, then ask me to ' + name + ' it.');
    const offers = controls.now(subject.id);
    const offer = offers[name];
    if (!offer.offered) return say(offer.reason);
    const { summary, reason } = cards[name](named, offers.preview);
    return card(summary, reason, { kind: 'Action', command: name, target: subject.id, version: offers.version });
  }
  function proposal(accept: boolean, words: string): Cue[] {
    const pending = proposals.pending();
    const wanted = words.toLowerCase();
    const found = pending.filter(item => wanted ? item.title.toLowerCase().includes(wanted) : pending.length === 1);
    if (found.length !== 1) {
      const titles = pending.map(item => '“' + item.title + '”').join(', ');
      return say(titles ? 'Which proposal? ' + titles + '.' : 'Nothing is proposed.');
    }
    const item = found[0]!;
    return accept
      ? card('Accept Proposal “' + item.title + '”', item.summary ?? 'It is filed as a request.', { kind: 'Action', command: 'accept', target: item.id })
      : card('Decline Proposal “' + item.title + '”. This cannot be undone', 'It is not proposed again.',
        { kind: 'Action', command: 'decline', target: item.id });
  }
  return {
    reply(text: string, subject: Subject): Cue[] | undefined {
      if (!allowed) return undefined;
      const match = /^\/(\w+)(?:\s+([\s\S]*))?$/.exec(text.trim());
      const word = match?.[1]?.toLowerCase();
      if (!word) return undefined;
      if ((CONTROLS as readonly string[]).includes(word)) return control(word as ControlName, subject);
      if (word === 'accept' || word === 'decline') return proposal(word === 'accept', (match?.[2] ?? '').trim());
      return undefined;
    },
    act(action: Action, operation: string): Action | undefined {
      if (action.command === 'accept' || action.command === 'decline') {
        proposals.decideNow(operation, action.target, action.command === 'accept');
        return undefined;
      }
      const name = action.command as ControlName;
      if (!CONTROLS.includes(name) || !action.version) throw new SiteError('INVALID');
      const result = controls.apply(operation, action.target, name, action.version);
      const back = inverse[name];
      return back && { kind: 'Action', command: back, target: action.target, version: result.controls.version };
    },
  };
}

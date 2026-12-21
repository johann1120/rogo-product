import { createHash } from 'node:crypto';
import { SiteError } from '@/shared/primitives/errors';
import type { Once } from '@/shared/primitives/operations';
import type { Status } from '../../progress/core/ports/progress';
import type {
  Control, ControlName, ControlResult, Controls, Hold, Mode, PolicyName, RequestControls, WorkPolicies, WorkPolicy,
} from '../core/ports/controls';

export type ControlState = { held: Map<string, Hold>; policy: WorkPolicy };

export function createControlState(): ControlState {
  return { held: new Map(), policy: { version: 0, accept: 'manual', start: 'manual', release: 'manual', paused: [] } };
}

export const reasons = {
  analysisRunning: 'The analysis is still running.',
  started: 'It has started already.',
  finished: 'It is finished.',
  built: 'The work is built; ask the delivery team.',
  nothingToRelease: 'Nothing is waiting to be released.',
  held: 'It is on hold. Resume it first.',
  heldAlready: 'It is on hold already.',
  notHeld: 'It is not on hold.',
};

type Stage = 'ended' | 'not_started' | 'intake_running' | 'drafts' | 'running' | 'built' | 'review';

const BUILD = 6;
const FINAL_REVIEW = 7;

export function stageOf(status: Status, question: boolean): Stage {
  if (status.bucket === 'done') return 'ended';
  if (status.bucket === 'open') return question ? 'intake_running' : 'not_started';
  const index = status.states.indexOf('current');
  if (index <= 0) return 'intake_running';
  if (index === 1) return 'drafts';
  if (index === FINAL_REVIEW) return 'review';
  return index >= BUILD ? 'built' : 'running';
}

const offered: Control = { offered: true };
const refused = (reason: string): Control => ({ offered: false, reason });

export function offersOf(stage: Stage, held: boolean): Record<ControlName, Control> {
  const live = stage !== 'ended';
  const start = stage === 'not_started' || stage === 'drafts' ? offered
    : stage === 'intake_running' ? refused(reasons.analysisRunning) : refused(live ? reasons.started : reasons.finished);
  const cancel = !live ? refused(reasons.finished) : stage === 'built' || stage === 'review' ? refused(reasons.built) : offered;
  return {
    start: held ? refused(reasons.held) : start,
    hold: held ? refused(reasons.heldAlready) : live ? offered : refused(reasons.finished),
    resume: held ? offered : refused(reasons.notHeld),
    cancel,
    release: held ? refused(reasons.held) : stage === 'review' ? offered : refused(reasons.nothingToRelease),
  };
}

type Apply = (operationId: string, id: string, name: ControlName, version: string) => ControlResult;

type Options = {
  state: ControlState;
  allowed: boolean;
  person: { name: string };
  status: (id: string) => Status;
  question: (id: string) => boolean;
  facts: (id: string) => unknown;
  preview: (id: string) => string;
  once: Once;
  effects: Record<'start' | 'cancel' | 'release', (id: string) => void>;
  changed: (id: string) => void;
  now: () => string;
};

export function sampleControls(options: Options): RequestControls & { now(id: string): Controls; apply: Apply } {
  const { state, once } = options;
  function permit() {
    if (!options.allowed) throw new SiteError('NOT_ALLOWED');
  }
  function read(id: string): Controls {
    const status = options.status(id);
    const held = state.held.get(id) ?? null;
    const stage = stageOf(status, options.question(id));
    const version = createHash('sha256').update(JSON.stringify([options.facts(id), held])).digest('hex').slice(0, 32);
    return { version, ...offersOf(stage, !!held), held, preview: stage === 'review' ? options.preview(id) : null };
  }
  const apply: Apply = (operationId, id, name, version) => {
    permit();
    return once(operationId, 'control:' + name, id, { version }, () => {
        const current = read(id);
        if (current.version !== version) throw new SiteError('INVALID', undefined, undefined, 'stale_version');
        const offer = current[name];
        if (!offer.offered) throw new SiteError('INVALID', offer.reason, undefined, 'not_offered');
        if (name === 'hold') state.held.set(id, { by: options.person.name, at: options.now() });
        else if (name === 'resume') state.held.delete(id);
        else options.effects[name](id);
        options.changed(id);
        return { act: name, done: [id], controls: read(id) };
    });
  };
  return {
    async read(id) {
      permit();
      return read(id);
    },
    async act(operationId, id, name, version) {
      return apply(operationId, id, name, version);
    },
    now(id) {
      permit();
      return read(id);
    },
    apply,
  };
}

export function samplePolicies(state: ControlState, allowed: boolean, once: Once): WorkPolicies {
  function permit() {
    if (!allowed) throw new SiteError('NOT_ALLOWED');
  }
  const modes: Mode[] = ['manual', 'auto'];
  return {
    async read() {
      permit();
      return structuredClone(state.policy);
    },
    async save(operationId, change) {
      permit();
      const names: PolicyName[] = ['accept', 'start', 'release'];
      if (!Number.isInteger(change?.version) || names.some(name => !modes.includes(change[name]))) throw new SiteError('INVALID');
      return once(operationId, 'policy', '', change, () => {
        if (change.version !== state.policy.version) throw new SiteError('INVALID', undefined, undefined, 'stale_version');
        state.policy = { ...state.policy, accept: change.accept, start: change.start, release: change.release, version: change.version + 1 };
        return structuredClone(state.policy);
      });
    },
  };
}

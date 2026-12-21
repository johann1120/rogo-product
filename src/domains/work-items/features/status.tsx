import { Freshness } from '@/shared/ui/freshness';
import type { StationState, Status } from '../../progress/core/ports/progress';
import { Label, StepLine, type Tone, type Step } from '@/shared/ui/indicators';

function tone(status: Status): Tone {
  if (status.waitingOn === 'you' || status.held) return 'amber';
  return ({ open: 'quiet', done: 'ink', flight: 'green' } as const)[status.bucket];
}

const shapes: Record<StationState, Step['appearance']> = {
  done: 'filled', current: 'point', ahead: 'ring', skipped: 'dash', 'partly done': 'half',
};

export function StatusLabel({ status }: { status: Status }) {
  return <><Label tone={tone(status)}>{status.label}</Label>{status.behind && <Freshness at={status.computedAt} />}</>;
}

export function StatusLine({ status, stations }: { status: Status; stations: string[] }) {
  const label = status.current && status.current !== status.label
    ? status.label + ' · ' + status.current : status.label;
  return <><StepLine tone={tone(status)} label={label}
    steps={stations.map((name, index) => ({ name, appearance: shapes[status.states[index]!] }))} />{status.behind && <Freshness at={status.computedAt} />}</>;
}

export function StartHint({ status, owner }: { status: Status; owner: boolean }) {
  if (!owner || status.bucket !== 'open' || !status.start || status.held) return null;
  const mine = status.start === 'you';
  return <span className="start-hint" data-yours={mine ? '' : undefined}>{mine ? 'Waiting for you' : 'Starts by itself'}</span>;
}

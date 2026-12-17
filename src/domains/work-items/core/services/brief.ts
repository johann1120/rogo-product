import type { Row } from '../ports/work';
import { compareRows } from './list';

export const cardLimit = 12;

export function startOfYesterday(now: Date) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
}

export function changedSince(rows: Row[], since: Date) {
  return rows.filter(row => row.status.changed && new Date(row.status.changed) >= since && row.status.waitingOn !== 'you')
    .toSorted(compareRows).slice(0, cardLimit);
}

export function waitingOn(rows: Row[]) {
  return rows.filter(row => row.status.waitingOn === 'you').toSorted(compareRows).slice(0, cardLimit);
}

export function inFlight(rows: Row[]) {
  return rows.filter(row => row.status.waitingOn === 'you' || row.status.bucket === 'flight')
    .toSorted((a, b) => Number(b.status.waitingOn === 'you') - Number(a.status.waitingOn === 'you') || compareRows(a, b))
    .slice(0, cardLimit);
}

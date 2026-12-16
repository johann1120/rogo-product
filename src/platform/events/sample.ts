import type { Change, PlaceEvents } from './port';

type Entry = { change: Change; scope?: string; person?: string };

export function eventLog(capacity = 128) {
  const entries: Entry[] = [];
  let cursor = 0;
  function emit(change: Change, scope?: string, person?: string) {
    entries.push({ change, scope, person });
    if (entries.length > capacity) entries.shift();
    cursor++;
  }
  function forPlace(key: string, projects: string[], person: string, canTalk: boolean): PlaceEvents {
    return {
      async after(after) {
        const start = cursor - entries.length;
        const position = Number(after);
        if (!Number.isSafeInteger(position) || String(position) !== after || position < start || position > cursor) {
          return { cursor: String(cursor), reread: true, events: [] };
        }
        const events = entries.slice(position - start).filter(entry => entry.person !== undefined
          ? canTalk && entry.person === person && entry.scope === key
          : entry.scope === undefined || projects.includes(entry.scope)).map(entry => entry.change);
        return { cursor: String(cursor), reread: false, events };
      },
    };
  }
  return { emit, forPlace, position: () => String(cursor) };
}

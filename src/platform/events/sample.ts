import type { Change, PlaceEvents } from './port';

type Entry = { change: Change; scope?: string; person?: string; control?: boolean };

export function eventLog(capacity = 128) {
  const entries: Entry[] = [];
  let cursor = 0;
  function emit(change: Change, scope?: string, person?: string, control?: boolean) {
    entries.push({ change, scope, person, control });
    if (entries.length > capacity) entries.shift();
    cursor++;
  }
  function forPlace(key: string, person: string, canTalk: boolean, canControl = false): PlaceEvents {
    return {
      async after(after) {
        const start = cursor - entries.length;
        const position = Number(after);
        if (!Number.isSafeInteger(position) || String(position) !== after || position < start || position > cursor) {
          return { cursor: String(cursor), reread: true, events: [] };
        }
        const events = entries.slice(position - start).filter(entry => (!entry.control || canControl) && (entry.person !== undefined
          ? canTalk && entry.person === person && entry.scope === key
          : entry.scope === undefined || entry.scope === key)).map(entry => entry.change);
        return { cursor: String(cursor), reread: false, events };
      },
    };
  }
  return { emit, forPlace, position: () => String(cursor) };
}

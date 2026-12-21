export type Change =
  | { type: 'request.created' | 'request.changed'; id: string }
  | { type: 'work_proposal.created' | 'work_proposal.changed'; id: string }
  | { type: 'areas.changed' }
  | { type: 'conversation.event'; id: string; sequence: number };

export type EventPage = { cursor: string; reread: boolean; events: Change[] };

export interface PlaceEvents {
  after(cursor: string): Promise<EventPage>;
  follow?(cursor: string, signal: AbortSignal, send: (page: EventPage) => void): Promise<void>;
}

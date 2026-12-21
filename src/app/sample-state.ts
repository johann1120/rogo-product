import type { PlaceId } from '@/platform/authentication/current-person';
import { createAssistantState } from '@/domains/assistant/infrastructure/sample';
import { createAreaState } from '@/domains/areas/infrastructure/sample';
import { createIntakeState } from '@/domains/intake/infrastructure/sample';
import { requests } from '@/domains/work-items/infrastructure/requests';
import { fromSeed, type RecordItem } from '@/domains/work-items/infrastructure/sample';
import { createControlState } from '@/domains/work-items/infrastructure/controls';
import { createProposalState } from '@/domains/work-items/infrastructure/proposals';
import { histories, statementHistory, twoWorkflows, type History } from '@/domains/progress/infrastructure/history';
import { eventLog } from '@/platform/events/sample';
import type { Receipts } from '@/shared/primitives/operations';

function productState(productId: string) {
  const items: RecordItem[] = [];
  const history = new Map<string, History | History[]>();
  if (productId === 'visuals') {
    items.push(...requests.map(fromSeed), fromSeed({
      id: 'archived', title: 'Rounded amounts', kind: 'Request', text: 'Round statements to cents.',
      creator: null, areas: [], asked: '2026-05-01', attachments: [],
    }));
    for (const [id, entry] of Object.entries(histories)) history.set(id, entry);
    history.set('RQ-156', statementHistory);
    history.set('archived', { started: '2026-05-01', changed: '2026-05-30', at: 'done', summary: 'Completed in May.' });
  }
  if (productId === 'catalog') {
    items.push(fromSeed({ id: 'languages', title: 'Offer a language choice', kind: 'Request', creator: null,
      text: 'Let each reader choose their preferred language.', areas: [], asked: '2026-12-01', attachments: [] }));
    history.set('languages', twoWorkflows);
  }
  return {
    items, history, areas: createAreaState(), intake: createIntakeState(),
    files: new Map<string, Uint8Array<ArrayBuffer>>(),
    controls: createControlState(), proposals: createProposalState(productId),
    events: eventLog(),
    nextNumber: 157,
  };
}

const seed = JSON.stringify([requests, histories, statementHistory, twoWorkflows]);

function fresh() {
  return { seed, remembered: new Map<string, PlaceId>(), assistantState: createAssistantState(), products: new Map<string, ReturnType<typeof productState>>(), receipts: new Map() as Receipts };
}

const server = globalThis as typeof globalThis & { productSample?: ReturnType<typeof fresh> };

export function resetSample() {
  server.productSample = fresh();
}

function site() {
  if (server.productSample?.seed !== seed) resetSample();
  return server.productSample ??= fresh();
}

export function rememberedPlaces() {
  return site().remembered;
}

export function sampleState(productId: string) {
  const state = site();
  if (!state.products.has(productId)) state.products.set(productId, productState(productId));
  const product = state.products.get(productId)!;
  return { product, assistantState: state.assistantState, receipts: state.receipts, emit: product.events.emit };
}

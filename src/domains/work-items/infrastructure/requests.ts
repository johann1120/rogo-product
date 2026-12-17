import type { Row } from '../core/ports/work';

export type Seed = Pick<Row, 'id' | 'kind' | 'title' | 'asked' | 'areas' | 'text'> & {
  creator: { id: string; name: string } | null; attachments: string[];
};

const people = {
  p1: { id: 'p1', name: 'Maria Alvarez' },
  p2: { id: 'p2', name: 'Alex Chen' },
  p3: { id: 'p3', name: 'Tom Okafor' },
  p4: { id: 'p4', name: 'Dev Patel' },
  p5: { id: 'p5', name: 'Lena Fischer' },
};

export const topics: Record<string, string> = {
  'RQ-128': 'overflow',
  'RQ-141': 'fee',
  'RQ-112': 'overflow',
  'RQ-133': 'spanish',
  'RQ-119': 'fee',
  'RQ-144': 'notstated',
  'RQ-131': 'child',
  'RQ-147': 'child',
  'RQ-109': 'child',
  'RQ-142': 'notstated',
  'RQ-101': 'notstated',
  'RQ-134': 'notstated',
  'RQ-116': 'notstated',
  'RQ-139': 'spanish',
};

export const requests: Seed[] = [
  {
    id: 'RQ-128', title: "Interest rate is cut off on narrow cards", kind: 'Bug',
    creator: people.p1, areas: ["cards"], asked: '2026-12-14',
    text: "On the small branch screens the interest rate on a savings card loses its last digit. Screenshot attached.", attachments: ["child-saver-narrow.png"],
  },
  {
    id: 'RQ-141', title: "Show the account fee on the card", kind: 'Request',
    creator: people.p2, areas: ["cards", "fields"], asked: '2026-12-10',
    text: "Customers ask about the monthly fee first. Put it on the card as a key fact.", attachments: [],
  },
  {
    id: 'RQ-150', title: "Show a “new” badge on recently added products", kind: 'Request',
    creator: people.p2, areas: ["cards"], asked: '2026-12-14',
    text: "When a bank adds a product, mark it on its card for the first month.", attachments: [],
  },
  {
    id: 'RQ-112', title: "Long product names overlap the rate", kind: 'Bug',
    creator: people.p1, areas: ["cards"], asked: '2026-11-24',
    text: "“Club Lloyds Advantage Saver” runs into the rate on the card.", attachments: [],
  },
  {
    id: 'RQ-097', title: "Show two key facts side by side on wide cards", kind: 'Request',
    creator: people.p3, areas: ["cards"], asked: '2026-11-09',
    text: "Wide screens have room for two facts on one line.", attachments: [],
  },
  {
    id: 'RQ-133', title: "Add Spanish labels to the detail view", kind: 'Request',
    creator: people.p2, areas: ["detail"], asked: '2026-12-15',
    text: "The card already has Spanish. The detail view still shows English labels.", attachments: [],
  },
  {
    id: 'RQ-119', title: "Group fees together in the detail view", kind: 'Request',
    creator: people.p4, areas: ["detail"], asked: '2026-12-01',
    text: "Fees are spread over three tabs. Put them in one place.", attachments: [],
  },
  {
    id: 'RQ-088', title: "Detail view opens on the wrong tab", kind: 'Bug',
    creator: people.p5, areas: ["detail"], asked: '2026-10-20',
    text: "Opening a product from compare lands on Features, not Overview.", attachments: [],
  },
  {
    id: 'RQ-125', title: "Remember the products chosen for compare", kind: 'Request',
    creator: people.p3, areas: ["compare"], asked: '2026-12-11',
    text: "Going back from the detail view empties the compare selection.", attachments: [],
  },
  {
    id: 'RQ-144', title: "Compare shows “Not stated” for fees that exist", kind: 'Bug',
    creator: people.p1, areas: ["compare", "fields"], asked: '2026-12-12',
    text: "The card shows the fee, compare shows “Not stated” for the same product.", attachments: [],
  },
  {
    id: 'RQ-103', title: "Compare up to four products", kind: 'Request',
    creator: people.p4, areas: ["compare"], asked: '2026-10-27',
    text: "Three is not enough for savings accounts.", attachments: [],
  },
  {
    id: 'RQ-152', title: "Highlight the best value in compare", kind: 'Request',
    creator: people.p3, areas: ["compare"], asked: '2026-12-08',
    text: "Mark the highest rate or lowest fee in each row.", attachments: [],
  },
  {
    id: 'RQ-131', title: "“Kids account” does not find Child Saver", kind: 'Bug',
    creator: people.p5, areas: ["speech"], asked: '2026-12-14',
    text: "Saying “kids account” shows nothing. “Child Saver” by name works.", attachments: [],
  },
  {
    id: 'RQ-147', title: "Understand product nicknames", kind: 'Request',
    creator: people.p3, areas: ["speech"], asked: '2026-12-09',
    text: "Staff say “the kids one” or “the easy saver”. The screen should follow.", attachments: [],
  },
  {
    id: 'RQ-109', title: "“Savings for children” finds nothing", kind: 'Bug',
    creator: people.p5, areas: ["speech"], asked: '2026-11-05',
    text: "The phrase “savings for children” shows an empty screen.", attachments: [],
  },
  {
    id: 'RQ-138', title: "Slow the card transition so it can be read", kind: 'Request',
    creator: people.p1, areas: ["motion"], asked: '2026-11-30',
    text: "Cards swap too fast to follow while talking.", attachments: [],
  },
  {
    id: 'RQ-153', title: "Animate the rate when it changes", kind: 'Request',
    creator: people.p4, areas: ["motion"], asked: '2026-12-03',
    text: "Draw the eye to the rate when a different product is shown.", attachments: [],
  },
  {
    id: 'RQ-129', title: "Map the minimum opening deposit for every savings product", kind: 'Request',
    creator: people.p4, areas: ["fields"], asked: '2026-12-11',
    text: "Eight of nine savings products show the deposit. Fill the gap and keep it filled.", attachments: [],
  },
  {
    id: 'RQ-142', title: "Account fee shows “Not stated” when the bank sends 0", kind: 'Bug',
    creator: people.p1, areas: ["fields"], asked: '2026-12-11',
    text: "A fee of 0 is a real answer. The card shows “Not stated” instead of “No fee”.", attachments: [],
  },
  {
    id: 'RQ-101', title: "Fall back to the fact rate when the price is missing", kind: 'Request',
    creator: people.p3, areas: ["fields"], asked: '2026-10-22',
    text: "Some products have a rate in the facts but no price. Use it.", attachments: [],
  },
  {
    id: 'RQ-134', title: "Warn when a mapped field has no data", kind: 'Request',
    creator: people.p4, areas: ["checks"], asked: '2026-12-14',
    text: "I only find empty fields by opening each product. Tell me up front.", attachments: [],
  },
  {
    id: 'RQ-116', title: "Show data gaps per category", kind: 'Request',
    creator: people.p1, areas: ["checks"], asked: '2026-11-16',
    text: "A count of products with missing facts, per category.", attachments: [],
  },
  {
    id: 'RQ-146', title: "Unsaved mapping is lost when switching category", kind: 'Bug',
    creator: people.p5, areas: ["editor"], asked: '2026-12-12',
    text: "I changed three fields, clicked another category, and the changes were gone without a warning.", attachments: [],
  },
  {
    id: 'RQ-122', title: "Sort categories by name", kind: 'Request',
    creator: people.p3, areas: ["editor"], asked: '2026-12-04',
    text: "The category list is in the order the bank sent it.", attachments: [],
  },
  {
    id: 'RQ-136', title: "Load a bank release without restarting", kind: 'Request',
    creator: people.p3, areas: ["bundles"], asked: '2026-12-10',
    text: "Every new release file means asking someone to restart the service.", attachments: [],
  },
  {
    id: 'RQ-105', title: "A release file with a missing category stops the load", kind: 'Bug',
    creator: people.p2, areas: ["bundles"], asked: '2026-11-02',
    text: "One empty category and nothing loads at all.", attachments: [],
  },
  {
    id: 'RQ-126', title: "Show what changed before publishing a bundle", kind: 'Request',
    creator: people.p1, areas: ["release"], asked: '2026-12-03',
    text: "Before I publish I want to see what is different from the last bundle.", attachments: [],
  },
  {
    id: 'RQ-148', title: "Publish to one branch first", kind: 'Request',
    creator: people.p3, areas: ["release"], asked: '2026-12-10',
    text: "Try a bundle in one branch for a day before all of them get it.", attachments: [],
  },
  {
    id: 'RQ-091', title: "Keep a history of published bundles", kind: 'Request',
    creator: people.p4, areas: ["release"], asked: '2026-10-21',
    text: "Which bundle went out when, and who published it.", attachments: [],
  },
  {
    id: 'RQ-151', title: "Simulator shows yesterday’s bundle", kind: 'Bug',
    creator: people.p5, areas: ["sim", "bundles"], asked: '2026-12-15',
    text: "After loading today’s release the simulator still shows the old rates.", attachments: [],
  },
  {
    id: 'RQ-139', title: "Preview a card in Spanish in the simulator", kind: 'Request',
    creator: people.p2, areas: ["sim"], asked: '2026-11-26',
    text: "I cannot check the Spanish card without publishing.", attachments: [],
  },
  {
    id: 'RQ-143', title: "Run all tests for one category", kind: 'Request',
    creator: people.p4, areas: ["runs"], asked: '2026-12-11',
    text: "After changing the savings mapping I only want the savings tests.", attachments: [],
  },
  {
    id: 'RQ-114', title: "A test run stops at the first failure", kind: 'Bug',
    creator: people.p5, areas: ["runs"], asked: '2026-11-12',
    text: "One failing test hides every result after it.", attachments: [],
  },
  {
    id: 'RQ-149', title: "Keep the chat history between sessions", kind: 'Request',
    creator: people.p1, areas: ["chat"], asked: '2026-12-07',
    text: "Closing the tab loses the conversation I was testing.", attachments: [],
  },
  {
    id: 'RQ-154', title: "Suggest a test from a chat", kind: 'Request',
    creator: people.p5, areas: ["chat"], asked: '2026-12-02',
    text: "When a chat goes wrong, offer to save it as a test.", attachments: [],
  },
  {
    id: 'RQ-155', title: "Make everything load faster", kind: 'Request',
    creator: people.p3, areas: [], asked: '2026-12-14',
    text: "It all feels slow in the branch.", attachments: [],
  },
  {
    id: 'RQ-156', title: 'Export monthly statements', kind: 'Request', creator: null,
    text: 'Download a statement for each month.', areas: [], asked: '2026-12-12', attachments: [],
  },
];

import type { Activity } from '../core/ports/progress';

export const sampleNow = '2026-12-15T12:00:00Z';

export const stations = ["Intake", "Queued", "Design", "Design review", "Plan", "Plan review", "Build", "Final review", "Done"];

export const activities = [
  { id: 'intake', station: 0, name: 'Intake',
    happened: "We went through the request and wrote down exactly what is wanted.", decision: "Request agreed",
    meaning: "Nothing has changed for you yet." },
  { id: 'queued', station: 1, name: 'Queued',
    happened: "The request waited until the work before it was out of the way.", decision: "Work started",
    meaning: "Nothing has changed for you yet." },
  { id: 'triage', station: 2, name: 'Design triage',
    happened: "We judged how large the change is, to give it the right amount of design.", decision: "Sized as a standard change",
    meaning: "Small changes skip the detailed design." },
  { id: 'hld', station: 2, name: 'High-level design',
    happened: "We worked out how the change will behave for the people using it.", decision: "Approach written",
    meaning: "This is the first point where the outcome is described." },
  { id: 'hldr', station: 3, name: 'Design review',
    happened: "A second reviewer checked the approach against what you asked for.", decision: "Approach approved",
    meaning: "The approach is what will be built." },
  { id: 'dd', station: 2, name: 'Detailed design',
    happened: "We worked out the details the approach left open.", decision: "Details written",
    meaning: "Nothing has changed for you yet." },
  { id: 'ddr', station: 3, name: 'Detailed design review',
    happened: "A second reviewer checked the details.", decision: "Details approved",
    meaning: "Nothing has changed for you yet." },
  { id: 'plan', station: 4, name: 'Plan',
    happened: "We split the work into phases that can each be built and checked.", decision: "Work split into phases",
    meaning: "You can now see how many phases there are." },
  { id: 'planr', station: 5, name: 'Plan review',
    happened: "A second reviewer checked that the plan covers the whole request.", decision: "Plan approved",
    meaning: "Building can start." },
  { id: 'build', station: 6, name: 'Build',
    happened: "The change was built phase by phase. Each phase was reviewed and checked before the next.", decision: "Built",
    meaning: "The change exists, but you cannot use it yet." },
  { id: 'final', station: 7, name: 'Final review',
    happened: "The whole change was checked: its tests ran, and a reviewer read all of it.", decision: "Change approved",
    meaning: "The change is approved as a whole." },
  { id: 'preview', station: 7, name: 'Preview',
    happened: "A preview of the change was put up and looked at.", decision: "Preview ready",
    meaning: "The change works in a preview." },
  { id: 'integ', station: 7, name: 'Integration review',
    happened: "We checked the change against everything that changed around it.", decision: "Works with everything else",
    meaning: "Nothing else was broken by it." },
  { id: 'close', station: 7, name: 'Close',
    happened: "The change was added to the finished work.", decision: "Ready for release",
    meaning: "It will be in the next release." },
  { id: 'done', station: 8, name: 'Done',
    happened: "The work is complete.", decision: "Complete",
    meaning: "You can use it once it is released." },
];

export type History = {
  part?: { id: string; title: string; waitsFor: string[] };
  computedAt?: string;
  behind?: boolean;
  label?: string;
  summary: string;
  changed: string;
  started?: string;
  completed?: string;
  released?: string;
  canceled?: boolean;
  at?: string;
  skip?: string[];
  wait?: { personId: string; question: string };
  decisions?: Record<string, string>;
  parts?: Activity[];
};

export const histories: Record<string, History> = {
  'RQ-128': {
    label: 'Build 2/3', changed: '2026-12-15', started: '2026-12-14', at: 'build',
    summary: "The rate fits on wide cards. On narrow cards it still clipped, so the spacing was corrected and is being checked again.",
    skip: ["dd", "ddr"],
    decisions: {intake: "Only the rate. Other facts on the card are not part of this request.", triage: "Sized as a small change", hld: "The rate gets smaller on a narrow card. It is never shortened or wrapped.", plan: "Split into 3 phases", planr: "Plan approved, covers wide and narrow cards"},
    parts: [
      {name: "Rate on wide cards", outcome: "done", finished: "2026-12-15", decision: "The rate fits on wide cards.", happened: "The rate fits on wide cards.", meaning: "The wide card is ready for the next check."},
      {name: "Round 1", outcome: "sent back", happened: "The rate still clipped at the narrowest width", meaning: "The team needs to correct this before work can continue."},
      {name: "Corrected", outcome: "done", finished: "2026-12-15", decision: "Spacing adjusted, the full rate fits", happened: "Spacing adjusted, the full rate fits", meaning: "You do not need to do anything."},
      {name: "Rate on narrow cards, round 2", outcome: "current", happened: "Checking the corrected card", meaning: "You do not need to do anything."},
{name: "Other facts stay unchanged", outcome: "ahead", happened: "This part will follow the current work.", meaning: "You can follow this part here."},
    ],
  },
  'RQ-141': {
    label: 'Design review', changed: '2026-12-15', started: '2026-12-14', at: 'hldr',
    summary: "The approach adds the fee as the fourth key fact. It is being checked now.",
    decisions: {intake: "Agreed on the monthly fee, as a fourth key fact", hld: "Fee shown as the fourth fact, “No fee” when it is zero"},
  },
  'RQ-150': {
    label: 'Not started', changed: '2026-12-14',
    summary: "Asked yesterday. Not started.",
  },
  'RQ-112': {
    completed: '2026-11-30', changed: '2026-12-02', started: '2026-11-25', at: 'done', released: '2026-12-02',
    summary: "Released on Dec 2. Long names now wrap onto a second line.",
    decisions: {build: "Built in 2 phases"},
  },
  'RQ-097': {
    completed: '2026-11-18', changed: '2026-11-20', started: '2026-11-10', at: 'done', released: '2026-11-20',
    summary: "Released on Nov 20.",
    decisions: {build: "Built in 3 phases"},
  },
  'RQ-133': {
    changed: '2026-12-15', started: '2026-12-15', at: 'intake',
    summary: 'Your answers have been received.', label: 'Intake',
  },
  'RQ-119': {
    completed: '2026-12-11', changed: '2026-12-11', started: '2026-12-03', at: 'done',
    summary: "Finished on Friday. Waiting for the next release, so the detail view still shows fees on three tabs.",
    decisions: {build: "Built in 2 phases"},
  },
  'RQ-088': {
    completed: '2026-10-26', changed: '2026-10-28', started: '2026-10-21', at: 'done', released: '2026-10-28',
    summary: "Released on Oct 28.",
    decisions: {build: "Built in 1 phase"},
  },
  'RQ-125': {
    label: 'Final review', changed: '2026-12-15', started: '2026-12-11', at: 'final',
    summary: "The change is built. Its checks pass, and the whole change is being read before it goes to preview.",
    decisions: {intake: "Agreed on remembered for the length of one conversation", plan: "Split into 2 phases", build: "Built in 2 phases"},
    parts: [
      {name: "Verification", outcome: "side by side", happened: "All checks pass", meaning: "The checks have passed. The review is still in progress.", finished: "2026-12-15", decision: "All checks pass"},
      {name: "Review", outcome: "side by side", happened: "Reading the whole change", meaning: "The team is reading the change while the checks run."},
    ],
  },
  'RQ-144': {
    label: 'Up next', changed: '2026-12-14', started: '2026-12-14', at: 'queued',
    summary: "Starts when RQ-142 finishes, because both change how a missing fee is read.",
    decisions: {intake: "Agreed on compare must show what the card shows"},
  },
  'RQ-103': {
    completed: '2026-11-04', changed: '2026-11-06', started: '2026-10-28', at: 'done', released: '2026-11-06',
    summary: "Released on Nov 6.",
    decisions: {build: "Built in 3 phases"},
  },
  'RQ-152': {
    label: 'Not started', changed: '2026-12-08',
    summary: "Waiting for work to start.",
  },
  'RQ-131': {
    label: 'Plan', changed: '2026-12-15', started: '2026-12-14', at: 'plan',
    summary: "The team approved the approach. Everyday words for children’s accounts lead to the same products. The work is being split into phases.",
    skip: ["dd", "ddr"],
    decisions: {intake: "Agreed on everyday words for children’s accounts", triage: "Sized as a small change", hld: "A shared list of everyday words per product family"},
  },
  'RQ-147': {
    label: 'Not started', changed: '2026-12-09',
    summary: "Asked last week. Not started.",
  },
  'RQ-109': {
    completed: '2026-11-12', changed: '2026-11-14', started: '2026-11-06', at: 'done', released: '2026-11-14',
    summary: "Released on Nov 14. That phrase now finds the children’s accounts.",
    decisions: {build: "Built in 1 phase"},
  },
  'RQ-138': {
    completed: '2026-12-07', changed: '2026-12-09', started: '2026-12-01', at: 'done', released: '2026-12-09',
    summary: "Released on Dec 9.",
    decisions: {build: "Built in 1 phase"},
  },
  'RQ-153': {
    label: 'Not started', changed: '2026-12-03',
    summary: "Waiting for work to start.",
  },
  'RQ-129': {
    label: 'Held up', changed: '2026-12-15', started: '2026-12-11', at: 'planr',
    summary: "The plan was sent back three times. The delivery team is looking at it. Nothing is needed from you.",
    decisions: {intake: "Agreed on every savings product shows its minimum deposit", plan: "Split into 4 phases"},
    parts: [
      {name: "Round 1", outcome: "sent back", happened: "Two phases overlapped", meaning: "The team needs to correct this before work can continue."},
      {name: "Round 2", outcome: "sent back", happened: "A check was missing for products without a deposit", meaning: "The team needs to correct this before work can continue."},
      {name: "Round 3", outcome: "sent back", happened: "Sent back again, waiting on the delivery team", meaning: "The team needs to correct this before work can continue."},
    ],
  },
  'RQ-142': {
    label: 'Build 1/2', changed: '2026-12-15', started: '2026-12-11', at: 'build',
    summary: "A fee of zero now reads as “No fee”. The first of two phases is being built.",
    skip: ["dd", "ddr"],
    decisions: {intake: "Agreed on zero is a value, empty is missing", triage: "Sized as a small change", plan: "Split into 2 phases"},
    parts: [
      {name: "Read zero as a value", outcome: "current", happened: "A fee of zero now reads as “No fee”. The first of two phases is being built.", meaning: "You can follow this part here."},
      {name: "Show “No fee” on every view", outcome: "ahead", happened: "This part will follow the current work.", meaning: "You can follow this part here."},
    ],
  },
  'RQ-101': {
    completed: '2026-10-30', changed: '2026-11-03', started: '2026-10-23', at: 'done', released: '2026-11-03',
    summary: "Released on Nov 3.",
    decisions: {build: "Built in 2 phases"},
  },
  'RQ-134': {
    label: 'Up next', changed: '2026-12-14', started: '2026-12-14', at: 'queued',
    summary: "Starts when RQ-142 finishes, because both change how missing data is read.",
    decisions: {intake: "Agreed on a warning per category, before publishing"},
  },
  'RQ-116': {
    completed: '2026-11-25', changed: '2026-11-27', started: '2026-11-17', at: 'done', released: '2026-11-27',
    summary: "Released on Nov 27.",
    decisions: {build: "Built in 2 phases"},
  },
  'RQ-146': {
    label: 'Not started', changed: '2026-12-12',
    summary: "Asked on Friday. Not started.",
  },
  'RQ-122': {
    completed: '2026-12-09', changed: '2026-12-11', started: '2026-12-04', at: 'done', released: '2026-12-11',
    summary: "Released on Dec 11. Categories now sort by name.",
    decisions: {build: "Built in 1 phase"},
  },
  'RQ-136': {
    label: 'Build 1/2', changed: '2026-12-15', started: '2026-12-11', at: 'build',
    summary: "A new release can be picked from a list. The first of two phases is being reviewed.",
    decisions: {intake: "Agreed on pick a release from a list, no restart", plan: "Split into 2 phases"},
    parts: [
      {name: "Pick a release from a list", outcome: "current", happened: "A new release can be picked from a list. The first of two phases is being reviewed.", meaning: "You can follow this part here."},
      {name: "Keep the previous release to go back to", outcome: "ahead", happened: "This part will follow the current work.", meaning: "You can follow this part here."},
    ],
  },
  'RQ-105': {
    completed: '2026-11-08', changed: '2026-11-10', started: '2026-11-03', at: 'done', released: '2026-11-10',
    summary: "Released on Nov 10.",
    decisions: {build: "Built in 1 phase"},
  },
  'RQ-126': {
    completed: '2026-12-11', changed: '2026-12-11', started: '2026-12-04', at: 'done',
    summary: "Finished on Friday. Waiting for the next release.",
    decisions: {build: "Built in 3 phases"},
  },
  'RQ-148': {
    label: 'Not started', changed: '2026-12-10',
    summary: "Asked last week. Not started.",
  },
  'RQ-091': {
    completed: '2026-10-28', changed: '2026-10-30', started: '2026-10-22', at: 'done', released: '2026-10-30',
    summary: "Released on Oct 30.",
    decisions: {build: "Built in 2 phases"},
  },
  'RQ-151': {
    label: 'Intake', changed: '2026-12-15', started: '2026-12-15', at: 'intake',
    summary: "The request is being shaped. We are confirming which bundle the simulator should show after a new release loads.",
  },
  'RQ-139': {
    completed: '2026-12-02', changed: '2026-12-04', started: '2026-11-27', at: 'done', released: '2026-12-04',
    summary: "Released on Dec 4. The simulator has an EN and ES switch.",
    decisions: {build: "Built in 1 phase"},
  },
  'RQ-143': {
    label: 'Plan', changed: '2026-12-15', started: '2026-12-14', at: 'plan',
    summary: "The approach is approved. The work is being split into phases.",
    decisions: {intake: "Agreed on choose a category, run only its tests"},
  },
  'RQ-114': {
    completed: '2026-11-19', changed: '2026-11-21', started: '2026-11-13', at: 'done', released: '2026-11-21',
    summary: "Released on Nov 21.",
    decisions: {build: "Built in 1 phase"},
  },
  'RQ-149': {
    label: 'Not started', changed: '2026-12-07',
    summary: "Asked last week. Not started.",
  },
  'RQ-154': {
    label: 'Not started', changed: '2026-12-02',
    summary: "Waiting for work to start.",
  },
  'RQ-155': {
    label: 'Not started', changed: '2026-12-14',
    summary: "Asked yesterday. Not linked to an area yet.",
  },
};

export const twoWorkflows: History[] = [
  {
    started: '2026-12-07', changed: '2026-12-14', at: 'build', label: 'Build',
    summary: 'We are updating the list of available languages.',
  },
  {
    started: '2026-12-10', changed: '2026-12-13', at: 'hld', label: 'Design',
    summary: 'We are checking where to offer a language choice.',
    computedAt: '2026-12-14T10:15:00Z', behind: true,
  },
];

export const statementHistory: History[] = [
  {
    part: { id: 'totals', title: 'Calculate monthly totals', waitsFor: [] },
    started: '2026-12-12', changed: '2026-12-15', at: 'build', label: 'Build',
    summary: 'We are adding the totals for each account.',
  },
  {
    part: { id: 'download', title: 'Download a statement', waitsFor: ['totals'] },
    started: '2026-12-12', changed: '2026-12-14', at: 'queued', label: 'Waiting',
    summary: 'The download needs the monthly totals first.',
  },
];

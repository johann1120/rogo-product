import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Review } from '@/domains/intake/core/ports/intake';
import { ReviewView } from '@/domains/intake/features/review/review';
import { reviewUrl } from '@/domains/work-items/features/links';
import { requestView } from '@/app/request-view';
import { resetSample } from '@/app/sample-state';
import { SiteError } from '@/shared/primitives/errors';
import IntakeReview from '@/app/[place]/work/[id]/review/page';
import { ids } from './sample-fixture';

const failure = vi.hoisted(() => ({ error: undefined as unknown }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/app/resolve', async original => {
  const actual = await original<typeof import('@/app/resolve')>();
  return {
    ...actual,
    resolvePlace: async (...input: Parameters<typeof actual.resolvePlace>) => {
      const place = await actual.resolvePlace(...input);
      if (!failure.error) return place;
      return { ...place, intake: { ...place.intake, review: async () => { throw failure.error; } } };
    },
  };
});
afterEach(() => {
  failure.error = undefined;
  resetSample();
});

function review(patch: Partial<Review> = {}): Review {
  return {
    member: { id: 'RQ-1', title: 'Export invoices', number: 'RQ-1' },
    steps: ['Reading the code', 'Questions', 'Review', 'Approved'], current: 2, state: 'submitted',
    version: { number: 3, submitted: true },
    verdict: { outcome: 'proceed', reason: ['It is one change.'] },
    understood: ['Every invoice can be exported.', 'Only as a PDF.'],
    changeRequests: [{
      key: 'C1', project: 'Billing', title: 'Invoice export',
      requirements: [{
        id: 'R1', title: 'Export', statement: ['The export holds every invoice.'], from: 'DW1',
        criteria: [{ id: 'R1-AC1', text: 'Every invoice is in the file.' }, { id: 'R1-AC2', text: 'The file opens.' }],
      }],
      scope: { in: ['The invoice export'], out: ['Credit notes'] },
      components: [{ key: 'a', label: 'Getting paid', primary: true }, { key: 'b', label: 'Shared text', primary: false }],
      constraints: [{ constraint: 'Keep the old link working', why: ['Customers bookmarked it.'] }],
    }],
    decisions: [
      { decision: 'Which format', chosen: 'PDF', reason: 'Asked for', source: 'you' },
      { decision: 'Paging', chosen: 'None', reason: 'The list is short', source: 'code' },
      { decision: 'File name', chosen: 'invoices', reason: 'Nobody said', source: 'assumed' },
      { decision: 'Locale', chosen: 'English', reason: 'From an earlier request', source: 'carried' },
    ],
    changes: {},
    ...patch,
  };
}

describe('the intake review', () => {
  it('shows a submitted review: stage, status, verdict, what we understood, the change request and the decisions', () => {
    render(<ReviewView reviews={[review()]} />);
    const steps = within(screen.getByRole('list', { name: 'Stage' })).getAllByRole('listitem');
    expect(steps.map(step => [step.textContent, step.dataset['state']])).toEqual([
      ['Reading the code', 'done'], ['Questions', 'done'], ['Review', 'current'], ['Approved', 'ahead'],
    ]);
    expect(steps[2]!.getAttribute('aria-current')).toBe('step');
    expect(screen.getByRole('status').textContent).toBe('Submitted, ready for review.');
    expect(within(screen.getByRole('region', { name: 'Verdict' })).getByText('Ready to go ahead')).toBeTruthy();
    const understood = screen.getByRole('region', { name: 'What we understood' });
    expect(within(understood).getByText('Every invoice can be exported.')).toBeTruthy();
    expect(within(understood).getByText('Details').closest('details')!.open).toBe(false);
    const change = screen.getByRole('article', { name: 'C1 Invoice export' });
    expect(within(change).getByText('on Billing', { exact: false })).toBeTruthy();
    expect(within(change).getByText('2 acceptance criteria').closest('details')!.open).toBe(false);
    expect(within(change).getByText('from DW1', { exact: false })).toBeTruthy();
    expect(within(change).getByText('The invoice export')).toBeTruthy();
    expect(within(change).getByText('Credit notes')).toBeTruthy();
    expect(within(change).getByText('Getting paid')).toBeTruthy();
    expect(within(change).getByText('Why').closest('details')!.open).toBe(false);
    const decisions = screen.getByRole('region', { name: 'Decisions' });
    for (const chip of ['You', 'From the code', 'Assumed', 'Carried']) expect(within(decisions).getByText(chip)).toBeTruthy();
    for (const action of ['Comment', 'Challenge', 'Approve']) expect(screen.queryByRole('button', { name: action })).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows a draft with parts missing, and each state in its own words', () => {
    const draft = review({
      state: 'drafting', current: 0, version: { number: 2, submitted: false }, verdict: undefined, understood: [], decisions: [],
      changeRequests: [{ key: 'C1', requirements: [], scope: { in: [], out: [] }, components: [], constraints: [] }],
    });
    delete draft.verdict;
    const view = render(<ReviewView reviews={[draft]} />);
    expect(screen.getByRole('status').textContent).toBe('Draft 2, still being written.');
    expect(screen.queryByRole('region', { name: 'Verdict' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'What we understood' })).toBeNull();
    expect(screen.getByRole('article', { name: 'C1' }).textContent).toContain('Not titled yet');
    const lines: [Partial<Review>, string][] = [
      [{ state: 'reading' }, 'The analyst is reading the code.'],
      [{ state: 'questions' }, 'Questions are waiting for answers.'],
      [{ state: 'revising' }, 'Being updated after new answers or comments.'],
      [{ state: 'approving' }, 'Approved. The work is being set up.'],
      [{ state: 'approved', current: 4 }, 'Approved.'],
      [{ state: 'closed' }, 'Closed without starting work.'],
      [{ state: 'failed' }, 'The analysis stopped before it finished.'],
    ];
    for (const [patch, line] of lines) {
      view.rerender(<ReviewView reviews={[review(patch)]} />);
      expect(screen.getByRole('status').textContent).toBe(line);
    }
    expect(within(screen.getByRole('list', { name: 'Stage' })).getAllByRole('listitem').at(-1)!.textContent).toBe('Approved');
  });

  it('shows an Epic’s plan summary and its members each under their own title', () => {
    const epic = review({
      plan: { goals: ['Export everything.'], nonGoals: ['No imports.'], risks: [{ risk: 'Large files', mitigation: 'Stream them' }],
        waves: [['C1', 'C2'], ['C3']] },
      changes: { 'plan.waves': { by: 'analyst' } },
    });
    const second = review({ member: { id: 'RQ-2', title: 'The web part', number: 'RQ-2' } });
    render(<ReviewView reviews={[epic, second]} />);
    const plan = within(screen.getAllByRole('region', { name: 'Epic plan' })[0]!);
    expect(plan.getByText('Export everything.')).toBeTruthy();
    expect(plan.getByText('No imports.')).toBeTruthy();
    expect(plan.getByText('Stream them')).toBeTruthy();
    expect(within(plan.getByRole('region', { name: 'Order of work' })).getAllByRole('listitem').map(item => item.textContent))
      .toEqual(['C1, C2', 'C3']);
    expect(plan.getByText('Changed by the analyst')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: /Export invoices/ }).textContent).toBe('RQ-1 Export invoices');
    expect(within(screen.getByRole('region', { name: 'The web part' })).getByRole('article', { name: 'C1 Invoice export' })).toBeTruthy();
  });

  it('says so when there is no review', () => {
    render(<ReviewView reviews={[]} />);
    expect(screen.getByText('There is no intake review for this request yet.')).toBeTruthy();
  });

  it('puts the change badge on each part, never saying whose answer it was', () => {
    render(<ReviewView reviews={[review({ changes: {
      understood: { by: 'comment' }, verdict: { by: 'analyst' }, decisions: { by: 'answer' },
      'C1.requirements': { by: 'answer', question: 'Q1' }, 'C1.scope': { by: 'needs' },
      'C1.components': { by: 'delivery' }, 'C1.constraints': { by: 'analyst' },
    } })]} />);
    const badge = (name: string) => within(screen.getByRole('region', { name })).getByText(/Changed|Needs|With/).textContent;
    expect(badge('What we understood')).toBe('Changed by a comment');
    expect(badge('Verdict')).toBe('Changed by the analyst');
    expect(badge('Decisions')).toBe('Changed by an answer');
    expect(badge('Requirements')).toBe('Changed by the answer to Q1');
    expect(badge('Scope')).toBe('Needs you');
    expect(badge('Components')).toBe('With the delivery team');
    expect(badge('Constraints')).toBe('Changed by the analyst');
    expect(document.body.textContent).not.toMatch(/\byour\b/i);
  });
});

describe('the review page and its link', () => {
  const place = ids.product;

  it('opens the sample request’s review as a page of its own, with the way back', async () => {
    render(await IntakeReview({ params: Promise.resolve({ place, id: ids.reviewed }) }));
    expect(screen.getByRole('heading', { level: 1, name: 'Intake review' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Back to the request/ }).getAttribute('href')).toBe('/' + place + '/work/' + ids.reviewed);
    expect(screen.getByRole('status').textContent).toBe('Questions are waiting for answers.');
    expect(within(screen.getByRole('region', { name: 'Scope' })).getByText('Needs you')).toBeTruthy();
    expect(screen.getByRole('article', { name: /^C1 / })).toBeTruthy();
  });

  it('says a request without a review has none, and an unknown request is not found', async () => {
    const view = render(await IntakeReview({ params: Promise.resolve({ place, id: ids.request }) }));
    expect(screen.getByText('There is no intake review for this request yet.')).toBeTruthy();
    view.rerender(await IntakeReview({ params: Promise.resolve({ place, id: ids.missing }) }));
    expect(screen.getByRole('heading', { name: 'No such request' })).toBeTruthy();
  });

  it('links from the request page only when a review exists and the page is interactive', async () => {
    const view = render(await requestView({ id: ids.reviewed, place }));
    expect(screen.getByRole('link', { name: 'Intake review' }).getAttribute('href')).toBe(reviewUrl(place, ids.reviewed));
    expect(screen.queryByRole('list', { name: 'Stage' })).toBeNull();
    view.rerender(await requestView({ id: ids.request, place }));
    expect(screen.queryByRole('link', { name: 'Intake review' })).toBeNull();
    view.rerender(await requestView({ id: ids.reviewed, place }, false));
    expect(screen.queryByRole('link', { name: 'Intake review' })).toBeNull();
  });

  it('keeps the request page usable through a review outage, and shows an access refusal', async () => {
    failure.error = new SiteError('UNAVAILABLE');
    const view = render(await requestView({ id: ids.reviewed, place }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Add Spanish labels');
    expect(screen.getByRole('form', { name: 'Questions for you' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Intake review' })).toBeNull();
    failure.error = new Error('socket hang up');
    view.rerender(await requestView({ id: ids.reviewed, place }));
    expect(screen.getByRole('form', { name: 'Questions for you' })).toBeTruthy();
    failure.error = new SiteError('NOT_ALLOWED');
    view.rerender(await requestView({ id: ids.reviewed, place }));
    expect(screen.queryByRole('form', { name: 'Questions for you' })).toBeNull();
    expect(screen.getByText('This action isn’t available to you.')).toBeTruthy();
  });
});

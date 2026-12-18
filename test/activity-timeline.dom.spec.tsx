import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { WorkActivity } from '@/domains/assistant/core/ports/assistant';
import { activityLayout } from '@/domains/assistant/core/services/activity';
import { ActivityTimeline } from '@/domains/assistant/features/activity-timeline';
import { activitySample } from '@/domains/assistant/infrastructure/script';

const week: WorkActivity = {
  title: 'This week', since: '2026-12-14T00:00:00', until: '2026-12-19T00:00:00', cut: 0,
  rows: [
    { person: 'Anna Clarke', at: '2026-12-14T09:40:00', what: 'Card layout for narrow screens', size: 'M' },
    { person: 'Rogo', at: '2026-12-15T11:05:00', what: 'Show the full rate on narrow cards', size: 'L', request: 'RQ-128', requestedBy: 'Ben Okafor' },
    { person: 'Ben Okafor', at: '2026-12-16T15:20:00', what: 'Fix the fee rounding', size: 'S' },
    { person: 'Anna Clarke', at: '2026-12-18T10:00:00', what: 'Spanish labels', size: 'S' },
  ],
  totals: [
    { person: 'Anna Clarke', changes: 2, S: 1, M: 1, L: 0 },
    { person: 'Rogo', changes: 1, S: 0, M: 0, L: 1 },
    { person: 'Ben Okafor', changes: 1, S: 1, M: 0, L: 0 },
  ],
};

it('draws a lane per person and the Rogo lane last, each block sized and placed in time', () => {
  render(<ActivityTimeline activity={week} />);
  const lanes = screen.getAllByRole('group').filter(group => group.classList.contains('activity-lane'));
  expect(lanes.map(lane => lane.getAttribute('aria-label'))).toEqual(['Anna Clarke, 2 changes', 'Ben Okafor, 1 change', 'Rogo, 1 change']);
  const anna = within(lanes[0]!).getAllByRole('button');
  expect(anna.map(block => block.dataset.size)).toEqual(['M', 'S']);
  expect(parseFloat(anna[0]!.style.left)).toBeLessThan(parseFloat(anna[1]!.style.left));
  expect(lanes[2]!.dataset.rogo).toBe('true');
  expect(screen.getByText('Anna Clarke 2 changes, Rogo 1 change, Ben Okafor 1 change')).toBeTruthy();
});

it('shows time, what, request and who asked for a Rogo change on hover and on tap', () => {
  render(<ActivityTimeline activity={week} />);
  expect(screen.getByText(/Point at or tap a change/)).toBeTruthy();
  const rogo = screen.getByRole('button', { name: /Rogo\. Large change\. Show the full rate on narrow cards\. RQ-128\. asked by Ben Okafor/ });
  fireEvent.mouseEnter(rogo);
  expect(screen.getByText('Tue 15 Dec, 11:05')).toBeTruthy();
  expect(screen.getByText('RQ-128, asked by Ben Okafor')).toBeTruthy();
  const ben = screen.getByRole('button', { name: /Ben Okafor\. Small change\. Fix the fee rounding/ });
  fireEvent.click(ben);
  expect(ben.getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText(/small change: Fix the fee rounding/)).toBeTruthy();
  expect(screen.queryByText('RQ-128, asked by Ben Okafor')).toBeNull();
});

it('says when nothing landed in the window', () => {
  render(<ActivityTimeline activity={{ ...week, rows: [], totals: [] }} />);
  expect(screen.getByText('Nothing landed in this window.')).toBeTruthy();
  expect(screen.queryAllByRole('button')).toHaveLength(0);
});

it('says how many earlier changes were cut', () => {
  render(<ActivityTimeline activity={{ ...week, cut: 12 }} />);
  expect(screen.getByText('12 earlier changes are not shown.')).toBeTruthy();
});

it('marks hours within one day and days across a week', () => {
  const day = activityLayout({ ...week, since: '2026-12-15T00:00:00', until: '2026-12-15T18:00:00' });
  expect(day.hours).toBe(true);
  expect(day.ticks.map(tick => tick.label)).toEqual(['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00']);
  expect(day.span).toBe('Tuesday 15 December');
  const days = activityLayout(week);
  expect(days.hours).toBe(false);
  expect(days.ticks.map(tick => tick.label)).toEqual(['Mon 14', 'Tue 15', 'Wed 16', 'Thu 17', 'Fri 18', 'Sat 19']);
  expect(days.span).toBe('Monday 14 December to Friday 18 December');
});

it('starts the days at the first whole day when the window opens late in the evening', () => {
  const late = activityLayout({ ...week, since: '2026-12-13T19:00:00' });
  expect(late.ticks.map(tick => tick.label)).toEqual(['Mon 14', 'Tue 15', 'Wed 16', 'Thu 17', 'Fri 18', 'Sat 19']);
  expect(late.span).toBe('Monday 14 December to Friday 18 December');
  const morning = activityLayout({ ...week, since: '2026-12-13T09:00:00' });
  expect(morning.ticks[0]?.label).toBe('Sun 13');
  expect(morning.span).toBe('Sunday 13 December to Friday 18 December');
});

it('keeps the sample within its window with a Rogo change that names who asked', () => {
  const sample = activitySample(new Date('2026-12-17T12:00:00'));
  expect(sample.rows.every(row => row.at >= sample.since && row.at <= sample.until)).toBe(true);
  expect(sample.rows.some(row => row.person === 'Rogo' && row.requestedBy)).toBe(true);
});

import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Transcript } from '@/domains/assistant/features/conversation/transcript';

it('renders the agent’s UI comparison as readable, inert controls', () => {
  const header = { label: 'Header', change: 'changed', layout: 'row', items: [
    { label: 'Orders', change: 'unchanged', type: 'heading' },
  ] } as const;
  const region = { ...header, items: [...header.items] };
  render(<Transcript busy={false} ended={false} base="/" respond={vi.fn()} events={[{
    sequence: 1, comparison: { title: 'Export orders', why: 'Keep the action by the list.', surface: 'Orders',
      before: [region], after: [{ ...region, items: [...region.items,
        { label: 'Download CSV', change: 'added', type: 'button' },
      ] }] },
  }]} />);
  expect(screen.getByText('Before')).toBeTruthy();
  expect(screen.getByText('After')).toBeTruthy();
  expect(screen.getByText('Download CSV')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

it('says a turn the agent could not take, apart from its answers', () => {
  render(<Transcript busy={false} ended={false} base="/" respond={vi.fn()} events={[
    { sequence: 1, message: { author: 'You', text: 'Export my requests' } },
    { sequence: 2, notice: 'The agent could not answer just now.' },
  ]} />);
  expect(screen.getByRole('status').textContent).toBe('The agent could not answer just now.');
  expect(screen.queryByText(/Agent:/)).toBeNull();
});

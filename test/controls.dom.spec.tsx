import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { Popover } from '@/shared/ui/controls';

it('lets a keyboard user enter a popover, type and return to its trigger', async () => {
  render(<Popover label="Choices" trigger="Choose"><input aria-label="Find" /></Popover>);
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard('{Enter}{Tab}text');
  expect(screen.getByDisplayValue('text')).toBe(document.activeElement);
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByRole('button')).toBe(document.activeElement);
});

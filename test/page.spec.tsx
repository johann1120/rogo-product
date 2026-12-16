import { expect, it, vi } from 'vitest';
import { redirect } from 'next/navigation';
import Home from '../src/app/page';
import Legacy from '../src/app/work/[id]/page';

vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

it('opens Work at the remembered place and keeps the target of an old link', async () => {
  await Home();
  expect(redirect).toHaveBeenCalledWith('/visuals/work');
  await Legacy({ params: Promise.resolve({ id: 'x / y' }) });
  expect(redirect).toHaveBeenCalledWith('/visuals/work/x%20%2F%20y');
});

import { sources, useSource } from './source';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WorkPage from '@/app/[place]/work/page';
import { renderRequest } from './request-fixture';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe.each(sources)('%s journeys', data => {
  let place: string;
  let requestId: string;
  let root: string;
  beforeEach(() => {
    const { ids } = useSource(data);
    place = ids.product;
    root = ids.root;
    requestId = data === 'sample' ? 'RQ-128' : ids.request;
  });

  it('restores the saved choices from the server on reload', async () => {
    const user = userEvent.setup();
    const page = render(await WorkPage({ params: Promise.resolve({ place }) }));
    await user.click(screen.getByRole('button', { name: 'Mine' }));
    await user.click(screen.getByRole('button', { name: 'Line' }));
    await user.click(screen.getByRole('button', { name: 'Condensed' }));
    page.unmount();
    render(await WorkPage({ params: Promise.resolve({ place }) }));
    expect(screen.getByRole('button', { name: 'Mine', pressed: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Condensed', pressed: true })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Design review' })).toBeTruthy();
  });

  it.each(['mouse', 'keyboard'])('opens a request by %s, expands its native disclosures and reads Story', async mode => {
    const user = userEvent.setup();
    const page = render(await WorkPage({ params: Promise.resolve({ place }), searchParams: Promise.resolve({ area: root }) }));
    async function activate(element: HTMLElement) {
      if (mode === 'mouse') return user.click(element);
      element.focus();
      await user.keyboard('{Enter}');
    }
    const link = screen.getByRole('link', { name: /Interest rate is cut/ });
    let href = '';
    link.addEventListener('click', event => {
      event.preventDefault();
      href = link.getAttribute('href')!;
    });
    await activate(link);
    expect(href).toBe('/' + place + '/work/' + requestId + '?area=' + root);
    page.unmount();
    await renderRequest(href.split('?')[0]!.split('/').at(-1)!, place);
    const design = screen.getByText('Design', { selector: 'strong' }).closest('summary')!;
    await user.click(design);
    const activity = screen.getByText('High-level design', { selector: 'summary' });
    await user.click(activity);
    expect(design.closest('details')!.open).toBe(true);
    expect(activity.closest('details')!.open).toBe(true);
    expect(within(activity.closest('details')!).getByText(/It is never shortened/)).toBeTruthy();
    await activate(screen.getByRole('button', { name: 'Story' }));
    expect(screen.getByRole('list', { name: 'Story' }).textContent).toContain('It is never shortened');
  });
});

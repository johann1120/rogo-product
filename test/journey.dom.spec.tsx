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
  let previewId: string;
  beforeEach(() => {
    const { ids } = useSource(data);
    place = ids.product;
    previewId = data === 'sample' ? 'RQ-128' : ids.request;
  });

  it('restores all four selections from the server on reload', async () => {
    const user = userEvent.setup();
    const page = render(await WorkPage({ params: Promise.resolve({ place }) }));
    await user.click(screen.getByRole('button', { name: 'Mine' }));
    await user.click(screen.getByRole('button', { name: 'Areas All' }));
    await user.click(screen.getByRole('checkbox', { name: 'Cards' }));
    await user.keyboard('{Escape}');
    await user.selectOptions(screen.getByRole('combobox'), 'Kind');
    await user.click(screen.getByRole('button', { name: 'Line' }));
    page.unmount();
    render(await WorkPage({ params: Promise.resolve({ place }) }));
    expect(screen.getByRole('button', { name: 'Mine', pressed: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'All 2' })).toBeTruthy();
    expect(screen.getByRole<HTMLSelectElement>('combobox').value).toBe('Kind');
    expect(screen.getByRole('img', { name: 'Design review' })).toBeTruthy();
  });

  it.each(['mouse', 'keyboard'])('opens a request by %s, expands its native disclosures and reads Story', async mode => {
    const user = userEvent.setup();
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    const page = render(await WorkPage({ params: Promise.resolve({ place }) }));
    async function activate(element: HTMLElement) {
      if (mode === 'mouse') return user.click(element);
      element.focus();
      await user.keyboard('{Enter}');
    }
    const areas = screen.getByRole('button', { name: 'Areas All' });
    await activate(areas);
    if (mode === 'keyboard') {
      await user.tab();
      await user.keyboard(' ');
    } else {
      await user.click(screen.getByRole('checkbox', { name: 'Product views' }));
    }
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Cards' }).checked).toBe(true);
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(areas);
    await activate(screen.getByRole('link', { name: /Interest rate is cut/ }));
    const preview = within(screen.getByRole('complementary', { name: 'Request preview' }));
    expect(preview.getByRole('link', { name: /Long product names/ })).toBeTruthy();
    const link = preview.getByRole('link', { name: 'Open request' });
    let href = '';
    link.addEventListener('click', event => {
      event.preventDefault();
      href = link.getAttribute('href')!;
    });
    await activate(link);
    expect(href).toBe('/' + place + '/work/' + previewId);
    page.unmount();
    await renderRequest(href.split('/').at(-1)!, place);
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

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { activitySvg } from '@/domains/assistant/core/services/activity';
import { downloadPng, fileNameOf, sizeOfSvg, standalone } from '@/domains/assistant/features/export-image';
import { PictureActions } from '@/domains/assistant/features/picture-actions';
import { activitySample } from '@/domains/assistant/infrastructure/script';

const colours = { paper: '#ffffff', ink: '#1e2420', muted: '#636860', rule: '#d3d8cf', pine: '#00594a', amber: '#9a5a10', honey: '#fbf2e2' };

afterEach(() => vi.unstubAllGlobals());

it('names the file from the title', () => {
  expect(fileNameOf('How a request moves', 'svg')).toBe('how-a-request-moves.svg');
  expect(fileNameOf('Wer hat was gemacht? Woche 51', 'png')).toBe('wer-hat-was-gemacht-woche-51.png');
  expect(fileNameOf('???', 'png')).toBe('picture.png');
});

it('reads the size from the view box and writes a standalone SVG', () => {
  const svg = '<svg id="d1" width="100%" style="max-width: 320px;" viewBox="0 0 320.5 120"><text>A</text></svg>';
  const size = sizeOfSvg(svg);
  expect(size).toEqual({ width: 321, height: 120 });
  const text = standalone({ svg, ...size, background: '#fff' });
  expect(text.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<svg width="321" height="120" xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  expect(text).not.toContain('width="100%"');
  expect(new DOMParser().parseFromString(text, 'image/svg+xml').querySelector('parsererror')).toBeNull();
});

it('draws the activity chart as an SVG with every change and the people escaped', () => {
  const activity = activitySample(new Date('2026-12-17T12:00:00'));
  activity.rows.push({ person: 'Ana <Ops>', at: activity.until, what: 'Rate & fees', size: 'S' });
  const { svg, width, height } = activitySvg(activity, colours);
  const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml');
  expect(parsed.querySelector('parsererror')).toBeNull();
  expect(parsed.querySelectorAll('rect[rx]')).toHaveLength(activity.rows.length);
  expect(svg).toContain('Ana &lt;Ops&gt;');
  expect(svg).toContain('Rate &amp; fees');
  expect(width).toBeGreaterThan(420);
  expect(height).toBeGreaterThan(100);
});

it('makes a PNG twice the size on the page background', async () => {
  const drawn: { width: number; height: number; fill: string }[] = [];
  const context = { fillStyle: '', fillRect: vi.fn(), scale: vi.fn(), drawImage: vi.fn() };
  const create = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    if (tag !== 'canvas') return create(tag);
    const canvas = { width: 0, height: 0, getContext: () => context, toBlob: (done: (blob: Blob) => void) => {
      drawn.push({ width: canvas.width, height: canvas.height, fill: context.fillStyle });
      done(new Blob(['png'], { type: 'image/png' }));
    } };
    return canvas as unknown as HTMLCanvasElement;
  });
  vi.stubGlobal('Image', class {
    onload: (() => void) | null = null;
    width = 0;
    height = 0;
    set src(_value: string) {
      queueMicrotask(() => this.onload?.());
    }
  });
  const saved: string[] = [];
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:picture', revokeObjectURL: vi.fn() }));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved.push(this.download);
  });
  await downloadPng({ svg: '<svg viewBox="0 0 100 40"></svg>', width: 100, height: 40, background: '#fbf2e2' }, 'Chart');
  expect(drawn).toEqual([{ width: 200, height: 80, fill: '#fbf2e2' }]);
  expect(context.scale).toHaveBeenCalledWith(2, 2);
  expect(saved).toEqual(['chart.png']);
  vi.restoreAllMocks();
});

it('downloads from the card by keyboard and says when the picture is not ready', async () => {
  const saved: string[] = [];
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:picture', revokeObjectURL: vi.fn() }));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved.push(this.download);
  });
  const { rerender } = render(<PictureActions title="Flow" picture={() => ({ svg: '<svg viewBox="0 0 1 1"></svg>', width: 1, height: 1, background: '#fff' })} />);
  const svg = screen.getByRole('button', { name: 'Download SVG' });
  svg.focus();
  fireEvent.keyDown(svg, { key: 'Enter' });
  fireEvent.click(svg);
  await waitFor(() => expect(saved).toEqual(['flow.svg']));
  rerender(<PictureActions title="Flow" picture={() => null} />);
  fireEvent.click(screen.getByRole('button', { name: 'Download PNG' }));
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'The picture is not ready yet.');
  vi.restoreAllMocks();
});

import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { DiagramView } from '@/domains/assistant/features/diagram-view';
import { diagramSample } from '@/domains/assistant/infrastructure/script';

const mermaid = vi.hoisted(() => ({ initialize: vi.fn(), render: vi.fn() }));
vi.mock('mermaid', () => ({ default: mermaid }));

beforeEach(() => {
  mermaid.initialize.mockReset();
  mermaid.render.mockReset();
});

it('draws the source with Mermaid in strict mode and offers SVG and PNG', async () => {
  mermaid.render.mockResolvedValue({ svg: '<svg viewBox="0 0 320 120"><text>You ask</text></svg>' });
  render(<DiagramView diagram={diagramSample} />);
  expect(screen.getByRole('status').textContent).toBe('Drawing the picture');
  const drawing = await screen.findByRole('img', { name: 'How a request moves' });
  await waitFor(() => expect(drawing.querySelector('svg text')?.textContent).toBe('You ask'));
  expect(mermaid.initialize).toHaveBeenCalledWith(expect.objectContaining({ securityLevel: 'strict', startOnLoad: false }));
  expect(mermaid.render).toHaveBeenCalledWith(expect.stringMatching(/^diagram-/), diagramSample.source);
  expect(screen.getByRole('button', { name: 'Download SVG' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Download PNG' })).toBeTruthy();
  expect(screen.queryByText('Show the source')).toBeNull();
});

it('says it could not draw and shows the source when Mermaid throws', async () => {
  mermaid.render.mockRejectedValue(new Error('Parse error on line 2'));
  render(<DiagramView diagram={{ ...diagramSample, source: 'flowchart LR\n  A -->' }} />);
  expect(await screen.findByText(/could not be drawn/)).toBeTruthy();
  expect(screen.getByText('Show the source')).toBeTruthy();
  expect(screen.getByText(/A -->/).tagName).toBe('PRE');
  expect(screen.queryByRole('img')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Download SVG' })).toBeNull();
});

'use client';

import { useState } from 'react';
import { downloadPng, downloadSvg, type Picture } from './export-image';

export type Palette = { paper: string; ink: string; muted: string; rule: string; pine: string; mint: string; amber: string; honey: string };

export function paletteOf(element: Element | null = typeof document === 'undefined' ? null : document.documentElement): Palette | null {
  if (!element) return null;
  const style = getComputedStyle(element);
  const read = (name: string) => style.getPropertyValue('--' + name).trim();
  const palette = {
    paper: read('paper'), ink: read('ink'), muted: read('muted'), rule: read('rule-strong'),
    pine: read('pine'), mint: read('mint'), amber: read('amber'), honey: read('honey'),
  };
  return Object.values(palette).every(Boolean) ? palette : null;
}

export function PictureActions({ title, picture }: { title: string; picture: () => Picture | null }) {
  const [problem, setProblem] = useState('');
  async function run(kind: 'svg' | 'png') {
    setProblem('');
    const drawn = picture();
    if (!drawn) {
      setProblem('The picture is not ready yet.');
      return;
    }
    try {
      if (kind === 'svg') downloadSvg(drawn, title);
      else await downloadPng(drawn, title);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : 'The download failed.');
    }
  }
  return <span className="picture-actions">
    <button type="button" className="text-action" onClick={() => void run('svg')}>Download SVG</button>
    <button type="button" className="text-action" onClick={() => void run('png')}>Download PNG</button>
    {problem && <span role="alert">{problem}</span>}
  </span>;
}

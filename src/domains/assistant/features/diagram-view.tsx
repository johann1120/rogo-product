'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { Diagram } from '../core/ports/assistant';
import { sizeOfSvg } from './export-image';
import { PictureActions, paletteOf, type Palette } from './picture-actions';
import './diagram-view.css';

type Mermaid = typeof import('mermaid')['default'];

let loading: Promise<Mermaid> | null = null;

function loadMermaid() {
  loading ??= import('mermaid').then(module => module.default);
  return loading;
}

function themeOf(palette: Palette | null) {
  if (!palette) return { theme: 'neutral' as const };
  return {
    theme: 'base' as const,
    themeVariables: {
      background: palette.paper, fontFamily: 'inherit', fontSize: '13px', textColor: palette.ink,
      primaryColor: palette.mint, primaryBorderColor: palette.pine, primaryTextColor: palette.ink,
      secondaryColor: palette.honey, secondaryBorderColor: palette.amber, secondaryTextColor: palette.ink,
      tertiaryColor: palette.paper, tertiaryBorderColor: palette.rule, lineColor: palette.muted,
      noteBkgColor: palette.honey, noteBorderColor: palette.amber, noteTextColor: palette.ink,
      actorBkg: palette.mint, actorBorder: palette.pine, actorTextColor: palette.ink, signalColor: palette.ink, signalTextColor: palette.ink,
    },
  };
}

export function DiagramView({ diagram }: { diagram: Diagram }) {
  const id = 'diagram-' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [drawn, setDrawn] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    setDrawn(null);
    setFailed(false);
    void (async () => {
      try {
        const mermaid = await loadMermaid();
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', htmlLabels: false, flowchart: { htmlLabels: false }, ...themeOf(paletteOf()) });
        const { svg } = await mermaid.render(id, diagram.source);
        if (live) setDrawn(svg);
      } catch {
        document.getElementById('d' + id)?.remove();
        if (live) setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [diagram.source, id]);
  useEffect(() => {
    if (!host.current || drawn === null) return;
    host.current.innerHTML = drawn;
    const svg = host.current.querySelector('svg');
    if (!svg) return;
    const { width, height } = sizeOfSvg(drawn);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.style.maxWidth = 'none';
  }, [drawn]);
  return <section className="diagram" aria-label={diagram.title}>
    <div className="diagram-head">
      <strong>{diagram.title}</strong>
      {drawn !== null && <PictureActions title={diagram.title} picture={() => ({ svg: drawn, ...sizeOfSvg(drawn), background: paletteOf()?.paper ?? 'white' })} />}
    </div>
    {drawn !== null && <div ref={host} className="diagram-drawing" role="img" aria-label={diagram.title} />}
    {drawn === null && !failed && <p className="muted" role="status">Drawing the picture</p>}
    {failed && <>
      <p>This picture could not be drawn. Its source is below; ask the agent to draw it again.</p>
      <details className="diagram-source">
        <summary>Show the source</summary>
        <pre>{diagram.source}</pre>
      </details>
    </>}
  </section>;
}

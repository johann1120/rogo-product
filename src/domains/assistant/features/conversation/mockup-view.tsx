'use client';

import { useEffect, useRef, useState } from 'react';
import type { Mockup } from '../../core/ports/assistant';
import { mockupDocument, withoutNavigation } from '../../core/services/mockup';
import { useConversation } from './state';
import './mockup-view.css';

type Loaded = { html: string } | { failed: true };

async function fetchMockup(href: string) {
  const response = await fetch(href, { cache: 'no-store' });
  if (!response.ok) throw new Error(response.statusText);
  return response.text();
}

function bytesOf(href: string, kept: Map<string, Promise<string>> | undefined) {
  const held = kept?.get(href);
  if (held) return held;
  const loading = fetchMockup(href);
  kept?.set(href, loading);
  loading.catch(() => kept?.delete(href));
  return loading;
}

function pageOf(bytes: string) {
  return withoutNavigation(new DOMParser().parseFromString(bytes, 'text/html')).documentElement.outerHTML;
}

function siteLook() {
  const style = getComputedStyle(document.documentElement);
  return { read: (name: string) => style.getPropertyValue('--' + name), font: style.fontFamily };
}

function Frame({ document: srcDoc, title }: { document: string; title: string }) {
  return <iframe className="mockup-frame" sandbox="" srcDoc={srcDoc} title={title} referrerPolicy="no-referrer" />;
}

export function MockupView({ mockup, base }: { mockup: Mockup; base: string }) {
  const href = base + encodeURIComponent(mockup.fileId);
  const kept = useConversation()?.mockups;
  const [loaded, setLoaded] = useState<Loaded>();
  const [full, setFull] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let live = true;
    setLoaded(undefined);
    bytesOf(href, kept)
      .then(bytes => live && setLoaded({ html: mockupDocument(pageOf(bytes), siteLook()) }))
      .catch(() => live && setLoaded({ failed: true }));
    return () => {
      live = false;
    };
  }, [href, kept]);

  useEffect(() => {
    const open = dialog.current;
    if (full && open && !open.open) open.showModal();
  }, [full]);

  const ready = loaded && 'html' in loaded ? loaded.html : null;
  return <section className="mockup" aria-label={mockup.title}>
    <div className="mockup-head">
      <div>
        <strong>{mockup.title}</strong>
        <span className="muted">Before and after, drawn as it would look</span>
      </div>
      <div className="chat-actions">
        {ready !== null && <button type="button" className="text-action" aria-haspopup="dialog" onClick={() => setFull(true)}>Open full size</button>}
        <a className="text-action" href={href + '?download=1'} download={mockup.title + '.html'}>Download</a>
      </div>
    </div>
    {ready !== null && <Frame document={ready} title={mockup.title} />}
    {!loaded && <p className="mockup-wait muted" role="status">Opening the mockup</p>}
    {loaded && 'failed' in loaded && <p role="alert">This mockup couldn’t be opened here. Download it to see it.</p>}
    {full && ready !== null && <dialog ref={dialog} className="mockup-dialog" aria-label={mockup.title}
      onClose={() => setFull(false)}
      onClick={event => event.target === event.currentTarget && event.currentTarget.close()}>
      <div className="mockup-dialog-head">
        <strong>{mockup.title}</strong>
        <a className="text-action" href={href + '?download=1'} download={mockup.title + '.html'}>Download</a>
        <button type="button" className="text-action" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <Frame document={ready} title={mockup.title + ', full size'} />
    </dialog>}
  </section>;
}

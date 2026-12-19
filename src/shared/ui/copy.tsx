'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons';

type Status = 'idle' | 'copied' | 'failed';

export function useCopy() {
  const [status, setStatus] = useState<Status>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy(text: string | (() => Promise<string>)) {
    clearTimeout(timer.current);
    try {
      if (typeof text !== 'string' && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const blob = text().then(value => new Blob([value], { type: 'text/plain' }));
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
      } else {
        const value = typeof text === 'string' ? text : await text();
        if (!navigator.clipboard?.writeText) throw new Error('No clipboard');
        await navigator.clipboard.writeText(value);
      }
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
    timer.current = setTimeout(() => setStatus('idle'), 2400);
  }
  return { status, copy };
}

export const copyNotes: Record<Exclude<Status, 'idle'>, string> = {
  copied: 'Copied',
  failed: 'Couldn’t copy. The browser didn’t allow it.',
};

export function CopyButton({ label, text, className = '' }: { label: string; text: string | (() => Promise<string>); className?: string }) {
  const { status, copy } = useCopy();
  return <span className={'copy ' + className} data-status={status}>
    <button type="button" className="icon-button" aria-label={label} title={label} onClick={() => void copy(text)}>
      <Icon name={status === 'copied' ? 'check' : 'copy'} />
    </button>
    <span className="copy-note" role="status">{status === 'idle' ? '' : copyNotes[status]}</span>
  </span>;
}

export function CopyLink({ path, label = 'Copy link', className = '' }: { path: string; label?: string; className?: string }) {
  return <CopyButton className={'copy-link ' + className} label={label} text={async () => new URL(path, window.location.origin).href} />;
}

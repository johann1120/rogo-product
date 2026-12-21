'use client';

import { useEffect, useRef, useState } from 'react';
import type { Result } from '@/shared/primitives/errors';
import type { ControlName, ControlResult, Controls } from '../../core/ports/controls';
import './controls.css';

type Props = {
  initial: Controls;
  act: (operation: string, name: ControlName, version: string) => Promise<Result<ControlResult>>;
  reload?: () => void;
};

const names: Record<ControlName, string> = {
  start: 'Start', hold: 'Put on hold', resume: 'Resume', cancel: 'Cancel request', release: 'Release',
};
const evident = new Set(['It has started already.', 'It is finished.', 'It is on hold. Resume it first.', 'It is on hold already.',
  'It is not on hold.', 'Nothing is waiting to be released.']);
const confirms: Partial<Record<ControlName, string>> = {
  cancel: 'Cancel this request? Its work stops and it cannot be started again.',
  release: 'Release this change? It is merged and can no longer be canceled.',
};
const order: ControlName[] = ['start', 'resume', 'release', 'hold', 'cancel'];

export function RequestControls({ initial, act, reload = () => location.reload() }: Props) {
  const [controls, setControls] = useState(initial);
  const [asking, ask] = useState<ControlName | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const operation = useRef<{ key: string; id: string } | null>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const opened = useRef(false);
  useEffect(() => {
    if (asking) keepButton.current?.focus();
    else if (opened.current) trigger.current?.focus();
    opened.current = !!asking;
  }, [asking]);
  const offered = order.filter(name => controls[name].offered);
  const explained = (['start', 'cancel'] as const).flatMap(name => {
    const control = controls[name];
    return control.offered || evident.has(control.reason) ? [] : [{ name, reason: control.reason }];
  });
  if (!offered.length && !explained.length) return null;

  async function run(name: ControlName) {
    if (busy) return;
    const key = name + ':' + controls.version;
    if (operation.current?.key !== key) operation.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    setError('');
    try {
      const result = await act(operation.current.id, name, controls.version);
      if (result.error) setError(result.error.message);
      else {
        setControls(result.value.controls);
        ask(null);
        reload();
      }
    } catch {
      setError('Couldn’t reach the delivery team. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const primary = (name: ControlName) => name === 'start' || name === 'resume' || name === 'release';
  return <section className="request-controls" aria-label="Controls">
    {offered.length > 0 && <div className="control-row">
      {offered.map(name => <button key={name} type="button" disabled={busy}
        className={primary(name) ? 'primary' : name === 'cancel' ? 'control-quiet control-stop' : 'control-quiet'}
        aria-expanded={confirms[name] ? asking === name : undefined}
        onClick={event => {
          trigger.current = event.currentTarget;
          if (confirms[name]) ask(asking === name ? null : name);
          else void run(name);
        }}>{names[name]}</button>)}
      {controls.release.offered && controls.preview && <a className="text-action" href={controls.preview} target="_blank"
        rel="noopener noreferrer">Try the preview</a>}
    </div>}
    {asking && <div className="control-confirm" role="group" aria-label={'Confirm ' + names[asking].toLowerCase()}>
      <p>{confirms[asking]}</p>
      {asking === 'release' && controls.preview && <p>Try it first in <a className="text-action" href={controls.preview}
        target="_blank" rel="noopener noreferrer">the preview</a>.</p>}
      <div className="control-row">
        <button type="button" className={asking === 'cancel' ? 'control-danger' : 'primary'} disabled={busy}
          onClick={() => run(asking)}>{busy ? 'Working…' : names[asking]}</button>
        <button type="button" ref={keepButton} className="control-quiet" disabled={busy} onClick={() => ask(null)}>
          {asking === 'cancel' ? 'Keep it' : 'Not yet'}</button>
      </div>
    </div>}
    {explained.map(({ name, reason }) => <p key={name} className="control-reason">
      {name === 'start' ? 'Can’t start yet: ' : 'Can’t cancel: '}{reason}</p>)}
    {error && <p role="alert" className="control-error">{error}</p>}
  </section>;
}

'use client';

import { useId, useRef, useState } from 'react';
import type { Result } from '@/shared/primitives/errors';
import { Switch } from '@/shared/ui/controls';
import { POLICY_NAMES, type Mode, type PolicyChange, type PolicyName, type WorkPolicy } from '../../core/ports/controls';
import './settings.css';

type Props = { initial: WorkPolicy; saveAction: (operation: string, change: PolicyChange) => Promise<Result<WorkPolicy>> };

const texts: Record<PolicyName, { title: string; automatic: string; manual: string }> = {
  accept: {
    title: 'Accept proposals from Monday',
    automatic: 'Each proposal from the ticket board is accepted and filed as a request as soon as it is made.',
    manual: 'You accept or decline each proposal under Proposed in Work.',
  },
  start: {
    title: 'Start',
    automatic: 'Work starts by itself once its analysis finds it ready to build.',
    manual: 'Work waits for you to start it once its analysis is done.',
  },
  release: {
    title: 'Release',
    automatic: 'Finished work is released by itself once its final review passes.',
    manual: 'Finished work waits for you to try its preview and release it.',
  },
};
const options: { value: Mode; label: string }[] = [{ value: 'manual', label: 'Manual' }, { value: 'auto', label: 'Automatic' }];

export function WorkPolicyForm({ initial, saveAction }: Props) {
  const [policy, setPolicy] = useState(initial);
  const [draft, setDraft] = useState<PolicyChange>(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const operation = useRef<{ payload: string; id: string } | null>(null);
  const titleId = useId();
  const dirty = POLICY_NAMES.some(name => draft[name] !== policy[name]);

  async function save() {
    if (busy || !dirty) return;
    const change: PolicyChange = { version: policy.version, accept: draft.accept, start: draft.start, release: draft.release };
    const payload = JSON.stringify(change);
    if (operation.current?.payload !== payload) operation.current = { payload, id: crypto.randomUUID() };
    setBusy(true);
    setMessage(null);
    try {
      const result = await saveAction(operation.current.id, change);
      if (result.error) setMessage({ error: true, text: result.error.message });
      else {
        setPolicy(result.value);
        setDraft(result.value);
        setMessage({ error: false, text: 'Saved.' });
      }
    } catch {
      setMessage({ error: true, text: 'Couldn’t save the settings. Try again.' });
    } finally {
      setBusy(false);
    }
  }

  return <form className="work-policy" aria-labelledby={titleId} onSubmit={event => {
    event.preventDefault();
    void save();
  }}>
    <h2 id={titleId}>How work moves</h2>
    {POLICY_NAMES.map(name => <fieldset key={name} className="policy-mode">
      <legend>{texts[name].title}</legend>
      <Switch label={texts[name].title + ' mode'} options={options} value={draft[name]} onChange={mode => setDraft({ ...draft, [name]: mode })} />
      <p className="muted">{draft[name] === 'auto' ? texts[name].automatic : texts[name].manual}</p>
      {policy.paused.includes(name) && <p className="policy-paused" role="note">Paused: the person who made this automatic no longer owns
        this product, so nothing happens by itself. Save it as Automatic again to resume it.</p>}
    </fieldset>)}
    <div className="policy-actions">
      <button className="primary" disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save settings'}</button>
      {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'control-error' : 'muted'}>{message.text}</p>}
    </div>
  </form>;
}

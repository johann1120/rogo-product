'use client';

import { Icon } from '@/shared/ui/icons';
import { useId, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react';
import { conversationFileTypes, maxMessage, openQuestion } from '../../core/services/conversation';
import { commandsFor, localCommand, type Local } from '../../core/services/commands';
import { viewingLine, type Seen } from '../../core/services/viewing';
import { ReplyLengthProblem, ReplyLengthSwitch } from './reply-length';
import { useConversation, workingStates, type Chip } from './state';

type Props = { seen: Seen[]; compact?: boolean; local: (command: Local) => void };

export function Composer({ seen, compact, local }: Props) {
  const state = useConversation();
  const [leftOut, setLeftOut] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [active, setActive] = useState(0);
  const picker = useRef<HTMLInputElement>(null);
  const list = useId();
  if (!state) return null;
  const { thread, log, busy, draft, setDraft, attached, uploading, attach, detach, respond, composer, error, queued, stop, stopping } = state;
  if (!thread || !log || thread.state === 'Ended' || openQuestion(log.events)) {
    const held = thread?.state !== 'Ended' && queued.length > 0;
    if (!error && !held) return null;
    return <>
      {error && <p role="alert" className="composer-error">{error}</p>}
      {held && <div className="composer"><Queued chips={queued} after="you answer" /></div>}
    </>;
  }
  const commands = commandsFor(draft);
  const ready = !busy && !uploading.length;
  const working = workingStates.includes(thread.state);
  const shown = leftOut ? [] : seen;
  const viewing = () => shown.map(({ kind, id }) => ({ kind, id }));

  function send(later = false) {
    const text = draft.trim();
    if (!text || !ready) return;
    const handled = localCommand(text);
    if (handled) {
      local(handled);
      setDraft('');
      return;
    }
    if (working && later) state!.queue(text, viewing());
    else respond('send', text, viewing(), working ? 'now' : undefined);
  }

  function pick(index: number) {
    const command = commands[index];
    if (!command) return;
    setDraft('/' + command.name + ' ');
    setActive(0);
    composer.current?.focus();
  }

  function keys(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (commands.length) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setActive(index => (index + step + commands.length) % commands.length);
        return;
      }
      if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) {
        event.preventDefault();
        pick(active);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setDraft(draft + ' ');
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(event.altKey);
    }
  }

  function dropped(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    setDragging(false);
    const files = [...event.dataTransfer.files];
    if (files.length) void attach(files);
  }

  function pasted(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = [...event.clipboardData.files];
    if (!files.length) return;
    event.preventDefault();
    void attach(files);
  }

  return <form className="composer" data-compact={!!compact} data-dragging={dragging} aria-label="Write to the agent"
    onSubmit={event => {
      event.preventDefault();
      send();
    }}
    onDragOver={event => {
      if (![...event.dataTransfer.types].includes('Files')) return;
      event.preventDefault();
      setDragging(true);
    }}
    onDragLeave={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
    }}
    onDrop={dropped}>
    {seen.length > 0 && <p className="sees">
      {leftOut ? <>The agent won’t see what’s open. <button type="button" className="text-action" onClick={() => setLeftOut(false)}>Include it</button></>
        : <>The agent sees {viewingLine(seen)}. <button type="button" className="text-action" onClick={() => setLeftOut(true)}>Leave out</button></>}
    </p>}
    {(attached.length > 0 || uploading.length > 0) && <ul className="chips" aria-label="Files to send">
      {attached.map(file => <li key={file.id}>
        <span>{file.name}</span>
        <button type="button" aria-label={'Remove ' + file.name} onClick={() => detach(file.id)}>×</button>
      </li>)}
      {uploading.map((file, index) => <li key={'up' + index} aria-busy="true"><span>Adding {file.name}</span></li>)}
    </ul>}
    {error && <p role="alert">{error}</p>}
    <ReplyLengthProblem />
    {queued.length > 0 && <Queued chips={queued} />}
    <div className="compose-box">
      <textarea ref={composer} aria-label="Message" rows={compact ? 1 : 3} maxLength={maxMessage}
        placeholder={working ? 'Enter changes what the agent is doing now. Alt+Enter queues it for when the agent is done.'
          : 'Describe a change, ask a question, or type / for commands'}
        role={commands.length ? 'combobox' : undefined} aria-expanded={commands.length ? true : undefined}
        aria-controls={commands.length ? list : undefined}
        aria-activedescendant={commands.length ? list + '-' + active : undefined}
        disabled={busy} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={keys} onPaste={pasted} />
      {commands.length > 0 && <ul id={list} role="listbox" className="commands" aria-label="Commands">
        {commands.map((command, index) => <li key={command.name} id={list + '-' + index} role="option" aria-selected={index === active}
          onMouseDown={event => {
            event.preventDefault();
            pick(index);
          }}>
          <b>/{command.name}</b> <span>{command.hint}</span>
        </li>)}
      </ul>}
      <div className="compose-actions">
        <button type="button" className="text-action" onClick={() => picker.current?.click()} disabled={busy}>Add files</button>
        <input ref={picker} type="file" multiple hidden accept={conversationFileTypes.join(',')} tabIndex={-1}
          onChange={event => {
            const files = [...event.target.files ?? []];
            event.target.value = '';
            if (files.length) void attach(files);
          }} />
        <ReplyLengthSwitch />
        {working ? <span className="compose-go">
          <button type="button" className="text-action queue" disabled={!ready || !draft.trim()} onClick={() => send(true)}>Queue</button>
          <button type="button" className="send stop" aria-label="Stop" title="Stop the agent" disabled={stopping}
            onClick={() => void stop()}><Icon name="stop" /></button>
        </span> : <button className="primary send" aria-label="Send" title="Send" disabled={!ready || !draft.trim()}><Icon name="send" /></button>}
      </div>
    </div>
  </form>;
}

function Queued({ chips, after = 'the agent is done' }: { chips: Chip[]; after?: string }) {
  const state = useConversation()!;
  return <section className="queued" aria-label="Queued messages">
    <p className="queued-head">{chips.length === 1 ? 'Sends when ' + after : chips.length + ' messages send in turn when ' + after}</p>
    <ol>
      {chips.map(chip => <li key={chip.op} data-status={chip.status ?? 'waiting'} aria-label={chip.text}>
        <p className="queued-text">{chip.text}</p>
        {chip.files.length > 0 && <p className="queued-files">{chip.files.length === 1 ? chip.files[0]!.name : chip.files.length + ' files'}</p>}
        {chip.problem && <p className="queued-problem" role="alert">{chip.problem}</p>}
        <div className="queued-actions">
          {chip.status === 'sending' ? <span className="muted" role="status">Sending</span>
            : chip.status === 'unknown'
              ? <button type="button" className="text-action" onClick={() => void state.dispatch(chip.op, 'now')}>Send again</button>
              : <>
                <button type="button" className="text-action" onClick={() => void state.dispatch(chip.op, 'now')}>Send now</button>
                <button type="button" className="text-action" onClick={() => state.edit(chip.op)}>Edit</button>
              </>}
          {chip.status !== 'sending' && <button type="button" className="text-action" onClick={() => state.unqueue(chip.op)}>Remove</button>}
        </div>
      </li>)}
    </ol>
  </section>;
}

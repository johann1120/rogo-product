'use client';

import { Fragment, useState } from 'react';
import { CopyButton } from '@/shared/ui/copy';
import { QuestionFields, readAnswers } from '@/shared/ui/question-fields';
import type { AgentFile, Proposal, Reply, SentFile, Turn } from '../../core/ports/assistant';
import { openQuestion } from '../../core/services/conversation';
import { fileFormats, fileNameOf, sizeOf } from '../../core/services/file-formats';
import { proposalsOf } from '../../core/services/proposals';
import { dayOf, editDraft, timeOf, windowStart, recentWindow } from '../../core/services/commands';
import { ActivityTimeline } from '../activity-timeline';
import { DiagramView } from '../diagram-view';
import { ScreenComparison } from '../screen-comparison';
import { FileViewer } from './file-viewer';
import { MockupView } from './mockup-view';
import type { Command } from './state';
import { RichText } from './rich-text';

type Respond = (command: Command, value: string | Reply) => void;
type Controls = { respond: Respond; ended: boolean; busy: boolean; edit?: (text: string) => void };
type Props = Controls & { events: Turn[]; base: string; only?: number; now?: Date; all?: boolean };

function Card({ proposal, respond, busy, ended, edit }: Controls & { proposal: Proposal }) {
  if (proposal.status === 'dismissed') return null;
  return <section className="proposal" aria-label={proposal.summary}>
    <strong>{proposal.summary}</strong>
    {proposal.reason && <p>{proposal.reason}</p>}
    {proposal.parts?.length ? <ul aria-label="Request parts">
      {proposal.parts.map(({ title, waitsFor }, index) => <li key={index}>
        <b>{title}</b>
        {waitsFor.length > 0 && <p>Waits for {waitsFor.join(', ')}</p>}
      </li>)}
    </ul> : null}
    {proposal.before && <p><b>Before</b> {proposal.before}</p>}
    {proposal.after && <p><b>After</b> {proposal.after}</p>}
    {proposal.status === 'failed' && <p>Couldn’t apply this change.</p>}
    {proposal.status === 'expired' && <p>This proposal has expired.</p>}
    {proposal.status === 'pending' && !ended && <div className="chat-actions">
      <button className="primary" disabled={busy} onClick={() => respond('accept', proposal.id)}>Accept</button>
      {edit && <button className="text-action" disabled={busy} onClick={() => edit(editDraft(proposal))}>Edit</button>}
      <button className="text-action" disabled={busy} onClick={() => respond('dismiss', proposal.id)}>Dismiss</button>
    </div>}
    {proposal.status === 'accepted' && <div className="chat-actions">Accepted
      {!ended && proposal.canUndo && <button className="text-action" disabled={busy}
        onClick={() => respond('undo', proposal.id)}>Undo</button>}
    </div>}
    {proposal.status === 'undone' && <p>Undone</p>}
  </section>;
}

function Sent({ files, base }: { files: SentFile[]; base: string }) {
  return <ul className="sent-files" aria-label="Files sent">
    {files.map(file => <li key={file.id}>
      <a href={base + encodeURIComponent(file.id) + '?download=1'} download={file.name}>{file.name}</a>
      <span className="muted"> {sizeOf(file.bytes)}</span>
    </li>)}
  </ul>;
}

function FileCard({ file, base, latest }: { file: AgentFile; base: string; latest: boolean }) {
  const [viewing, view] = useState(false);
  const href = base + encodeURIComponent(file.id);
  const format = fileFormats[file.format];
  return <section className="file-card" aria-label={file.name + ', version ' + file.version}>
    <div className="file-card-head">
      <span className="file-kind" aria-hidden="true">{format.badge}</span>
      <div>
        <strong>{file.name}</strong>
        <span className="muted">{format.kind} · Version {file.version}{latest ? '' : ', replaced by a later version'} · {sizeOf(file.bytes)}</span>
      </div>
    </div>
    <div className="chat-actions">
      {format.preview && <button type="button" className="text-action" aria-expanded={viewing} onClick={() => view(!viewing)}>{viewing ? 'Hide' : 'View'}</button>}
      <a className="text-action" href={href + '?download=1'} download={fileNameOf(file)}>Download</a>
    </div>
    {viewing && format.preview && <FileViewer href={href} format={format.preview} name={file.name} />}
  </section>;
}

export function Transcript({ events, base, only, now = new Date(), all, ...controls }: Props) {
  const [shown, setShown] = useState(recentWindow);
  const active = openQuestion(events);
  const proposals = proposalsOf(events);
  const questions = new Map(events.flatMap(turn => turn.question ? [[turn.question.id, turn.question] as const] : []));
  const latestFile = new Map<string, number>();
  for (const turn of events) if (turn.file) latestFile.set(turn.file.key, Math.max(latestFile.get(turn.file.key) ?? 0, turn.file.version));
  const keep = events.flatMap((turn, index) => (turn.question && turn.question === active)
    || (turn.proposal && proposals.get(turn.proposal.id)?.status === 'pending') ? [index] : []);
  const start = all ? 0 : only ? Math.max(0, events.length - only) : windowStart(events.length, shown, keep);
  const visible = events.slice(start);
  const placed = new Set<string>();
  for (const turn of events.slice(0, start)) if (turn.proposal) placed.add(turn.proposal.id);
  let day: string | null = null;
  return <>
    {start > 0 && !only && <button type="button" className="text-action earlier" onClick={() => setShown(count => count + recentWindow)}>
      Show earlier messages
    </button>}
    {visible.map(turn => {
      const { sequence, message, notice, question, answered, comparison, activity, diagram, mockup, images, proposal, files, file, viewing, summarised, at } = turn;
      const label = dayOf(at, now);
      const divider = label && label !== day ? label : null;
      if (label) day = label;
      const time = timeOf(at);
      const current = proposal && !placed.has(proposal.id) && proposals.get(proposal.id);
      if (proposal) placed.add(proposal.id);
      return <Fragment key={sequence}>
        {divider && !only && <p className="day" role="separator" aria-label={divider}><span>{divider}</span></p>}
        {summarised && <p className="marker">Earlier messages were summarised for the agent{timeOf(summarised.at) ? ' at ' + timeOf(summarised.at) : ''}. You still see all of them here.</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        {message && <div className="message" data-author={message.author}>
          {message.author === 'You'
            ? <p className="bubble" data-search=""><span className="visually-hidden">You: </span>{message.text}</p>
            : <div className="bubble rich" data-search=""><span className="visually-hidden">Agent: </span><RichText text={message.text} /></div>}
          {(time || viewing?.length || message.author === 'Agent') && <p className="message-meta">
            {time && <time dateTime={at}>{time}</time>}
            {viewing?.length ? <span>About {viewing.join(', ')}</span> : null}
            {message.author === 'Agent' && <CopyButton className="copy-answer" label="Copy answer" text={message.text} />}
          </p>}
          {files?.length ? <Sent files={files} base={base} /> : null}
        </div>}
        {!message && files?.length ? <div className="message" data-author="You"><Sent files={files} base={base} /></div> : null}
        {question && (!controls.ended && question === active
          ? <form className="agent-question question-fields" data-search="" onSubmit={event => {
              event.preventDefault();
              controls.respond('answer', { questionId: question.id, answers: readAnswers(question.questions, event.currentTarget) });
            }}>
              <QuestionFields questions={question.questions} disabled={controls.busy} />
              <button className="primary" disabled={controls.busy}>Send answers</button>
            </form>
          : <div className="message" data-author="Agent">{question.questions.map(item => <p key={item.id} className="bubble" data-search="">{item.text}</p>)}</div>)}
        {answered && <div className="message" data-author="You"><p className="bubble" data-search="">
          {answered.answers.map(answer => {
            const prompt = questions.get(answered.id)?.questions.find(item => item.id === answer.questionId);
            const choice = prompt?.choices.find(item => item.id === answer.choiceId);
            return answer.text ?? choice?.label ?? 'Answer sent';
          }).join('\n')}
        </p></div>}
        {comparison && <ScreenComparison view={comparison} />}
        {activity && <ActivityTimeline activity={activity} />}
        {diagram && <DiagramView diagram={diagram} />}
        {mockup && <MockupView mockup={mockup} base={base} />}
        {images && <div className="comparison">{images.map(({ fileId, label: name }) => <figure key={fileId}>
          <img src={base + encodeURIComponent(fileId)} width="240" height="172" alt={name} />
          <figcaption>{name}</figcaption>
        </figure>)}</div>}
        {file && <FileCard file={file} base={base} latest={latestFile.get(file.key) === file.version} />}
        {current && <Card {...controls} proposal={current} />}
      </Fragment>;
    })}
  </>;
}

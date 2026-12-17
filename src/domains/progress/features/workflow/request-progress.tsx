import type { Status, Workflow as Flow } from '../../core/ports/progress';
import { partStories, type Asked } from '../../core/services/story';
import { Workflow } from './workflow';
import './parts.css';

type Props = { flows: Flow[]; asked: Asked };

function Histories({ flows, asked }: Props) {
  return flows.map((flow, index) => <section key={index}>
    {flows.length > 1 && <h2>Workflow {index + 1} · {flow.status.label}</h2>}
    <Workflow workflow={flow} asked={asked} />
  </section>);
}

export function RequestProgress({ flows, asked, status }: Props & { status: Status }) {
  if (!status.parts || status.parts.length < 2) return <Histories flows={flows} asked={asked} />;
  return <div className="request-parts">
    {partStories(status.parts, flows).map(part => <section key={part.id} aria-label={part.title}>
      <header><h2>{part.title}</h2><strong>{part.status.label}</strong></header>
      {part.waiting.length > 0 && <p>Waits for {part.waiting.join(', ')}</p>}
      {part.stopped.length > 0 && <p>{part.stopped.join(', ')} ended before completion.</p>}
      {part.flows.length > 0 && <details>
        <summary>View progress</summary>
        <Histories flows={part.flows} asked={asked} />
      </details>}
    </section>)}
  </div>;
}

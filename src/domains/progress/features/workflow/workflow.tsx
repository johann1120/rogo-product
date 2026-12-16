'use client';

import { useState } from 'react';
import { Switch } from '@/shared/ui/controls';
import { day } from '@/shared/primitives/date';
import { story, type Asked } from '../../core/services/story';
import type { Workflow as Progress } from '../../core/ports/progress';
import { Activities } from './activities';
import './workflow.css';

type Props = { workflow: Progress; asked: Asked };

export function Workflow({ workflow, asked }: Props) {
  const [mode, show] = useState<'Workflow' | 'Story'>('Workflow');
  return <>
    <Switch label="View progress" value={mode} onChange={show} options={[{ value: 'Workflow' }, { value: 'Story' }]} />
    {mode === 'Workflow' ? <Stations workflow={workflow} /> :
      <ol className="story" aria-label="Story">
        {story(workflow, asked).map(({ date, label, text }, index) => <li key={index}>
          {date ? <time dateTime={date}>{day(date)}</time> : <span />}<strong>{label}</strong><p>{text}</p>
        </li>)}
      </ol>}
  </>;
}

function Stations({ workflow }: { workflow: Progress }) {
  return <ol className="workflow" aria-label="Workflow">
    {workflow.stations.map(station => <li key={station.name} data-state={station.state}>
      <details open={station.state === 'current'}>
        <summary className="station">
          <strong>{station.name}</strong>
          <span>{station.summary}</span>
          <small>{station.state}</small>
        </summary>
        <Activities activities={station.activities} />
      </details>
    </li>)}
  </ol>;
}

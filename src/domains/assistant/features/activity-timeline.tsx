'use client';

import { useMemo, useState, type CSSProperties } from 'react';
import type { WorkActivity } from '../core/ports/assistant';
import { activityLayout, activitySvg, describeChange, sizeWords, whenOf, type Block } from '../core/services/activity';
import { PictureActions, paletteOf } from './picture-actions';
import './activity-timeline.css';

function Detail({ block }: { block: Block | null }) {
  if (!block) return <p className="activity-detail muted">Point at or tap a change to see what it was.</p>;
  const { row } = block;
  return <p className="activity-detail">
    <span className="activity-when">{whenOf(row)}</span>
    <span><b>{row.person}</b>, {sizeWords[row.size].toLowerCase()} change: {row.what}</span>
    {row.request && <span className="muted">{row.request}{row.requestedBy ? ', asked by ' + row.requestedBy : ''}</span>}
  </p>;
}

function totalsLine(activity: WorkActivity) {
  return activity.totals.map(total => total.person + ' ' + total.changes + (total.changes === 1 ? ' change' : ' changes'));
}

export function ActivityTimeline({ activity }: { activity: WorkActivity }) {
  const layout = useMemo(() => activityLayout(activity), [activity]);
  const [chosen, choose] = useState<Block | null>(null);
  const totals = totalsLine(activity);
  return <section className="activity" aria-label={activity.title}>
    <div className="activity-head">
      <strong>{activity.title}</strong>
      <span className="muted">{layout.span}</span>
      {!layout.empty && <PictureActions title={activity.title} picture={() => {
        const palette = paletteOf();
        return palette && { ...activitySvg(activity, palette), background: palette.paper };
      }} />}
    </div>
    {layout.empty ? <p className="muted">Nothing landed in this window.</p> : <>
      <div className="activity-chart">
        <ul className="activity-names" aria-hidden="true">
          {layout.lanes.map(lane => <li key={lane.person} data-rogo={lane.rogo}>{lane.person}</li>)}
        </ul>
        <div className="activity-scroll">
          <div className="activity-plot" style={{ '--plot-width': layout.width + 'px' } as CSSProperties}><div className="activity-track">
            {layout.ticks.map((tick, index) => <span key={'line' + index} className="activity-gridline" data-strong={tick.strong}
              style={{ left: tick.x * 100 + '%' }} />)}
            {layout.lanes.map(lane => <div key={lane.person} className="activity-lane" data-rogo={lane.rogo} role="group"
              aria-label={lane.person + ', ' + lane.changes + (lane.changes === 1 ? ' change' : ' changes')}>
              {lane.blocks.map(block => <button key={block.key} type="button" className="activity-block" data-size={block.row.size}
                style={{ left: block.x * 100 + '%' }} aria-label={describeChange(block.row)} aria-pressed={chosen?.key === block.key}
                onMouseEnter={() => choose(block)} onFocus={() => choose(block)} onClick={() => choose(block)} />)}
            </div>)}
            <div className="activity-axis" aria-hidden="true">
              {layout.ticks.map((tick, index) => tick.label && <span key={'tick' + index} style={{ left: tick.x * 100 + '%' }}>{tick.label}</span>)}
            </div>
          </div></div>
        </div>
      </div>
      <Detail block={chosen} />
      <div className="activity-foot">
        <span className="activity-legend" aria-label="Sizes">
          {(['S', 'M', 'L'] as const).map(size => <span key={size}><i className="activity-block" data-size={size} />{sizeWords[size]}</span>)}
        </span>
        {totals.length > 0 && <span className="muted">{totals.join(', ')}</span>}
      </div>
      {activity.cut > 0 && <p className="muted">{activity.cut === 1 ? 'One earlier change is' : activity.cut + ' earlier changes are'} not shown.</p>}
    </>}
  </section>;
}

import type { Activity } from '../../core/ports/progress';

export function Activities({ activities }: { activities: Activity[] }) {
  return <ol className="activities" aria-label="Activities">
    {activities.map(activity => <li key={activity.name}>
      <details>
        <summary>
          {activity.name}
          <small>{activity.outcome}</small>
        </summary>
        <dl>
          <dt>What happened</dt><dd>{activity.happened}</dd>
          <dt>What was decided</dt><dd>{activity.decision ?? 'No decision recorded.'}</dd>
          {activity.next && <><dt>What comes next</dt><dd>{activity.next}</dd></>}
          <dt>What it means for you</dt><dd>{activity.meaning}</dd>
        </dl>
      </details>
    </li>)}
  </ol>;
}

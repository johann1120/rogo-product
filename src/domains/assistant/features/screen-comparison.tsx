import type { Comparison } from '../core/ports/assistant';
import './screen-comparison.css';

export function ScreenComparison({ view }: { view: Comparison }) {
  return <section className="drawing" aria-label={view.title}>
    <small>{view.surface}</small>
    <h3>{view.title}</h3>
    <p>{view.why}</p>
    <div className="comparison">
      {(['Before', 'After'] as const).map(side => <figure key={side}>
        <figcaption>{side}</figcaption>
        {(side === 'Before' ? view.before : view.after).map((region, index) =>
          <div className="drawing-region" data-layout={region.layout} key={index} aria-label={region.label}>
            {region.items.map((item, key) => <div key={key} data-change={item.change}>
              <span data-element={item.type}>{item.label}</span>
              {item.change !== 'unchanged' && <small>{item.change}</small>}
              {item.note && <small>{item.note}</small>}
            </div>)}
            {region.note && <small>{region.note}</small>}
          </div>)}
      </figure>)}
    </div>
  </section>;
}

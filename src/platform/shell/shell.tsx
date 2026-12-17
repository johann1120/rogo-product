import type { ShellExtensions } from '../customization/contracts/shell';
import type { ReactNode, CSSProperties } from 'react';
import { placesFor } from '../authentication/places';
import type { Person, Place } from '../authentication/current-person';
import { Popover } from '@/shared/ui/controls';
import './shell.css';

type Props = ShellExtensions & { createLabel: string; talk?: ReactNode; startRequest?: ReactNode; place: Place; me: Person; children: ReactNode; change: (key: string) => Promise<void> };

export function Shell({ theme, navigation, createLabel, startRequest, talk, place, me, change, children }: Props) {
  return <div className="shell" style={theme as CSSProperties}>
    <header className="mast">
      <div className="wrap">
        <a href={'/' + place.key + '/work'} className="brand">
          <svg width="30" height="30" viewBox="0 0 76 76" aria-hidden="true">
            <rect width="76" height="76" rx="21" fill="var(--pine)" />
            <path d="M22 54V29a7 7 0 0 1 7-7h14a11 11 0 0 1 0 22H32" fill="none" stroke="var(--paper)" strokeWidth="7" strokeLinecap="round" />
            <path d="m43 44 11 11" stroke="var(--mint)" strokeWidth="7" strokeLinecap="round" />
          </svg>
          {navigation}
        </a>
        <nav aria-label="Work actions">
          {place.can.canTalkToAgent && talk}
          {place.can.canManageAreas && <a className="text-action" href={'/' + place.key + '/areas'}>Manage areas</a>}
          {place.can.canCreate && (startRequest ?? <a className="primary" href={'/' + place.key + '/work/new'}>{createLabel}</a>)}
        </nav>
        <Popover label="Your places" align="right" trigger={<><span className="muted">{place.customer}</span> {place.product}</>}>
          {placesFor(me).map(option => option.key === place.key
            ? <p key={option.key} aria-current="page" className="place-name">{option.product} <span>Current place</span></p>
            : <form key={option.key} action={change.bind(null, option.key)}>
              <button className="place-name">{option.product}</button>
            </form>)}
          {me.otherSites.map(site => <a key={site.link} className="place-name" href={site.link}>{site.name}</a>)}
        </Popover>
      </div>
    </header>
    <main className="wrap">{children}</main>
    <footer className="wrap">© Shyfox AI LLC</footer>
  </div>;
}

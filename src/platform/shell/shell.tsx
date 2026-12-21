import type { ShellExtensions } from '../customization/contracts/shell';
import type { ReactNode, CSSProperties } from 'react';
import { placesFor } from '../authentication/places';
import { initialsOf } from '../authentication/sign-out';
import type { Person, Place } from '../authentication/current-person';
import { Popover } from '@/shared/ui/controls';
import './shell.css';

type Props = ShellExtensions & {
  createLabel: string; startRequest?: ReactNode; waiting?: ReactNode; placement?: ReactNode; navigator?: ReactNode; conversation?: ReactNode;
  place: Place; me: Person; children: ReactNode; change: (key: string) => Promise<void>; signOut?: string | null;
};

export function Shell({ theme, navigation, createLabel, startRequest, waiting, placement, navigator, conversation, place, me, change, signOut, children }: Props) {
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
          {waiting}
          {placement}
          {place.can.canCreate && (startRequest ?? <a className="primary" href={'/' + place.key + '/work/new'}>{createLabel}</a>)}
        </nav>
        <Popover label="Your places" align="right" trigger={<><span className="muted">{place.customer}</span> {place.product}</>}>
          {placesFor(me).map(option => option.key === place.key
            ? <p key={option.key} aria-current="page" className="place-name">{option.product} <span>Current place</span></p>
            : <form key={option.key} action={change.bind(null, option.key)}>
              <button className="place-name">{option.product}</button>
            </form>)}
          {place.can.canControlWork && <a className="place-name" href={'/' + place.key + '/settings'}>Product settings</a>}
          {me.otherSites.map(site => <a key={site.link} className="place-name" href={site.link}>{site.name}</a>)}
        </Popover>
        <Popover label={'Signed in as ' + me.person.name} align="right"
          trigger={<><span className="initials" aria-hidden="true">{initialsOf(me.person.name)}</span><span className="who">Signed in as {me.person.name}</span></>}>
          <p className="place-name">{me.person.name} <span>Signed in</span></p>
          {signOut && <a className="place-name" href={signOut}>Sign out</a>}
        </Popover>
      </div>
    </header>
    <div className="workspace" data-navigator={!!navigator}>
      {navigator}
      <div className="page">
        <main className="wrap">{children}</main>
      </div>
      {conversation}
    </div>
  </div>;
}

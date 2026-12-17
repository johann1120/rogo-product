'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { Subject } from '../core/ports/assistant';
import { Popover } from '@/shared/ui/controls';

export const Discuss = createContext<((subject: Subject) => void) | null>(null);

export function Talk({ subject, children, primary }: { subject: Subject; children: ReactNode; primary?: boolean }) {
  const open = useContext(Discuss);
  return open && <button type="button" className={primary ? 'primary' : 'text-action'} onClick={() => open(subject)}>{children}</button>;
}

export function AreaTalk({ areas }: { areas: { id: string; name: string }[] }) {
  const open = useContext(Discuss);
  if (!open || !areas.length) return null;
  return <div className="area-talk">
    <Popover label="Discuss an area" trigger="Ask about an area" align="right">
      {areas.map(area => <Talk key={area.id} subject={{ kind: 'area', id: area.id }}>{area.name}</Talk>)}
    </Popover>
  </div>;
}

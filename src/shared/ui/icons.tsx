const paths = {
  plus: <path d="M12 5v14M5 12h14" />,
  panel: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>,
  panelRight: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /></>,
  panels: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 4v16" /></>,
  bar: <><rect x="3" y="14" width="18" height="6" rx="2" /><path d="M3 9h18M3 4h18" /></>,
  window: <><rect x="3" y="7" width="14" height="14" rx="2" /><path d="M13 3h8v8M21 3l-9 9" /></>,
  full: <path d="M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7" />,
  exitFull: <path d="M14 4v6h6M10 20v-6H4M20 4l-6 6M4 20l6-6" />,
  down: <path d="M6 9l6 6 6-6" />,
  up: <path d="M6 15l6-6 6 6" />,
  right: <path d="M9 6l6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  pen: <path d="M4 20h4L19 9l-4-4L4 16z" />,
  search: <><circle cx="11" cy="11" r="6" /><path d="M20 20l-4-4" /></>,
  check: <path d="M5 12l5 5 9-10" />,
  area: <path d="M3 7h7l2 2h9v10H3z" />,
  list: <path d="M4 6h16M4 12h16M4 18h10" />,
  doc: <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5" />,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  send: <path d="M5 12h14M13 6l6 6-6 6" />,
  more: <><circle cx="5" cy="12" r="1.3" fill="currentColor" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /><circle cx="19" cy="12" r="1.3" fill="currentColor" /></>,
  stop: <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" />,
  copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 9V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h4" /></>,
  pin: <><path d="M10 3h4v6l3 4H7l3-4z" fill="currentColor" /><path d="M8 3h8M12 13v8" /></>,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[name]}</svg>;
}

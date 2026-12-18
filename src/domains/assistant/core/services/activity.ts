import type { ActivityRow, ChangeSize, WorkActivity } from '../ports/assistant';

export const rogoPerson = 'Rogo';
const hour = 3_600_000;
const day = 24 * hour;

export type Block = { key: string; row: ActivityRow; x: number };
export type Lane = { person: string; rogo: boolean; changes: number; blocks: Block[] };
export type Tick = { x: number; label: string | null; strong: boolean };
export type ActivityLayout = { lanes: Lane[]; ticks: Tick[]; hours: boolean; span: string; width: number; empty: boolean };

export const sizeWords: Record<ChangeSize, string> = { S: 'Small', M: 'Medium', L: 'Large' };

function midnight(time: number) {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function dayLabel(time: number, long = false) {
  return new Date(time).toLocaleDateString('en-GB', long
    ? { weekday: 'long', day: 'numeric', month: 'long' }
    : { weekday: 'short', day: 'numeric' });
}

function clock(time: number) {
  return new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function hourTicks(start: number, end: number, at: (time: number) => number): Tick[] {
  const ticks: Tick[] = [];
  const first = new Date(start);
  first.setMinutes(0, 0, 0);
  for (let time = first.getTime(); time <= end; time += hour) {
    if (time < start || new Date(time).getHours() % 3) continue;
    ticks.push({ x: at(time), label: clock(time), strong: new Date(time).getHours() === 0 });
  }
  return ticks;
}

function firstDay(start: number) {
  const next = midnight(start + day + 2 * hour);
  return next - start < 12 * hour ? next : start;
}

function dayTicks(start: number, end: number, at: (time: number) => number): Tick[] {
  const ticks: Tick[] = [];
  const many = end - start > 14 * day;
  for (let time = midnight(firstDay(start)); time <= end; time = midnight(time + day + 2 * hour)) {
    const monday = new Date(time).getDay() === 1;
    ticks.push({ x: at(Math.max(time, start)), label: !many || monday ? dayLabel(Math.max(time, start)) : null, strong: monday });
  }
  return ticks;
}

function spanOf(start: number, end: number, hours: boolean) {
  const last = end - 1;
  if (hours && midnight(start) === midnight(last)) return dayLabel(start, true);
  const first = hours ? start : firstDay(start);
  return dayLabel(first, true) + ' to ' + dayLabel(last, true);
}

function lanesOf(activity: WorkActivity, at: (time: number) => number): Lane[] {
  const order = [...activity.totals.map(total => total.person), ...activity.rows.map(row => row.person)]
    .filter(person => person !== rogoPerson);
  const people = [...new Set(order), rogoPerson];
  const changes = new Map(activity.totals.map(total => [total.person, total.changes]));
  return people.map(person => {
    const blocks = activity.rows.flatMap((row, index) => row.person === person
      ? [{ key: index + ':' + row.at, row, x: at(Date.parse(row.at)) }] : []);
    return { person, rogo: person === rogoPerson, changes: changes.get(person) ?? blocks.length, blocks };
  });
}

export function activityLayout(activity: WorkActivity): ActivityLayout {
  const start = Date.parse(activity.since);
  const end = Math.max(Date.parse(activity.until), start + hour);
  const at = (time: number) => Math.min(1, Math.max(0, (time - start) / (end - start)));
  const hours = end - start <= 36 * hour;
  const ticks = hours ? hourTicks(start, end, at) : dayTicks(start, end, at);
  const width = hours ? Math.max(420, ticks.length * 56) : Math.max(420, Math.ceil((end - start) / day) * 56);
  return {
    lanes: lanesOf(activity, at), ticks, hours, width, span: spanOf(start, end, hours), empty: activity.rows.length === 0,
  };
}

export function whenOf(row: ActivityRow) {
  const time = Date.parse(row.at);
  return new Date(time).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + clock(time);
}

export function describeChange(row: ActivityRow) {
  const parts = [whenOf(row), row.person, sizeWords[row.size] + ' change', row.what];
  if (row.request) parts.push(row.request);
  if (row.requestedBy) parts.push('asked by ' + row.requestedBy);
  return parts.join('. ');
}

export type Colours = { paper: string; ink: string; muted: string; rule: string; pine: string; amber: string; honey: string };

const blockSide: Record<ChangeSize, number> = { S: 9, M: 13, L: 18 };

function escaped(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function activitySvg(activity: WorkActivity, colours: Colours) {
  const layout = activityLayout(activity);
  const names = 140;
  const pad = 16;
  const head = 52;
  const lane = 30;
  const axis = 24;
  const plot = layout.width;
  const width = pad + names + 12 + plot + 12 + pad;
  const height = head + layout.lanes.length * lane + axis + pad;
  const left = pad + names + 12;
  const text = (x: number, y: number, value: string, style: string) => `<text x="${x}" y="${y}" ${style}>${escaped(value)}</text>`;
  const parts = [
    `<rect width="${width}" height="${height}" fill="${colours.paper}"/>`,
    text(pad, 24, activity.title, `font-size="15" font-weight="650" fill="${colours.ink}"`),
    text(pad, 42, layout.span, `font-size="12" fill="${colours.muted}"`),
  ];
  layout.lanes.forEach((row, index) => {
    const top = head + index * lane;
    if (row.rogo) parts.push(`<rect x="${left - 12}" y="${top}" width="${plot + 24}" height="${lane}" fill="${colours.honey}"/>`);
    parts.push(`<line x1="${left - 12}" x2="${left + plot + 12}" y1="${top + lane}" y2="${top + lane}" stroke="${colours.rule}" stroke-dasharray="3 3"/>`);
    parts.push(text(pad, top + 19, row.person, `font-size="12" font-weight="600" fill="${row.rogo ? colours.amber : colours.ink}"`));
  });
  const bottom = head + layout.lanes.length * lane;
  for (const tick of layout.ticks) {
    const x = left + tick.x * plot;
    parts.push(`<line x1="${x}" x2="${x}" y1="${head}" y2="${bottom}" stroke="${colours.rule}" stroke-opacity="${tick.strong ? 1 : 0.55}"/>`);
    if (tick.label) parts.push(text(x + 2, bottom + 16, tick.label, `font-size="11" fill="${colours.muted}"`));
  }
  parts.push(`<line x1="${left - 12}" x2="${left - 12}" y1="${head}" y2="${bottom}" stroke="${colours.rule}"/>`);
  layout.lanes.forEach((row, index) => {
    const middle = head + index * lane + lane / 2;
    for (const block of row.blocks) {
      const side = blockSide[block.row.size];
      const x = left + block.x * plot - side / 2;
      parts.push(`<rect x="${x}" y="${middle - side / 2}" width="${side}" height="${side}" rx="3" fill="${row.rogo ? colours.amber : colours.pine}" stroke="${colours.paper}" stroke-width="1.5"><title>${escaped(describeChange(block.row))}</title></rect>`);
    }
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="system-ui, sans-serif">${parts.join('')}</svg>`;
  return { svg, width, height };
}

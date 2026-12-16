import type { Row } from '../ports/work';
import { compareRows } from './list';

export function relatedWork(id: string, rows: Row[], topics: Record<string, string>) {
  const item = rows.find(row => row.id === id);
  const result: { similar: string[]; nearby: string[] } = { similar: [], nearby: [] };
  if (!item) return result;
  const words = (row: Row) => new Set(row.title.toLowerCase().match(/[a-z]{4,}/g));
  const title = words(item);
  for (const row of [...rows].sort(compareRows)) {
    if (row.id === id || row.status.bucket === 'open') continue;
    if ((topics[id] && topics[id] === topics[row.id]) || title.intersection(words(row)).size >= 2) {
      result.similar.push(row.id);
    } else if (row.status.bucket === 'flight' && row.areas.some(area => item.areas.includes(area))) {
      result.nearby.push(row.id);
    }
  }
  return result;
}

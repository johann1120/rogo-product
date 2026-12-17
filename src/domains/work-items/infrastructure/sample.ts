import { text } from '../core/services/validation';
import { SiteError } from '@/shared/primitives/errors';
import type { Status } from '../../progress/core/ports/progress';
import type { RequestItem, Row, Summary, Work } from '../core/ports/work';
import { relatedWork } from '../core/services/related';
import { sampleDelivery, sampleProjects } from './projects';
import { topics, type Seed } from './requests';

export type RecordItem = Omit<RequestItem, 'status' | 'creator'> & { creator: Seed['creator'] };

export function fromSeed({ attachments, ...seed }: Seed): RecordItem {
  return {
    ...seed, ...sampleDelivery(seed.areas), version: '1', reference: seed.id, number: seed.id, notes: [],
    files: attachments.map(name => ({ id: name, name, contentType: 'image/png', bytes: 0, createdAt: seed.asked })),
  };
}

export function sampleWork(person: string, items: () => RecordItem[], status: (id: string) => Status, now: string): Work {
  const cutoff = Date.parse(now) - 90 * 86400000;
  function row({ id, version, number, title, kind, creator, areas, projectIds, functionalAreas, asked, text, expected }: RecordItem): Row {
    const me = creator?.id === person;
    return { id, version, number, title, kind, areas, projectIds, functionalAreas, asked, text, expected, status: status(id),
      creator: creator && { ...creator, me, name: me ? 'You' : creator.name } };
  }
  function find<T extends {id: string}>(rows: T[], id: string) {
    const item = rows.find(item => item.id === id);
    if (!item) throw new SiteError('NOT_FOUND');
    return item;
  }
  return {
    async projectAreas() {
      return structuredClone(sampleProjects);
    },
    async similar(input) {
      const terms = new Set(text(input, 2000).toLowerCase().match(/[a-z0-9]{3,}/g));
      return items()
        .map(item => ({ item, score: [...terms].filter(term => (item.title + ' ' + item.text).toLowerCase().includes(term)).length }))
        .filter(match => match.score).sort((a, b) => b.score - a.score).slice(0, 5)
        .map(({ item }) => ({ id: item.id, title: item.title, number: item.number, kind: item.kind, status: status(item.id) }));
    },
    async list(before) {
      const rows = items().map(row);
      const older = rows.filter(r => r.status.bucket === 'done' && r.status.changed && Date.parse(r.status.changed) < cutoff)
        .sort((a, b) => b.status.changed!.localeCompare(a.status.changed!) || a.id.localeCompare(b.id));
      const index = before === undefined ? 0 : older.findIndex(item => 'before:' + item.id === before);
      if (index < 0) throw new SiteError('INVALID');
      const next = older[before === undefined ? 0 : index + 50];
      return { rows: before === undefined ? rows.filter(r => !older.includes(r)) : older.slice(index, index + 50),
        olderDone: next ? 'before:' + next.id : null };
    },
    async request(id) {
      const item = find(items(), id);
      return { ...row(item), reference: item.reference, files: item.files, notes: item.notes.map(note => ({
        ...note, createdBy: { ...note.createdBy, me: note.createdBy.id === person },
      })) };
    },
    async related(ids) {
      const rows = items().map(row);
      function summary(id: string): Summary {
        const { title, number, kind, status } = find(rows, id);
        return { id, title, number, kind, status };
      }
      return Object.fromEntries(ids.map(id => {
        const { similar, nearby } = relatedWork(find(rows, id).id, rows, topics);
        return [id, { similar: similar.map(summary), nearby: nearby.map(summary) }];
      }));
    },
  };
}

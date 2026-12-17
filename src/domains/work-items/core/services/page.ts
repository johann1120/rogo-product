import type { Work } from '../ports/work';
import { SiteError } from '@/shared/primitives/errors';

export async function relatedRows(work: Work, ids: string[]): Promise<{
  matches: Awaited<ReturnType<Work['related']>>;
  notice?: string;
}> {
  try {
    return { matches: await work.related(ids) };
  } catch (error) {
    if (!(error instanceof SiteError) || error.code !== 'LIMIT_REACHED') throw error;
    return { matches: {}, notice: 'Related work is temporarily unavailable.' +
      (error.retryAt ? ' Try again at ' + error.retryAt + '.' : '') };
  }
}

export async function pageRows(work: Work, before?: string) {
  const { rows, olderDone } = await work.list(before);
  const related: Awaited<ReturnType<Work['related']>> = {};
  let relatedNotice: string | undefined;
  for (let index = 0; index < rows.length; index += 20) {
    const { matches, notice } = await relatedRows(work, rows.slice(index, index + 20).map(row => row.id));
    if (notice) {
      relatedNotice = notice;
      break;
    }
    Object.assign(related, matches);
  }
  const similar = Object.fromEntries(rows.map(({ id }) => [id, related[id]?.similar.slice(0, 3) ?? []]));
  return { rows, olderDone, similar, relatedNotice };
}

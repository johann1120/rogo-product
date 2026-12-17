import { render } from '@testing-library/react';
import { type ComponentProps } from 'react';
import { defaults } from '@/domains/work-items/core/ports/settings';
import { WorkList } from '@/domains/work-items/features/list/work-list';
import { listSource, pageRows, resolvePlace } from '@/app/resolve';

export async function renderList(overrides: Partial<ComponentProps<typeof WorkList>> = {}) {
  const list = await listSource();
  return render(<WorkList {...list} area={null} initial={defaults} saveAction={async () => {}}
    olderAction={async cursor => ({ value: await pageRows((await resolvePlace()).work, cursor) })} {...overrides} />);
}

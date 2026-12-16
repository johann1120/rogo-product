import { render } from '@testing-library/react';
import Request from '@/app/[place]/work/[id]/page';

export async function renderRequest(id: string, place = 'visuals') {
  return render(await Request({ params: Promise.resolve({ id, place }) }));
}

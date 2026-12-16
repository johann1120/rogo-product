import { SiteError } from '@/shared/primitives/errors';

export function messageBudget() {
  const counts = new Map<string, number>();
  let reset = 0;
  let total = 0;
  return (person: string, now: number) => {
    if (now >= reset) {
      const date = new Date(now);
      reset = date.setUTCHours(24, 0, 0, 0);
      counts.clear();
      total = 0;
    }
    const count = counts.get(person) ?? 0;
    if (count >= 40 || total >= 120) {
      const reason = count >= 40 ? 'You’ve reached your daily message limit.' : 'This site has reached its daily message limit.';
      throw new SiteError('LIMIT_REACHED', reason, new Date(reset).toISOString(), reason);
    }
    counts.set(person, count + 1);
    total++;
  };
}

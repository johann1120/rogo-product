const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function day(date: string) {
  return short.format(new Date(date));
}

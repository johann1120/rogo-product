export function Freshness({ at }: { at: string }) {
  return <span role="status" className="freshness">Not up to date · <time dateTime={at}>
    {new Date(at).toLocaleString('en-GB', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' })} UTC
  </time></span>;
}

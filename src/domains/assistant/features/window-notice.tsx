import './window.css';

export function WindowNotice({ text, dismiss }: { text: string; dismiss: () => void }) {
  if (!text) return null;
  return <p className="window-notice" role="alert">
    <span>{text}</span>
    <button type="button" className="text-action" onClick={dismiss}>Dismiss</button>
  </p>;
}

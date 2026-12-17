'use client';

import { useEffect, useState } from 'react';
import { parseCsv } from '../../core/services/csv';

type Loaded = { text: string } | { error: string };

export function FileViewer({ href, format, name }: { href: string; format: 'markdown' | 'csv'; name: string }) {
  const [loaded, setLoaded] = useState<Loaded>();
  useEffect(() => {
    let live = true;
    fetch(href, { cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error();
        const text = await response.text();
        if (live) setLoaded({ text });
      })
      .catch(() => live && setLoaded({ error: name + ' couldn’t be opened. Download it instead.' }));
    return () => {
      live = false;
    };
  }, [href, name]);
  if (!loaded) return <p className="muted" role="status">Opening {name}</p>;
  if ('error' in loaded) return <p role="alert">{loaded.error}</p>;
  if (format === 'markdown') return <pre className="file-text" tabIndex={0} aria-label={name}>{loaded.text}</pre>;
  const { rows, more } = parseCsv(loaded.text);
  const [head = [], ...body] = rows;
  return <div className="file-table" tabIndex={0} role="region" aria-label={name}>
    <table>
      <thead><tr>{head.map((cell, index) => <th key={index} scope="col">{cell}</th>)}</tr></thead>
      <tbody>{body.map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody>
    </table>
    {more && <p className="muted">The first {rows.length} rows are shown. Download the file for all of them.</p>}
  </div>;
}

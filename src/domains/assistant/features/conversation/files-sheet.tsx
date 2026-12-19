'use client';

import { useEffect, useRef, useState } from 'react';
import type { ConversationFile } from '../../core/ports/assistant';
import { fileFormats, fileNameOf, sizeOf } from '../../core/services/file-formats';
import { MockupView } from './mockup-view';
import { useConversation } from './state';

export type FilesOf = { id: string; title: string; earlier: boolean };

const uploadKinds: Record<string, string> = {
  'application/pdf': 'PDF', 'text/csv': 'CSV table', 'text/markdown': 'Markdown', 'application/json': 'JSON', 'text/plain': 'Text',
};

function kindOf(file: ConversationFile) {
  switch (file.kind) {
    case 'document': return fileFormats[file.format].kind + ' · Version ' + file.version;
    case 'upload': return file.contentType.startsWith('image/') ? 'Image' : uploadKinds[file.contentType] ?? 'File';
    case 'image': return 'Picture';
    case 'mockup': return 'Before and after mockup';
  }
}

function titleOf(file: ConversationFile) {
  if (file.kind === 'image') return file.label;
  if (file.kind === 'mockup') return file.title;
  return file.name;
}

function downloadName(file: ConversationFile) {
  if (file.kind === 'document') return fileNameOf(file);
  if (file.kind === 'mockup') return file.title + '.html';
  return file.name;
}

function Row({ file, base }: { file: ConversationFile; base: string }) {
  const [open, setOpen] = useState(false);
  const href = base + encodeURIComponent(file.id);
  const previewable = file.kind === 'image' || file.kind === 'mockup';
  const title = titleOf(file);
  return <li className="file-row" aria-label={title}>
    <div className="file-line">
      <span className="file-name">{title}</span>
      <span className="muted">{kindOf(file)} · {sizeOf(file.bytes)}</span>
    </div>
    <div className="file-actions">
      {previewable
        ? <button type="button" className="text-action" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>
        : <a className="text-action" href={href} target="_blank" rel="noopener noreferrer">Open</a>}
      <a className="text-action" href={href + '?download=1'} download={downloadName(file)}>Download</a>
    </div>
    {file.kind === 'document' && file.versions.length > 0 && <ul className="file-versions" aria-label={'Earlier versions of ' + file.name}>
      {file.versions.map(version => <li key={version.id}>
        <a href={base + encodeURIComponent(version.id) + '?download=1'} download={fileNameOf(file)}>Version {version.version}</a>
      </li>)}
    </ul>}
    {open && file.kind === 'image' && <img className="file-preview" src={href} alt={file.label} />}
    {open && file.kind === 'mockup' && <div className="file-preview"><MockupView mockup={{ fileId: file.id, title: file.title }} base={base} /></div>}
  </li>;
}

function Group({ label, files, base }: { label: string; files: ConversationFile[]; base: string }) {
  if (!files.length) return null;
  return <section className="file-group" aria-label={label}>
    <h3>{label}</h3>
    <ul>{files.map(file => <Row key={file.id} file={file} base={base} />)}</ul>
  </section>;
}

export function FilesSheet({ of, close }: { of: FilesOf; close: () => void }) {
  const state = useConversation()!;
  const [files, setFiles] = useState<ConversationFile[]>();
  const [problem, setProblem] = useState('');
  const head = useRef<HTMLButtonElement>(null);
  const { actions, place } = state;
  useEffect(() => {
    let live = true;
    setFiles(undefined);
    setProblem('');
    void actions.files(of.id).then(result => {
      if (!live) return;
      if (result.error) setProblem('Couldn’t list the files.');
      else setFiles(result.value);
    });
    return () => {
      live = false;
    };
  }, [of.id, actions]);
  useEffect(() => head.current?.focus(), [of.id]);
  const base = '/' + place + '/conversations/' + of.id + '/';
  return <section className="conv-sheet files-sheet" aria-label={of.earlier ? 'Files in “' + of.title + '”' : 'Files'}>
    <div className="sheet-head">
      <strong>{of.earlier ? 'Files in “' + of.title + '”' : 'Files'}</strong>
      <button ref={head} type="button" className="text-action" onClick={close}>Close</button>
    </div>
    {problem && <p role="alert">{problem}</p>}
    {!files && !problem && <p className="muted" role="status">Loading</p>}
    {files && !files.length && <p className="muted">No files in this conversation yet.</p>}
    {files && files.length > 0 && <>
      <Group label="You added" files={files.filter(file => file.from === 'person')} base={base} />
      <Group label="Made in this conversation" files={files.filter(file => file.from === 'agent')} base={base} />
    </>}
  </section>;
}

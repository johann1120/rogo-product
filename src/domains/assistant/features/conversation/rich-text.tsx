import { Fragment, type ReactNode } from 'react';

type Block =
  | { kind: 'paragraph'; lines: string[] }
  | { kind: 'heading'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'list'; ordered: boolean; start: number; items: Block[][] };

const itemPattern = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const fencePattern = /^\s*```/;
const headingPattern = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/;

const indentOf = (line: string) => line.length - line.trimStart().length;
const blank = (line: string) => line.trim() === '';
const ordered = (marker: string) => /\d/.test(marker);

function parse(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (blank(line)) {
      i++;
      continue;
    }
    if (fencePattern.test(line)) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !fencePattern.test(lines[i]!)) code.push(lines[i++]!);
      i++;
      blocks.push({ kind: 'code', text: code.join('\n') });
      continue;
    }
    const heading = headingPattern.exec(line);
    if (heading) {
      blocks.push({ kind: 'heading', text: heading[1]! });
      i++;
      continue;
    }
    const first = itemPattern.exec(line);
    if (first) {
      const indent = first[1]!.length;
      const isOrdered = ordered(first[2]!);
      const list: Block = { kind: 'list', ordered: isOrdered, start: isOrdered ? parseInt(first[2]!, 10) : 1, items: [] };
      while (i < lines.length) {
        const item = itemPattern.exec(lines[i]!);
        if (!item || item[1]!.length !== indent || ordered(item[2]!) !== isOrdered) break;
        const content = indent + item[2]!.length + 1;
        const body = [item[3]!];
        i++;
        while (i < lines.length) {
          const next = lines[i]!;
          if (blank(next)) {
            let j = i + 1;
            while (j < lines.length && blank(lines[j]!)) j++;
            if (j >= lines.length || indentOf(lines[j]!) <= indent) break;
            body.push('');
            i++;
            continue;
          }
          if (indentOf(next) <= indent) break;
          body.push(next.slice(Math.min(indentOf(next), content)));
          i++;
        }
        list.items.push(parse(body));
      }
      blocks.push(list);
      continue;
    }
    const paragraph: string[] = [];
    while (i < lines.length) {
      const next = lines[i]!;
      if (blank(next) || fencePattern.test(next) || headingPattern.test(next) || itemPattern.test(next)) break;
      paragraph.push(next.trim());
      i++;
    }
    blocks.push({ kind: 'paragraph', lines: paragraph });
  }
  return blocks;
}

const inlinePattern = /(`+)([^`]+?)\1|\*\*(.+?)\*\*|__(.+?)__|\*(?![\s*])(.+?)(?<![\s*])\*|(?<![\w])_(?![\s_])(.+?)(?<![\s_])_(?![\w])|\[([^\]]+)\]\(([^)\s]+)\)/g;

function safeHref(href: string) {
  return /^(https?:\/\/|mailto:)/i.test(href) ? href : null;
}

function inline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(inlinePattern)) {
    const at = match.index;
    if (at > last) nodes.push(text.slice(last, at));
    const key = nodes.length;
    const [whole, , code, strong, strongAlt, em, emAlt, label, href] = match;
    if (code !== undefined) nodes.push(<code key={key}>{code}</code>);
    else if (strong !== undefined || strongAlt !== undefined) nodes.push(<strong key={key}>{inline(strong ?? strongAlt!)}</strong>);
    else if (em !== undefined || emAlt !== undefined) nodes.push(<em key={key}>{inline(em ?? emAlt!)}</em>);
    else if (label !== undefined) {
      const target = safeHref(href!);
      nodes.push(target
        ? <a key={key} href={target} target="_blank" rel="noopener noreferrer">{inline(label)}</a>
        : <Fragment key={key}>{whole}</Fragment>);
    }
    last = at + whole.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function lines(paragraph: string[]) {
  return paragraph.map((line, index) => <Fragment key={index}>{index > 0 && <br />}{inline(line)}</Fragment>);
}

function render(blocks: Block[], tight = false): ReactNode {
  if (tight && blocks.length === 1 && blocks[0]!.kind === 'paragraph') return lines(blocks[0]!.lines);
  return blocks.map((block, index) => {
    if (block.kind === 'paragraph') return <p key={index}>{lines(block.lines)}</p>;
    if (block.kind === 'heading') return <p key={index} className="rich-heading">{inline(block.text)}</p>;
    if (block.kind === 'code') return <pre key={index}><code>{block.text}</code></pre>;
    const items = block.items.map((item, at) => <li key={at}>{render(item, true)}</li>);
    return block.ordered
      ? <ol key={index} start={block.start === 1 ? undefined : block.start}>{items}</ol>
      : <ul key={index}>{items}</ul>;
  });
}

export function RichText({ text }: { text: string }) {
  return <>{render(parse(text.replace(/\r\n?/g, '\n').split('\n')))}</>;
}

import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { RichText } from '@/domains/assistant/features/conversation/rich-text';

const html = (text: string) => render(<div><RichText text={text} /></div>).container.firstElementChild!.innerHTML;

it('renders bold, italic, code and safe links inline', () => {
  expect(html('Change **"Dashboard"** to *Overview* in `title.tsx`, see [docs](https://example.com).'))
    .toBe('<p>Change <strong>"Dashboard"</strong> to <em>Overview</em> in <code>title.tsx</code>, see '
      + '<a href="https://example.com" target="_blank" rel="noopener noreferrer">docs</a>.</p>');
});

it('renders numbered lists with nested bullets and keeps paragraphs apart', () => {
  const text = 'I still need two things:\n\n1. **Which title?**\n   - **"Dashboard"**, the heading\n   - **"Ledgerly"**, the app name\n2. **What should it say?**\n\nFor example, reply "Change it".';
  expect(html(text)).toBe('<p>I still need two things:</p>'
    + '<ol><li><p><strong>Which title?</strong></p><ul><li><strong>"Dashboard"</strong>, the heading</li><li><strong>"Ledgerly"</strong>, the app name</li></ul></li>'
    + '<li><strong>What should it say?</strong></li></ol>'
    + '<p>For example, reply "Change it".</p>');
});

it('keeps single line breaks, headings and code blocks', () => {
  expect(html('## Areas\nFirst line\nsecond line\n\n```\n<b>raw</b>\n```')).toBe(
    '<p class="rich-heading">Areas</p><p>First line<br>second line</p><pre><code>&lt;b&gt;raw&lt;/b&gt;</code></pre>');
});

it('never renders model HTML or unsafe links', () => {
  expect(html('<img src=x onerror=alert(1)> [click](javascript:alert(1))')).toBe(
    '<p>&lt;img src=x onerror=alert(1)&gt; [click](javascript:alert(1))</p>');
});

it('leaves stray asterisks and snake_case words alone', () => {
  expect(html('2 * 3 * 4 and some_value_here')).toBe('<p>2 * 3 * 4 and some_value_here</p>');
});

it('renders a Markdown table with its column alignment and inline marks', () => {
  const text = 'Accounts:\n| Account | **Fee** | Overdraft |\n|:--|:-:|--:|\n| Everyday | £3 a month | up to £1,500 |\n| Student \\| 18+ | none\n\nApply below.';
  expect(html(text)).toBe('<p>Accounts:</p>'
    + '<div class="rich-table" role="region" aria-label="Table" tabindex="0"><table>'
    + '<thead><tr><th data-align="left">Account</th><th data-align="center"><strong>Fee</strong></th><th data-align="right">Overdraft</th></tr></thead>'
    + '<tbody><tr><td data-align="left">Everyday</td><td data-align="center">£3 a month</td><td data-align="right">up to £1,500</td></tr>'
    + '<tr><td data-align="left">Student | 18+</td><td data-align="center">none</td><td data-align="right"></td></tr></tbody>'
    + '</table></div>'
    + '<p>Apply below.</p>');
});

it('keeps pipes without a delimiter row as text', () => {
  expect(html('a | b\nc | d')).toBe('<p>a | b<br>c | d</p>');
});

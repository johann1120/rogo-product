import type { AgentFileFormat } from '../ports/assistant';

export type FileFormat = {
  badge: string;
  kind: string;
  extension: string;
  contentType: string;
  preview: 'markdown' | 'csv' | null;
};

export const fileFormats: Record<AgentFileFormat, FileFormat> = {
  markdown: { badge: 'MD', kind: 'Markdown', extension: '.md', contentType: 'text/markdown', preview: 'markdown' },
  csv: { badge: 'CSV', kind: 'CSV table', extension: '.csv', contentType: 'text/csv', preview: 'csv' },
  html: { badge: 'HTML', kind: 'Web page', extension: '.html', contentType: 'text/html', preview: null },
  docx: {
    badge: 'DOCX', kind: 'Word document', extension: '.docx', preview: null,
    contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  pdf: { badge: 'PDF', kind: 'PDF', extension: '.pdf', contentType: 'application/pdf', preview: null },
  xlsx: {
    badge: 'XLSX', kind: 'Excel sheet', extension: '.xlsx', preview: null,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
};

export function fileNameOf(file: { name: string; format: AgentFileFormat }) {
  const { extension } = fileFormats[file.format];
  return file.name.toLowerCase().endsWith(extension) ? file.name : file.name + extension;
}

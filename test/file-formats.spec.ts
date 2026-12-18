import { expect, it } from 'vitest';
import { siteAgentFileFormatSchema } from '@/shared/core-api/conversations';
import { fileFormats, fileNameOf } from '@/domains/assistant/core/services/file-formats';
import { exportFormatOf, exported } from '@/domains/assistant/infrastructure/script';

it('names, types and previews every format the site API sends', () => {
  expect(Object.keys(fileFormats).toSorted()).toEqual([...siteAgentFileFormatSchema.options].toSorted());
  expect(Object.entries(fileFormats).filter(([, format]) => format.preview).map(([key]) => key)).toEqual(['markdown', 'csv']);
  expect(fileNameOf({ name: 'Plan', format: 'docx' })).toBe('Plan.docx');
  expect(fileNameOf({ name: 'Plan.PDF', format: 'pdf' })).toBe('Plan.PDF');
});

it('reads the format from the ask and makes the sample file the sample can make', () => {
  expect(exportFormatOf('export the requests')).toBe('csv');
  expect(exportFormatOf('Export as a Word document')).toBe('docx');
  expect(exportFormatOf('export it to Excel')).toBe('xlsx');
  expect(exportFormatOf('export as a web page')).toBe('html');
  expect(exported('pdf')?.content.startsWith('%PDF-1.4')).toBe(true);
  expect(exported('pdf')?.content.endsWith('%%EOF\n')).toBe(true);
  expect(exported('markdown')?.content).toContain('| RQ-142 |');
  expect(exported('docx')).toBeNull();
});

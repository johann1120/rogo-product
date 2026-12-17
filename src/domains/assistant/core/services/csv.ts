export const csvPreviewRows = 200;

export function parseCsv(text: string, limit = csvPreviewRows) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let index = 0;
  while (index < text.length && rows.length < limit) {
    const char = text.charAt(index);
    if (quoted) {
      if (char === '"' && text.charAt(index + 1) === '"') {
        cell += '"';
        index += 2;
        continue;
      }
      if (char === '"') quoted = false;
      else cell += char;
      index += 1;
      continue;
    }
    if (char === '"' && !cell) quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (char === '\r' && text.charAt(index + 1) === '\n') index += 1;
    } else cell += char;
    index += 1;
  }
  if ((cell || row.length) && rows.length < limit) {
    row.push(cell);
    rows.push(row);
  }
  return { rows, more: index < text.length };
}

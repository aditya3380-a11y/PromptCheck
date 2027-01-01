export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Quote every cell and neutralize leading characters that spreadsheets treat as formulas.
export const csv = (rows: string[][]) => rows.map(r => r.map(v => '"' + (/^\s*[=+\-@]/.test(v) ? "'" + v : v).replaceAll('"', '""') + '"').join(',')).join('\r\n')

export function parseCsv(text: string): string[][] {
  if (text.length > 1_000_000) throw new Error('CSV file is too large. Maximum size is 1 MB.')
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '"') { if (quoted && text[i + 1] === '"') { cell += '"'; i++ } else quoted = !quoted }
    else if (!quoted && c === ',') { row.push(cell); cell = '' }
    else if (!quoted && (c === '\n' || c === '\r')) { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); if (row.some(Boolean)) rows.push(row); if (rows.length > 501) throw new Error('CSV can contain at most 500 cases.'); row = []; cell = '' }
    else cell += c
  }
  if (quoted) throw new Error('Unclosed CSV quote.')
  row.push(cell); if (row.some(Boolean)) rows.push(row)
  if (rows.length > 501) throw new Error('CSV can contain at most 500 cases.')
  return rows
}

// Reading text copied from a spreadsheet (tab-separated, with "quoted" cells that may hold tabs or line breaks).

export function parseTsv(text: string): string[][] {
  const src = text.replace(/\r\n?/g, '\n')
  const sep = src.includes('\t') ? '\t' : commaSeparated(src) ? ',' : '\t'
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let started = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++ } else quoted = false } else cell += c
      continue
    }
    if (c === '"' && cell === '' && !started) { quoted = true; started = true; continue }
    if (c === sep) { row.push(cell); cell = ''; started = false; continue }
    if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; started = false; continue }
    cell += c
    started = true
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row) }
  while (rows.length > 0 && rows[rows.length - 1].every(x => x.trim() === '')) rows.pop()
  return rows
}

function commaSeparated(src: string): boolean {
  const lines = src.split('\n').filter(l => l.trim() !== '')
  return lines.length > 0 && lines.every(l => l.includes(',')) && !src.includes('"')
}

const NUM = /^-?\d+(\.\d+)?$/

/** Does the first row look like column names (all words, none repeated, with rows under it)? */
export function looksLikeHeader(matrix: string[][]): boolean {
  if (matrix.length < 2) return false
  const first = matrix[0].map(x => x.trim())
  if (first.some(x => x === '' || NUM.test(x))) return false
  return new Set(first.map(x => x.toLowerCase())).size === first.length
}

/** Cells as text a spreadsheet understands. */
export function toTsv(matrix: string[][]): string {
  return matrix.map(r => r.map(c => (/[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join('\t')).join('\n')
}

// Comments in a script. The server reads and prints steps but drops comments, so a script with comments could not be shown as
// sentences without losing them. Here each comment is kept on the step it sits above (the step's `note`), and written back above
// that step again. A script whose comments cannot be placed this way (inside a calculation, at the end of a block) stays as text.
import type { Expr, Stmt } from '../../../../engine/types'
import { formatNode, parseText } from './ast'

interface Comment { pos: number; end: number; text: string; ownLine: boolean; line: number }
interface Pos { start: number; end: number; kids: Pos[][] }

/** The text with its comments blanked out (same length, same lines), and the comments. */
function scan(text: string): { code: string; comments: Comment[] } {
  let code = ''
  const comments: Comment[] = []
  let i = 0
  let line = 0
  let lineHasCode = false
  while (i < text.length) {
    const ch = text[i]
    if (ch === '\n') { code += ch; i++; line++; lineHasCode = false; continue }
    if (ch === '"') {
      let j = i + 1
      while (j < text.length && text[j] !== '"' && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1
      code += text.slice(i, j + 1); i = j + 1; lineHasCode = true; continue
    }
    if (ch === '/' && text[i + 1] === '/') {
      let j = i
      while (j < text.length && text[j] !== '\n') j++
      comments.push({ pos: i, end: j, text: text.slice(i + 2, j).replace(/^ /, '').replace(/\s+$/, ''), ownLine: !lineHasCode, line })
      code += ' '.repeat(j - i); i = j; continue
    }
    if (!/\s/.test(ch)) lineHasCode = true
    code += ch; i++
  }
  return { code, comments }
}

class Bail extends Error {}

const isWord = (code: string, i: number, w: string): boolean => code.startsWith(w, i) && !/[A-Za-z0-9_]/.test(code[i + w.length] ?? '')
const skipWs = (code: string, i: number): number => { while (i < code.length && /\s/.test(code[i])) i++; return i }

function skipBalanced(code: string, i: number, open: string, close: string): number {
  let depth = 0
  for (; i < code.length; i++) {
    const ch = code[i]
    if (ch === '"') { i++; while (i < code.length && code[i] !== '"') i += code[i] === '\\' ? 2 : 1; continue }
    if (ch === open) depth++
    else if (ch === close) { depth--; if (depth === 0) return i + 1 }
  }
  throw new Bail()
}

function parseBlock(code: string, i: number, nested: boolean): { list: Pos[]; i: number } {
  const list: Pos[] = []
  for (;;) {
    i = skipWs(code, i)
    if (i >= code.length) { if (nested) throw new Bail(); return { list, i } }
    if (code[i] === '}') { if (!nested) throw new Bail(); return { list, i } }
    const r = parseOne(code, i)
    list.push(r.pos); i = r.i
  }
}

function parseBraced(code: string, i: number): { list: Pos[]; i: number } {
  i = skipWs(code, i)
  if (code[i] !== '{') throw new Bail()
  const r = parseBlock(code, i + 1, true)
  return { list: r.list, i: r.i + 1 }
}

function parseOne(code: string, start: number): { pos: Pos; i: number } {
  let i = start
  if (isWord(code, i, 'if')) {
    i = skipWs(code, i + 2)
    if (code[i] !== '(') throw new Bail()
    i = skipBalanced(code, i, '(', ')')
    const t = parseBraced(code, i); i = t.i
    const kids: Pos[][] = [t.list]
    const j = skipWs(code, i)
    if (isWord(code, j, 'else')) {
      const k = skipWs(code, j + 4)
      if (isWord(code, k, 'if')) { const e = parseOne(code, k); kids.push([e.pos]); i = e.i } else { const e = parseBraced(code, k); kids.push(e.list); i = e.i }
    }
    return { pos: { start, end: i, kids }, i }
  }
  if (isWord(code, i, 'foreach')) {
    i = skipWs(code, i + 7)
    if (code[i] !== '(') throw new Bail()
    i = skipBalanced(code, i, '(', ')')
    const b = parseBraced(code, i)
    return { pos: { start, end: b.i, kids: [b.list] }, i: b.i }
  }
  // A plain step: up to its semicolon.
  for (; i < code.length; i++) {
    const ch = code[i]
    if (ch === '"') { i++; while (i < code.length && code[i] !== '"') i += code[i] === '\\' ? 2 : 1; continue }
    if (ch === '(') { i = skipBalanced(code, i, '(', ')') - 1; continue }
    if (ch === '[') { i = skipBalanced(code, i, '[', ']') - 1; continue }
    if (ch === ';') return { pos: { start, end: i + 1, kids: [] }, i: i + 1 }
    if (ch === '{' || ch === '}') throw new Bail()
  }
  throw new Bail()
}

/** Pair each step of the tree with where it starts in the text; the counts must agree at every level. */
function pair(steps: Stmt[], pos: Pos[], out: { stmt: Stmt; pos: Pos }[]): void {
  if (steps.length !== pos.length) throw new Bail()
  steps.forEach((s, k) => {
    out.push({ stmt: s, pos: pos[k] })
    if (s.op === 'if') {
      pair(s.then, pos[k].kids[0] ?? [], out)
      if (s.else !== undefined) pair(s.else, pos[k].kids[1] ?? [], out)
      else if (pos[k].kids.length > 1) throw new Bail()
    } else if (s.op === 'foreach') pair(s.do, pos[k].kids[0] ?? [], out)
    else if (pos[k].kids.length > 0) throw new Bail()
  })
}

export const hasNotes = (steps: Stmt[]): boolean => steps.some(s => s.note !== undefined || (s.op === 'if' && (hasNotes(s.then) || (s.else !== undefined && hasNotes(s.else)))) || (s.op === 'foreach' && hasNotes(s.do)))

/** The steps of a script that has comments, each comment kept as the note of the step below it; null when that cannot be done faithfully. */
export async function parseScriptKeepingComments(text: string): Promise<Stmt[] | null> {
  const parsed = await parseText(text, 'script')
  if (parsed.node === null || !Array.isArray(parsed.node)) return null
  const steps: Stmt[] = JSON.parse(JSON.stringify(parsed.node)) as Stmt[]
  try {
    const { code, comments } = scan(text)
    const tops = parseBlock(code, 0, false).list
    const flat: { stmt: Stmt; pos: Pos }[] = []
    pair(steps, tops, flat)
    flat.sort((a, b) => a.pos.start - b.pos.start)
    const lineOf = (offset: number): number => { let n = 0; for (let k = 0; k < offset; k++) if (text[k] === '\n') n++; return n }
    for (const c of comments) {
      // A comment inside a step (not above it) cannot be placed.
      if (flat.some(f => c.pos > f.pos.start && c.pos < f.pos.end && f.stmt.op !== 'if' && f.stmt.op !== 'foreach')) throw new Bail()
      let target: { stmt: Stmt; pos: Pos } | undefined
      if (c.ownLine) {
        target = flat.find(f => f.pos.start >= c.end)
        if (!target || /[{}]/.test(code.slice(c.end, target.pos.start))) throw new Bail()
      } else {
        for (const f of flat) if (f.pos.start <= c.pos && lineOf(f.pos.start) === c.line) target = f
        if (!target) throw new Bail()
      }
      target.stmt.note = target.stmt.note === undefined ? c.text : `${target.stmt.note}\n${c.text}`
    }
    return steps
  } catch (e) {
    if (e instanceof Bail) return null
    throw e
  }
}

const noteLines = (note: string | undefined): string[] => (note === undefined ? [] : note.split('\n').map(l => (l === '' ? '//' : `// ${l}`)))
const strip = (s: Stmt): Stmt => { const n = { ...s } as Stmt; delete (n as { note?: string }).note; return n }

/** The text of steps, with each step's note written back above it. Steps without notes go through the server's own printing. */
export async function formatKeepingNotes(steps: Stmt[], indent = ''): Promise<string> {
  const out: string[] = []
  for (const s of steps) {
    out.push(...noteLines(s.note).map(l => indent + l))
    const nested = (s.op === 'if' && (hasNotes(s.then) || (s.else !== undefined && hasNotes(s.else)))) || (s.op === 'foreach' && hasNotes(s.do))
    if (!nested) {
      const one = (await formatNode([JSON.parse(JSON.stringify(strip(s)))] as Stmt[], 'script')).split('\n')
      out.push(...one.map(l => indent + l))
      continue
    }
    if (s.op === 'if') {
      const head = (await formatNode([{ ...strip(s), then: [], else: undefined } as Stmt], 'script')).replace(/\n\}\s*$/, '')
      out.push(...head.split('\n').map(l => indent + l))
      if (s.then.length > 0) out.push(...(await formatKeepingNotes(s.then, `${indent}  `)).split('\n'))
      if (s.else !== undefined) { out.push(`${indent}} else {`); if (s.else.length > 0) out.push(...(await formatKeepingNotes(s.else, `${indent}  `)).split('\n')) }
      out.push(`${indent}}`)
    } else if (s.op === 'foreach') {
      const head = (await formatNode([{ ...strip(s), do: [] } as Stmt], 'script')).replace(/\n\}\s*$/, '')
      out.push(...head.split('\n').map(l => indent + l))
      if (s.do.length > 0) out.push(...(await formatKeepingNotes(s.do, `${indent}  `)).split('\n'))
      out.push(`${indent}}`)
    }
  }
  return out.join('\n')
}

export type { Expr }

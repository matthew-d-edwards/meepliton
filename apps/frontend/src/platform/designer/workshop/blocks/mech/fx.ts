// The changes to values a move or a button makes: one row shape ("Score: add Turn total"), said and written the same way everywhere.
import type { GameDefinition } from '../../../../../engine/types'

/** `value` changes by `n`, is set to `n` (`set`), or gains another value (`of`; `$roll` is the die). `to`: the place arrived at, '' or 'if' on a button. `need` false: even below its smallest. */
export interface Fx { to: string; value: string; n: number; need?: boolean; set?: boolean; of?: string }
export const ROLL = '$roll'
/** The numbers that can be changed, with the smallest each may be. */
export const numbersOf = (d: GameDefinition): { value: string; label: string; min: number; mine: boolean }[] =>
  (d.vars ?? []).filter(v => !v.compute && v.show !== false && (v.type === undefined || v.type === 'number')).map(v => ({ value: v.id, label: v.label || v.id, min: v.min === undefined ? 0 : Number(v.min), mine: v.scope === 'player' }))

/** The rows that still change something, each with the name the rule writes its value by. */
export function fxOf(d: GameDefinition, fx: Fx[]) {
  const numbers = numbersOf(d)
  const by = (id: string): string => (numbers.find(x => x.value === id)?.mine ? `me.${id}` : id)
  return fx.flatMap(f => {
    const v = numbers.find(x => x.value === f.value)
    const of = f.of === ROLL ? 'the roll' : f.of && numbers.find(x => x.value === f.of)?.label
    return v && (f.set || of || (!f.of && f.n !== 0)) ? [{ ...f, v, ref: by(f.value), from: f.of && f.of !== ROLL ? by(f.of) : '', words: f.set ? `${v.label} = ${f.n}` : of ? `${v.label} + ${of}` : `${v.label} ${f.n > 0 ? '+' : ''}${f.n}` }] : []
  })
}
type Row = ReturnType<typeof fxOf>[number]
/** A row as rule text; `roll` is the die's face. */
export const fxText = (f: Row, roll = ''): string => `${f.ref} ${f.set ? `= ${f.n}` : f.of ? `+= ${f.of === ROLL ? roll : f.from}` : `${f.n < 0 ? '-' : '+'}= ${Math.abs(f.n)}`};\n`
/** A cost is paid only with enough. */
export const costs = (rows: Row[]): Row[] => rows.filter(f => !f.set && !f.of && f.n < 0 && f.need !== false)

// What stopped a newcomer building a race along a path of spaces (docs/ui-plans/designer-journey-studio-stones-run-1.md).
import { moveWhats, moveWheres } from '../testkit/options'
import { describe, expect, it } from 'vitest'
import { boardAt } from './model/boards'
import { addEvent, eventInfo, eventWords, moveChoices } from './model/events'
import { isShape, addAsk, addKind, addMethod, addPlace, blank, drawBoard, setPlace, startIn, type Def } from './model/objects'
import { atFor, needs } from './model/reach'
import { formOf } from './model/forms'

function race(): Def {
  let def = addPlace(blank('Race'), { name: 'Path', each: false, sees: 'everyone', layout: 'map' })
  def = drawBoard(def, { id: 'path', spaces: ['s1', 's2', 's3', 's4'], links: [['s1', 's2'], ['s2', 's3'], ['s3', 's4']].map(([from, to]) => ({ from: from!, to: to!, props: { cost: 1 } })) }).def
  def = startIn(addKind(def, { name: 'Pawn' }), { kind: 'pawn', place: 'path', each: true })
  def = addMethod(def, { on: { on: 'piece', id: 'pawn' }, name: 'Move', from: 'path' })
  return addAsk(def, { method: def.actions[0]!.id, sort: 'number' })
}

describe('a race along a path', () => {
  const def = race()
  const at = atFor(def, `actions.${def.actions[0]!.id}`)

  it('offers what was asked for first, named after the ask', () => {
    expect(moveWhats(def, at)[0]).toMatchObject({ words: 'this Pawn', group: 'You chose' })
    expect(moveWheres(def, at)[0]).toMatchObject({ words: 'the chosen number steps onwards from where it is', group: 'You chose' })
  })

  it('writes the usual race move in two choices, along the links as they were drawn', () => {
    const line = moveWheres(def, at)[0]!.apply(moveWhats(def, at)[0]!.apply({ kind: 'do', do: { do: 'move', what: { op: 'hole' } as never, to: { op: 'hole' } as never } }))
    expect(needs(def, line, at)).toBe('a value')
    expect(line.kind === 'do' && line.do.do === 'move' && formOf(line.do.to)!.form.id).toBe('step')
    expect(line).toMatchObject({ do: { to: { op: 'call', fn: 'spaceAlong' } } })
  })

  it('offers no number where a piece or a space is wanted', () => {
    const words = [...moveWhats(def, at), ...moveWheres(def, at)].map(o => o.words)
    expect(words.filter(w => /^the (total|highest|lowest) |^the number of|group of|chain of/.test(w))).toEqual([])
  })

  it('says when a Pawn arrives on one space, apart from the whole place and from other spaces', () => {
    const choices = moveChoices(def, 'pawn', 'arrive')
    expect(choices.map(c => c.words)).toEqual(['Path', 'space 1 of Path', 'space 2 of Path', 'space 3 of Path', 'space 4 of Path'])
    const made = addEvent(def, choices[3]!)
    expect(eventInfo(made.def, made.ref)).toMatchObject({ zone: 'path', kind: 'pawn', space: { prop: 'id', value: 's3' } })
    expect(eventWords(made.def, eventInfo(made.def, made.ref)!, { on: 'piece', id: 'pawn' })).toBe('this Pawn arrives on space 3 of Path')
    expect(addEvent(made.def, choices[3]!).def).toBe(made.def)
    expect(addEvent(made.def, choices[0]!).ref).not.toBe(made.ref)
  })

  it('offers the piece that arrived, and the space it is on, first', () => {
    const made = addEvent(def, moveChoices(def, 'pawn', 'arrive')[4]!)
    const there = atFor(made.def, made.ref)
    expect(moveWhats(made.def, there)[0]!.words).toBe('the piece that arrived')
    expect(moveWheres(made.def, there)[0]!.words).toBe('this space')
  })

  it('lets a place get spaces, or lose them, after it was made', () => {
    let def = startIn(addKind(addPlace(blank('g'), { name: 'Track', each: false, sees: 'everyone', layout: 'row' }), { name: 'Pawn' }), { kind: 'pawn', place: 'track' })
    for (const layout of ['ring', 'map', 'square', 'row'] as const) {
      const made = setPlace(def, { id: 'track', layout })
      if (!('def' in made)) throw new Error(made.uses.join())
      def = made.def
      expect(!!boardAt(def, 'track')).toBe(isShape(layout))
      expect(def.components[0]!.zone.startsWith('track')).toBe(true)
    }
  })
})

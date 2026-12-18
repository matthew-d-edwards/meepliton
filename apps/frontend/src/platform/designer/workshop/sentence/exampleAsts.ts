// Test helper: the parsed form of every text in the example games, from `fixtures/example-asts.json` (made by `scripts/genExampleAsts.ts`
// from the running server's parser), so tests need no server.
import type { Expr, GameDefinition, Stmt } from '../../../../engine/types'
import fixture from './fixtures/example-asts.json'
import { AstFixture, Piece, fixtureKey, piecesOf } from './exampleTexts'

const asts = fixture as unknown as AstFixture

/** What the server's parser made of this text; undefined when the text is not one of the examples'. */
export const parsedText = (kind: 'expr' | 'script', text: string): Expr | Stmt[] | undefined => asts[fixtureKey(kind, text)]

/** The parsed form of a piece, or a failure naming it. */
export function nodeOf(p: Piece): Expr | Stmt[] {
  const n = parsedText(p.kind, p.text)
  if (n === undefined) throw new Error(`no parsed form for ${p.game} ${p.where}`)
  return n
}

/** Every text of every example, with the names in scope where it sits. */
export const examplePieces = (examples: ReadonlyMap<string, GameDefinition>): Piece[] => [...examples].flatMap(([game, def]) => piecesOf(game, def))

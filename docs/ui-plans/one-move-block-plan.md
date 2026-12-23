# One `move` block, one `end`, one `win`: implementation plan

`W/` = `apps/frontend/src/platform/designer/workshop/`, `mech/` = `W/blocks/mech/`. Written from reading the code and the `__built__` JSON; nothing was run. Line counts are estimates.

## 0. Findings that change the plan

1. **The safety net does not pin anything.** `W/builtGames.test.ts:~177` overwrites `__built__/*.json`, then checks only status and summaries. A changed generator silently rewrites the goldens, and only `git diff` shows it. Fix this first.
2. **`takeFromHere` is already gone.** `W/menus.ts:120` opens the prompt. `putInHere` (`W/commands.ts:391`) remains: an unowned move that never ends the turn.
3. **The split has already caused a bug.** Drag a card from a hand to the player's own other place:
   - `planFor` (`W/try/freeMove.ts:70-73`) plans a step to that place, and `askFor` says so.
   - `offered` (`:221`) sends anything from a hand to `playMove`, and `playOnto` (`:110-111`) ignores player places.
   - The written move therefore goes to some shared spot or a new row.
4. **Loose shared-to-shared moves miss features:** no "which", refill or log (`takeInfo`, `:127`, requires `verb.draw`); no card to edit, because no block owns them; no "never stops" to-do (`W/goesOn.ts:71` checks only `verb.draw`).
5. **No built game covers** jump/chain/must, painted moves, wild and names, `onlyStuck`, reshuffle, "up to N", draw-up, track upto/any/exact/block/remove, or the loose move. The five games alone cannot protect this change.

## 1. Settings: `mech/move.ts`

```ts
export interface MoveSet {
  piece: string            // component id; asked only when `from` can hold several kinds, always on a board
  from: string; to: string // zone or board id. Shared or "their own" is the place's scope, never a setting
  which: 'top' | 'choose' | 'all'
  many: 'one' | 'upto' | 'fill'; n: number      // which = top, between places
  match: string[]; at: 'first' | 'last'; any: boolean; ifCan: boolean
  wild?: { prop: string; is: string; names: string }
  onlyStuck: boolean       // only if no move out of `to` is possible
  empty: '' | 'stop' | string                   // from is empty: passes | no longer a move | shuffle this place back in
  reach?: Track | Painted  // only when `to` is a board
  land: 'nothing' | 'send' | 'remove' | 'block'; safeLast: boolean
  endsTurn: boolean
  // handled by blockModel as now: name, only, stage; internal: overAsked, rollAlso
}
interface Track   { how: 'roll'|'exact'|'upto'|'any'; die: string; rollFirst: boolean; n: number; past: 'stop'|'exact' }
interface Painted { offs: Offset[]; flag: string; flagOffs: Offset[]; mode: 'step'|'slide'; range: number
                    onto: 'empty'|'foe'; jump: boolean; must: boolean; chain: boolean; taken: string; mirror: boolean }
```
Store `reach` and `wild` flat in `Settings` (as today) so `Questions` and `changeSettings` need no nested paths. `readMove` returns the grouped shape.

| Today | New |
|---|---|
| draw `from,to,most,refill` | `from,to`, `many: most>1?'upto':'one'`, `n`, `empty` |
| draw `which: pick` | `which: choose` |
| play `from,onto,match,at,any,ifCan,wild*,names` | `from,to`, `which: choose`, rest same |
| track `which: choose/only`, `board`, `how`, `past`, `land` | `which: choose/top`, `to`, rest same |
| painted `board`, `capture: jump` | `to`, `jump: true` |
| draw-up `from,to,n` | `many: 'fill'`, `n`, `endsTurn: false` |
| loose step | `from,to`, `which: top` |
| `putInHere` | the player's hand to that place, `which: choose` |

**Deliberately not settings** (nothing reaches them today, so adding them would be additive):
- **Who may:** this is the stage's `active` plus the move's `only`.
- **Another player's place** as source or target.
- **Face up/down:** the place's visibility decides it.
- **Finish button and over-limit:** still written by `applyGoesOn`. They end a round, not a move, and `mech.over` is shared by all moves.
- **"Off the table":** always a real zone (`comp.zone`). On a track, `from` means "wherever that piece is", as `pieceMine` already does.
- **Top-up of a place (market refill):** a property of the place, because any move out must trigger it. See step 9.

**Stay separate, and why:**

| Kind | Reason |
|---|---|
| `verb.promote` | A rule on arrival. No player acts. |
| `mech.keep` | A place acts by itself through a standing rule. |
| `mech.fill` | Reacts to moves. |
| `mech.reveal` | Commits a value now and moves everyone's pieces later. |
| `mech.bid` | No piece moves. |
| Deals at start | Setup steps, not actions. |
| Try-it free move (`freeMove.ts:28-53`) | Preview only, never saved. |

**Painted moves** share the block, card, piece/turn settings and assembly, but keep their own reach function. Merging the painted geometry into the track's would be a false merge.

## 2. One generator

Every move is reach, pick, tests, arrival, then turn. Only reach differs.

```ts
// mech/reach.ts
export interface Reach {
  functions: FunctionDef[]; vars: VarDef[]
  pick?: { name: string; label: string; from: string; kind?: 'pick' }  // absent: no choice of piece
  to?: { label: string; from: string }                                 // absent: destination is computed
  head: string; what: string; dest: string                             // text before the move; the piece; where it goes
  require: { when: string; message: string }[]; input: ActionDef['input']
  more?: (main: ActionDef) => ActionDef[]                              // Roll, Pass, Jump, Play wild
}
export const reachPlace:   (ctx, m) => Reach | { error: string }   // draw, play, loose, draw-up, putIn
export const reachTrack:   (ctx, m) => Reach | { error: string }
export const reachPainted: (ctx, m) => Reach | { error: string }
// mech/move.ts
export function generateMove(ctx: GenCtx, s: Settings): Output | { error: string }
```
`generateMove` alone writes require order, `head + arrival + move(what, dest) + log + refill + endsTurn` and the pass. `arrive(m, dest)` is shared by track and painted capture; it takes the victim expression, because the texts differ.

| Replaced | By |
|---|---|
| `verbs.ts:384-422` draw, `:308-351` play, `drawup.ts:18-30`, `freeMove.ts:241-247` loose, `commands.ts:391-398` | `reachPlace` |
| `verbs.ts:258-274` `playTest` | `matchTest` in `move.ts`, unchanged text |
| `verbs.ts:247-251` `playFor` | `moveOut(def, place)`: any move out of the place that has a test |
| `trackMove.ts:80-151` | `reachTrack` plus the shared assembly |
| `verbs.ts:75-162` | `reachPainted`, moved nearly verbatim |

**Shapes to keep byte for byte** (from `__built__`), held in one table keyed by direction, not in branches:

| Direction | id | input | log | params |
|---|---|---|---|---|
| shared to player | `draw` | key `d` (`t` for tokens) | `me.name + ": Hit"`; `upto` names the amount | none, or `{card, Card, kind:'pick', from:'row'}` |
| player to any | `{piece}Play` | drag `card` to the place, doubleClick | `" plays " + suit + " " + rank` | `{card, Card, from:'me.hand'}`, no `kind` |
| shared to shared | `move` | none | `me.name + ": <label>"` (new) | as the first row |
| onto a track | `{piece}Move`, preceded by `roll` | key `m`, or drag when there is a `to` | `" moves a piece to "` | `{piece, <word>, from: filter(...)}` |

Details that are easy to lose:
- **Blackjack:** `count(deck) > 0` is required because the turn goes on.
- **Market:** no such test, because it ends the turn (`require: []`).
- **Shedding:** the test comes from `empty:'stop'` even though the turn ends.
- **Tricks:** `ifCan` adds `or not any(me.hand, h => ...)`; the message ends "if you can".
- **War:** no match gives an empty `require`.
- **Pawns:** `Roll` is stored as steps (AST), `pieceMove` as text. Function order is Mine, At, To, CanMove. The last space is safe inside the `foreach` filter; `pieceRolled = false` comes before the pass. `pawns-to-two` stores `which: only` (now `top`): no params, `var piece = first(...)`, and an extra "cannot move" test. With two dice the distance is `sum(dice, d => d.face)`.
- **Two-step turns** depend on the move writing `current = next(me)`.

**Intended text changes** (none in the built games): the loose move becomes text with a log and an id of `move`; "Put in" gains a drag and the turn choice; draw-up gains a log.

## 3. One description for prompt and card

Extend `Question` (`W/blocks/types.ts`) by three small things:

```ts
| { kind: 'text'; id; label; default: string; hint? }          // the move's name, a new row's name
choice options: { value; label; set?: Settings }                // an answer may write several settings
every Question: { where?: 'card'; look?: 'buttons' }            // card only; buttons are drawn with <Choice>
```
`set` keeps the click counts: "Must match the [suit] of the first card, if they can" is one answer writing `match`, `at` and `ifCan`.

`moveQuestions(def, set, at: 'ask' | 'card'): Question[]`:

| Question | Shown when | Prompt | Card |
|---|---|---|---|
| from, to | not fixed by the door (`pick`) | yes | yes |
| to: "A new shared row" + its name | from a player's place | yes | no |
| which | between places from a shared place; tracks | yes | yes |
| many / n | `top`, from a shared place | card only | yes |
| "Which cards may be played?" (any / follow [col] / last / other) | from a player's place, piece has columns | yes | yes, plus the detailed match and wild fields |
| how, die, rollFirst, n, past, land, safeLast | `to` is a track (rules of `trackControls`) | yes | yes |
| painted fields, `MovePainter` | grid or hex | no | yes |
| empty, onlyStuck | from a shared place / `moveOut(to)` exists | no | yes |
| name | always | yes | via `TextField` |
| endsTurn | always | buttons | yes |

Three things are not move settings and stay beside `Questions` in the prompt: the finish button and limit (`goesOnInfo`); who sees a new hand; the refill tick.

**Defaults** come from one function, `seedMove(def, offer)`. It replaces the four `start`s, `seedVerb`, `defaultPlay`, `trackDefaults` and `takeInfo`. It must give: `choose` for a face-up row, refill on, a track by roll, one pawn meaning no choice, and the drop target if dragged.

**`moveLine(def, set)`** is the one sentence, built from the same readers. It is used by the prompt's ticked lines, `MoveLine` (`W/drawer/Lines.tsx`) and announcements. To keep today's summaries, return `null` between places in the first pass, so the step summary still shows.

**Click counts that must not move** (move steps only):

| Route | Clicks |
|---|---|
| blackjack step 3 | 7 clicks, 2 typed |
| tricks step 4 | 4 |
| pawns step 4 | 4 |
| shed steps 5 and 7 | 4 and 4 |
| market step 6 | 4 |

**Doors:** `canDoOf` (`W/sentence/objectMenu.ts:943-1015`) keeps its labels ("Draw from", "Play a", "Move a ... along", "Move a ... from ... to") but every row becomes `{label, offer}`. On a shared row, "Draw from Market" and "Move a card from Market to" ask the same question; drop one there.

## 4. What goes

| File | Now | After |
|---|---|---|
| `mech/verbs.ts` (delete; promote moves to `mech/promote.ts`) | 427 | 45 |
| `mech/trackMove.ts`, `mech/drawup.ts` (delete) | 182 | 0 |
| `mech/move.ts`, `mech/reach.ts` (new) | 0 | 260 + 190 |
| `W/blocks/verbSeed.ts` (delete, into `seedMove`) | 52 | 0 |
| `W/try/freeMove.ts` | 290 | 55 (preview only) |
| `W/blocks/moveAsk.ts` (new: offer to answers to blocks; ex `offered`, `trackMove`, `playMove`) | 0 | 130 |
| `W/OfferPrompt.tsx` | 130 | 70 |
| `objectMenu.ts` `placeVerb` and `canDoOf` | ~100 | ~65 |
| `putInHere`, `goesOn`, `blockModel`, `VerbBlock` branches | ~30 | ~10 |
| **Total** | **~1210** | **~825** |

Net about **-385** production lines, plus about 130 lines of tests. If the net is not at least -250, a wrapper was kept that should have gone.

Code that asks `kind === 'verb.draw'` or `'verb.play'` switches to two readers in `mech/move.ts`, `movesFrom(def, place)` and `movesInto(def, place)`: `problemWords.ts:396, 417-432`; `AfterAll.tsx:47, 82`; `fill.ts:84`; `goesOn.ts:71`; `blockModel.ts:277` (move that message into the block); `RulesSection.tsx:128`; `Lines.tsx:99`; `FirstProblem.tsx:20`.

Also update the kinds in `fixtures/twentyOneNewcomer.json:435` and in tests. No migration.

## 5. Commits (each green, each separately revertible)

1. **Pin the games.** `builtGames.test.ts` compares with the committed JSON and writes only with `UPDATE_BUILT=1`. Compare without `builder`; check `builder.blocks[].owns` separately. Run once and confirm a clean `git diff`.
2. **Pin every reachable shape.** Add `mech/moveShapes.test.ts`: about 40 rows (kind + settings), one per setting value, plus the pairs that interact: goes on × empty; choose/only × roll/exact/upto/any; block × exact (Pass button); wild × names; slide × range × foe; jump × must × chain; hex; two dice; pieces that start on the board. Snapshot the outputs in `W/__shapes__/moves.json`. Add a C# test that `GameEngine.Validate`s each and takes a few random legal moves. Do not require these to finish; most have no end.
3. **`Question` gains `text`, option `set`, `look`, `where`.** Convert `OfferPrompt`'s match radios and turn buttons to it. No generator change; add a test of the prompt's question list per route.
4. **`kind: 'move'` for places:** draw, play, draw-up. The step 2 table gets a `toNew(kind, set)` map and must give identical output (draw-up's added log is the one recorded difference). Delete those kinds and switch the readers in section 4. `verb.move` still exists.
5. **Loose and "Put in" become `move`.** Behaviour changes on purpose. Add tests for hand to own place (finding 3), and for shared to shared with choose and goes on.
6. **Track moves into `move`** through `reachTrack`. Identical output.
7. **Riskiest, alone: painted moves** into `reachPainted`. Move the text first, deduplicate later. Covered only by step 2 and browser checks, so nothing else goes in this commit. If it stalls, steps 1-6 stand without it.
8. **One prompt path:** `moveAsk.ts`, `seedMove`, `canDoOf` rows as offers only; delete `verbSeed` and the rest of `freeMove`.
9. **Optional: the market refill becomes a block.** `addRefill` (`W/drawer/startWith.ts`) writes an unowned rule that is `mech.keep` in all but event. Give `keep` a `when: 'leaves'` writing today's exact `moved` rule, so it gets a card and Remove. Do not switch to `always`: standing rules run after `acted`, so "Market is empty" could fire before the refill when a move takes all.
10. **Ends and winners** (section 6), as two commits: `win`, then `end`.
11. **Docs:** `docs/specs/engine-core-format.md` 36.6 and the designer guide; re-walk the five routes.

Run vitest **before** the C# tests in every commit, because the C# side reads the JSON. Steps 4, 6 and 7 need no `asts.json` refresh if the text is identical. Any commit that changes rule text in a built game needs `scripts/genExampleAsts.ts` against a running API.

## 6. One `end`, one `win`

```ts
interface EndSet {
  when: 'empty' | 'gathered' | 'reaches' | 'stuck' | 'finished' | 'turns' | 'line' | 'full'
  place?: string; every?: boolean      // empty: any player's | every player's
  piece?: string; need?: 'one' | 'all' // gathered
  value?: string; n?: number           // reaches, turns, line
  first?: string                       // finished: the place that plays by itself first
}
interface WinSet {
  who: 'ender' | 'best' | 'beats' | 'nobody'
  of: string                           // a value id, `count:hand` or `sum:pile:points`
  best: 'most' | 'fewest'; tie: '' | 'draw' | string
  against?: string; cap?: number; over?: boolean
}
type Trigger = { on: RuleDef['on']; if: Expr; names?: string; log: string; extra?: RuleDef[]; vars?: VarDef[] }
const TRIGGER: Record<EndSet['when'], (ctx: GenCtx, s: EndSet) => Trigger | { error: string }>
```
One `generateEnd` writes the rule from a `Trigger`. `names` is the expression for the player the trigger singles out (`emptied`, `there`, `reached`).

| Now | New |
|---|---|
| `end.pile`, `end.hand` | `empty`; the place's scope picks the wording |
| `end.all` + loose "reaches the last space" (`objectMenu.ts:833-841`) | `gathered`, `need: all` or `one` |
| `end.done`, `end.keep` | `finished`, `first: ''` or a place that has a `mech.keep` |
| `end.nobody` | `stuck` (keeps its second rule, `skipWhoCannot`) |
| `end.reach`, `end.turns`, `end.line`, `end.full` | `reaches`, `turns`, `line`, `full` |
| `win.most`, `win.fewest`, `win.points` | `best`; the generator and `totalOf` are already shared |
| `win.beats`, `win.nobody` | same names |
| `win.ender` | `ender`: writes nothing; each end uses its own `names`, else `[me]` for a shared place |

- **One winner list:** `winAnswers(def): {label, set}[]` replaces `winChoices` (`W/afterAll.ts:24-51`) and the tiles in `GameEnd.tsx:43-80`. The prompt and Rules both draw it as buttons, so market step 8, tricks step 6 and shed step 9 keep their clicks. The chosen answer's details come from `win.controls`.
- **`mech.fill` stays separate**, although "shared place filled" is on the trigger list. It decides who takes a trick, does not end the game, repeats, and keeps a `played` card per player. Folding it in would give every end trigger prize, discard and next-player fields. Share only the wording and the best-of helper.
- **Order matters:** keep `beforeFull` (line before full). Keep each trigger's `on` (`acted`, `always`, `turn`). `empty` must stay `acted`, or a place that starts empty ends the game at once.
- **Known limit kept, not fixed:** one winner per game. In the shed game "Fewest cards" also decides the empty-hand end, which happens to agree. With "Highest total" it would silently override "then they win". The end's card should say who actually wins; a per-end winner would be a new feature and an owner decision.
- **Shared race piece:** the loose rule also works for one with no owner (`W/raceBuilt.ts`), where it ends with `[null]`. `need: 'one'` should use `[me]` there; `raceBuilt.test.ts` pins the title and must be updated knowingly.
- **Estimate:** `end.ts` 199 to 140, `winner.ts` 158 to 105, `afterAll.ts` 120 to 85, `objectMenu` ends 75 to 45, `GameEnd.tsx` 94 to 60. Net about **-210**.

## 7. Risks, and what to check in a browser

| Risk | Guard |
|---|---|
| Goldens rewritten unnoticed | Step 1, before anything else |
| Painted jump, chain or slide breaks | Step 2 shapes; its own commit |
| One big `MoveSet` becomes five modes in disguise | Rule: outside `reach.ts`, no branch on "draw", "play" or "track", only on place scope or a setting |
| Settings that no longer apply linger after `to` changes (match kept on a track) | `readMove` drops what does not apply; test changing `to` on the card |
| Draw follows Play (`onlyStuck`) when `move` regenerates itself | `derived: true` for all moves; `play.test.ts` covers it; check for no extra history steps |
| "Can get stuck" and "can run out" to-dos fire wrongly | Existing `problemWords.test.ts`, plus hand to own place |
| Prompt grows because all controls show | `where: 'card'`; assert each route's question ids in a test |

Browser, after steps 4, 6, 7, 8 and 10:
1. All five routes from Blank, counting clicks against the build-steps docs, on the web and at phone width.
2. In Try it: drag deck to hand, hand to pile, hand to own collection, pile to pile, pawn to track. The question must name the drop target, and the made move must do it.
3. Each move's card: change To, Which and Ends turn; Undo is one step; no "Edited by hand" appears.
4. Checkers-style from Blank: paint, jump, must, keep going, promote; one hex board.
5. Keyboard only through the prompt: arrow keys in the button groups, Enter for Yes, Escape for No, focus returned.
6. Rules lines and "Winner" read the same as before, and "Choose who wins" lists the same answers in both places.
7. A cold newcomer walkthrough at the end. The build-steps docs say their own routes do not count as proof.

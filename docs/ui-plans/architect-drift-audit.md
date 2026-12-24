# Architect drift audit: Studio and its engine changes

**Date:** 2026-12-24. **Commit:** 3c973f8. **Baseline for engine changes:** 68aefa2.

## Verdict

**Partly drifting.** The core is general: objects, typed properties, methods, events, If / Set / Move / For each. Drift is in three places:

1. **Tests about a space.** 17 position choices, all worked out from square rows and columns. The nine games use 6. 11 are used by none.
2. **Card words** on the play table, which any piece game shows.
3. **One idea under two names**, mostly where a piece, a place or a space can be said two ways.

The bigger risk is what is missing. Studio has one stage, square boards only, and cannot go through spaces. Five general ideas, plus exposing settings the engine already has, cover all 13 mechanisms in section 4.

**How I checked.** I ran Studio's own model code (bundled in a scratch folder) over the nine pinned games to count blocks and list dropdowns. "Ran" marks that. The rest is from reading. No browser, no test suite, nothing changed. `spaces.json` is a function fixture, not a game, so it is not counted.

`S/` = `apps/frontend/src/platform/designer/studio/`, `T/` = `apps/frontend/src/games/custom/`.

---

## 1. Inventory

Count = pinned games using it, of 9 (ran). **General** also covers blocks with no use yet but plainly universal; these are marked "unproven". **Suspect** = one game or none. **Drifted** = the shape or wording comes from one kind of game.

### Objects, places, properties

| Block | Count | Verdict |
|---|---|---|
| Game, Player, Piece kind, Place | 9 each | General |
| Board of squares | 3 (gem-dash, harvest, hop) | **Drifted**: squares only, always shared, always public. The engine has hex, track, drawn maps and per-player boards |
| One set of pieces for each player | 2 (gem-dash, hop) | General |
| Start square for each piece (`at`) | 2 (gem-dash, hop) | General |
| **Forward for each player** (`S/Board.tsx:120`) | 1 (hop) | **Drifted**: shown on every board, Harvest's garden included. Second use: race tracks. General form: a direction (section 4) |
| Place: pile / row / fan | 6 / 4 / 6 | General idea, card wording ("fan") |
| Sees: everyone / only its player / nobody | 9 / 4 / 6 | General |
| number, text, yes/no, list | 9, 7, 6, 4 | General |
| remembers a player | 3 (lead, keeper, offer) | General |
| remembers a piece / a place | 1 (lead) / 1 (keeper) | General: last piece moved; a robber's space |
| Typed for each piece | 8 | General |
| Painted on squares | 2 (gem-dash, harvest) | General. Say "typed for each space" |
| Changes in play: game / player / piece | 5 / 6 / 1 | General |
| Changes in play, on a place or space | 0 | General, unproven: a price, a level |
| Worked out | 6 | General |
| Number kept from … to … | 1 (harvest) | General |
| Player value only its player sees | 1 (tally) | General: secret role |

### Statements

| Block | Count | Verdict |
|---|---|---|
| Set / Add / Subtract | 7 / 6 / 3 | General (one statement) |
| Move | 9 | General |
| Move the top N of a place | 6 | General. N can only be typed |
| Move to the bottom | 1 (tally) | General: return a tile to the supply |
| Shuffle, End the turn, End the game | 6, 9, 9 | General |
| The turn goes to… | 3 (lead, keeper, offer) | General. Duplicates End the turn (section 3) |
| Run a ruleset | 2 | General |
| **Raise a named event / when it happens** | 1 (relay) | **Suspect**: Run does the same there. No second use found |
| If / Otherwise / then stop | 9 / 2 / 1 | General |
| For each | 6 | General. Missing: spaces, and nesting |
| Refuse | 8 | General |
| Random number | 1 (gem-dash) | General: dice |

### Tests

| Block | Count | Verdict |
|---|---|---|
| Compare a property | 9 | General |
| is one of | 0 | General, unproven |
| there is a / there is no / the number of | 3 / 6 / 7 | General |
| a or b, inside and | 1 (hop) | General |
| player can do nothing | 1 (hop) | General: pass when blocked |
| next to (4 sides) | 1 (gem-dash) | General |
| diagonally next to; exactly N diagonally | 1 (hop) | **Drifted** as separate items |
| a painted step | 1 (gem-dash) | General: irregular steps. Gem Dash itself only paints "exactly 2 straight" |
| forward of; on the far edge | 1 (hop) | **Drifted** as separate items |
| next to (8 around); exactly N straight; exactly N any way; anywhere straight; anywhere diagonal; in a clear line; N steps; top, bottom, left, right edge | 0 each | **Suspect** as 11 separate items. Each idea has a use; the list does not |
| has another player's ⟨kind⟩ | 1 (hop) | **Drifted**: a filter spelled out for capturing |

### Values and pointers

| Block | Count | Verdict |
|---|---|---|
| number of / total of | 7 / 4 | General |
| highest / lowest, `+` / `−` / `×` | 1 / 0, 1 / 0 / 0 | General. Two plain values only, no nesting |
| this, me, current player, each | 6 to 8 | General |
| the player who did this, in an event | 0 | General, unproven |
| the ⟨kind⟩ on ⟨space⟩ | 1 (hop) | General |
| the top / bottom ⟨kind⟩ of ⟨place⟩ | 0 / 0 | **Suspect**: duplicates "the top of" |
| the ⟨kind⟩ with the highest / lowest | 1 (keeper) / 0 | General: weakest unit, dearest good |
| the player with the most / fewest | 8 / 1, as a winner | General. Two meanings (section 3) |
| next / previous player, with a test | 2 / 0, test in 1 (offer) | General: skip who is out |
| **the space between** | 1 (hop) | **Drifted**: only works at exactly two apart (`S/model/point.ts:112`), the shape of a jump |
| the space N ⟨way⟩ of | 0 | General idea, squares only. N can only be typed |

### Asks and events

| Block | Count | Verdict |
|---|---|---|
| choose a piece / a space | 8 / 3 | General |
| choose a number | 1 (offer) | General |
| choose a player / one of a list / several pieces | 0 / 0 / 0 | General, **unproven in any game** |
| Game starts; a turn starts | 6; 5 | General |
| this player's turn starts | 0 | **Remove**: same event (section 3) |
| arrives / leaves / moves anywhere | 3 / 1 / 0 | General; "moves anywhere" unproven |
| a property changes | 2 (gem-dash, relay) | General |
| **refuse … when** (on a place) | 1 (relay) | **Suspect**: a third way to refuse |

### Engine changes since 68aefa2

| Change | Asked for by | Verdict |
|---|---|---|
| Worked-out values on pieces, places, spaces; "?" for the unknown | tally | General |
| Nothing is safe to read | hop | General |
| Pieces start on a space | gem-dash | General |
| `actor`; tests in `next` / `prev`; reasons for refused moves; `valueLabel`, `stateLabels` | several | General |
| `input.button` | harvest | General |
| **`view.card.mark`**, drawn as ★ | hop | **Suspect**: tally uses it too, but ★ reads as a promotion. Draw a plain dot |

No engine name is game-specific. "Crowned" is only the Hop designer's own property and a comment (`apps/frontend/src/engine/types.ts:732`).

---

## 2. Game words

### On the play table (players see or hear these)

| Now | Where | Use instead |
|---|---|---|
| "choose a card", "card, piece or space" | `T/useTableModel.ts:76` | "piece", "piece or space" |
| "choose a square" | `T/useTableModel.ts:158` | "space": this code also runs on hex and drawn maps |
| "the card", "your card", "Bob's card" | `T/useTableModel.ts:209`, `T/TableContext.ts:41` | "piece" |
| "3 cards", "top card", "see all 7 cards" | `T/components/ZoneView.tsx:60, 106, 113, 132, 162, 184` | "pieces", "top piece" |
| "Card" for a blank piece; "3 cards, face down" | `T/components/Cards.tsx:317, 434` | "Piece"; "3 pieces, face down" |
| "Skip to your hand" | `T/components/FreeTable.tsx:114` | "Skip to your pieces" |
| ★ for any yes/no shown on a piece | `T/components/Cards.tsx:307` | a plain dot; the word is already spoken |

Best noun: the kind's own name when all are one kind. `T/useTableModel.ts:173` already does this for one hint.

**Not a word, but the same habit:** `ownerSeat` (`T/components/Cards.tsx:49`) finds whose a piece is by reading "Ada's Pawn" off its label. A player called "King" breaks it on a piece labelled "King's Pawn". The view should send the piece's owner.

### In Studio

| Now | Where | Use instead |
|---|---|---|
| "a pile / a row / a fan" | `S/Pick.tsx:165` | "stacked / side by side / overlapping" |
| "pile: only the top can be chosen" | `S/Asks.tsx:61` | "stacked: …" |
| "a board of squares", "painted on squares", "Start square", "painted squares" | `S/Pick.tsx:183`, `S/Properties.tsx:92`, `S/Board.tsx:176`, `S/model/reach.ts:1133` | "spaces". The rules already say "the chosen space" |
| "Forward is up for player 1" | `S/Board.tsx:120` | Show only when a rule uses it |

"Shuffle", "top", "bottom" and "shared" are fine.

`view.card`, `CardView`, `card` in expressions and size `'hand'` are old internal names. They never reach a user. Leave them.

**One display option acts like a rule.** Choosing "pile" decides what a player can pick, because only the top is drawn. The Lead newcomer could not reach most of a hand because of this. How a place looks should not change what may be chosen. Offer the pieces that may be chosen however the place is drawn.

---

## 3. Near-duplicates

"Same bytes" = the stored games do not change; only words, dropdowns and the recorded sentences do.

| # | Twice | Keep | Remove | Stored games |
|---|---|---|---|---|
| 1 | 17 position items (`S/model/reach.ts:359-364`) | Four tests: "⟨N or any⟩ ⟨straight, diagonal, any way⟩ from, [nothing between]"; "N steps along the board from"; "painted step from"; "has no space ⟨direction⟩ of it" (every edge). Plus "ahead of", until directions exist | The other items | Same bytes if today's writers stay underneath |
| 2 | "⟨space⟩ has a / has no / has … of" beside "there is a / no / the number of" (`reach.ts:368-382` and `983-998`) | "there is…" | The Contents group | Same bytes: both write the same expression |
| 3 | "has another player's Stone" | "there is a Stone on … where owner is not me" | The special item (`reach.ts:305, 377`) | Same bytes |
| 4 | "the top of ⟨place⟩" ×N beside "the top ⟨kind⟩ of ⟨place⟩" (`reach.ts:773, 485`) | One: "the top ⟨N⟩ ⟨pieces or a kind⟩ of ⟨place⟩" | The second list entry | Same bytes if each keeps its writer: `take(reverse(p), n)` and `last(filter(…))` |
| 5 | End the turn; The turn goes to… | One verb: "End the turn, next is ⟨the next player / a player⟩" | One entry (`reach.ts:279`) | Same bytes. They still act at different moments (`finishTurn` waits, `current =` does not); decide that later |
| 6 | "this player's turn starts"; "a turn starts" (`S/model/events.ts:198-199`) | The Game's | The Player's: same wiring, gives nothing extra | None use it |
| 7 | Three ways to refuse: Refuse, "which space", "refuse … when" on a place | Refuse, and "which" on every pick. Give the method's own piece a "which" too: it is the only pick without one | "refuse … when" | **Relay changes** (one line moves into Place). About −80 lines (my estimate), with `syncChecks` |
| 8 | Run; Raise and "when it happens" | Run | Raise | **Relay changes.** The object model names Raise as a core statement, so this is the owner's call |
| 9 | Place and board: separate add, facts and setting code | One place, "made of" stacked, row, overlapping or spaces | `addBoard` beside `addPlace`, `BoardFacts` beside `PlaceFacts` | Same bytes. Boards then get "one for each player" and "who sees", which the engine has |
| 10 | "words typed here"; a list property (`S/Asks.tsx:182`) | The list property | Typed words | None use it |
| 11 | "the space between"; "in a clear line" | The set of spaces between two spaces: "there is no piece on them", "the Stone on them" | Both helpers | **Hop changes.** Do it with section 4, B |
| 12 | "there is no X"; "the number of X = 0" | Both | — | Same meaning, but "no" reads better and one dropdown already switches them |

**Must fix: one phrase, two meanings (ran).** "The player with the most Points" as a winner lets everyone level win. The same words as a value (`S/model/point.ts:52`) silently take the first in seat order. "The turn goes to the player with the most Points" therefore favours seat 1 on a tie. Say "the first player with the most" for the value, and "whoever has the most (ties share)" for the winner. Same bytes.

---

## 4. Missing generality

**Now** = what a designer can already do. Letters are the missing ideas, listed below the table. "Now" is from reading; none of it was built.

| Mechanism | Engine has | Studio now | Missing |
|---|---|---|---|
| Everyone acts at once, reveal together | `simultaneous` stage, `resolved` rules (13.2) | No | **A** |
| Rounds and phases | Stages, `goto`, `enter`, `leave` (13.3) | A list property plus Refuse lines | **A** |
| Trading, offer and accept | `also` (31), `prompt` (20.5), `amounts` (30) | Half: choose pieces and a player, move them to an "Offer" place. Nobody else can accept | **A**, with "who acts" set to a remembered player |
| Growing board, edge matching | `addSpace`, `addLink` (15.4), direction functions (35.2) | Edges on a fixed grid of up to 12 × 12, no rotation: compare this tile's North with the South of the tile 1 up, or no tile there | **B**. Growing beyond a grid also needs an "add a space" statement; leave that until a game asks |
| Hex, maps, routes, shortest path | `hex`, drawn links, `route`, `distance` with costs, `reachable` (12, 29) | No. All positions use row and column | **B** |
| Ring of spaces (rondel) | `track` with `loop` | No: a 1 × N board has two ends | **B** |
| A mat for each player | `scope: "player"` on boards (32.2) | Places for each player, no squares | None: section 3, row 9 |
| Market row with changing prices | Place and space values, `moved` rules | Partly: Price on a space can be stored, not used (below) | **C** |
| Scoring track | Boards; numbers | A number on the table. A marker cannot move by a score: N can only be typed | **C** |
| Teams | `team`, `teammates`, `meta.teams` | A Team list property. Winners can be "that player" from a matching test | None. Offer `seat` and `team` as built-in player properties |
| Variations, expansions | `options`, `when`, `extends` (15.4, 16) | No | **D** |
| Hidden, revealed later, peek | `reveal` (33.2) | By moving to a place others see. No turning over in place, no peek | **E** |
| Undo, confirm | `meta.undo`, `confirm` (20) | No | None: two settings, one on Game, one on a method |

### The five general ideas

- **A. Stage.** An object like the others: name, who acts (current, everyone, a chosen player), in turn or together, which methods, and events "starts" and "everyone has chosen". A statement goes to a stage. It covers the first three rows. Studio keeps one fixed stage today (`S/model/objects.ts:326-329`).
- **B. Neighbours by link and direction.** A board is spaces and links; a direction is a value. The engine says "nothing reads `row` and `col` to move any more" (format 35.2), but Studio's five helpers and its position writer do (`S/model/point.ts:107-137`, `S/model/lines.ts:162-187`). With links, "next to", "N steps", "ahead" and "between" work on squares, hex, rings and maps alike. Forward becomes a direction property of a player.
- **C. Any value in any slot, and spaces as a set.** Three gaps:
  - Counts and steps take typed numbers only (`S/model/reach.ts:550, 631, 779`, `S/model/point.ts:77`).
  - A line cannot ask about the space a piece stands on unless the method also picks a space. In Harvest, Crop · Pick offers nothing about the Crop's own square (ran).
  - For each and "the number of" go through players and pieces, never spaces (`reach.ts:640`). So no refill, no "every space of this region", no full row.
- **D. Option.** A Game property "chosen before play", and "only when ⟨option⟩" on a piece, place, method or rule.
- **E. Show / hide.** One statement: show ⟨piece⟩ to ⟨everyone, a player, nobody⟩.

**Also:** For each cannot sit inside an If, nor inside another For each (`reach.ts:270`, `lines.ts:434`). The Offer newcomer had to invent a yes/no property for this and named it the top problem. The engine has no such limit.

---

## 5. Restructure plan

### Why three passes failed

One form of value is described in up to six places: recognised (`point.ts`), read and written (`lines.ts`), said (`words.ts`), offered, split into slots, and matched to a choice (`reach.ts`). "The space between" is spelled out in three of the four files. Trimming one leaves the others. The model is 3,907 lines and 241,600 characters; the four files are 2,287 lines and most of the density. **Count characters too.**

### The core

```ts
type Kind = 'number' | 'text' | 'yesno' | 'list' | 'player' | 'piece' | 'place' | 'space' | 'direction' | 'set'
interface Form {                       // one row of a table
  id: string; gives: Kind
  slots: { name: string; takes: Kind }[]
  words: string                        // "the space {n} {way} of {from}"
  write(slots: Node[]): Expr
  read(e: Expr): Node[] | null
  when?(def: Def, at: At): boolean     // offered here?
}
```

- A **Node** is a form with its slots filled, or empty.
- **Values** (about 25 forms), **Relations** (about 8) and **Statements** (about 9) are three tables of the same row type.
- A statement's body is always a list of lines. If and For each then nest freely.

| Today | Becomes |
|---|---|
| Dropdown options | Forms that give the slot's kind, plus the names in reach |
| Sentence | `words` with the slots said |
| Editor row | The same `words` with the slots as controls |
| Read and write | `read` / `write`, still checked by "write gives the same back, else Advanced" |
| Finished, "Needs…" | The first empty slot, by its kind |
| `shape`, `keepPoint`, `keepShape`, `fits` | Gone: same form id; a filled slot of the same kind is kept |

### Size (my estimate, not measured)

| Files | Now | After |
|---|---|---|
| `reach` + `lines` + `point` + `words` | 2,287 | about 1,550 |
| `objects` | 1,049 | about 850: `walk` and `refersTo` read Nodes; the piece, space and other asks become one pick |
| Rest of the model | 571 | about 550 |
| **Model** | **3,907** | **about 2,950** |
| **Studio without tests** | **5,778** | **about 4,800** |

**Realistic target: 4,800 to 5,000.** Going lower means removing features (section 3, rows 7, 8 and 10, about −200). Ideas A to E would then be mostly new table rows, not new code paths.

### Order

Steps 1 to 6 keep all nine pinned games byte-identical. Each step deletes what it replaces in the same commit.

1. **Safety net first.** Record, for every slot of the nine games, the options and the sentence. The pins cover only stored bytes, and 11 of the 17 positions, three asks and "is one of" appear in no pinned game. Add round-trip cases for those.
2. **Wording and merges** that write the same bytes: section 3, rows 1 to 6, 9, 10, 12 and the "most" fix; section 2.
3. **Player values** as the first table (smallest: named, ranked, next / previous). Remove `isPlayer`, `isTurn`, `foundFrom`, `playerSlot`.
4. **Piece, place and space values.** Remove `shape`, `keepPoint`, `pointed`, `reread`, `spot`, `sayPointed`. This is the big one.
5. **Numbers and calculations.** Any number slot takes any number value.
6. **Tests, then statements.** Nested bodies. Split `objects.ts`.
7. **Deliberate re-pins,** one commit each, with the game replayed: Hop and Gem Dash onto links and directions (B), Relay without "refuse … when".

Stop rule: if step 3 does not remove more characters than it adds, the design is wrong. Stop there.

---

## 6. The five corrections, in order

1. **Stop adding position items.** Collapse 17 into 4 or 5 now (same bytes), then move them onto the engine's links and directions.
2. **One table of typed forms for values,** so every slot takes any value of its kind. Spaces become a set. Blocks nest.
3. **Remove the duplicates** in section 3, and make "the player with the most" mean one thing.
4. **Add Stage,** the missing object: rounds, acting at once, and trading all need it. Then Show / hide and Option.
5. **Neutral words:** "piece" and "space" on the table, no star, Forward only where used, and a place's look must not limit what can be chosen.

**Next proof games** should be chosen to be unlike the nine, not to add a feature each: one on a drawn map, one with everyone acting at once, one with a mat for each player. If any needs a new special item, not a table row, the core is still wrong. Keeper has no newcomer run.

# Rules UI: what is wrong and how to fix it

**Date:** 2026-12-18
**Status:** Write-up for the owner. Nothing here has been started.
**Read with:** [rules-ui-walkthrough-findings.md](rules-ui-walkthrough-findings.md) (the cold walkthrough and its screenshots)

## The rule this is measured against

The owner, 2026-12-18:

> Loading game rules into the database or via API is fine, but we must be able to do every game through the UI. The MCP is just a nice thing to have; games must first be workable using the UI.

So a game or an engine feature counts as supported only when a designer can build it in the Workshop without typing rule text, opening the JSON tab, or using the MCP server.

## Where things stand

The engine is in reasonable shape. The Workshop is not: it shows games well and builds them badly.

| Check | Result |
|---|---|
| Cold build of a ten-card game ("High Card") through the UI only | Not finished. Stalled at step 23 of 25 with a deck and one move; no dealing, drawing, ending or scoring |
| Example games whose rules the builder can show entirely in words | 2 of 20 (Pig; Pig, Your Way) |
| Rule parts across the 20 examples that contain a piece the builder can only show as "worked out by hand" | 157 of 663 (24%) |
| Examples that were authored in the Workshop | 0 of 20. All were written as JSON and rule text |

The 157 is a floor, not a ceiling. It is counted from each rule's one-line summary, which shows the first step only, so trouble in later steps is not counted. It also counts what can be *shown*; what can be *built* from an empty rule is smaller again, and has not been measured.

Where the 157 sit:

| Kind of rule part | Cannot be said in words |
|---|---|
| Worked-out values (scores, legal targets, costs) | 108 of 194 |
| Where a move's choices come from | 18 of 70 |
| Starting values | 7 of 19 |
| "Allowed if" on a move | 6 of 77 |
| What a move does (first step only) | 4 of 93 |
| Rule conditions | 4 of 32 |
| Shared routines | 4 of 29 |
| Game start | 3 of 20 |
| Rule steps (first step only) | 2 of 32 |
| Stage rules | 1 of 3 |

Per game: Fenlight 26, Hedgerows 21, Brownout 17, Honeycomb Hollow 12, Lemonade Row 12, Tidepools 12, Ridge Lines 10, Cut-and-Carry 9, Checkers 8, Night Market 8, Euchre 6, Dominoes 4, Four in a Row 4, Reversi 3, Crazy Eights 2, Magpie 1, Pig: Coin Rush 1, Snakes and Ladders 1, Pig 0, Pig, Your Way 0.

To re-run the count: `npx vite-node scripts/dumpSummaries.ts <out.txt>` in `apps/frontend`, then count lines containing "worked out by hand".

## Why it ended up this way

1. **Games were proven the wrong way round.** Every example was written as JSON, loaded, and replayed. That proves the engine. It says nothing about the builder, and "the example opens in the rules editor" was treated as proof that the editor works.
2. **The rules editor was built as a reader.** The sentence view turns an existing rule into words. Building goes the other way: from nothing, through menus, to a rule. Menus were added afterwards, one rule shape at a time, so they are generic ("This rule", "The game", "More", "Other…") and are not driven by what the designer has made.
3. **The escape hatches do the real work.** "Other…", "Something else, written as a rule", Fine-tune and the JSON tab are where every hard part of every example lives. A designer who cannot write rule text cannot get past them.
4. **Engine vocabulary outran the builder.** Each engine round added words (walked orders, amounts, reachability, per-player boards). The builder got a follow-up for the new pick kinds, not for the new values.
5. **No test fails when the UI cannot build something.** There are 1,330 frontend tests and none of them builds a game through the screens.
6. **"Blank" is a template.** A new game arrives with a description, a move, piles and a win rule, so from the first minute the designer cannot tell their own things from the app's.

## What "fixed" means

One gate, and it replaces "the example loads" as the proof:

> For each example game, a script (and, for a sample, a cold agent told nothing about the code) starts from an empty game and builds it through the Workshop screens. No rule text is typed, the JSON tab is not opened, and Fine-tune is not used. The game it produces passes `tools/gamecheck` and plays to a finish on the local site.

Numbers to watch:

- Examples built through the UI: 0 of 20 today, 20 of 20 when done.
- "Worked out by hand" parts: 157 today, 0 when done.
- Escape-hatch uses per build ("Other…", written-as-a-rule, Fine-tune): must be 0.

Build the games in this order, easiest first, and do not move on until the current one passes:

1. High Card (the walkthrough game; not an example yet, add it)
2. Pig, then Crazy Eights
3. Four in a Row, then Snakes and Ladders
4. Checkers, then Reversi
5. Euchre
6. Night Market, Tidepools, Honeycomb Hollow, Lemonade Row
7. Cut-and-Carry, Ridge Lines, Hedgerows
8. Brownout, Fenlight

If a game cannot be built after honest effort, the answer is one of two things: fix the builder, or decide the engine feature it needs is not worth having and remove it. Leaving it reachable only by JSON is not an answer.

## The work, in order

Sizes are rough: S is about a day of agent work, M a few days, L a week or more.

### 1. Confirm the suspected bugs (S)

The walkthrough could not tell bug from script trouble on three points. Check the saved data before fixing anything else.

- Game end: clicking "Pile empty" and "Most" showed no change.
- Paste dialog: with "First row is the column names" ticked, the header line still became a card.
- Starter board: a pile labelled "card" later showed as "token".

### 2. Make blank mean blank (S)

- "Blank" creates a game with nothing in it: no description, no move, no piles, no win rule.
- Card game, Board game and Dice game stay as named starting kits, and the designer chooses one knowingly.
- Files: `src/Meepliton.Api/Services/Designer/DesignerTemplates.cs`, `workshop/recipes.ts`.

### 3. Every menu lists the designer's own things (M)

This is the complaint that started this: dropdowns with no visible link to where their options come from.

- An option that is a thing the designer made is shown by the name they gave it, under a heading that says what it is (a pile, a hand, a value, this move's pick).
- A menu that needs a thing which does not exist yet offers to make it there ("New pile…"), and returns to the rule with it selected.
- Pieces and places stop being confused. Today a deck named "cards" appears in menus only as "Draw pile", the place it starts in.
- A pick is named in the steps that use it. "The chosen choice" becomes the pick's own name.
- Remove the generic headings "This rule", "The game", "More", and the phrase "words with values in them".
- One setting, one place: "How a turn ends" is in Turn comfort and again in every move. Every dropdown gets a label.
- Files: `workshop/PickFrom.tsx`, `PickParts.tsx`, `sentence/slotTypes.ts`, `sentence/env.ts`, `sentence/words.ts`.

### 4. Name the steps designers think in (S to M)

- "Deal", "Draw" and "Discard" appear in the step menu. They are the existing Move step with its blanks filled in, not new engine commands.
- Do the same for the board-game verbs the examples use most (place a piece, capture, slide). Take the list from the examples, not from imagination.
- Files: `workshop/sentence/defaults.ts`.

### 5. Decks and pieces from a list (S)

- "Numbers from … to …" and "one of each of these" when making a deck or a set of pieces.
- Paste: drop the header row when asked, and say before replacing columns.
- Files: `workshop/sheet/presets.ts`, `sheet/SheetBits.tsx`, `sheet/PieceSheet.tsx`.

### 6. Game end says what it counts (S)

- The chosen option shows as chosen.
- "Most" and "Fewest" say most or fewest of what, and let the designer pick it.
- Files: `workshop/blocks/GameEnd.tsx`, `blocks/mech/end.ts`, `winner.ts`, `points.ts`.

### 7. A way to build worked-out values (L, and the real risk)

108 of the 157 gaps are here. Scores, legal targets, costs and "which spaces can this piece reach" are today typed as rule text. Nothing in items 2 to 6 touches this, and without it only the simplest games pass the gate.

It needs a design before any code. The design has to answer:

- How a designer builds "the spaces next to this one that are empty", "the number of my pieces in this row", "the cheapest route from here to there" by picking, not typing.
- How those are named and reused, so a value built once appears in later menus under its own name (item 3).
- Which shapes the builder will offer. Take them from the 157 real cases, grouped by shape. A first look suggests most are one of: filter a list of things by a test, count or add up over a list, pick the first or best of a list, look along a line on a board, look up a space by row and column.
- What happens to a shape that fits none of them: add a block, or drop the feature.

Run `/ui-design` on this (ux and frontend), with the 157 cases as the input.

### 8. Where choices come from (M)

18 of 70 pick sources are typed. Most are "the pieces/spaces that pass a test", so this falls out of item 7. Do it straight after.

### 9. Saving (S)

- A plain Save, and the save state always visible. "Save and play" stays as the second button.
- Leaving with unsaved work warns.

### 10. The gate as a test (M)

- One build script per example, driven through the browser, kept in the repo and run before a builder change is called done.
- After each of items 2 to 8, a cold walkthrough by a cheap agent with a fresh game it has not seen, written up the same way as the first one.

### 11. Put the MCP server behind the UI (S)

- No new MCP work until the gate passes for at least the first five rungs.
- The MCP tools and the builder should make the same definition for the same game. Where the MCP can do something the UI cannot, that is a UI gap to list, not an MCP feature.

## What to delete along the way

In line with the standing rule to reduce, not add:

- The second copies of the turn-end and "are you sure?" settings on each move.
- Generic menu groups once item 3 lands.
- Any engine word no example needs once all 20 are rebuilt through the UI. Count uses after the rebuild; unused words go.
- Fine-tune as a place designers are sent. It can stay as an owner's tool, hidden by default.

## How I would run it

| Step | Who | Why |
|---|---|---|
| Items 1, 2, 5, 6, 9 | Sonnet | Small, well-bounded, files already named |
| Item 3 plan | Opus | One naming model for every menu; get it right once |
| Item 3, 4 build | Sonnet | Follows the plan |
| Item 7 design | Opus, via `/ui-design` | The hard design problem; decides whether "every game" is reachable |
| Item 7, 8 build | Sonnet, with Opus review | Large but mechanical once the shapes are fixed |
| Cold walkthroughs after each item | Haiku | Cheap, and must not know the code |
| Architect and ally review at the end | Opus | Required by the repo workflow |

Items 1 to 6 and 9 are worth doing whatever is decided about item 7. They would get High Card, Pig and Crazy Eights through the gate, and they fix what the owner saw. Item 7 is the expensive part and the one to think about.

## Decisions for the owner

1. **Is any typed formula acceptable?** "Every game through the UI" could mean no typing at all, or it could allow a designer to type a sum such as `rent × 2 + 1` in a number box while everything structural is picked. I recommend allowing typed arithmetic and nothing else: it is what a spreadsheet user already knows, and it removes a large share of item 7.
2. **Blank or kits?** I recommend both: a truly empty "Blank", plus the three kits clearly named.
3. **Should the text view of rules stay?** I recommend keeping it for the owner and for the MCP, out of the designer's way, and never as the answer to "how do I build this".
4. **What if an example cannot be rebuilt?** I recommend removing the engine feature and the example over keeping a JSON-only path.

## What is not known

- How many of the 157 fall into the five shapes in item 7. That is a guess from reading examples, not a count.
- What the builder cannot *build* as opposed to *show*. Only the gate will tell.
- Anything past step 23 of the walkthrough: hands, dealing, drawing, discarding and scoring were never reached, so there are problems there not yet seen.
- Board-game building. The walkthrough was a card game. Boards, spaces and movement were not tried cold at all.
- Whether the three suspected bugs in item 1 are real.
- Screen readers and browsers other than Chromium remain unchecked, as before.

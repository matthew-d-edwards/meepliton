# The object model: objects, properties, rulesets, events

**Status:** Built as the Studio (`apps/frontend/src/platform/designer/studio/`), which replaced the Workshop and its "questions and mechanic blocks". The made-up games that prove each mechanism are `studio/mechanisms.test.ts` and `studio/built.test.ts`, pinned in `studio/__built__/` and played by `src/Meepliton.Tests/Engine/StudioMechanismsTests.cs` and `StudioGamesTests.cs`. How to use it: `docs/designer-guide.md`.

**Added since this draft (all general, each used by two unrelated games):** teams (`partners sit opposite`, "my partner"), a filter on "the player with the most…", "the biggest group of" spaces that match, a cost written on a link of a drawn map, a stage where anyone acts in any order.
**Date:** 2026-12-23
**Background:** `docs/specs/object-model-review.md` (what the 29 existing games use), `docs/ui-plans/designer-journey-coin-or-power-run-1.md` (where today's editor stops without questions).

## The model

A game is made of **objects**. Every object has the same three parts.

| Part | What it is | Examples |
|---|---|---|
| **Properties** | Values the object has. The designer names them and picks a type. | A card's Cost, Coins, Power. A player's Points. A pile's count. The game's Round. |
| **Methods** | Things that can be done with the object. Each runs a ruleset. | A card's "Spend" and "Play". A die's "Roll". The game's "End turn". |
| **Events** | Things the object listens for. Each runs a ruleset. | Clicked. Dropped on. Something arrived. A property changed. Turn started. |

The loop that connects them:

```
event fires on an object  →  its ruleset runs  →  rules change properties, move objects, raise events
        ↑                                                              │
        └──────────── a changed property or a raised event fires ──────┘
```

A method, an event handler and a "rule" are the same thing: a ruleset attached to an object. A player triggers a method; the game triggers an event.

### Objects

| Kind | Notes |
|---|---|
| Game | One. Holds shared properties (whose turn, round) and game-wide events (start, turn ended). |
| Player | One per seat. Holds per-player properties (score, coins this turn). |
| Piece | A card, tile, pawn, token, die. Defined by a **kind** (a table: one row per piece, one column per property). No presets: no assumed deck, suits or ranks. |
| Place | Where pieces are: a pile, hand, row, area, a space on a board. Shared or one per player; who can see it. A board is a set of places with neighbours. |

### Properties

| Sort | Meaning | Changes in play? |
|---|---|---|
| Fixed | Typed into the piece table. | No |
| Changing | Has a starting value; rules set it. | Yes |
| Worked out | A ruleset that gives back a value (see below). | Recalculated |

Types: number, text, yes/no, one of a list the designer types (e.g. Power: "Gain 2 points", "Draw a card", "None"), a player, a piece, a place.

Every object also has a few built-in properties: a place's count, top piece and pieces; a piece's place and owner; a die's face; the game's current player.

### Rulesets and rules

A **ruleset** is a named, ordered list of **rules**. A rule is one line:

> [If *condition*] → *what happens*

"What happens" is one of:

| Statement | Meaning |
|---|---|
| Set | Change a property: set to, add, subtract. |
| Move | Move a piece (or pieces) to a place. Includes shuffle and roll as ways of arranging. |
| Raise | Fire a named event on an object. |
| Run | Run another ruleset. |
| End | End the turn, or end the game with a stated winner. |

A rule can also carry one of three **exits**:

| Exit | Meaning |
|---|---|
| Stop | Leave this ruleset now. Changes so far are kept. Rules below do not run. |
| Refuse *(reason)* | Cancel the whole action, wherever this is called from. Nothing changes; the player sees the reason. |
| Give back *(value)* | For a ruleset that answers a question. The first rule that matches gives the answer. |

One control block: **For each** *(objects in a set)* → run the rules inside for each one.

No nested if/else. An "else" is the next rule down after a rule that Stops. A "switch" is several rules testing the same property; the editor offers one line per value of a list property.

**Wait for a player** (ask someone to choose, then continue) is part of the model but second stage. Until then a choice is made by the player picking the object their method is on.

### Conditions and what the dropdowns offer

A condition compares a property with a value or another property (`=`, `≠`, `<`, `≥`, "is one of"), or asks about a set ("any", "none", "how many").

Dropdowns offer only what is in reach of the object the ruleset sits on:

- **this** object and its properties
- **me**: the player acting, and their properties and places
- **the game** and its properties
- the **place** this piece is in; for an event, **what arrived / what changed**
- named places and piece kinds, for Move and For each

## Worked example 1: a card that is money or an action

Piece kind **Item**, 12 rows. Columns: Name (text), Cost (number), Coins (number), Power (list: Gain 2 points / Draw a card / None).
Places: Draw pile (shared, hidden), Discard (shared), Hand (each player, only they see).
Player properties: Points (0), Coins this turn (0).

**Item · method "Spend"** (who: the player whose turn it is, on a card in their Hand)
1. Add this card's Coins to my Coins this turn.
2. Move this card to Discard.

**Item · method "Play"** (same who)
1. If my Coins this turn < this card's Cost → Refuse "Needs more coins".
2. Subtract this card's Cost from my Coins this turn.
3. Move this card to Discard.
4. If this card's Power is "Gain 2 points" → add 2 to my Points.
5. If this card's Power is "Draw a card" → move the top of Draw pile to my Hand.

**Game · method "End turn"** (a button)
1. Set my Coins this turn to 0.
2. If Draw pile's count > 0 → move the top of Draw pile to my Hand.
3. Run "After a turn".

**Game · event "Game starts"**
1. Shuffle Draw pile.
2. For each player → move 3 from the top of Draw pile to their Hand.

## Worked example 2: ending the game

**Game · ruleset "After a turn"**
1. If any player's Points ≥ 20 → End the game, that player wins. Stop.
2. If Draw pile's count = 0 → End the game, the player with the most Points wins. Stop.
3. Set the game's current player to the next player.

Each ending states its own winner on the same line. The order of the lines is the order of the checks. Line 3 is the "otherwise". A round-based game replaces line 3 with "move every Worker to its owner's place; add 1 to Round".

## What the engine needs

The engine already stores a game as pieces with properties, places, values, actions with refusals, and rules triggered by acted / moved / changed / turn events. Rules are already a tree of set, move, if, for-each. To be checked against the code before building:

| Need | Engine today | Change |
|---|---|---|
| Properties with types on a piece kind | Props exist; the editor's columns are untyped text | Editor, plus type checks |
| Changing and worked-out properties on a piece or place | Only on the game and on players | **Engine change** |
| Methods defined on a piece kind | Actions are game-level and take the piece as a parameter | Mapping in the editor; no engine change expected |
| Named rulesets that rules can run | Functions exist; rule-to-rule calls to be checked | Possibly small |
| Raise a designer-named event | To be checked | Possibly small |
| Stop / Refuse / Give back | Refuse exists (`require`); the others to be checked | Possibly small |
| Wait for a player mid-ruleset | Not in the basic model | Second stage |

## What happens to today's editor

| Keep | Rework | Remove |
|---|---|---|
| The engine and its checks | Piece table: typed columns, list values | Question prompts as the way in |
| The free table layout | Every object shows Properties / Methods / Events | Mechanic blocks (draw, play, keep, fill, rounds…) |
| Try it, the stuck check, refusal reasons | The step editor becomes the flat ruleset editor | Presets (standard deck, 21/17) |
| "Players can… / When…" on a thing (becomes Methods / Events) | Dropdowns limited to what is in reach | Name-guessing ("hand", "score") |

The nine games built so far would be rebuilt in this model as the test, not migrated.

## Where today's editor stops (measured)

A newcomer built example 1 with no questions. Result:

| Part | Result |
|---|---|
| Piece kind with four columns, 12 rows pasted | Built. Columns are untyped text; Power cannot be a list. |
| Draw pile, Hand | Built. |
| Deal 3 to each player | Not buildable: no "for each player", no Hand as a destination. |
| Points, Coins this turn | Not reached. |
| Spend, Play | Not buildable: the thing's menu offers only "Move … to…" and "A button"; the card's own properties are not offered. |
| End turn, game end | Not reached. |

So the basic parts, used directly, cannot yet build a one-page card game. That is the gap this model is meant to close.

## Open questions for the owner

1. **Worked-out properties without formulas.** A "give back" ruleset covers totals and yes/no. Is that acceptable for something like "longest connected road", or is a small set of ready-made calculations (count, sum, highest, connected group) needed alongside?
2. **Legal targets on a board.** "Which spaces may this piece go to" is a worked-out set. Describe it with rules, paint it, or both?
3. **Choosing between a card's methods in play.** Click the card and pick from its methods, or drag to different places?
4. **Starting from blank.** With no questions, does a new designer need a few starter objects (a pile, a hand, a turn button), offered as ordinary objects they can open and change?
5. **How much of the current Workshop to keep running** while this is built: replace in place, or build beside it and switch.

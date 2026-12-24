# Architect review 2: Studio after Stages 3 and 4

## Verdict

1. Not ready for Stage 5. Nine defects must be fixed first. Three destroy the designer's work without a word (1, 2, 3).
2. The model still holds: a worked-out value reads back as written on 15,214 random cases, and the pinned games play.
3. Stages 3 and 4 added three parallel paths: calculations beside values, four ways to ask about a set, and boards beside places. Merge them before Stage 5.
4. **3,400 lines is not reachable without removing features. About 3,730 is.**

**Baseline at 17c1286:** Studio frontend tests 153 passed. `StudioGames`, `WorkedOutOnThings` and `StartOnASpace` tests 50 passed. I did not run the full suites or a browser.

**How I checked.** "Ran" means I saw it fail, in a scratch copy using Studio's own functions and components with the real engine. "Read" means code only. `S/` is `apps/frontend/src/platform/designer/studio/`, `E/` is `src/Meepliton.Engine/`.

## 1. Defects

### Must fix

**1. Editing the words of a worked-out list erases how it is worked out (ran).**
- Tally, Player, Standing: add the value "Poor", or rename "Weak". The three "give back" lines are gone and the value is nothing.
- `withValues` always passes `start` (`S/model/objects.ts:620`), and `updateProperty` turns any `start` on a worked-out value into its new formula (`:458`).
- Fix: in `withValues`, leave `start` out when the property has `worked`.

**2. Changing a method's "from" deletes its "to a space" and everything asked of it (ran).**
- Gem Dash, Leap: change "from" to Pouch. The "to" and its rule are gone, the Move line still says "the chosen space", and the game no longer loads (`Unknown name 'target'`).
- `setFrom` writes a list with only the first pick (`S/model/objects.ts:820`).
- Fix: keep the other picks: `params: [{ ...first, from }, ...rest]`. If the tests use the piece's own square and the new place is not that board, refuse with "Still used by".

**3. A two-digit number is applied after its first digit, and what that destroys stays destroyed (ran).**
- Board rows 5, type 10: it becomes 1 row, then 10. All four Mud squares are lost and five of six Gems land on one square.
- "Random from 5 to …", type 20: becomes "from 2 to 20".
- Players, most 4, type 12: goes through 1, so the fewest becomes 1 and the start squares of seats 2 to 4 are reset (read; the reset itself ran).
- `NumberInput` commits on each key (`S/Pick.tsx:108-111`); `Board.tsx:94`, `ObjectPanel.tsx:265` and `RulesetEditor.tsx:311-313` depend on it.
- Fix: `NumberInput` commits on Enter or on leaving the field. One change covers all three.

**4. "Worked out from itself" is reported for values that are not (ran).**
- Pile "Points" = the total of the Cards' Points is refused, though the cards' Points are typed in. So is a space's Value = total of the Gems' Value, a player's Total = my Hand's Total, and a Card's Strength = total of the Tokens' Strength. Same names are the normal case.
- `E/Validation/Binder.cs`: `x.points` counts as every holder's `points`, including the one being worked out. The player check just above it has the same gap for places.
- Fix: add the edge only where the holder is certain (`self.x`, `pile.x`, `me.hand.x`). The existing limit of 64 nested calls stops the rest. Tried: all four load, and `pile.points = pile.points + 1` is still refused. A loop through "each card" is then found only in play, so Studio should also check it, since it knows every kind.

**5. A public value worked out from hidden pieces shows others a false number (ran).**
- Tally with "everyone sees", which is the default: player 2 sees player 1's Hand total 0, Reds 0, Standing Weak, Cards left 0. The truth is 8, 2, Fair, 3. The rules use the true values.
- With "Card anywhere where Points > …" the value is blank for every viewer while any card is hidden: nothing is compared with a number.
- This is the documented behaviour (format 37) and it leaks nothing. But a wrong number is worse than none.
- Fix in the engine: when a look reads a piece its viewer cannot see, the value is unknown and is left out of the view. `Derive` and `Projection.Derived` are the two places. This changes 37 and one test. How many pieces a place holds stays known.

**6. A piece's "space" breaks once the piece has left the board (ran).**
- Pawn "Crowd" = this Pawn's space's count. Move the Pawn to a Pouch, then use Crowd: `Rule error: Expected a list or zone, not nothing`.
- `S/model/reach.ts:64-65` picks `spaceOf` or `placeOf` from where the kind starts.
- Fix: always `placeOf`. The branch goes.

**7. Moving "to" to another board keeps tests on properties that board lacks (ran).**
- Step to Field, "the chosen space's Mud is no". Change to board Sea: the line reads "the chosen space's mud is no", there is no problem listed, and Step is never offered.
- `S/model/objects.ts:806`. Fix: refuse with "Still used by" when a test names a property the new board has not got.

**8. In a big game, worked-out values go blank without a message (ran).**
- One "how many Cards anywhere have more Points than this Card": right at 80 cards; at 100, 22 are blank; at 120, 55 are.
- One view shares 100,000 steps, and `Projection.Shown` turns the limit into nothing (`E/Runtime/Projection.cs:254-263`).
- Fix: report the limit as a problem in Try it. Do not raise it.

**9. An unfinished "where" is counted without its filter and the line is not marked (ran).**
- Reds = how many Cards in my Hand, "+ where", nothing chosen: the value counts every card. The bar at the top says unfinished, the line does not.
- `RulesetEditor.tsx:24, 52` use `ready`; `StudioPage` uses `unfinished`. Fix: one function for both (Reduction 5).

### Should fix

- **"Exactly 2 squares away" includes diagonals** (ran; in Gem Dash run 2 a diagonal Leap was accepted until a second test was added). Distance counts steps along sides. Say "exactly 2 steps away".
- **An operator that is not offered survives** (ran). "count > 1" changed to the distance reads "is > 1 squares away" and shows no choice. `keeping` must ask with `far` (`reach.ts:188`).
- **"Built in: top piece" is not true for rules** (read). Only Move offers the top; its properties cannot be read. Tally's "Top points" is really the highest, which is the same only because each card must beat the last.
- **"This Pawn's owner" is listed twice** on a worked-out property (ran; `reach.ts:40, 66`).
- **Typing 0 after "the chosen space's count ="** turns the row into "has no pieces", with no number slot (ran; `isEmptyTest`). Drop that special reading.
- **Fewer players, then more, loses start squares** (ran). Keep the extra entries in `at`; the engine ignores them.
- **Changing the type of an unused worked-out property resets it** without asking (ran).
- **Still open from review 1:** a draft's references are invisible to "Still used by", and any edit that rewrites a ruleset drops its unfinished lines (read).
- **Stage 4 is not complete against the plan** (read). Studio has no reveal or turn face down, no "who sees it" on places and pieces, and no way to take a player out.

### Tried and sound

- Painted offsets, straight, diagonal and next-to write and read back exactly.
- "Has no ⟨kind⟩" is per kind and works for players' own pieces.
- Start squares are right at 2, 3 and 4 seats, by seat.
- A value only its player sees is absent from the others' views.
- Rename and "Still used by" follow worked-out values. A set test with no filter is complete.

## 2. Additive smells

| # | Parallel path | Merge into | Lines |
|---|---|---|---|
| A | **A calculation is a kind of line** (`calc`) that hides its set in a fake condition (`lines.ts:51, 114-116`), with its own editor branch, "Worked out by" switch and finished rules. Set cannot use it, so "Set Score to the total of…" is impossible. | A kind of **value**. Set, a comparison, give back and random all fill one value slot. "A calculation" is then just "Otherwise give back ⟨value⟩". | −60 |
| B | **`give` is a second If line** (`lines.ts:53`), branched in the editor, sentence, edits and reader. Review 1 asked for one outcome on the If line. | An If line whose outcome is "give back". | −25 |
| C | **Four entries for one test.** "Field has no Gem", "the number of Gems on Field", "no …" and "how many …" write the same rule. Also "Field's count". | Choose the **set** first ("Gems on Field"), then "any / none / how many". The same set menu serves tests, calculations and For each. | −55 |
| D | **A board is a place, with exceptions.** 55 checks for a board in 8 files, and 19 direct reads of `def.zones`. | One place record that says what it holds, its properties and whether it has spaces. | in E |
| E | **What a name means is written five times:** `reach`, `sayPath`, `kindOfRoot` / `ofPieces` / `spaceRoot`, `propFor`, and `walk`'s own table. | One table: name → what it stands for, its kind, its word. All five read it. | −130 |
| F | **"To a space where…" has its own editor** (`SpaceEditor`), its own ref and its own summary. | The ruleset editor with one line. | −30 |
| G | **Property controls exist twice:** the table row and `workedRow` (type, on the table, who sees it, name, delete). | One row; "worked out" fills the "Starts at" cell. | −35 |
| H | **"A property as words" is built three times:** card face, square label (`look`), board editor (`said`). Steps in words twice (`sayStep`, `Board.tsx:45`). | One function each. | −30 |

**Good:** worked-out is a way to fill a property, not a second property system. Space tests are rows in the one slot table. Give back uses the same ruleset editor, though with branches.

## 3. Reduction plan

Today: 4,202 lines without tests and CSS (3,065 before Stage 3). Characters grew more, 173,000 to 246,000, and 137 lines are over 160 characters. **Measure characters too:** joining lines is not a reduction.

Safest first. Estimates are net and rough.

| Step | What | Lines | Proof |
|---|---|---|---|
| 1 | H, and small copies: `blank` in `Board.tsx`, thin wrappers (`linesOf`, `setRuleset`, `rulesetName`) | −40 | Pinned games unchanged |
| 2 | `isEmptyTest`, the `spaceOf` branch, the double owner | −10 | Reach tests |
| 3 | F: one editor for "to a space" | −30 | Editor test |
| 4 | G: one property row | −35 | Page test, one walkthrough |
| 5 | One "what is unfinished" answer in place of `filled`, `tested`, `ready`, `written`, `unfinished`; one `raw` line kind | −30 | Lines tests |
| 6 | One naming form (`NewName`, `AddForm`, `NameEvent`, `MethodForm`); one way to add an event | −50 | Editor test |
| 7 | B: give back as an outcome | −25 | Tally unchanged |
| 8 | A: calculations as values | −60 | Tally unchanged, plus one Set that uses a total |
| 9 | C: the set comes first | −55 | Gem Dash unchanged, one walkthrough |
| 10 | D and E: one place record, one table of names | −130 | Everything |
| 11 | Named events as rulesets with listeners; one path for fixed and changing properties | −45 | Events and objects tests |

- Sum −510; the fixes in section 1 add about 40. **Result: about 3,730.**
- To reach 3,400, features would have to go. The candidates (paste rows, changing types and list words later, "Still used by") are ones every newcomer used or will need.
- Do steps 1 to 9 before Stage 5. Do 10 before adding any new name or place sort.

## 4. Engine

**Sound**
- Determinism: nothing is stored, chance is refused in `compute`, and the per-look cache lives only while a table is drawn.
- Leaks: I found none. A piece the viewer cannot see reads as nothing, and an owner-only value is left out.
- Assigning one, or listening to it, is refused at load.

**Change**
- Cycles (defect 4), unknown instead of false (5), and the step limit (8).
- `Interpreter.Derive` and `Projection.Derived` both set up `player` / `self`. Keep the first; the projection then also uses its cache.
- In rules there is no cache, so one value that goes through all cards, asked of every card, grows with the square of the cards. Leave it until a game hits it.

**`items[].at`: right idea, wrong neighbour.**
- Where each piece starts belongs on the piece, by seat. Keep it.
- The set's `zone: "field@0,0"` is a dummy: Studio writes it for every board (`objects.ts:359`, `boards.ts:66`). A seat with no entry silently lands on that corner.
- Let `zone` name the board and require `at` for each piece and seat. Make `at` always a list; today it is a text or a list in the type, and always a list once normalised.

**Remove:** the space key in `zone`, once the above is done. `placeOf`, `stateLabels` and `at` stay.

## 5. Words

One rule: the word depends on who is meant, never on which editor is open.

| Meant | Today | Use everywhere |
|---|---|---|
| The player doing the method | me / my | **me / my** |
| Whose turn it is, in an event | the current player, the game's current player | **the current player** |
| The player a worked-out value belongs to | me / my | **this player / this player's** |
| The player an event is about | this player | **this player** |
| The one a For each is on | that player, each Gem | **each player / each Gem** ("each player's Hand") |
| The one a filter asks about | they / their, one Card's | **its / their**, after "where" ("where its Colour is Red") |
| The mover, before a piece is put somewhere | the mover | **the current player** if only they can move; else keep |
| How many are in a place | Hand's count, the number of Cards in Hand | **the number of Cards in Hand** |
| Distance | squares away, steps | **steps away** |
| Who sees it | everyone sees / everyone; only that player sees / only its player | **everyone / only its player / nobody** |

**Left and right look the same** because both lists hold everything in reach.
- Leave the right side empty and unopened until the left is chosen, and show the operator between them.
- Name them for their job: "What is tested" and "Compared with". Today the right one is only "Value".
- On the right, put typed values and list words first, then the same object's properties, then the rest.

## 6. Ready for Stage 5?

The five most likely gaps, each a general concept:

1. **A piece as something you can point to.** The top or bottom piece of a place, the piece with the most of a property, the piece on a given space. Then read its properties, move it or remember it. Today only Move knows "the top". *Tricks (the card led, the winning card), market, blackjack.*
2. **Remembering a player, piece or place.** A property can only be a number, text, yes/no or list, though the engine and the model have the other three. *Who played this card, who bid highest, who leads.*
3. **Choosing a player by a rule.** "The player with the most ⟨property⟩" is only offered as a winner. It should be a value, so it can be set as the current player. With it: skipping or taking out a player. *Auction, tricks, shedding.*
4. **Spaces related to other spaces, not only to the moving piece.** The spaces next to the chosen one, the one between, the line up to the first piece, and "forward" for each seat. *Capture, tile-laying, sliding.*
5. **Asking a player for a choice or a number.** A method takes one piece and perhaps one space. It cannot take a typed number, a second piece or another player's answer. *Bids, picking several cards, dealer choices.*

Close behind: a filter has room for only one test ("Red **and** over 3"), and For each cannot hold another For each. Both limit set collection.

**Order:** defects 1 to 9, reductions 1 to 9, a cold walkthrough, then gaps 1 to 3 (each is one new choice in the value slot once calculations are values), then reduction 10, then 4 and 5.

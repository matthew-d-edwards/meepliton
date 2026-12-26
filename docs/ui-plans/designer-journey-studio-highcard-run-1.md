# Walkthrough: "High Card 1" from Blank

- Tester: AI agent (Claude Haiku 5.5), run 1, driving headless Chromium through Playwright at 1400x900. No source, docs, specs or earlier findings were read.
- Account: matt@dev.local (the Workshop account, not the lobby admin view).
- Game id: `0bfc9f72-f3d8-4798-a3c3-500589c53a51` (route `/designer/0bfc9f72-f3d8-4798-a3c3-500589c53a51`).
- Screenshot folder: `/tmp/claude-0/s/893675177782/scratchpad/cw64/keep/` (69 files, numbered in order).
- Scripts: `/tmp/claude-0/s/893675177782/scratchpad/cw64/`.

## Outcome

Not finished: stuck at the scoring step (If this Card's number is higher than the top card of the Pile, add it to my Points). Caveats: the deal step was never built, so "Try it" only ever reports "This game looks stuck: nobody can move"; no winner is shown. The rest of the game is partly built (places, Card piece kind with numbers 1-12, Play method with an unconditional Add, Points property, Harbour theme, Table view with one part moved). I stopped after four genuinely different tries on the scoring step, as the brief allows.

## Effort

- About 75 deliberate clicks or fills across 63 browser runs, about 16 minutes of wall-clock time (15:17 to 15:33 UTC).
- About 18 of those were my scripting mistakes (see the last section). App-caused stalls were the conditional-scoring step and the header title.

## Stumbles, in order

1. **Lobby, "DESIGN A GAME".** Doing: click the button in the lobby. Saw (screenshot 03-error): the element did not respond to a button selector or a text selector. Expected: a button. Tries: 3 (scripting). A click on its on-screen position opened the Game designer, which lists "NEW GAME" top right. Counted as a scripting issue, not an app problem.
2. **NEW GAME.** Saw the dialog "New game", Name box, Players "2 — 4". Expected: a name and a player range. Set the max to 3 for this game. Easy.
3. **Editor opens.** Saw "← Games", "High Card 1", "Saved", Undo/Redo, Table, "Hide Try it"; left column "Game / Player / STAGES + Stage / Play / PIECES + Piece kind / PLACES + Place"; "Try it" panel "Your turn", "NO MOVES YET". Expected: a clear way to start. Fine, but the game title "High Card 1" is a plain text box in the header that looks like the form inputs below it.
4. **+ Piece kind.** Doing: add a piece kind "Card". Saw the form "Piece kind name", "Starts in" with options "choose…" and "New place…" only. Expected: an existing place to pick, or a plain hint that places come first. Tries: 1 (opened the dropdown, backed out, created places first). Order is not explained anywhere on screen.
5. **+ Place (Deck).** Saw "Place name", "How many: one, shared / one for each player", "Laid out: stacked, no spaces … spaces I link myself", "Who sees the pieces: everyone / only its player / nobody", then ADD below the fold. Chose nobody for the Deck; the Try it panel then showed "Deck: empty". Expected: ADD visible. It is in the left column and needs scrolling. Easy once found.
6. **+ Place (Pile, Hand).** Pile: defaults (one, shared, stacked, everyone) worked. Hand: picked "one for each player" and "only its player". Saw afterwards in the saved Hand place: "Laid out … overlapping, no spaces" selected, although I did not choose that. Expected: stacked stays. I cannot tell from the screen what changed it. Recorded as observed.
7. **Piece kind Card, Starts in Deck.** Saw "How many 0". Typed 12. Try it then showed "DECK (12)". Expected: 12 cards. Easy.
8. **New property "number".** Saw Type "number", Filled in "typed for each piece", ADD. After ADD, a table of 12 rows with number boxes all showing "0", a "from / to" range on the property, and "+ Piece" / "Paste rows" buttons. Expected: a quick way to type 1 to 12. I typed each box (Paste rows was not tried). The range row appears with no explanation.
9. **Its face shows.** Saw "number as a badge in the middle" already set, with "Show something more" and "Back to the usual face". Expected: the card face to show its number. It does, as a badge. Easy.
10. **New method "Play".** Saw "players do this with a Card from [choose a place]". Chose Hand, ADD. Saw "▾ Play  Turn stays  + End the turn", "choose a Card from Hand / one I choose", "+ ask for…", "ask to confirm", "+ new line". Expected: exactly that. Easy.
11. **Try it after Play.** Saw "This game looks stuck: nobody can move. Tell whoever made the game so they can fix it. Play: nothing to choose". Expected: a pointer to what is missing (the deal). Nothing points to the Game page's "Events — When — Game starts", which is where dealing would go. Not built.
12. **+ new line menu.** Saw "If…, Refuse… (checked first), Set, Add, Subtract, Move, Show, Shuffle, Run, Raise, End the turn, End the game, For each" with no explanation of any entry. Chose If….
13. **If line.** Saw "If [choose…] [=] → [then…] [then stop] [+ otherwise] [+ otherwise if]" and "Needs what to test". The hint text changes with each missing part ("Needs a value", "Needs which ones", "Needs what happens", "Needs what to change"). Helpful.
14. **If test, left side.** Saw the menu groups This Card / The game / Players / Pieces / Places / New. Chose "this Card's number". Easy.
15. **If operator and right side.** Chose ">" then right "more…" then "a Card's number". Saw "the top one in… [choose…] + where [a Card's number] → then…" and "Needs which ones". Expected: a single "the top card of the Pile" choice. There is none. The "+ where" with a leftover "a Card's number" is not explained. Tries: 2 (this one plus the earlier attempt to see if "where" could be removed; no removal control was found).
16. **Place for the top card.** Chose "Card in Pile" from "Card anywhere / Card in my Hand / Card in Deck / Card in Pile". Saw "Needs what happens". Easy to read.
17. **then… Add.** Chose "Add". Saw "→ Add … to [choose…] × [then also…]" and "+ and / + or". The amount and target dropdowns were not clearly labelled; the target dropdown offered only "my Points / New player property… / New game property…" and "this Card's number" was not in its list. I could not tell which dropdown was the amount. Tries: 3 (set target by position, then amount, then target again). Each try changed the line in a different way; "to my Points" appeared on a second row.
18. **Standalone Add (for contrast).** Put "Add" on its own line with "+ new line → Add". Saw "Add … to [choose…]", then set the amount to "this Card's number" and saw the sentence "Add this Card's number to my Points" (screenshot 54). This works, but it runs unconditionally, so it does not express "only if higher".
19. **Rebuilt If, fourth try.** New If: this Card's number > the top one in … + Card in Pile. Choosing the place reset the right operand to "choose…" ("Needs a value", screenshot 56-57). Expected: the right operand to stay. Stopped here (four different tries on this step). Deleted the broken If (screenshot 58). The saved Play method now has only the unconditional "Add this Card's number to my Points".
20. **Player page, Points.** Saw "New property", Type number, "Starts at 0", ADD. Added Points; it shows as a table row with "On the table: a number" and "Who sees it: everyone", and "Points: 0" appears on each player in Try it. Easy.
21. **Game page, Look.** Clicked "Harbour". Saw the table, panels, pieces and back colours change at once; Typeface "Rounded", Table surface "Linen", Back pattern "Dots", red card backs with the Deck at 12. Easy and pleasant.
22. **Table view.** Clicked "Table". Saw "Players 3" with Player 2 and Player 3 seats and parts "Moves", "Other players", "Deck", "Pile", "You", "Hand (mine)", "Log", plus the hint "Drag or press a part to move it; drag its corner or use the arrow keys." After dragging the Pile, the Pile's toolbar appeared: "← ↑ ↓ → Narrower Wider Shorter Taller Done". Clicked Done. On the next open the Players selector read "2" and Player 3 was gone. I did not change Players; cause unknown. Moving one part was easy.

## The 5 worst problems

1. **Conditional scoring cannot be built as I read it.** Comparing with the top card of the Pile gives "the top one in… [place] + where [a Card's number]", and the Add inside the If shows its amount and target in unlabelled dropdowns; the same Add works only as a standalone line (steps 15-19).
2. **The game title is a plain text box in the header.** The header "High Card 1" box looks like the form fields. Typing into the wrong field renamed the game to "Pile" and saved it with no confirmation (I fixed it by retyping; see the scripting section).
3. **"Try it" says "This game looks stuck: nobody can move" with no pointer to the missing step.** The deal is not built, and nothing says the Game page's "Game starts" event is where it goes (step 11).
4. **Build order is forced and unexplained.** A piece kind's "Starts in" offers only "New place…" until places exist (step 4).
5. **Silent or unexplained changes.** The Hand place's "Laid out" read "overlapping, no spaces" after I chose "one for each player" (step 6), and the Table's Players count went from 3 to 2 without my changing it (step 22). Long unlabelled menus ("+ new line": Refuse…, Raise, For each) add to the guessing (step 12).

## What was easy

- NEW GAME dialog (name plus player range).
- Creating Deck, Pile and Hand places once the form was found (visibility settings are plain).
- Card piece kind: starts in Deck, "How many" typed to 12, number property per piece.
- The card face showing the number automatically as a badge.
- Method "Play" from Hand with "one I choose", and the sentence-style line "Add this Card's number to my Points".
- The "Needs …" hints under each unfinished line.
- Player property Points (starts at 0).
- Look: Harbour applied in one click, with the table, pieces and backs all updating.
- Table view: drag a part, then use the small toolbar and Done.

## Scripting mistakes (not app problems)

- Lobby "DESIGN A GAME" is not a button; button and text selectors timed out (run 03). Clicking by on-screen position worked.
- One run started without navigating (about:blank), so the dialog was not there (run 03b).
- "+ Place" clicked at the wrong height, because the piece form was open in the earlier layout (run 09).
- A name helper typed "Pile" into the header title, renaming the game; restored to "High Card 1" (runs 14-15). Helper fixed afterwards to skip the header.
- Case-sensitive match on "ADD" missed the button (run 14b).
- Mouse-wheel scroll changed the left column's position, so later clicks landed on the wrong radio ("square grid") (run 13).
- "12" typed into the property name box and "number" into the method name box (run 18).
- The first numbers pass counted the property's "from" box as a row, so every value was one too high (run 21, fixed in run 22).
- A select helper matched the "Starts in" dropdown (it also offers "Hand") and set it to Hand; it was not saved, and Deck was confirmed on reload (run 24).
- Probe runs that clicked "+ new line → If…" each added a line, leaving three If lines (runs 29-31); removed in runs 32-33.
- Several selectors used a state that had already changed from an earlier run (runs 35, 38, 45, 48, 57, 59); each was a wrong guess, not an app failure.
- Table drag start point missed the Pile once it had moved (run 62); the Hand part entered edit mode and was exited with Done.

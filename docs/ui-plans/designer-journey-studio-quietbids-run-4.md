# Walkthrough: "Quiet Bids" from empty

- Tester: cw91, a Haiku 5.5 agent playing a first-time designer who cannot code. No source, docs or specs were read.
- Account: jan@dev.local
- Game id: 91a43ce5-8ae0-458c-93af-406c74de7906 (name "Quiet Bids 4", 2 to 3 players)
- Screenshot folder: /tmp/claude-0/s/893675177782/scratchpad/cw91/keep/ (numbered; scripts in /tmp/claude-0/s/893675177782/scratchpad/cw91/)

## Outcome

Finished with a winner (Try it, "Game over. Winner: Player 1"), with the caveats below.

Caveats (rules dropped or changed):
- **Hidden bids, then reveal.** Bid is a player property set to "Who sees it: only its player", so nobody else sees it while choosing. Studio has no reveal step, so I added a second player property, "Shown" (everyone sees it). The "everyone has chosen" event copies each player's Bid into Shown, and the resolution reads Shown. The rule holds, but it needed a workaround.
- **Bid above Coins.** The Bid dialog's range is "From 0 to my Coins". Typing 11 for a player with 6 Coins left the field at 6 with "From 0 to 6". I saw no refusal message. I did not try to submit an over-limit value by any other route.
- **End-of-game winner.** I used "whoever has the most Points (ties share)" because the rule does not say what happens on a points tie.
- **Tie on the top bid.** Built as "the only player with the most Shown" gets the Prize and pays. Verified in round 1 (3 / 5 / 5): nobody gained Points or paid Coins.
- Not dropped: Prize values 1 to 5 typed per piece; Deck shuffled at Game starts; Reveal turned face up each round; Prize moved to Discard after resolution; game ends when the Deck is empty.

Final Try it state: Player 1 Coins 6, Points 4; Player 2 Coins 4, Points 2; Player 3 Coins 7, Points 3. This matches the five scripted rounds (R1 tie, R2 P1 bid 4 wins, R3 all 0 tie, R4 P2 bid 6 wins, R5 P3 bid 3 wins). Note that P1's round-5 bid of 2 was placed after my over-limit test.

## Effort

- Clicks: roughly 200 scripted browser actions across about 60 short browser sessions. Scripting mistakes were about 12 of those (listed below).
- Minutes: about 26 (16:37 to 17:03 UTC), most of it on the Bid method and the resolution event.

## Stumbles, in order

1. **Games list → NEW GAME.** Dialog "New game": Name, and two number boxes for players (2 to 4 by default). Expected: fine. Changed the upper bound to 3. Easy.
2. **Player → + property.** Saw "Coins" row with "Starts at 10". Easy. Added "Points" (0) and later "Bid" and "Shown" the same way.
3. **+ Piece kind.** Saw a new piece named "Piece" selected, with "How many 1". Expected a prompt for a name. Created a stray duplicate; deleted it. Saw banner "Deleted Piece · Undo · OK".
4. **Prize → New property of each Prize.** Saw "Prize has no starting place — choose one under Prize" in the Try it error box. Expected the message to point to a place. It did, after I made a Deck place.
5. **Two similar dashed boxes.** On a piece kind, "New property of each Prize" and "New method ... players do this with a Prize" look almost identical. Typing the property name twice ended up in the Methods box ("Worth" typed into "New method", ADD still disabled). Expected: the labels to make the target obvious. Tries: 3.
6. **Worth values.** After ADD, a table "Piece / Worth" with five rows and "5 Prizes have no Worth" appeared. Typing 1 to 5 into the cells was easy.
7. **+ Place.** Creates a place named "Place"; renaming in the top field works. Two stray places had to be renamed or deleted (one became "Reveal").
8. **Play stage → Who acts: "everyone at once".** Good: an "everyone has chosen" event appeared automatically. Chosen-before-play section was not needed.
9. **Method for Bid.** "+ method on Game" from the Play stage jumped to the Game page, where the "New method" box says "a button players can press". Expected: a method on the stage. The method only became a number choice after I added "+ ask for… → a number" on its row. Tries: 4 (first attempt added four duplicate "choose" rows; I deleted the method and rebuilt it).
10. **Number bounds.** The row reads "choose a number from [number…] 1 to [number…] 10". The placeholder "number…" is an unlabelled dropdown; the upper bound needed "my Coins" from a list of about 14 options. Expected a plain "up to Coins" phrase.
11. **Bid hidden.** Player property "Who sees it" → "only its player" worked; Try it hid other players' Bid. Good.
12. **Reveal.** No built-in reveal. I worked around it with Shown (see Outcome).
13. **Resolution lines.** "+ line in everyone has chosen" → Set / Add / Subtract / Move / For each. "Add … to [Which player] ('s Points)" with "the only player with the most Shown" worked and was readable. Sentence previews under each line ("Add Worth of the top Prize of Reveal to …") were very helpful.
14. **For each.** Built as "For each [each player] → line inside". Needed "+ line in For each" inside the block; worked. Setting its value needed a second dropdown ("Value" → "number…") then a number box. Tries: 2.
15. **If / End the game.** "There is, or the number of Prizes in Deck" → "there is no" → "then… End the game" → "Who wins" → "whoever has the most Points (ties share)". Readable once found.
16. **Each round starts.** Added two lines (Move top Prize of Deck to Reveal; Turn the top Prize of Reveal face up). Fine.
17. **Shuffle.** "+ line in Game starts" → Shuffle → place "Deck". Fine.
18. **Try it.** Bid chip opens a dialog "Number 0, From 0 to 10" with − / + and BID / CANCEL. Each seat's bid is hidden from the others. Game over panel lists Coins, Points, Shown and Bid for every player. Clear.
19. **Shown across rounds.** Shown from the previous round stays visible during the next round's choosing (Player 2 showed "Shown: 5" at the start of round 2). Could be read as the current bids. Not labelled as "last round".
20. **Try it reload.** Reloading the designer resets the Try it game (every load started at Round 1, "0 of 3 chosen"). Not a bug by itself, but a designer may lose a playtest on refresh.

## The 5 worst problems

1. **No reveal for hidden choices.** To show bids after everyone chooses I had to copy each Bid into a second public property (Shown). A newcomer would not know this is the normal pattern. Shown also keeps the last round's values visible while the next round is being chosen.
2. **Methods are created in the wrong place and with the wrong default.** "+ method on Game" from the stage view navigates to the Game page; the new method says "a button players can press", and a number choice is hidden behind "+ ask for…" on the method's row.
3. **Unlabelled dropdowns.** "number…", "Value", "What changes", "What turns", "Who wins" and "Which player" carry placeholder options that look like real choices. I could not tell which dropdown was which without trial and error, and it cost four tries on the Bid row and on the For-each value.
4. **Look-alike boxes and stray objects.** "New property of each Prize" and "New method" sit on top of each other with the same look, so typed text went to the wrong box. "+ Piece kind" and "+ Place" each create a named-"Piece"/"Place" item immediately; leftovers need Delete and an Undo banner.
5. **Silent limits and state loss in Try it.** A bid above Coins is clamped to the maximum (typed 11 → shown 6) with no message, so it is unclear whether the player was refused. Try it also restarts on every page reload.

## What was easy

- Creating the game and player properties (Coins 10, Points 0).
- "Who acts: everyone at once" and the automatic "everyone has chosen" event.
- The sentence previews under each event line ("Add Worth of the top Prize of Reveal to the only player with the most Shown's Points").
- "Who sees it: only its player" for hiding Bid.
- The "the only player with the most Shown" selector: ties leave nobody selected, so tie handling came for free.
- Try it: the Bid dialog range and the game-over panel.
- Error messages under lines ("Needs a value", "Needs who wins") point to the exact missing piece.

## Scripting mistakes (not app problems)

1. Ran the Piece-kind script twice; created a stray "Piece" and a duplicate "Prize", deleted both.
2. Ran the "New method" script several times; the Bid row got four duplicate "choose a number" rows. Deleted the method and rebuilt it.
3. Ran the place-rename script once while a stray "Place" existed; renamed it to "Reveal" instead of deleting.
4. Filled the wrong box in "New property of each Prize" (wrong xpath); "Worth" went to the Methods box.
5. Ran the For-each value script where the wrong control was targeted; a Move count was set to 0 and then restored to 1.
6. A bid-range script overwrote the Bid lower bound (set to 1); restored to 0.
7. A helper typed "0" into the Move count input instead of the For-each value; corrected.
8. Ran the "+ each round starts" click script three times; created duplicate "Turn" lines; deleted extras.
9. Try it bid scripts reloaded the page each time, which resets Try it. Re-ran the whole game in one session.
10. Clicked "+ method on Game" once without first opening the Play stage; had to re-run.
11. Used a `.last()` selector for the Seat dropdown in the first bid script; the seat was not always the one I intended. Corrected to match the seat by name.

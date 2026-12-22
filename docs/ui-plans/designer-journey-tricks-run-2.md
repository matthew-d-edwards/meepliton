# Trick-taking designer journey, run 2 (build steps)

- **Tester:** a Claude subagent (Haiku 5.5) playing a first-time designer who cannot code. Not a human tester.
- **Account:** rick@dev.local (signed in via the Workshop sign-in page).
- **Game:** "Simple Tricks R2", started from "Blank". Game id `8a450aac-1e9f-47d8-8d59-f7a4deae25d4`.
- **Screenshots:** `/tmp/claude-0/s/893675177782/scratchpad/cw27/keep/` (001–049, numbered in order). Step log with the raw quotes: `/tmp/claude-0/s/893675177782/scratchpad/cw27/steplog.md`.
- **Run time:** about 23:12 to 23:21 UTC (around 9 minutes of wall clock; well inside the 75-minute limit).

## Outcome

| Item | Result |
|---|---|
| 1. 3–4 players | **Done.** New game dialog: Players 3 – 4. Game tab shows Min 3, Max 4. |
| 2. One 52-card deck, 2 low to Ace high | **Done** in one step. Deck dialog: "1 deck", "High card: 2 low … Ace high" (A = 14). Toast: "Added a deck of 52 cards." |
| 3. Deal 5 each; private hands | **Done.** Rules > GAME START "Deal 5 from Draw pile to each Hand" (5, up). Hands were created with "Add a hand" (owner-only). Try it shows others as "who sees?". |
| 4. Play one card face up to the middle; turn passes | **Done** in one step. "Play a card from Hand", to "A new shared spot" called "Trick", "then their turn **ends**". |
| 5. Must follow the led suit | **Done.** "Must match the **suit** of the first card in Trick, if they can". Greyed-out cards confirmed in play. |
| 6. Highest of led suit wins, +1 point, to discard, winner leads | **Done** (default values of the follow-up dialog). Verified in all 5 tricks. |
| 7. Each player's score shown | **Done.** Each seat shows "Score: n" (default). |
| 8. Game ends when hands are empty; most points wins | **Done.** "When every Hand is empty" → "Most Score". The end banner reads "Game over. Winner: Player 3". |
| 9. Play one whole 3-player game in Try it | **Done.** 5 tricks, all winners correct. Final scores 5 / 0 / 0, winner Player 3, correct. |

Items done / partly / skipped: **9 done, 0 partly, 0 skipped.** (Partly-open question: meaning of "face up" for private hands. See Prompts.)

Build steps (clicks + typed fields, items 1–8, excluding sign-in and the item 9 play-through):
- **Right-route: 22.** Wrong turns: **6** (5 in item 3, 1 in item 4–8).
- Item 9 play-through: 16 clicks (5 tricks × 3 cards + "Try it"). All right route.
- Exploration not needed for build: 3 clicks (See Problems link, header check icon, Edit toggle test).
- Scripting mistakes are listed separately and not counted.

Subtotals per item:

| Item | Right-route steps | Wasted steps |
|---|---|---|
| 1. Create game (incl. viewing to-do) | 5 | 0 |
| 2. Deck | 4 | 0 |
| 3. Deal | 5 | 5 |
| 4–8. Play move, trick rule, game end | 8 | 1 |
| 9. Play one game (play-through) | 16 | 0 (plus 2 exploration clicks) |

**What the played game announced and whether right:**

| Trick | Cards played (led first) | Game said won by | Right? |
|---|---|---|---|
| 1 | P1 7♠, P2 3♠, P3 Q♠ | "Player 3 wins the Trick." | Yes (Q♠ highest spade) |
| 2 | P3 Q♦, P1 10♣ (no diamonds), P2 A♣ (no diamonds) | "Player 3 wins the Trick." | Yes (only diamond) |
| 3 | P3 Q♥, P1 3♥ (2♠ greyed out), P2 2♥ | "Player 3 wins the Trick." | Yes (highest heart) |
| 4 | P3 9♦, P1 2♠, P2 4♣ | "Player 3 wins the Trick." | Yes (only diamond) |
| 5 | P3 3♦, P1 9♥, P2 8♣ | "Player 2 plays clubs 8. Player 3 wins the Trick. Every hand is empty." | Yes (only diamond) |

Game end: "Game over. Winner: Player 3", scores Player 3 = 5, Player 1 = 0, Player 2 = 0. Correct.

## Steps, in the order I did them

Sign-in (not counted): typed Email "rick@dev.local", Password "RickPass1", clicked "Sign in".

**Item 1. Create game** (right route, 5 steps)
1. Clicked "NEW GAME" on the list (right). The "New game" dialog: Name, Start from "Blank", Players 2–4. Did not open any other game.
2. Typed Name "Simple Tricks R2" (right).
3. Typed the first Players field as 3, kept 4 (right).
4. Clicked "CREATE" (right). Editor opened, header "Saved", Min 3, Max 4.
5. Clicked the header "○ 2 to do" (right; the task said to open it). Popover "RULES": "Play · No moves yet" and "Game end · No way to win yet". This became the to-do list I used for items 4–8.

**Item 2. One 52-card deck** (right route, 4 steps)
6. Clicked "Board & pieces" in the left nav (right).
7. Clicked "Deck" in GAME THINGS (right). Dialog "Deck".
8. Selected "High card: 2 low … Ace high" (right). This showed "A = 14". "Shuffled at the start" was already ticked. "1" deck was already set.
9. Clicked "Add" (right). Toast: "Added a deck of 52 cards. · Also: Shuffled at the start". Piece "Draw pile (52)" appeared with the card details panel (suit, rank, strength).

**Item 3. Deal 5 to each player** (right route 5, wasted 5)
10. Clicked "AT START…" label above the piece panel (WRONG: no effect).
11. Clicked "+" beside "AT START…" (right). Menu "At start…": "Add a deck", "Add a pile", "Add a hand".
12. Typed "deal" into "Find" (WRONG: "Nothing found").
13. Cleared Find and clicked "Add a hand" (right; needed for hands). Toast: "Added hand. Only its owner sees it." Each seat shows "Hand: empty".
14. Clicked the "You (Player 1)" table area to look for a deal setting (WRONG: selected the "You" table part).
15. Clicked the toolbar "Edit" on that part (WRONG: opened Heading/Frame/Content/Layer settings).
16. Clicked "Done" (WRONG: closing step).
17. Clicked "Rules" in the left nav (right). Sections: GAME START, TURN, DURING THE GAME, GAME END.
18. Clicked the "+" beside "GAME START" (right). Menu: "Draw pile · Shuffle", "Draw pile · Deal".
19. Clicked "Draw pile · Deal" (right). Row: "Deal 5 from Draw pile to each Hand" with Deal [5], from [Draw pile], to [each player's Hand], face [up]. I kept the defaults (5, up).

**Items 4–8. Play move, trick rule, game end** (right route 8, wasted 1)
20. Clicked "+ Move" under TURN (right; the role-based lookup failed first, that was my scripting, then the position click worked). Menu "What can players do?".
21. Chose "Play a card from Hand" (right). Dialog "Add a move".
22. Typed Name "Play" (right; placeholder "Name" was empty before).
23. Clicked the text "Must match the" (WRONG: it opened the suit dropdown, the radio stayed on "Any").
24. Selected "suit" in that dropdown, then selected the radio "Must match the suit … of the first card in Trick, if they can" (right). The line "Only if it matches the suit of the first card in Trick, when they can" appeared.
25. Clicked "Yes" (right). Toast: "Added Play. Also: Trick: a new shared spot everyone sees · Only if it matches the suit…".
26. A follow-up dialog appeared on its own: "When every player has put one card in Trick". Defaults already matched the spec ("The highest strength of the first card's suit wins it", "Its player scores 1", "Cards go to … Discard", "They play next"). Clicked "Yes" (right).
27. A third dialog appeared on its own: "When every Hand is empty … The game ends. Who wins?" Options "Most Score", "Nobody", "Decide later". Clicked "Most Score" (right). Toast: "Added: The game ends when every Hand is empty. Also: Winner: Most Score."
28. The header then showed "▲ 2 to fix" with "The check found that this game can get stuck. See Problems." I tried to open it with a role lookup (scripting) and then a coordinate click; by then the header showed "✓" and no list opened (see Things I wanted).

**Item 9. Play one 3-player game in Try it** (16 clicks, all right route)
29. Clicked "Try it" (right). Seat "Player 1", Players "3". Hand (5): 7♠ 9♥ 2♠ 3♥ 10♣.
30. Trick 1: P1 clicked 7♠; P2 clicked 3♠ (only spade in hand; the others were greyed out); P3 clicked Q♠ (only spade). Log: "Player 3 wins the Trick."
31. Trick 2: P3 led Q♦; P1 played 10♣; P2 played A♣ (neither had diamonds). Log: "Player 3 wins the Trick."
32. Trick 3: P3 led Q♥; P1's 2♠ was greyed out, I played 3♥; P2 played 2♥ (its only heart). Log: "Player 3 wins the Trick."
33. Trick 4: P3 led 9♦; P1 played 2♠; P2 played 4♣. Log: "Player 3 wins the Trick."
34. Trick 5: P3 led 3♦; P1 played 9♥; P2 played 8♣. Log: "Player 2 plays clubs 8. Player 3 wins the Trick. Every hand is empty." Banner: "Game over. Winner: Player 3".
35. Exploration: clicked "See Problems" in the banner (no effect). Clicked the header check icon: "Not stuck (30 games, 3 and 4 players)".
36. Exploration: after a driver problem (below) I reopened the game with Try it, turned on "Edit", and clicked a card: the settings opened beside the table.

## Prompts the tool showed me

1. **New game** dialog: "Name", "Start from" (Blank), "Players" (2 – 4), "CANCEL" / "CREATE". Answered: name, Blank, min 3, CREATE.
2. **Deck** dialog: "1 deck"; "Give cards a number": None / Number cards count their number / High card: 2 low … Ace high (then "A = 14") / My own…; "☑ Shuffled at the start"; "Add". Answered: high card, shuffle kept on. Unclear: whether suits and the 2–Ace range are automatic (they appear to be: suit table and strength shown).
3. **Add a move**: "Let players play a card from Hand?"; "to [A new shared spot] called [Trick]"; "Name"; "then their turn [ends] / [goes on]"; "Which cards may be played?" Any / Must match the [suit|rank] of the first card in Trick, if they can / Must match the suit or rank of the last card in Trick; "☑ Trick: a new shared spot everyone sees"; "Yes" / "No". Answered: Name "Play", suit-match radio, Yes. Unclear: what "Yes" confirms (the checkbox was already on). Expected a Name rule more explicit ("Play" is the move name).
4. **When every player has put one card in Trick** (appeared after the move): "The highest [strength] wins it", "☑ of the first card's [suit]", "→ that player [scores] [1]", "Cards go to [A new pile, Discard]", "☑ They play next"; "Nothing yet" / "Yes". Answered Yes (defaults match the spec). Unclear: "Nothing yet" vs "No". I expected to be asked about ties, which the rule answered as "(a tie: the first seat)". Not an issue here: no ties exist in one deck with suit-led trick.
5. **When every Hand is empty**: "The game ends. Who wins?" "Most Score" / "Nobody" / "Decide later". Answered "Most Score". Unclear: "Nobody" (meaning: no winner announced?).
6. **Deal row**: "Deal [5] from [Draw pile] to [each player's Hand] face [up|down]". Answered 5, up (defaults). Unclear: what "face up" means for a hand that only the owner sees. I did not test "down".
7. **Play is a shared trick**: the "Trick" spot was created automatically; "Discard" was created by the trick rule.

No prompt asked me about who can see the hands, and none asked whether Hand should be per player. "Add a hand" created one hand per seat (3 seats).

## Where I had to write a rule myself

- Writing the deal: the deal rule is a Rules-tab row (GAME START > "+"), not a piece setting. I looked in the deck piece's "AT START…" first and in the table part's Edit settings second. Both were wrong. Found it by reading the GAME START menu.
- Writing follow-suit: the rule wording sits inside a sentence with a native `<select>` (suit / rank) and a radio button. Clicking the sentence opened the dropdown and not the radio. Had to select the dropdown and click the radio separately.
- Writing the trick and the win: no writing was needed; the follow-up dialog's defaults matched the spec. I only needed to press Yes.
- Writing the end: I chose "Most Score" from three options.

I did not write any rule in a free-text or formula form. I did not open the JSON view or typed formulas.

## Words and ideas I had to work out

- **Hand** (per-player, owner-only) vs **Draw pile** vs **Discard** vs **Trick** (a "new shared spot"). The palette called them "Pile", "Hand", "Deck".
- **Strength**: the card number the game uses for "highest". With "High card: 2 low … Ace high", strength comes from the numbering, not the rank word.
- **Shows: suit / rank / strength** on the card piece: which of these is printed on the card.
- **"ends" / "goes on"** for the turn after a move.
- **"they play next"**: the trick winner leads.
- **"Nothing yet" / "Yes" / "Decide later"**: follow-up dialog answers.
- **"who sees?"** in Try it: a hidden hand (count only).
- **"Stay on one seat"**: Try it shows whose turn it is; the table switches seats automatically.
- **"Edit"** in Try it: turns on settings for pieces, a click opens "Piece" settings beside the table.

## Things the tool did that I did not ask for

- Added "Shuffle Draw pile" to GAME START automatically with the deck (toast: "Also: Shuffled at the start").
- Added the "Trick" spot and the "Discard" pile automatically after the play move and the trick dialog.
- Opened the trick-resolution dialog automatically after the play move, and the game-end dialog after that, one after the other.
- Added "Winner: Most Score" as a second step automatically when "Hand empty" was set.
- Placed the new pieces at fixed positions on the board (Draw pile at bottom left, hands beside the "You" part). The layout changed to "CUSTOM" after I changed it.
- The header check reported "2 to fix" right after "Most Score", and then "✓" a few seconds later with no change from me.
- In Try it, the "Shows" choice of the card and the deal-face default are used silently.
- Gravatar request was refused by the agent proxy during sign-in (not the app's page).

## Things I wanted that I could not find

- A way to see the "2 to fix" list. The badge changed to "✓" before I could open it; "See Problems" under the Try it banner does nothing when clicked. The banner still said "The check found that this game can get stuck" while the header check popover said "Not stuck (30 games, 3 and 4 players)".
- A deal action in the piece's own "AT START…" menu. "Find" → "deal" returned nothing there.
- An explanation of "face up" vs "face down" for hands that only their owner sees.
- A clear meaning for "Nobody" in the game-end dialog.
- A way to reset a Try it game to a finished state without losing the table. (Not needed, but the finished game did not persist after reload; a fresh game with the same starting hand appeared.)
- Ties: the rule shows "(a tie: the first seat)"; I could not see where to change that.

## The 5 worst problems for building

1. **Where "deal" lives is hidden.** The deck piece's "AT START…" menu offers "Add a hand" but not "Deal"; "Deal" is only under Rules > GAME START. Searching "deal" in the piece menu found nothing. Cost me 5 wasted steps.
2. **Clicking a table part opens layout settings, not rules.** Clicking "You (Player 1)" selected a table part and its Edit showed Heading / Frame / Content / Layer. This is a wrong turn for anyone who wants to add rules to a hand.
3. **Mixed-control sentences.** In "Must match the [suit] of the first card…", clicking the words opens the dropdown instead of picking the radio. A first-time designer will think the radio is broken.
4. **Results of the health check are out of step.** The header showed "▲ 2 to fix" with "The check found that this game can get stuck" right after a rule change, changed to "✓" within seconds; the Try it banner still said "can get stuck", while the popover said "Not stuck (30 games)". "See Problems" did nothing. I could not tell whether the game was stuck.
5. **Follow-up dialogs appear with no warning.** After "Yes" on the move, a second dialog ("When every player has put one card in Trick") and a third ("When every Hand is empty") appeared one after another with options "Nothing yet", "Decide later", "Nobody". The words do not say what the answer does, and I could not tell whether skipping them would leave the game stuck.

## Scripting mistakes (not app problems)

- Role lookup for "+ Move" timed out (the button text did not match a button role); I used a coordinate click.
- Role lookup for the toolbar "Edit" on the You part timed out (not a button role); coordinate click worked.
- Role lookup for the header "2 to fix" timed out because it had already changed to "✓"; coordinate click landed on the new icon.
- My first click on the follow-suit radio sentence landed on the dropdown (that one is an app wrinkle, listed above).
- Driver: the browser page reported "Target page, context or browser has been closed" when I pressed Escape with the header check popover open (cause not confirmed). I restarted the driver, signed in again, and reopened the game's Try it view. The new game started from a new deal.
- Driver restart note: the replacement driver reopens the browser on demand; the screenshot count continued from 047.

# Walkthrough: "Pair Tricks 7" from Blank

**Tester:** Claude Haiku 5.5, a first-time designer who cannot code (subagent cw93). Playwright only, no source, docs or API.
**Account:** rick@dev.local (dev account). The designer list already held about 13 games; no "too many games" message appeared. Nothing was deleted.
**Game id:** dce3b5a6-043b-4033-8be7-0c695240f931 (named "Pair Tricks 7", left in place).
**Screenshots:** /tmp/claude-0/s/893675177782/scratchpad/cw93/ (every step). Kept, in order: /tmp/claude-0/s/893675177782/scratchpad/cw93/keep/ (24 files).

## Outcome

Not finished: stuck at scoring each trick by team, passing the lead to the winner, and ending the game after six tricks.

Caveats:
- The "New game" dialog offers only Name and Players (2 to 4). There is no "Blank" choice, so the game was made empty and treated as Blank.
- Teams: "partners sit opposite" was used. Seats 1 and 3 show "Team A", seats 2 and 4 show "Team B".
- Deck: 24 cards built as "1 of every Suit" plus "Number 1–6" → "Fill in 24 pieces". Cards start face down in the Deck.
- Deal: one Move line, "the top Card of Deck → their Hand", inside "For each player", with the count set to 6. Verified in Try it: 6 cards each, Deck empty.
- Play: one method, "Play" (choose a Card from Hand, any one I choose), with:
  1. A Refuse-when rule for follow-suit: refuse when this Card's Suit is not the game's Led suit, and the player has a card of the led suit in Hand, and there is a card in Trick.
  2. Move this Card to Trick.
  3. If the number of Cards in Trick is 1, set the game's Led suit to this Card's Suit.
  4. A trick-end block: if the number of Cards in Trick is 4, For each Card in Trick (where its Suit is the game's Led suit), If this Card's Number is the highest Number of Card in Trick. The highest search was narrowed to the led suit. The inner block was left unfinished.
- Not built: team point assignment, "End the turn", the winner leading next, the game ending after six tricks, and a clean Led-suit reset. The Led suit starts at "sun" (no "none" value).
- Current state of the game is mid-edit and not playable as a game. Verified in Try it: after playing "6 leaf" the card went to Trick, but the turn stayed with Player 1 ("Play: choose a piece"). Also a stray "its Suit is one of" condition (sun/moon/leaf/wave) sits on the Card-in-Trick where filter in the trick-end block, and the owner check was left half-done ("Needs compared with").
- Piece values: Suit is a word from a list, Number was first a word list and later changed to a numeric range 1–6 (see stumble 16).

## Effort

- About 75 scripted actions in total (clicks, fills and selects), each followed by a screenshot.
- About 10 of those were scripting mistakes (see the last section).
- Wall clock: 18:27 to 18:44 UTC, about 17 minutes. Most of the time went into the trick-end logic, which kept failing.

## Stumbles, in order

1. **Lobby → "Design a game" → designer list.** Saw "Game designer", "NEW GAME", and "My games" with about 13 cards. Expected a template choice including "Blank". Tries: 1 (clicked NEW GAME).
2. **NEW GAME dialog.** Saw "New game", "Name", "Players 2 — 4", "CANCEL" and "CREATE". No template choice. Expected "Blank". Tries: 1. Created the game and it opened straight into the Game page with "Saved".
3. **Game page, Players and teams.** Saw "Players: from 4 to 4" and a dropdown "no teams". Picked "partners sit opposite". Result: "Team A" and "Team B" appear on the seats in Try it. Clear. Tries: 1.
4. **"+ Piece kind".** Saw a new kind named "Piece" with "Starts in: choose a place" and "How many 1". Expected to be asked for a name. Renamed it to "Card" in the top field. Tries: 1.
5. **"+ Place" (first place).** Saw the radio choices "everyone shares one / each player has their own", "none (a pile) / (a row) / (a hand) …", "everyone / only its player / nobody". The error box said "Card has no starting place — choose one under Card". Clear. Made Deck, Hand and Trick. Tries: 1 each.
6. **Starts-in and How many.** Set "Starts in: Deck" and "How many 24". Saw "24 Cards have no Suit" and then "1 of every Suit" with "+ 4 pieces" and "▸ 24 pieces". Expected a plain "24 cards". The "N of every" model took a while to understand. Tries: 3 (1 of every, then 6 of every, then back to 1).
7. **New property Suit.** Type "a word from a list". A "Values, one per line" box appeared with a "Value: typed for each piece" dropdown. The meaning of "typed for each piece" versus "set by rules" was not clear. Tries: 1 (values typed sun, moon, leaf, wave).
8. **New property Number.** First chose "number" type, which left the ADD button disabled until the name was in the right box. Then switched to "a word from a list" with values 1 to 6. The status then said "4 Cards have no Number" and offered "Fill in 24 pieces". That button made the full deck. Good. Tries: 2 (the first Add failed on a wrong field, a scripting mistake).
9. **Its face shows.** The UI auto-added "Suit as words" and "Number as words" lines. Expected a card face to show a suit and number. Acceptable but noisy. Also the Card's "Starts face down" checkbox was not visible at first. Tries: 1.
10. **Play stage, Who acts.** Saw "the current player, in turn" with "+ this stage starts" and "+ method on Game" / "+ method on Card". Expected the method to be created from the stage. Clicking "+ method on Card" actually opened the Card piece page, where the method is created. Tries: 2.
11. **Stage starts: Shuffle.** The line showed "Needs a place", then "Shuffle Deck" once Deck was chosen. Clear. Tries: 1.
12. **Stage starts: For each, Move.** The "For each" dropdown offered "each player" and "each Card in Trick" etc. The line then said "Needs a line inside". Inside, the Move line offered "what moves…" and "where it goes…", with "typed number 1" as the count. Setting 6 dealt six to each player (checked in Try it). Tries: 2.
13. **Method "Play" on Card.** "New method", "players do this with a Card from [Hand]", then ADD. Result: "Play · Turn stays · in Play · choose a Card from Hand · any one I choose". The tag "Turn stays" was not explained. Expected a way to end the turn. Tries: 2.
14. **Refuse when (follow suit).** "+ line in Play" → "Refuse when… (checked first)" → a condition builder: "what to test… / is / compared with / + and / + or / because". A plain-English preview line updates below ("Refuse when this Card's Suit is not the game's Led suit and there is a Card in my Hand where its Suit is the game's Led suit …"). This was the best part of the editor. Tries: 4 (including a reason box that truncated text and a button-role miss).
15. **Led suit.** No place to store the led suit. Added a Game property "Led suit", "a word from a list" sun, moon, leaf, wave. "Starts at" defaults to "sun". No "none" choice. Expected a blank start. Tries: 2.
16. **Highest card in trick.** Built "If the number of Cards in Trick is 4 → Move the Card in Trick where … the one with the highest… → a property…". The "a property…" dropdown said "nothing to choose yet" because the Number property was a word list and cannot be ranked. Expected a list to rank in order. To continue, I changed Number's type in the piece row to "number" with a "from / to" range; the change silently altered the piece row, the face lines and the status ("Number 1–6"). This is the biggest blocker. Tries: 4.
17. **Trick-end For each.** "For each → each Card in Trick + where its Suit is the game's Led suit". Worked. Inside, "If this Card's Number is the highest · Number of Card in Trick". The "highest" compare reads well in the preview. Tries: 2 (including a stray where added to line 3, removed).
18. **Team point for the winner.** Needed "this Card's owner is one of [players 1 and 3]" then Add to Team A points. The "is one of" option appears only after "is" is chosen, and the player picker was not reached. The team-of-player idea has no primitive; it has to be built with owner lists. Stuck here. Tries: 5 (the last one changed the wrong dropdown, making the Card-in-Trick where filter "is one of" suits).
19. **Try it, play one card.** Clicked "6 leaf" in Player 1's hand. Saw "Game log (1): Player 1: Play leaf Card" and the card in the TRICK (1) pile. The turn did not pass: "Player 1's turn / Play: choose a piece". Expected the turn to move to Player 2. Cause: no "End the turn" line in the method. Stopped here (stuck).

## The 5 worst problems

1. A list-typed property cannot be ranked. "the one with the highest…" shows "nothing to choose yet" until the property is a numeric type. Changing the type later silently rewrites the piece row, adds face lines and changes the pieces' status.
2. "Turn stays" is shown on a method with no hint about how to pass the turn. The game does not pass the turn unless the designer knows to add an "End the turn" line, and nothing says so. Try it shows the same player still to act.
3. Methods are created in two different places. "+ method on Card" on the Play stage jumps to the Card page instead of making a method there.
4. The trick-end logic needs a team check (owner "is one of" players) and there is no team primitive. The "is one of" option and the player picker sit several dropdowns deep, and the path is not discoverable.
5. Lines with many identical, unlabelled dropdowns ("what to test…", "is", "compared with…") are hard to target. A "+ where" click next to a different line added a filter to the wrong line without any warning. The New game dialog also has no template (Blank) choice.

## What was easy

- Teams dropdown: one choice made seats show "Team A / Team B" live in Try it.
- Place radio buttons: clear, with the helpful error "Card has no starting place — choose one under Card".
- "1 of every Suit" + "Fill in 24 pieces" built the whole 24-card deck in one click.
- Deal: a single Move line with count 6, inside "For each player", dealt correctly and showed in Try it.
- The condition builder's plain-English preview under each rule.
- The Try it panel updates live: hands, Deck and Trick counts, Team A and Team B points on the table, Led suit, and a Game log.
- "Saved" indicator and Undo/Redo in the header.

## Scripting mistakes (not app problems)

1. The first lobby click used the wrong selector (a link, not a button) and timed out.
2. The Create button was matched with exact text "CREATE" (the DOM says "Create") and timed out.
3. A property-name field was filled by index and renamed the piece kind to "Suit" (fixed back to "Card").
4. A property name was filled by index into the Suit row, renaming it "Number" (fixed).
5. A property name was filled by index into the Number row, renaming it "Play" (fixed).
6. A "Refuse when…" option label was matched without the "(checked first)" suffix and timed out.
7. A "+ and" button was matched by role and timed out (fixed by text).
8. A "+ where" click landed on line 3 of the Play method and added a stray filter (removed).
9. A select was targeted by index on the wrong page, changing Number's type from list to number (this caused the range change in stumble 16; it may have been a real designer action but was my mistake).
10. A dropdown index for the owner check selected the wrong select, leaving the Card-in-Trick filter set to "is one of" (the game state described above).

Notes on method: every step was one Playwright action followed by a screenshot. Screenshots are the source of every quoted label. Option lists were read from the open dropdowns to choose labels; no source or API was used.

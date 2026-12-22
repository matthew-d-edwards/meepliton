# How a person builds a game: Blackjack as the test journey

Our walkthroughs so far hand a newcomer a finished rule sheet and ask them to enter it top to bottom. Nobody designs that way. A person makes one thing, pokes it, sees what happens, and goes back. This file writes that loop down for one game, so the Workshop can be judged against it.

Blackjack is the test because it is small but not flat: a dealer who is not a player, a turn that does not pass after every move, a card worth two different amounts, a hidden card, and several winners at once.

## The loop

**make a thing → put it on the table → try to move it → see what the game did → change the thing or the rule → again.**

Each beat below is one trip round that loop. "Plays" means opening the table and touching it, not reading a rules list.

## The journey

| # | What the designer does | What they expect | What they find out, and go back to change |
|---|---|---|---|
| 1 | **Deck.** Adds a deck of cards. | 52 cards in a pile on the table. | Nothing yet. |
| 2 | **Plays.** Clicks the deck. | A card comes off into their hand. No rule written yet. | "I want it face up in front of me, not in a hidden hand." → changes the place. |
| 3 | **Card.** Looks at a card: King is worth what? | Somewhere to say J, Q, K = 10. | Adds a "points" number to the cards. Ace: leaves it at 1 for now. |
| 4 | **Rule.** Wants the total shown. | "Total of points in my cards" next to the cards. | Plays: draws 3 cards, checks the sum by eye. |
| 5 | **Action.** Names the click "Hit". Adds "Stand". | Two buttons on their turn. | Plays: Hit passes the turn to the next player. Wrong. → "Hit does not end my turn; Stand does." |
| 6 | **Rule.** Over 21 is bust. | When my total goes over 21, I'm out and my turn ends. | Plays: busts, checks they can't Hit again and the next player is up. |
| 7 | **Setup.** "Everyone should start with two cards." | A setup line: deal 2 to each player. Shuffle first. | Plays: forgot shuffle, the same cards come every time. → adds Shuffle. |
| 8 | **Thing.** "There's no dealer." Adds a Dealer place that belongs to nobody. | A second spot on the table that also gets 2 cards at setup. | "One dealer card should be face down." → setup deals one down, one up. |
| 9 | **Rule.** After everyone stands or busts, the dealer plays. | "When all players are done: turn the dealer's card up, dealer draws until 17 or more." | Plays: dealer never moves, because "done" was never recorded. → Stand and bust must mark the player as done. |
| 10 | **End.** Who wins? | Everyone not bust who beats the dealer, or everyone not bust if the dealer busts. Several winners. Equal to dealer: nobody. | Plays three hands, one of each case. |
| 11 | **Card again.** Ace should be 11 unless that busts. | A way to say "count an Ace as 11 if the total stays 21 or under". | This is the hardest ask. Plays A+K → 21, A+9+5 → 15. |
| 12 | **More players.** Sets 1–5 players. | The table makes room; the dealer still goes last. | Plays with 3 seats: a bust player is skipped. |
| 13 | **Fix.** Deck ran out in a long game; two-card 21 should end your turn. | Small edits to things already built, without rebuilding. | Plays again. |
| 14 | **Look.** Lays the dealer at the top, players below, deck to the side. | Drag boxes on the grid. | Shares it. |

## What this asks of the Workshop

1. **Play before rules.** At beat 2 there are no rules. The table must still let the designer pick a card up and put it down, and then offer to keep that as a move: "You moved the top card of Deck to your cards. Players can do this on their turn? [Yes, call it …]". Today Try it only runs written moves.
2. **Fix from play.** When play shows the wrong thing (beat 5: the turn passed), the correction should start where the designer is looking: click the move just made → "Ends your turn [on/off]". Today they must leave, find the rule, and come back.
3. **Try it stays where you were.** After a change, the table should replay the same cards and moves so the designer sees the difference, not start a new shuffle.
4. **Things that belong to nobody.** A dealer is a place plus rules that run by themselves. No seat.
5. **"Done for this round" as a plain idea.** Stand, bust, fold, pass: a player stops acting but the game goes on. Needed by most card games.
6. **A value on a piece that depends on the rest.** The Ace. Needed again for wild cards and jokers.
7. **Several winners, judged against something.** Each player against the dealer, not against each other.

Items 1–3 are about the order of work, and they apply to every game. Items 4–7 are building blocks Blackjack happens to need; each should be checked against two other games before it is built, so it is a common block and not a Blackjack feature.

## How to use this

Run the next newcomer walkthrough from this table, one beat at a time, with the instruction "do the beat, play, write down what you had to do to go back and change it". The finding is not whether the game gets finished. It is how many steps each trip round the loop costs, and at which beats the designer has to stop designing and start operating the tool.

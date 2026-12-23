# Steps to build a trick-taking game in the Workshop

Built in the browser as bob@dev.local, from "Blank", game "Steps Tricks v1" (left in bob's account). Screenshots are in `/tmp/claude-0/s/893675177782/scratchpad/tk1/keep/` (build `b-01` to `b-12`; the played game `p-00` to `p-04`; phone width `m-00` to `m-04`; the Blackjack recheck `j-01` to `j-22`). Three scratch games are also left, because this run may not delete: "Scratch tricks first pass (delete me)", "Scratch tricks phone (delete me)" and "Scratch blackjack recheck (delete me)". Counts are as in `build-steps-blackjack.md`: clicks include rail and header clicks; a "select" is one click; typing is counted as fields.

The game: 3 to 4 players, 52 cards ranked 2 low to Ace high, shuffle, 5 each, private hands, one card a turn to a shared spot ("Played"), follow the first card's suit if you can, highest card of that suit takes the trick for 1 point, the winner leads, the game ends when the hands are empty, most points wins.

**This is my own from-Blank build, which does not count as the proof.** A cold walkthrough by someone who does not know the route has not been run. The run that wrote the question also took wrong turns that were fixed before this final pass (below).

## The steps

| # | What the designer wants | Where | Exactly what they do | Clicks | Typed | What the screen says | Screenshot |
|---|---|---|---|---|---|---|---|
| 1 | A new game for 3 or 4 | "New game" dialog | **NEW GAME**, name, **Fewest players** `3`, **Most players** `4`, **CREATE** | 4 | 3 | Game page | b-01 |
| 2 | 52 cards, Ace high | Board & pieces, **Deck** prompt | **Board & pieces**, **Deck**, "High card: 2 low … Ace high" (A = 14), **Add** | 4 | 0 | "Added a deck of 52 cards. · Also: Shuffled at the start" | b-02, b-03 |
| 3 | Deal 5 each | Rules | **Rules**, Game start **+**, **Draw pile · Deal (adds a Hand)** | 3 | 0 | "Deal 5 from Draw pile to each Hand"; the Hand is private | b-05, b-06 |
| 4 | Play one card, follow suit | Header **Add a move** | **Add a move**, **Play a card from Hand**, "Must match the [suit] of the first card in Played, if they can", **Add this move** | 4 | 0 | Ticked: "Played: a new shared spot everyone sees", "Only if it matches the suit of the first card in Trick, when they can" | b-07 to b-09 |
| 5 | Who takes the trick | Asked by itself | "When every player has put one card in Played": **Yes** (the answers were already filled) | 1 | 0 | Ticked: highest strength of the first card's suit wins (a tie: the first seat); Score for each player, shown; its player scores 1; Discard, a new shared pile; the cards go there; they play next | b-10 |
| 6 | When it ends and who wins | Asked by itself | "When every Hand is empty. The game ends. Who wins?": **Most Score** | 1 | 0 | "Added: The game ends when every Hand is empty. Also: Winner: Most Score." Header: nothing left to do | b-11, b-12 |
| | **Totals** | | | **17** | **3** | | |

Left-rail switches: 2 (Board & pieces, Rules). Prompts that asked: 3 (deck, play, then fill and end one after the other). Nothing was written by hand, and no formula is visible on the way.

## The played game (3 players, Try it, one click per card)

Every move was checked by a script against the hand it was made from: the cards offered were exactly those of the led suit when the hand had one, else the whole hand; the leader was the previous winner; the winner the table named was the highest card of the led suit worked out separately.

| Trick | Cards in order | Winner (table and by hand) |
|---|---|---|
| 1 | P1 10♣, P2 4♣, P3 Q♠ | P1 |
| 2 | P1 2♠, P2 3♠, P3 3♦ | P2 |
| 3 | P2 A♣, P3 9♦, P1 9♥ | P2 |
| 4 | P2 2♥, P3 Q♥, P1 3♥ | P3 |
| 5 | P3 Q♦, P1 7♠, P2 8♣ | P3 |

"Every hand is empty." Game over. Winners: Player 2, Player 3 (2 points each, Player 1 had 1). Four players were not played in the browser.

`dotnet run --project tools/gamecheck -- tricks-def.json 200`:

```
3 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 15.0 actions on average, wins by seat [89, 59, 82], 0 draws
  games ended by: rule 'handsEmpty' x200
4 players: 200/200 finished, 0 dead ends, 0 limit hits, 0 rule errors, 20.0 actions on average, wins by seat [76, 63, 52, 59], 0 draws
  games ended by: rule 'handsEmpty' x200
```

## Ideas the designer has to already know

| Idea | Explained or offered when needed? |
|---|---|
| Blank, and how many players | Yes |
| The left-rail sections | No |
| The "Deck" tile under Board & pieces | No (one tile among many) |
| "A card order" against "cards that add up" | Yes, named choices in the deck prompt |
| Dealing is under Rules, Game start | No. "deal" typed into Add a move also finds it |
| "Add a move" | Yes |
| A shared place for the cards in play | Yes, offered and named "Played" |
| The turn ends after a play | Yes, asked |
| Which cards may be played | Yes, asked |
| Something happens when everyone has played | Yes, asked |
| The number that decides is called "strength" | Partly. The word is the Workshop's, not the designer's |
| Score, Discard, who leads | Yes, ticked before Yes |
| When it ends and who wins | Yes, asked |
| Try it follows the seat | Yes |

About 14 ideas, 4 unexplained or partly explained.

## Traps met, and what is left

1. **The deck's own panel offers no deal.** "At start… +" on the cards lists only "Add a deck / pile / hand". Deal is on the Draw pile and on Rules. Not fixed.
2. **The "when everyone has played" question is asked once and is not on the to-do list.** After "Nothing yet", or a reload, it is on Played's When… list as "Every player has put one card in Played…". Until then the game plays with cards piling up in Trick.
3. **"goes on" adds a Finish button** for the round. It is listed before Yes, but it is the wrong choice here and a single click away.
4. **"Deal … face up"** reads oddly for a hand only its owner sees.
5. **The fill rule and the end rule are shown as boxed cards** above Game start and under Game end, unlike the other rules' one-line form. The end card is titled "Hand empty" although it means every hand.
6. **Played's When… list still offers lines that make no sense for a trick** ("Played runs out, then the game ends").
7. **A red "2 to fix" showed for a few seconds** while the Blackjack dealer question was being answered, then cleared. Not fixed.
8. A tie in a trick goes to the first seat. It cannot happen with one deck.

Fixed on the way through this build: the follow-suit line read "or worked out by hand"; a finished trick game still said "A player can get stuck with no move"; "Keep drawing until 17" was offered on a card order; "Deal" could not be written into start steps kept as text.

## Blackjack, rebuilt by the Try-it door

Same route as Door A in `build-steps-blackjack.md`, game "Scratch blackjack recheck (delete me)": 32 clicks and 8 typed fields, the same as before (New game 4/3, decks 4/1, Hit and Stand 7/2, deal two 5/1, dealer and winner 10/1, play 2/0). One hand was played: the dealer turned its card up, stood on 18, and both players (15 and 12) lost, "Game over. Draw". Door B was not rebuilt.

Later change (market-row pass): the Deck prompt first asks what the cards are (Standard 52 already chosen; same clicks), a new place for a played card is called a "shared row", and an emptied place reads "... is empty". Click counts are unchanged. Not rebuilt in the browser after that pass.

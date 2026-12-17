# Designer guide: make a board or card game without code

This guide is for people who want to build a game on Meepliton and cannot write code. You build in the **Workshop**. You never have to read or write the game's underlying text.

Open **Game designer** from the menu, then choose **New game**. You can start from a blank starter or from a copy of an example. The Workshop opens with a table in the middle, an **Add** and **Outline** list on the left, and details of whatever you select on the right.

## What a game is made of

- **Pieces** are the things you play with: cards, tokens, tiles, dice.
- **Places** are where pieces sit: a draw pile, a hand, a discard pile. A place can belong to the whole table or to each player.
- **Boards** are places made of spaces joined by links, such as a grid, a track or a hand-drawn map.
- **Values** are numbers, words or choices the game remembers, such as a score or the weather. A value can belong to the game or to each player.
- **Actions** (the Workshop calls them "Something players can do") are the buttons players press: draw, play a card, pass.
- **Rules** make things happen by themselves: score when a set is complete, end the game when the pile runs out.
- **Stages** are the parts of a turn or round. Each stage says who may act and which actions are allowed. The flow of play across the top shows your stages in order.

Everything you add appears in the **Outline**. Use "Find in this game" to search it. Select anything to edit it on the right.

## Start from a recipe

Open the **Add** tab and choose **Choose a recipe...**. A recipe is a ready-made pattern, such as dealing cards, taking turns, drawing a card, playing a card onto a pile, scoring, bidding or rolling a die along a track. Each recipe asks two or three plain questions, then adds everything it needs in one step. You can change any of it afterwards. If you do not like the result, press **Undo**.

## Add art

Choose **Art library...** in the **Add** tab. You can drag pictures in, paste them or choose files.

- Pictures can be PNG, JPEG, WebP or GIF.
- Each picture can be up to 3 MB and at most 4,096 by 4,096 pixels.
- A game can hold up to 120 pictures and 40 MB in total.
- All the games you own together can use up to 200 MB.

Then:

- **Give a piece a picture...** lets you choose Plain, Picture with name, or Full picture, and a size from Small to Extra large. You can also choose a picture for the back.
- **This image holds many pictures** (on a picture in the library) cuts one image into a grid, such as a whole deck. A sheet can have up to 40 columns and 40 rows, and at most 400 pictures.
- **Use a sheet for a piece...** gives each piece its own picture from a sheet. Check the preview before you apply it.
- **Put a board on a picture...** lets you click and drag spaces onto a map.
- **Give a place a picture...** puts a mat behind a place.
- **Icons...** gives a word such as `:coin:` a small picture. Type it in any label, question or message, or use **Insert icon**.
- **Table background and colours...** sets the look of the table. **Match my art** takes colours from a picture and warns you about words that are hard to read.

## Questions and "are you sure?"

A **question** is the game asking a player something and waiting for an answer. Add one from the **Questions** list in the **Add** tab. You choose what the player answers with: Yes or no, a choice, a piece, a number or some text. Then say what each answer does. A question can show a piece, wait for everyone or only one player, and have a time limit.

For a quick "are you sure?", open an action and tick **Ask "are you sure?" first**. You can use the standard question or **My own words**. Under **Turn comfort** you can also ask before every move that ends a turn or the game. An action can opt out.

## Take back and end turn

Open **Turn comfort** in the game's settings.

- **Players can take moves back**: No, One step, or The whole turn. The table shows a **Take back** button. A move cannot be taken back if it used chance (a shuffle or a roll), showed the player something new or started a clock. Tick or clear **Players can take this back** on an action to allow or forbid it for that action.
- **How a turn ends**: Automatically, The player presses End turn, or End turn any time. A stage can set its own way.

## Values with choices

Add **A value with choices** for something that is one of a list, such as the weather: sun, rain, storm. Give each choice a name. The words players see are optional. Numbers can have a smallest and largest allowed value, and can stop at the limits. Other kinds are Yes or no, Text, A player, A piece, A place and A list.

## "When this changes" rules

Choose **A rule for when something changes**. Pick **Which value** to watch: a game or player value, a value of a piece or place, or **A count or calculation...** such as the number of pieces in a pile. The rule runs when that value changes. In its steps you can use the old and new values. A change made during setup does not run these rules.

## Drag and keys

Select an action, then use **How players do it**:

- **Players can drag a piece to do it** lets players drag a piece onto a place.
- **A key takes the action** lets a key press do it. Use one lower-case letter or digit, Enter, Space or an arrow key. The keys z, Escape, Tab and ? are kept by the table.
- **A gesture on a piece** is a double click, double tap or long press.

The button always works too. Players see the list under **Keys for this game** and can turn shortcuts off under **Table settings**.

## Options and add-ons

Open **Options, variants and add-ons** on the game's settings. An option lets the host choose before a game starts: a toggle, a list of choices or a number. Anything you add can be switched on or off by an option. Use the **Look at it with:** bar above the table to see your game with each setting.

An add-on is a separate game that extends another. In the games list choose **Make an expansion** on a game. The add-on holds only what it adds or replaces. Players tick the add-ons they want when they start.

## Try it, and "Why can't I...?"

Choose **Try it** to play the real table yourself from every seat. Under the table:

- **What just happened** lists what your last move did, step by step. Select a line to jump to the rule.
- **Why can't I...?** shows, for each seat, every action and whether it is possible now. For an action that is not, it says why and links to the rule.

The button at the top that says "No problems", or counts them, lists mistakes and warnings. The Workshop also checks whether a game can get stuck, and **Show me one** plays out an example.

## Share and play with friends

Choose **Play now** (or **Save and play** if you have unsaved changes) to start a game. You get a join code to send to friends.

Under **Sharing**, a game is **Private** (only you and people you add) or **Public** (anyone with an account can find it in the lobby). A game with problems cannot be made public. You can add people as **Editor** (can change the game) or **Tester** (can only play). You can also allow copies.

Games that people are already playing keep working if you edit or delete the game.

## Limits

| What | Limit |
|---|---|
| Players | 1 to 8 |
| Pieces in one game | 2,000 |
| Spaces on one board | 400 |
| Links on one board | 3,000 |
| Size of the game's text | 256 KB |
| Picture size | 3 MB each, 4,096 by 4,096 pixels |
| Pictures per game | 120 (40 MB in total) |
| Pictures per owner | 200 MB in total |
| Cells in one sheet | 400 (at most 40 by 40) |
| Open questions | 20 per player |
| Timers running at once | 20 |
| "When this changes" rules that watch a count | 40 per game |

If you hit a limit, the Workshop says which one and what to change.

For the exact rules behind all of this, see [the engine contract](specs/engine-core-format.md).

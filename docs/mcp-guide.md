# Building a game through this connection

A game made here opens in the editor, where a person can go on with it. Rules may be written as text
(format reference 1.4 and 1.5); they are stored as trees.

## The order of steps

1. `create_game`. Keep the `id` and `revision`; every change returns the next revision.
2. Build in small `patch_game` steps: meta, places, pieces, values, moves, setup, then stages and looks. `/…/-`
   appends, `@id` picks an item of a list, and `dry_run` checks without saving.
3. `validate_game`. Fix every error. Under `editor`, aim for `opens: true`, no `advanced` lines and nothing in
   `notShown`.
4. `simulate_games` (100 games) for each player count. Every game should finish; see `deadEnds` and `ruleErrors`.
5. `preview_actions` to see what each seat sees and how the log reads.
6. `upload_picture`, then name the pictures in the looks (below). `list_pictures` says where each is used.
7. `create_test_room` and give the person the `joinUrl`.

## Write it the way the editor does

The editor turns rules into sentences. These forms it reads; other rules still play, and show as "Advanced".

- **Pieces**: one component set per kind, its pieces as `items` with `props`; `props.kind` is the set's `id`. No
  `product`, `count`, `abilities`, `modifiers` or piece `rules`. A kind called `card` is refused: `card` is a
  reserved word.
- **A move of a piece**: `"params": [{ "name": "this", "from": "me.hand" }]`. With more than one kind, narrow it:
  `filter(me.hand, x => x.kind == "gem")`.
- **A space it goes to**: a second param `{ "name": "target", "from": "filter(spaces(board), target => …)" }`.
  A link is `filter(links(board), target => …)`.
- **Other questions**: params named `askNumber` (with `min`, `max`), `askPlayer`, `askChoice` (with `from`, a list),
  `askPiece_<kind>`, `askSeveral_<kind>`; a second of a sort is `askNumber2`. A param of any other name has no screen.
- **Refusals**: `require` entries, each a `when` and a `message`. The editor says "If … → Refuse", so write `when` as
  `!(what is refused)`: `!(count(me.won) >= 20)`, not `count(me.won) < 20`.
- **Effects**: `move(this, place)`, `me.score += 1;`, `if (…) { … }`, `foreach (var each in players) { … }`,
  `shuffle(deck)`, `goto("id")`, `finishTurn()`, `endGame(list)`. The top piece of a pile is `take(reverse(deck), 1)`.
  Winners with the most: `filter(players, x => x.score == max(map(players, x => x.score)))`.
- **Tests**: compare two values (`target.bright == true`, not `target.bright`). "No space is empty" is
  `!any(spaces(board), x => count(x) == 0)`. `editor.advanced` shows each rule it could not read; rewrite it.
- **Named rules**: `procedures`, run by name. **Events**: `rules` with `on` `moved` (`if`:
  `to == place && piece.kind == "kind"`, or `piece.kind == "kind"` alone), `changed` (`of`: a value), `entered`,
  `left` or `resolved` (with `phase`). An event of a turn starting is a procedure run by two rules, `on: "turn"`
  and `on: "started"`.
- **Looks**: write `view.card` as `label` plus `shape`, `size`, `back` and `shows`. For several kinds, a value is a
  chain `card.kind == "gem" ? … : card.kind == "tool" ? … : null`. `color`, `image`, `face` and `parts` are
  replaced by the editor.
- **Text on the screen**: give every value, place and action a short `label`.

## A game to start from

A complete game: take a gem from your hand for its points; most points wins. Send it with `update_game`.

```json game
{
  "schemaVersion": 5,
  "meta": { "name": "Gem Hoard", "description": "Play gems for points; most points wins.", "minPlayers": 2, "maxPlayers": 4, "teams": "none" },
  "components": [ { "id": "gem", "zone": "deck", "props": { "kind": "gem" }, "items": [
    { "id": "r1", "props": { "name": "Ruby", "value": 5 } }, { "id": "r2", "props": { "name": "Jade", "value": 2 } },
    { "id": "r3", "props": { "name": "Opal", "value": 3 } }, { "id": "r4", "props": { "name": "Pearl", "value": 1 } },
    { "id": "r5", "props": { "name": "Topaz", "value": 4 } }, { "id": "r6", "props": { "name": "Amber", "value": 2 } },
    { "id": "r7", "props": { "name": "Onyx", "value": 3 } }, { "id": "r8", "props": { "name": "Beryl", "value": 1 } },
    { "id": "r9", "props": { "name": "Garnet", "value": 4 } }, { "id": "r10", "props": { "name": "Lapis", "value": 2 } },
    { "id": "r11", "props": { "name": "Coral", "value": 3 } }, { "id": "r12", "props": { "name": "Quartz", "value": 1 } } ] } ],
  "zones": [
    { "id": "deck", "label": "Deck", "scope": "shared", "visibility": "hidden", "layout": "pile" },
    { "id": "hand", "label": "Hand", "scope": "player", "visibility": "owner", "layout": "fan" },
    { "id": "won", "label": "Won", "scope": "player", "visibility": "public", "layout": "row" }
  ],
  "vars": [ { "id": "score", "scope": "player", "type": "number", "initial": 0, "label": "Score", "show": true } ],
  "functions": [],
  "setup": "shuffle(deck); foreach (var each in players) { move(take(reverse(deck), 2), each.hand); }",
  "phases": [ { "id": "play", "label": "Play", "active": "current", "prompt": "Play a gem", "actions": [ "take" ] } ],
  "actions": [ { "id": "take", "label": "Play",
    "params": [ { "name": "this", "label": "Gem", "from": "me.hand" } ], "require": [],
    "effect": "me.score += this.value; move(this, me.won); move(take(reverse(deck), 1), me.hand); if (count(me.hand) == 0) { endGame(filter(players, x => x.score == max(map(players, x => x.score)))); } finishTurn();" } ],
  "view": { "card": { "label": "card.name", "shows": [ { "at": "top", "as": "text", "value": "card.name" }, { "at": "center", "as": "badge", "value": "card.value" } ] } }
}
```

## Recipes

Each block is the `ops` of one `patch_game` call on the game above, on its own.

### Stages

A game is in one stage at a time; `active` says who acts (`current`, `all`), `mode` `simultaneous` hides choices until
all are in. A method is offered in the stages whose `actions` name it.

```json ops
[
  { "op": "add", "path": "/phases/-", "value": { "id": "rest", "label": "Rest", "active": "current", "prompt": "Catch your breath", "actions": [ "rest" ] } },
  { "op": "add", "path": "/actions/-", "value": { "id": "rest", "label": "Rest", "params": [], "require": [], "effect": "goto(\"play\");" } },
  { "op": "add", "path": "/actions/@take/require/-", "value": { "when": "!(count(me.won) >= 20)", "message": "You are full" } },
  { "op": "add", "path": "/rules", "value": [ { "id": "onStart", "on": "entered", "phase": "rest", "do": "me.score += 1;" } ] },
  { "op": "add", "path": "/procedures", "value": [ { "id": "takeABreath", "params": [], "body": "if (count(deck) == 4) { goto(\"rest\"); }" } ] },
  { "op": "add", "path": "/actions/@take/effect/-", "value": { "op": "do", "fn": "takeABreath", "args": [] } }
]
```

### Settings, and "only when"

`options` are chosen by the host before play (`toggle`, `number`, `choice`). An element with `when` is left out unless
it holds: `option.x`, `!option.x`, `option.x == "word"` or `option.x >= 2` are the forms the editor shows.

```json ops
[
  { "op": "add", "path": "/options", "value": [ { "id": "bold", "label": "Bold play", "kind": "toggle", "default": false } ] },
  { "op": "add", "path": "/actions/-", "value": { "id": "boast", "label": "Boast", "when": "option.bold", "params": [], "require": [], "effect": "me.score += 1; finishTurn();" } },
  { "op": "add", "path": "/phases/@play/actions/-", "value": "boast" }
]
```

### A board for each player

A board is a place made of spaces: `grid`, `hex` or a `track` loop (`generate`), or a map of `spaces` and `links`.
`"scope": "player"` gives every player their own.

```json ops
[
  { "op": "add", "path": "/boards", "value": [ { "id": "vault", "label": "Vault", "scope": "player", "generate": { "kind": "hex", "rows": 3, "cols": 3 } } ] },
  { "op": "add", "path": "/actions/-", "value": { "id": "store", "label": "Store", "require": [],
    "params": [ { "name": "this", "label": "Gem", "from": "me.hand" }, { "name": "target", "label": "Space", "from": "filter(spaces(me.vault), target => count(target) == 0)" } ],
    "effect": "move(this, target); move(take(reverse(deck), 1), me.hand); if (count(me.hand) == 0) { endGame(filter(players, x => x.score == max(map(players, x => x.score)))); } finishTurn();" } },
  { "op": "add", "path": "/phases/@play/actions/-", "value": "store" },
  { "op": "add", "path": "/actions/@take/require/-", "value": { "when": "!(count(me.won) >= 20)", "message": "Your pile is full" } }
]
```

### A map, its links and their values

A link holds values as a space does: declare them in the board's `vars` with `"on": "link"`.

```json ops
[
  { "op": "add", "path": "/boards", "value": [ { "id": "map", "label": "Map", "drawLinks": true,
    "spaces": [ { "id": "s1", "label": "Mine", "x": 20, "y": 30, "w": 14, "h": 14 }, { "id": "s2", "label": "Port", "x": 75, "y": 25, "w": 14, "h": 14 }, { "id": "s3", "label": "Inn", "x": 50, "y": 75, "w": 14, "h": 14 } ],
    "links": [ { "from": "s1", "to": "s2", "props": { "cost": 1 } }, { "from": "s2", "to": "s3", "props": { "cost": 2 } }, { "from": "s3", "to": "s1", "props": { "cost": 1 } } ],
    "vars": [ { "id": "owner2", "type": "player", "initial": null, "label": "Owner", "show": true, "on": "link" } ] } ] },
  { "op": "add", "path": "/actions/-", "value": { "id": "claim", "label": "Claim a road", "require": [],
    "params": [ { "name": "target", "label": "Link", "from": "filter(links(map), target => target.owner2 == null)" } ],
    "effect": "target.owner2 = me; finishTurn();" } },
  { "op": "add", "path": "/phases/@play/actions/-", "value": "claim" }
]
```

### A board that grows

A `grid` or `hex` board with `"grows": true` starts small and gains the cells around whatever is laid on it.

```json ops
[
  { "op": "add", "path": "/boards", "value": [ { "id": "land", "label": "Land", "generate": { "kind": "grid", "rows": 1, "cols": 1, "diagonals": true, "grows": true } } ] },
  { "op": "add", "path": "/actions/-", "value": { "id": "lay", "label": "Lay", "require": [],
    "params": [ { "name": "this", "label": "Gem", "from": "me.hand" }, { "name": "target", "label": "Space", "from": "filter(spaces(land), target => count(target) == 0)" } ],
    "effect": "move(this, target); move(take(reverse(deck), 1), me.hand); if (count(me.hand) == 0) { endGame(filter(players, x => x.score == max(map(players, x => x.score)))); } finishTurn();" } },
  { "op": "add", "path": "/phases/@play/actions/-", "value": "lay" }
]
```

### Showing and hiding

A place's `visibility`: `public`, `owner` (its player), `hidden` (nobody) or `top`. A value with `"visibility": "owner"`
is its player's secret. `faceDown` turns a kind's pieces over; `reveal(piece)` shows one.

```json ops
[
  { "op": "add", "path": "/vars/-", "value": { "id": "secret", "scope": "player", "type": "number", "initial": 0, "label": "Secret", "show": true, "visibility": "owner" } },
  { "op": "replace", "path": "/zones/@won/visibility", "value": "owner" }
]
```

### Teams

`"teams": "seatParity"` puts seats 0 and 2 against 1 and 3; a player's `team` says which.

```json ops
[
  { "op": "replace", "path": "/meta/teams", "value": "seatParity" },
  { "op": "replace", "path": "/meta/minPlayers", "value": 4 },
  { "op": "replace", "path": "/actions/@take/effect", "value": "move(this, me.won); move(take(reverse(deck), 1), me.hand); foreach (var each in players) { if (each.team == me.team) { each.score += this.value; } } if (count(me.hand) == 0) { endGame(filter(players, x => x.score == max(map(players, x => x.score)))); } finishTurn();" }
]
```

### A theme, a cover and card backs

Upload `cover` and `back` first. Colours are `#rrggbb`; `font` is sans, serif, rounded, slab, classic, poster, hand or
mono; `pattern` and `backPattern` are plain, felt, linen, wood, paper, slate, dots, stripes, diamonds or weave.

```json ops
[
  { "op": "add", "path": "/style", "value": {
    "theme": { "background": "#16425b", "surface": "#0f3247", "text": "#eaf4f8", "accent": "#ffb454", "cardFace": "#f7fbfd", "cardBack": "#d9513c", "font": "rounded", "pattern": "linen", "backPattern": "dots" },
    "cover": "cover", "cardBackImage": "back" } }
]
```

### A piece's shape, face and back

`shape`: card, wide, square, token, block, pawn or die; `size`: s, m, l or xl. Each entry of `shows` has `at` (face,
top, center, bottom, or a corner), `as` (text, badge, symbols, color, image) and `value`. A picture or colour for each
value of a property is `at(["gem-ruby", …], indexOf(["Ruby", …], card.name))`.

```json ops
[
  { "op": "add", "path": "/view/card/shape", "value": "\"square\"" },
  { "op": "add", "path": "/view/card/size", "value": "\"l\"" },
  { "op": "add", "path": "/view/card/back", "value": "\"back\"" },
  { "op": "replace", "path": "/view/card/shows", "value": [
    { "at": "face", "as": "color", "value": "\"#2f5d8a\"" },
    { "at": "top", "as": "text", "value": "card.name" },
    { "at": "center", "as": "symbols", "value": "card.value", "image": "\"gem\"" } ] }
]
```

### A board's picture, spaces and lines

Upload `mat` first. `showGrid: false` leaves the picture to draw the spaces; `area: [x, y, w, h]` (percent of the
picture) says where on it they lie; `shape` is filled, outline or round; `labelAt` below, above or center.

```json ops
[
  { "op": "add", "path": "/boards", "value": [ { "id": "vault", "label": "Vault", "generate": { "kind": "grid", "rows": 3, "cols": 3, "diagonals": true } } ] },
  { "op": "add", "path": "/style", "value": { "boards": { "vault": { "image": "mat", "shape": "outline", "area": [ 5, 5, 90, 90 ], "title": false } } } }
]
```

### Pictures on spaces

A space's own values are its `props`. `view.space.image` draws each as a picture; upload `coin` and `gem` first.

```json ops
[
  { "op": "add", "path": "/boards", "value": [ { "id": "vault", "label": "Vault", "generate": { "kind": "track", "count": 4, "loop": true },
    "spaces": [ { "id": "0", "props": { "pays": "Coin" } }, { "id": "1", "props": { "pays": "Gem" } }, { "id": "2", "props": { "pays": "Coin" } }, { "id": "3", "props": { "pays": "Gem" } } ],
    "view": { "space": { "image": "at([\"coin\", \"gem\"], indexOf([\"Coin\", \"Gem\"], space.pays))" } } } ] }
]
```

### Dice, tracks and tokens

A shown whole number with `display` `die`, `track` or `tokens` is drawn that way; `icon` names a picture for tokens.
Upload `coin` first.

```json ops
[
  { "op": "add", "path": "/vars/@score/display", "value": "track" },
  { "op": "add", "path": "/vars/-", "value": { "id": "coins", "scope": "player", "type": "number", "initial": 3, "label": "Coins", "show": true, "display": "tokens", "icon": "coin" } },
  { "op": "add", "path": "/vars/-", "value": { "id": "die", "scope": "shared", "type": "number", "initial": 1, "label": "Die", "show": true, "display": "die" } }
]
```

### Arranging the table

`table.widgets` (format reference 23) places parts on a grid 24 wide: `type` board, zone, value, players, me, turn,
log, actions, title, text or picture; `of` names it; `wide` is `{x, y, w, h}` from 1. A phone layout is derived.

```json ops
[
  { "op": "add", "path": "/table", "value": { "widgets": [
    { "id": "w-title", "type": "title", "wide": { "x": 1, "y": 1, "w": 16, "h": 2 } },
    { "id": "w-turn", "type": "turn", "wide": { "x": 1, "y": 3, "w": 16, "h": 2 } },
    { "id": "w-players", "type": "players", "wide": { "x": 17, "y": 1, "w": 8, "h": 8 } },
    { "id": "w-deck", "type": "zone", "of": "deck", "wide": { "x": 1, "y": 5, "w": 5, "h": 6 } },
    { "id": "w-won", "type": "zone", "of": "won", "seat": "all", "wide": { "x": 6, "y": 5, "w": 11, "h": 6 } },
    { "id": "w-hand", "type": "zone", "of": "hand", "label": "Your hand", "wide": { "x": 1, "y": 11, "w": 16, "h": 6 } },
    { "id": "w-actions", "type": "actions", "wide": { "x": 1, "y": 17, "w": 16, "h": 2 } },
    { "id": "w-log", "type": "log", "wide": { "x": 17, "y": 9, "w": 8, "h": 8 } } ] } }
]
```

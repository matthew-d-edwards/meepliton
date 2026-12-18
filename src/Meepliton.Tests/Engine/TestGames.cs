using System.Text.Json.Nodes;
using Meepliton.Engine;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Tiny test-only definitions, each proving one capability in isolation. Every one is finishable by random play so
/// <c>Simulate</c> can run on all of them (except <see cref="NeverSettles"/>, which exists to hit a limit).
/// Each is a set of top-level sections merged over <see cref="TestKit.MinimalDefinition"/>.
/// </summary>
internal static class TestGames
{
    /// <summary>A looped-free track race: a <c>moved</c> trigger jumps the pawn, a standing rule ends the game.</summary>
    public const string Race = """
        "components": [ { "id": "pawn", "zone": "off" } ],
        "zones": [ { "id": "off", "scope": "shared" } ],
        "boards": [ { "id": "t", "generate": { "kind": "track", "count": 10 } } ],
        "vars": [ { "id": "pawn", "initial": null }, { "id": "jumps", "initial": 0 } ],
        "functions": [ { "id": "jump", "params": ["i"], "body": "i == 3 ? 7 : i == 8 ? 2 : null" } ],
        "setup": "pawn = first(off); move(pawn, space(t, \"0\"));",
        "phases": [ { "id": "run", "actions": ["roll"] } ],
        "actions": [ { "id": "roll", "label": "Roll", "params": [ { "name": "n", "from": "[1, 2, 3]" } ],
          "require": [ { "when": "count(ray(spaceOf(pawn), \"next\")) >= n", "message": "Too far." } ],
          "effect": "move(pawn, at(ray(spaceOf(pawn), \"next\"), n - 1));" } ],
        "rules": [
          { "id": "ladder", "on": "moved", "if": "to.kind == \"space\" and jump(to.index) != null",
            "do": "jumps += 1; move(piece, space(t, str(jump(to.index))));" },
          { "id": "finish", "on": "always", "if": "spaceOf(pawn) == space(t, \"9\")", "do": "endGame(players);" } ]
        """;

    /// <summary>Hidden simultaneous bids; the highest bid wins, ties go to whoever resolves first.</summary>
    public const string SealedBid = """
        "vars": [ { "id": "best", "initial": -1 }, { "id": "leader", "initial": null },
                  { "id": "gold", "scope": "player", "initial": 10, "label": "Gold", "show": true } ],
        "phases": [ { "id": "bid", "label": "Sealed bids", "mode": "simultaneous", "active": "all", "actions": ["bid"],
                      "rules": [ { "on": "resolved", "do": "log(leader.name + \" wins\"); goto(\"done\");" } ] },
                    { "id": "done", "actions": ["noop"], "rules": [ { "on": "entered", "do": "endGame([leader]);" } ] } ],
        "actions": [ { "id": "bid", "label": "Bid", "params": [ { "name": "amount", "label": "Bid", "from": "range(0, me.gold)" } ],
                       "effect": "me.gold -= amount; if (amount > best) { best = amount; leader = me; }" },
                     { "id": "noop", "effect": "log(\"x\");" } ]
        """;

    public const string SealedBidReversed = """
        "vars": [ { "id": "best", "initial": -1 }, { "id": "leader", "initial": null },
                  { "id": "gold", "scope": "player", "initial": 10 } ],
        "phases": [ { "id": "bid", "mode": "simultaneous", "active": "all", "resolveOrder": "reverse(order)", "actions": ["bid"],
                      "rules": [ { "on": "resolved", "do": "goto(\"done\");" } ] },
                    { "id": "done", "actions": ["noop"], "rules": [ { "on": "entered", "do": "endGame([leader]);" } ] } ],
        "actions": [ { "id": "bid", "params": [ { "name": "amount", "from": "range(0, me.gold)" } ],
                       "effect": "me.gold -= amount; if (amount > best) { best = amount; leader = me; }" },
                     { "id": "noop", "effect": "log(\"x\");" } ]
        """;

    /// <summary>Two players race for one item; whichever submission resolves second is skipped and logged.</summary>
    public const string Skip = """
        "vars": [ { "id": "stock", "initial": 1 }, { "id": "took", "scope": "player", "initial": 0 } ],
        "phases": [ { "id": "grab", "mode": "simultaneous", "active": "all", "actions": ["take"], "rules": [ { "on": "resolved", "do": "goto(\"end\");" } ] },
                    { "id": "end", "actions": ["noop"], "rules": [ { "on": "entered", "do": "endGame([]);" } ] } ],
        "actions": [ { "id": "take", "require": [ { "when": "stock > 0", "message": "Gone." } ], "effect": "stock -= 1; me.took += 1;" },
                     { "id": "noop", "effect": "log(\"x\");" } ]
        """;

    /// <summary>A response window: <c>enter</c> opens it on top of the turn, <c>leave</c> resumes the turn.</summary>
    public const string Window = """
        "vars": [ { "id": "entered", "initial": 0 }, { "id": "resumed", "initial": 0 }, { "id": "plays", "initial": 0 },
                  { "id": "blocked", "initial": 0 } ],
        "phases": [
          { "id": "main", "actions": ["play"], "rules": [ { "on": "entered", "do": "entered += 1;" }, { "on": "resumed", "do": "resumed += 1; current = next(current);" },
            { "on": "left", "do": "log(\"main exit\");" } ] },
          { "id": "respond", "active": "[next(current)]", "actions": ["block", "allow"],
            "rules": [ { "on": "entered", "do": "log(\"window opens\");" }, { "on": "left", "do": "log(\"window closes\");" } ] } ],
        "actions": [ { "id": "play", "effect": "plays += 1; log(\"played\"); enter(\"respond\");" },
                     { "id": "block", "effect": "blocked += 1; leave();" },
                     { "id": "allow", "effect": "leave();" } ],
        "rules": [ { "id": "end", "on": "always", "if": "plays >= 3", "do": "endGame([]);" } ]
        """;

    /// <summary>A chain of <c>changed</c> triggers: a -> b -> c, and a player variable with <c>player</c> bound.</summary>
    public const string Chain = """
        "vars": [ { "id": "a", "initial": 0 }, { "id": "b", "initial": 0 }, { "id": "c", "initial": 0 },
                  { "id": "score", "scope": "player", "initial": 0 } ],
        "phases": [ { "id": "main", "actions": ["bump", "score"] } ],
        "actions": [ { "id": "bump", "effect": "a += 1;" }, { "id": "score", "effect": "me.score += 2;" } ],
        "rules": [
          { "id": "r1", "on": "changed", "of": "a", "do": "b = new + 1;" },
          { "id": "r2", "on": "changed", "of": "b", "do": "c = new * 2;" },
          { "id": "r3", "on": "changed", "of": "c", "do": "log(\"c is \" + str(new) + \" (was \" + str(old) + \")\");" },
          { "id": "r4", "on": "changed", "of": "score", "do": "log(player.name + \" scores \" + str(new - old));" },
          { "id": "end", "on": "always", "if": "a >= 3", "do": "endGame([]);" } ]
        """;

    /// <summary>A standing rule that never settles once armed: it hits the firing limit.</summary>
    public const string NeverSettles = """
        "vars": [ { "id": "armed", "initial": false }, { "id": "counter", "initial": 0 } ],
        "phases": [ { "id": "main", "actions": ["arm", "noop"] } ],
        "actions": [ { "id": "arm", "effect": "armed = true;" }, { "id": "noop", "effect": "log(\"x\");" } ],
        "rules": [ { "id": "spin", "on": "always", "if": "armed and counter < 1000", "do": "counter += 1;" } ]
        """;

    /// <summary>Elimination through <c>order</c>: players leave one by one; the last one standing wins.</summary>
    public const string Elimination = """
        "phases": [ { "id": "play", "actions": ["out", "stay"] } ],
        "actions": [ { "id": "out", "effect": "order = without(order, me); log(me.name + \" is out\"); current = next(me);" },
                     { "id": "stay", "effect": "current = next(me);" } ],
        "rules": [ { "id": "last", "on": "always", "if": "count(order) == 1", "do": "endGame(order);" } ]
        """;

    /// <summary>Derived and owner-only variables, plus a hidden one.</summary>
    public const string Vars = """
        "vars": [
          { "id": "gold", "scope": "player", "initial": 4, "label": "Gold", "show": true, "visibility": "owner" },
          { "id": "rich", "scope": "player", "label": "Rich", "show": true, "compute": "player.gold > 5" },
          { "id": "total", "scope": "shared", "label": "Total", "show": true, "compute": "sum(players, p => p.gold)" },
          { "id": "secret", "scope": "shared", "initial": "TOPSECRET", "label": "Secret", "show": true, "visibility": "hidden" } ],
        "phases": [ { "id": "main", "actions": ["earn"] } ],
        "actions": [ { "id": "earn", "effect": "me.gold += 2; current = next(me);" } ],
        "rules": [ { "id": "end", "on": "always", "if": "total >= 40", "do": "endGame([]);" } ]
        """;

    /// <summary>Per-piece visibility: reveal to one player, hide from everyone, clear on move.</summary>
    public const string PeekGame = """
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "deck", "scope": "shared", "visibility": "hidden" } ],
        "vars": [ { "id": "n", "initial": 0 } ],
        "setup": "move(box, deck); reveal(first(deck), [at(players, 1)]); reveal(last(deck), \"nobody\");",
        "phases": [ { "id": "main", "actions": ["draw"] } ],
        "actions": [ { "id": "draw", "effect": "n += 1; move(last(deck), box);" } ],
        "rules": [ { "id": "end", "on": "always", "if": "n >= 3", "do": "endGame([]);" } ]
        """;

    /// <summary>A rotating tile with changeable state; the game ends after a few turns.</summary>
    public const string Tiles = """
        "components": [ { "id": "tiles", "zone": "bag", "product": { "n": ["road", "field"] },
                          "vars": [ { "id": "rotation", "initial": 0 }, { "id": "claimedBy", "initial": null } ] } ],
        "zones": [ { "id": "bag", "scope": "shared", "visibility": "public" } ],
        "vars": [ { "id": "moves", "initial": 0 } ],
        "phases": [ { "id": "main", "actions": ["rotate", "claim"] } ],
        "actions": [ { "id": "rotate", "params": [ { "name": "t", "from": "bag" } ], "effect": "t.rotation = (t.rotation + 1) % 4; moves += 1;" },
                     { "id": "claim", "params": [ { "name": "t", "from": "bag" } ], "effect": "t.claimedBy = me; moves += 1;" } ],
        "rules": [ { "id": "end", "on": "always", "if": "moves >= 6", "do": "endGame([]);" } ],
        "view": { "card": { "label": "card.n", "rotation": "card.rotation" } }
        """;

    /// <summary>Claiming links on a hand-written map; the game ends when every link is claimed.</summary>
    public const string Route = """
        "components": [ { "id": "wagon", "zone": "box", "count": 4 } ],
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" } ],
        "boards": [ { "id": "net", "linkPlaces": true, "spaces": [ { "id": "A", "label": "Amberton" }, { "id": "B", "label": "Birch" }, { "id": "C", "label": "Cedar" } ],
                      "links": [ { "id": "ab", "from": "A", "to": "B" }, { "id": "bc", "from": "B", "to": "C" } ] } ],
        "phases": [ { "id": "main", "actions": ["claim"] } ],
        "actions": [ { "id": "claim", "params": [ { "name": "route", "label": "Route", "from": "filter(links(net), l => count(l) == 0)" } ],
          "effect": "move(last(box), route);" } ],
        "rules": [ { "id": "full", "on": "always", "if": "all(links(net), l => count(l) > 0)", "do": "endGame([]);" } ]
        """;

    /// <summary>Anyone may act, in any order: the first claim wins and the second fails its own require.</summary>
    public const string Race2 = """
        "vars": [ { "id": "claimed", "initial": "" } ],
        "phases": [ { "id": "race", "active": "all", "actions": ["claim"] } ],
        "actions": [ { "id": "claim", "require": [ { "when": "claimed == \"\"", "message": "Too late." } ],
                      "effect": "claimed = me.name; endGame([me]);" } ]
        """;

    /// <summary>A score per player recorded when the game ends.</summary>
    public const string Scored = """
        "vars": [ { "id": "pts", "scope": "player", "initial": 0 } ],
        "phases": [ { "id": "main", "actions": ["finish", "earn"] } ],
        "actions": [ { "id": "earn", "effect": "me.pts += 3; current = next(me);" },
                     { "id": "finish", "effect": "endGame([me]);" } ],
        "result": { "score": "player.pts * 10 + player.seat" }
        """;

    /// <summary>
    /// A race with no turns: two cards face up, whoever first names the one symbol they share takes the left card and the next card
    /// replaces it. Whoever loses the race fails the action's own requirement (the pair has changed under them).
    /// </summary>
    public const string SymbolRace = """
        "components": [
          { "id": "cardA", "zone": "deck", "props": { "symbols": ["sun", "key", "leaf"] } },
          { "id": "cardB", "zone": "deck", "props": { "symbols": ["sun", "owl", "fish"] } },
          { "id": "cardC", "zone": "deck", "props": { "symbols": ["owl", "star", "leaf"] } } ],
        "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" },
                   { "id": "left", "scope": "shared", "visibility": "public" },
                   { "id": "right", "scope": "shared", "visibility": "public" },
                   { "id": "won", "scope": "player", "visibility": "public" } ],
        "setup": "move(first(deck), left); move(first(deck), right);",
        "phases": [ { "id": "spot", "active": "all", "actions": ["claim"] } ],
        "actions": [ { "id": "claim", "label": "Spot it", "params": [ { "name": "symbol", "from": "[\"sun\", \"key\", \"leaf\", \"owl\", \"fish\", \"star\"]" } ],
          "require": [ { "when": "count(left) > 0 and first(intersect(last(left).symbols, last(right).symbols)) == symbol", "message": "Not the shared symbol." } ],
          "effect": "move(last(left), me.won); if (count(deck) > 0) { move(last(deck), left); }" } ],
        "rules": [ { "id": "done", "on": "always", "if": "count(left) == 0", "do": "endGame([maxBy(players, p => count(p.won))]);" } ],
        "view": { "card": { "parts": "card.symbols", "partLabel": "s => s", "partImage": "s => s" } }
        """;

    /// <summary>Pieces on pieces: nine units that can be stacked, a piece type only <c>create</c> makes, and a hidden zone.</summary>
    public const string Structure = """
        "components": [ { "id": "unit", "zone": "pool", "count": 9 },
                        { "id": "flag", "zone": "pool", "count": 0, "vars": [ { "id": "hits", "initial": 0 } ] } ],
        "zones": [ { "id": "pool", "scope": "shared", "visibility": "public" },
                   { "id": "camp", "scope": "shared", "visibility": "public" },
                   { "id": "vault", "scope": "shared", "visibility": "hidden" } ],
        "vars": [ { "id": "made", "initial": 0 }, { "id": "r", "initial": null } ],
        "rules": [ { "id": "count", "on": "moved", "if": "from == null", "do": "made += 1;" } ],
        "phases": [ { "id": "main", "actions": ["finish"] } ],
        "actions": [ { "id": "finish", "effect": "endGame([me]);" } ]
        """;

    /// <summary>The structure game with a setup script, in which a piece id such as <c>c3</c> may be written bare (it is quoted here).</summary>
    public static string StructureWith(string setup) =>
        Structure + ", \"setup\": " + System.Text.Json.JsonSerializer.Serialize(
            System.Text.RegularExpressions.Regex.Replace(setup, "(?<![\\w\"#])c(\\d+)(?![\\w\"])", "\"c$1\""));

    /// <summary>Definitions that random play can finish, with a sensible player count each.</summary>
    public static readonly IReadOnlyList<(string Name, string Sections, int Players)> Finishable =
    [
        ("race", Race, 2), ("sealed-bid", SealedBid, 3), ("sealed-bid-reversed", SealedBidReversed, 3), ("skip", Skip, 2),
        ("window", Window, 2), ("chain", Chain, 2), ("elimination", Elimination, 3), ("vars", Vars, 2), ("peek", PeekGame, 2),
        ("tiles", Tiles, 2), ("route", Route, 2), ("race2", Race2, 3), ("scored", Scored, 3),
        ("symbol-race", SymbolRace, 2), ("structure", Structure, 2),
        .. InputGames.Finishable,
    ];

    public static JsonObject Definition(string sections) => WithSections(sections);

    public static CompiledGame Game(string sections, int min = 1, int max = 4)
    {
        var d = WithSections(sections);
        d["meta"]!["minPlayers"] = min;
        d["meta"]!["maxPlayers"] = max;
        return Compile(d);
    }
}

namespace Meepliton.Tests.Engine;

/// <summary>Tiny test-only games for the richer action parameters (format reference, 15.1).</summary>
internal static class InputGames
{
    /// <summary>Melding: choose three or more cards that form a run (a set, in any order). Needs exactly two players.</summary>
    public const string Meld = """
        "components": [ { "id": "cards", "zone": "deck", "product": { "n": [1, 2, 3, 4, 5, 6, 7, 8] } } ],
        "zones": [ { "id": "deck", "scope": "shared", "visibility": "hidden" },
                   { "id": "hand", "scope": "player", "visibility": "owner" },
                   { "id": "table", "scope": "shared", "visibility": "public" } ],
        "vars": [ { "id": "melded", "scope": "player", "initial": 0, "show": true } ],
        "functions": [ { "id": "isRun", "params": ["cs"],
                         "body": "count(distinct(map(cs, c => c.n))) == count(cs) and max(map(cs, c => c.n)) - min(map(cs, c => c.n)) == count(cs) - 1" } ],
        "setup": "shuffle(deck); foreach (p in players) { move(take(reverse(deck), 3), p.hand); }",
        "phases": [ { "id": "play", "actions": ["meld", "discard"] } ],
        "actions": [
          { "id": "meld", "label": "Meld", "params": [ { "name": "cards", "label": "Cards", "kind": "pickMany", "from": "me.hand", "min": 3, "max": 8 } ],
            "require": [ { "when": "isRun(cards)", "message": "Those cards must form a run." } ],
            "effect": "foreach (c in cards) { move(c, table); } me.melded += count(cards); log(me.name + \" melds \" + join(map(cards, c => c.n), \",\")); current = next(me);" },
          { "id": "discard", "params": [ { "name": "c", "label": "Card", "from": "me.hand" } ],
            "effect": "move(c, table); current = next(me);" } ],
        "rules": [ { "id": "out", "on": "always", "if": "any(players, p => count(p.hand) == 0)",
                     "do": "endGame([first(filter(players, p => count(p.hand) == 0))]);" } ]
        """;

    /// <summary>An open bid: the amount is a number that has to beat the high bid and be affordable.</summary>
    public const string Bid = """
        "vars": [ { "id": "high", "initial": 0 }, { "id": "leader", "initial": null }, { "id": "turns", "initial": 0 },
                  { "id": "gold", "scope": "player", "initial": 10, "show": true } ],
        "phases": [ { "id": "auction", "actions": ["bid", "pass"] } ],
        "actions": [
          { "id": "bid", "label": "Bid", "params": [ { "name": "amount", "label": "Amount", "kind": "number", "min": 1, "max": "me.gold" } ],
            "require": [ { "when": "amount > high", "message": "You must beat the high bid." } ],
            "effect": "high = amount; leader = me; turns += 1; current = next(me);" },
          { "id": "pass", "effect": "turns += 1; current = next(me);" } ],
        "rules": [ { "id": "done", "on": "always", "if": "turns >= 6", "do": "endGame(leader == null ? [] : [leader]);" } ]
        """;

    /// <summary>Programmed moves: choose two or three command cards in order; they run one after another.</summary>
    public const string Program = """
        "vars": [ { "id": "pos", "initial": 0 }, { "id": "rounds", "initial": 0 }, { "id": "trail", "initial": "" } ],
        "phases": [ { "id": "run", "actions": ["program"] } ],
        "actions": [
          { "id": "program", "label": "Program", "params": [ { "name": "steps", "label": "Commands", "kind": "order",
                                                              "from": "[\"step\", \"jump\", \"back\", \"wait\"]", "min": 2, "max": 3 } ],
            "effect": "foreach (s in steps) { trail += s + \" \"; if (s == \"step\") { pos += 1; } else if (s == \"jump\") { pos += 3; } else if (s == \"back\") { pos = max(pos - 1, 0); } } rounds += 1; current = next(me);" } ],
        "rules": [ { "id": "done", "on": "always", "if": "rounds >= 3 or pos >= 8", "do": "endGame([]);" } ]
        """;

    /// <summary>Word entry: a word from a list and one free-text clue that is logged.</summary>
    public const string Words = """
        "vars": [ { "id": "spoken", "initial": "" }, { "id": "turns", "initial": 0 }, { "id": "score", "scope": "player", "initial": 0 } ],
        "phases": [ { "id": "talk", "actions": ["say"] } ],
        "actions": [
          { "id": "say", "label": "Say", "params": [
              { "name": "word", "label": "Word", "kind": "text", "oneOf": "[\"cat\", \"dog\", \"bird\"]" },
              { "name": "clue", "label": "Clue", "kind": "text", "maxLength": 20 } ],
            "effect": "spoken = word; me.score += length(word); turns += 1; log(me.name + \": \" + clue); current = next(me);" } ],
        "rules": [ { "id": "done", "on": "always", "if": "turns >= 4", "do": "endGame([]);" } ]
        """;

    /// <summary>Secret submissions at the same time: a number and a short note each.</summary>
    public const string SecretNotes = """
        "vars": [ { "id": "total", "initial": 0 } ],
        "phases": [ { "id": "write", "mode": "simultaneous", "active": "all", "actions": ["answer"],
                      "rules": [ { "on": "resolved", "do": "log(\"All notes in\"); goto(\"done\");" } ] },
                    { "id": "done", "actions": ["noop"], "rules": [ { "on": "entered", "do": "endGame([]);" } ] } ],
        "actions": [
          { "id": "answer", "params": [ { "name": "n", "label": "Number", "kind": "number", "min": 0, "max": 9 },
                                        { "name": "note", "label": "Note", "kind": "text", "maxLength": 12 } ],
            "effect": "total += n; log(me.name + \" wrote \" + note);" },
          { "id": "noop", "effect": "log(\"x\");" } ]
        """;

    public static readonly IReadOnlyList<(string Name, string Sections, int Players)> Finishable =
    [
        ("meld", Meld, 2), ("bid", Bid, 3), ("program", Program, 2), ("words", Words, 2), ("secret-notes", SecretNotes, 3),
    ];
}

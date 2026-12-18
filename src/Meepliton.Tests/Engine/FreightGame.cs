using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// A throwaway game for the tests of sections 29 to 31: players pay goods to own links, deliver along owned links (every link pays
/// its owner), and anybody whose turn it is not may offer a swap of goods, which the player to move may accept. Hands are hidden.
/// </summary>
internal static class FreightGame
{
    public const string Kinds = """kindsOf("goods", "kind")""";

    public static JsonObject Definition(string meta = "", string phaseExtra = "", string offerExtra = "")
    {
        var d = WithSections($$"""
            "zones": [ { "id": "supply", "scope": "shared", "visibility": "hidden" },
                       { "id": "bank", "scope": "shared", "visibility": "hidden" },
                       { "id": "hand", "scope": "player", "visibility": "owner" } ],
            "components": [ { "id": "goods", "zone": "supply", "product": { "kind": ["wood", "clay", "reed"], "n": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] } } ],
            "boards": [ { "id": "map", "drawLinks": true, "vars": [ { "id": "owner", "on": "link", "type": "player" } ],
                "spaces": [ { "id": "a", "label": "A" }, { "id": "b", "label": "B" }, { "id": "c", "label": "C", "props": { "town": true } },
                            { "id": "d", "label": "D", "props": { "town": true } }, { "id": "e", "label": "E" }, { "id": "f", "label": "F" } ],
                "links": [ { "id": "ab", "from": "a", "to": "b" }, { "id": "bc", "from": "b", "to": "c" }, { "id": "cd", "from": "c", "to": "d" },
                           { "id": "be", "from": "b", "to": "e" }, { "id": "ef", "from": "e", "to": "f" }, { "id": "fd", "from": "f", "to": "d" } ] } ],
            "vars": [ { "id": "offerBy", "initial": null }, { "id": "give", "initial": null }, { "id": "want", "initial": null },
                      { "id": "turns", "initial": 0 }, { "id": "swaps", "initial": 0 }, { "id": "delivered", "initial": null },
                      { "id": "score", "scope": "player", "initial": 0 } ],
            "setup": "foreach (p in players) { foreach (k in kindsOf(\"goods\", \"kind\")) { moveAmounts(supply, p.hand, put(tally([], x => x), k, 2), \"kind\"); } } shuffle(supply);",
            "phases": [ { "id": "main", {{phaseExtra}} "also": [ { "actions": ["offer"] } ], "actions": ["build", "deliver", "accept", "decline", "pass"] } ],
            "actions": [
              { "id": "build", "label": "Build",
                "params": [ { "name": "track", "label": "Track", "from": "filter(links(map), l => l.owner == null)" },
                            { "name": "pay", "label": "Payment", "kind": "amounts", "from": "{{Esc(Kinds)}}",
                              "each": "k => count(me.hand, c => c.kind == k)", "min": 2, "max": 2 } ],
                "effect": "moveAmounts(me.hand, bank, pay, \"kind\"); track.owner = me;" },
              { "id": "deliver", "label": "Deliver",
                "params": [ { "name": "path", "label": "Route", "kind": "order", "start": "space(map, \"a\")", "via": "l => l.owner != null",
                              "stop": "s => s.town == true", "end": "s => s.town == true", "max": 4 } ],
                "effect": "foreach (l in path) { l.owner.score += 1; } me.score += 2; delivered = map(path, l => l.id);" },
              { "id": "offer", "label": "Offer a swap", {{offerExtra}}
                "params": [ { "name": "mine", "label": "You give", "kind": "amounts", "from": "{{Esc(Kinds)}}",
                              "each": "k => count(me.hand, c => c.kind == k)", "min": 1, "max": 2 },
                            { "name": "theirs", "label": "You get", "kind": "amounts", "from": "{{Esc(Kinds)}}", "each": { "max": 2 }, "min": 1, "max": 2 } ],
                "require": [ { "when": "offerBy == null", "message": "There is already an offer." } ],
                "effect": "offerBy = me; give = mine; want = theirs; log(me.name + \" offers a swap.\");" },
              { "id": "accept", "label": "Accept the offer",
                "require": [ { "when": "offerBy != null", "message": "Nobody has offered anything." },
                             { "when": "offerBy == null || hasAmounts(me.hand, want, \"kind\")", "message": "You do not have what they ask for." } ],
                "effect": "moveAmounts(offerBy.hand, me.hand, give, \"kind\"); moveAmounts(me.hand, offerBy.hand, want, \"kind\"); offerBy = null; give = null; want = null; swaps += 1; log(me.name + \" accepts.\");" },
              { "id": "decline", "label": "Decline the offer",
                "require": [ { "when": "offerBy != null", "message": "Nobody has offered anything." } ],
                "effect": "offerBy = null; give = null; want = null;" },
              { "id": "pass", "label": "Pass", "effect": "move(take(reverse(supply), 1), me.hand); offerBy = null; give = null; want = null; turns += 1; current = next(me);" } ],
            "rules": [ { "id": "end", "on": "always", "if": "turns >= 24 || any(players, p => p.score >= 8)", "do": "endGame(filter(players, p => p.score == max(map(players, q => q.score))));" } ]
            """);
        d["meta"]!["minPlayers"] = 2;
        d["meta"]!["maxPlayers"] = 4;
        if (meta != "")
            foreach (var (key, value) in JsonNode.Parse("{" + meta + "}")!.AsObject().ToList())
                d["meta"]![key] = value?.DeepClone();
        return d;
    }

    private static string Esc(string text) => text.Replace("\"", "\\\"");

    /// <summary>How many of each kind a player holds, read from the state (never from a view).</summary>
    public static (int Wood, int Clay, int Reed) Hand(CompiledGame game, JsonDocument state, string player)
    {
        var kinds = Zone(state, "hand|" + player).Select(id => KindOf(state, id)).ToList();
        return (kinds.Count(k => k == "wood"), kinds.Count(k => k == "clay"), kinds.Count(k => k == "reed"));
    }

    /// <summary>The goods are laid out kind by kind, ten of each, in the order of the definition.</summary>
    public static string KindOf(JsonDocument state, string id)
    {
        var all = state.RootElement.GetProperty("zones").EnumerateObject().SelectMany(z => z.Value.EnumerateArray().Select(x => x.GetString()!))
            .OrderBy(x => int.Parse(x[1..])).ToList();
        var at = all.IndexOf(id);
        return at < 10 ? "wood" : at < 20 ? "clay" : "reed";
    }
}

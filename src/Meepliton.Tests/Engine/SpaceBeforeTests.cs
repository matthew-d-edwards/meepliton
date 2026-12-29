using System.Text.Json.Nodes;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary><c>spaceBefore(piece)</c>: the space a move took a piece off, so it can be filled within that same move.</summary>
public class SpaceBeforeTests
{
    private static JsonObject Refill()
    {
        var d = WithSections("""
            "zones": [ { "id": "deck" }, { "id": "stash", "scope": "player" } ],
            "components": [ { "id": "gem", "zone": "deck", "count": 4 } ],
            "boards": [ { "id": "row", "generate": { "kind": "grid", "rows": 1, "cols": 2 } } ],
            "vars": [ { "id": "r", "initial": null }, { "id": "before", "initial": null } ]
            """);
        d["setup"] = "move(last(deck), space(row, 0, 0));";
        d["actions"] = JsonNode.Parse("""
            [ { "id": "take", "params": [ { "name": "gem", "from": "filter(pieces(\"gem\"), g => spaceOf(g) != null)" } ],
                "effect": "before = [spaceBefore(gem).id, spaceOf(gem).id]; move(gem, me.stash); move(last(deck), spaceBefore(gem)); r = spaceBefore(gem).id;" },
              { "id": "look", "params": [ { "name": "gem", "from": "me.stash" } ], "effect": "r = spaceBefore(gem);" } ]
            """);
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "take", "look" ] } ]""");
        return d;
    }

    [Fact]
    public void The_space_left_is_filled_within_the_same_move_and_forgotten_after_it()
    {
        var game = Compile(Refill());
        var state = Start(game);
        var first = Zone(state, "row@0,0").Single();
        Assert.Null(Do(game, ref state, "p1", "take", new { gem = first }).Rejection);
        Assert.Equal("[\"0,0\",\"0,0\"]", GlobalVar(state, "before").GetRawText());
        Assert.Equal("\"0,0\"", GlobalVar(state, "r").GetRawText());
        Assert.NotEqual(first, Zone(state, "row@0,0").Single());

        Do(game, ref state, "p2", "take", new { gem = Zone(state, "row@0,0").Single() });
        Assert.Null(Do(game, ref state, "p1", "look", new { gem = first }).Rejection);
        Assert.Equal("null", GlobalVar(state, "r").GetRawText());
    }
}

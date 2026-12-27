using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>A piece or space that is not there reads as nothing and nothing moves (format reference, 38).</summary>
public class NothingIsSafeTests
{
    private const string Json = """
    {
      "schemaVersion": 5,
      "meta": { "name": "Nothing", "minPlayers": 2, "maxPlayers": 2 },
      "components": [ { "id": "stone", "zone": "box", "vars": [ { "id": "mark", "initial": 0 } ], "items": [ { "id": "r1", "props": { "value": 3 } } ] } ],
      "zones": [ { "id": "box" }, { "id": "empty" } ],
      "boards": [ { "id": "mat", "generate": { "kind": "grid", "rows": 2, "cols": 2 } } ],
      "vars": [ { "id": "seen", "scope": "shared", "initial": 0 } ],
      "phases": [ { "id": "play", "active": "current", "actions": [ "poke" ] } ],
      "actions": [ { "id": "poke", "require": [ { "when": "!(last(empty).value > 1) && count(space(mat, 5, 5)) == 0", "message": "no" } ],
        "effect": "move(last(empty), box); move(last(box), space(mat, 9, 9)); last(empty).mark = 1; if (spaceOf(last(empty)) == null && owner(last(empty)) == null && placeOf(last(empty)) == null && last(empty).value == null && !any(space(mat, 5, 5), x => true)) { seen = 1; }" } ]
    }
    """;

    [Fact]
    public void Reading_and_moving_what_is_not_there_does_nothing()
    {
        var game = TestKit.Compile(Json);
        var state = TestKit.Start(game, 2, 1);
        Assert.Null(TestKit.Do(game, ref state, TestKit.Current(state), "poke", null).Rejection);
        Assert.Equal(1, TestKit.GlobalVar(state, "seen").GetInt32());
        Assert.Equal(["c1"], TestKit.Zone(state, "box"));
    }

    [Fact]
    public void A_property_of_nobody_is_neither_set_nor_added_to()
    {
        // A tie has no only leader: "add to their score" does nothing, although nothing + 1 alone would be a rule error.
        var game = TestKit.Compile(Json.Replace("\"effect\": \"move(last(empty), box);", "\"effect\": \"last(empty).mark = last(empty).mark + 1; last(empty).mark = 1 - last(empty).mark; move(last(empty), box);"));
        var state = TestKit.Start(game, 2, 1);
        Assert.Null(TestKit.Do(game, ref state, TestKit.Current(state), "poke", null).Rejection);
        Assert.Equal(1, TestKit.GlobalVar(state, "seen").GetInt32());
    }
}

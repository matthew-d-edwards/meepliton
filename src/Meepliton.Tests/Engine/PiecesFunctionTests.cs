using System.Text.Json;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary><c>pieces(type)</c>: every piece of a type, wherever it is (format reference, 30.4).</summary>
public class PiecesFunctionTests
{
    private const string Json = """
        {
          "schemaVersion": 5,
          "meta": { "name": "All", "minPlayers": 2, "maxPlayers": 2 },
          "zones": [
            { "id": "bag", "scope": "shared", "visibility": "hidden", "layout": "pile" },
            { "id": "hand", "scope": "player", "visibility": "owner", "layout": "fan" } ],
          "vars": [ { "id": "seen", "scope": "shared", "type": "number", "initial": 0 }, { "id": "high", "scope": "shared", "type": "number", "initial": 0 } ],
          "components": [
            { "id": "tile", "zone": "bag", "items": [ { "id": "a", "props": { "value": 1 } }, { "id": "b", "props": { "value": 4 } }, { "id": "c", "props": { "value": 5 } } ] },
            { "id": "coin", "zone": "bag", "items": [ { "id": "d", "props": { "value": 9 } } ] } ],
          "setup": "move(take(reverse(bag), 2), first(players).hand);",
          "actions": [ { "id": "look", "effect": "seen = count(pieces(\"tile\")); high = count(pieces(\"tile\"), x => x.value >= 4);" } ],
          "phases": [ { "id": "play", "active": "current", "actions": ["look"] } ]
        }
        """;

    [Fact]
    public void Counts_the_pieces_of_one_type_in_every_place()
    {
        var game = TestKit.Compile(Json);
        var state = TestKit.Start(game, 2, 1);
        Assert.Null(TestKit.Do(game, ref state, TestKit.Current(state), "look", null).Rejection);
        Assert.Equal(3, TestKit.GlobalVar(state, "seen").GetInt32());
        Assert.Equal(2, TestKit.GlobalVar(state, "high").GetInt32());
    }

    [Fact]
    public void An_unknown_type_is_a_rule_error()
    {
        var game = TestKit.Compile(Json.Replace("pieces(\\\"tile\\\"));", "pieces(\\\"nope\\\"));"));
        var state = TestKit.Start(game, 2, 1);
        var result = TestKit.Do(game, ref state, TestKit.Current(state), "look", null);
        Assert.Contains("nope", result.Rejection);
    }
}

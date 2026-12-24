using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>Pieces that start on a board's squares (format reference 7.1).</summary>
public class StartOnASpaceTests
{
    private static System.Text.Json.Nodes.JsonObject Game(string at) => TestKit.WithSections($$"""
        "boards": [ { "id": "b", "generate": { "kind": "grid", "rows": 2, "cols": 2 } } ],
        "components": [
          { "id": "things", "zone": "b@0,0", "items": [ { "id": "a", "at": "b@1,1" }, { "id": "c" } ] },
          { "id": "men", "zone": "b@0,0", "scope": "player", "items": [ { "id": "m", "at": ["b@0,1", "{{at}}"] } ] } ]
        """);

    [Fact]
    public void An_item_starts_where_it_says_and_a_players_piece_by_seat()
    {
        var state = TestKit.Start(TestKit.Compile(Game("b@1,0")), 3, 1);
        Assert.Equal(["c1"], TestKit.Zone(state, "b@1,1"));
        Assert.Equal(["c2", "c5"], TestKit.Zone(state, "b@0,0")); // no square said: the set's
        Assert.Equal(["c3"], TestKit.Zone(state, "b@0,1"));
        Assert.Equal(["c4"], TestKit.Zone(state, "b@1,0"));
    }

    [Fact]
    public void A_square_that_is_not_there_is_an_error() =>
        Assert.Contains("'b@5,5' is not a space", TestKit.Diagnose(Game("b@5,5")));
}

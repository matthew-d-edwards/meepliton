using System.Text.Json;
using Meepliton.Engine;
using Xunit;

namespace Meepliton.Tests.Engine;

/// <summary>Face-down pieces, showing several at once, what a back says, the "started" rule and a looping track drawn as a ring.</summary>
public class FaceAndRingTests
{
    private const string Sections = """
        "components": [ { "id": "chip", "zone": "table", "count": 3, "faceDown": true } ],
        "zones": [ { "id": "table", "label": "Table", "visibility": "public", "layout": "row" } ],
        "view": { "card": { "label": "\"Seven\"", "backLabel": "\"Chip\"" } },
        "vars": [ { "id": "seen", "initial": 0 }, { "id": "started", "initial": 0 } ],
        "rules": [ { "id": "go", "on": "started", "do": "started += 1;" } ],
        "actions": [
          { "id": "peek", "effect": "reveal(last(table), me); if (canSee(me, last(table))) { seen += 1; } if (canSee(next(me), last(table))) { seen += 10; }" },
          { "id": "all", "effect": "reveal(table, players); goto(\"other\");" },
          { "id": "back", "effect": "goto(\"play\");" }
        ],
        "phases": [ { "id": "play", "actions": ["peek", "all"] }, { "id": "other", "actions": ["back"] } ]
        """;

    private static JsonElement TableOf(CompiledGame game, JsonDocument state, string viewer)
    {
        using var view = GameEngine.Project(game, state.RootElement, viewer);
        return view.RootElement.GetProperty("zones").EnumerateArray().First(z => z.GetProperty("id").GetString() == "table").Clone();
    }

    [Fact]
    public void FaceDownPiecesSayOnlyWhatTheBackSays_UntilShown()
    {
        var game = TestKit.Compile(TestKit.WithSections(Sections));
        var state = TestKit.Start(game);
        var hidden = TableOf(game, state, "p1");
        Assert.Empty(hidden.GetProperty("cards").EnumerateArray());
        Assert.Equal(3, hidden.GetProperty("count").GetInt32());
        Assert.Equal("Chip", hidden.GetProperty("backLabel").GetString());

        Assert.Null(TestKit.Do(game, ref state, "p1", "peek").Rejection);
        Assert.Equal(1, TestKit.GlobalVar(state, "seen").GetInt32());
        Assert.Single(TableOf(game, state, "p1").GetProperty("cards").EnumerateArray());
        Assert.Empty(TableOf(game, state, "p2").GetProperty("cards").EnumerateArray());

        Assert.Null(TestKit.Do(game, ref state, "p1", "all").Rejection);
        var shown = TableOf(game, state, "p2");
        Assert.Equal(3, shown.GetProperty("cards").GetArrayLength());
        Assert.False(shown.TryGetProperty("backLabel", out _));
    }

    [Fact]
    public void StartedRunsOnceThoughTheFirstPhaseIsEnteredAgain()
    {
        var game = TestKit.Compile(TestKit.WithSections(Sections));
        var state = TestKit.Start(game);
        TestKit.Do(game, ref state, "p1", "all");
        Assert.Null(TestKit.Do(game, ref state, "p1", "back").Rejection);
        Assert.Equal(1, TestKit.GlobalVar(state, "started").GetInt32());
    }

    [Fact]
    public void ALoopingTrackWithoutRowsIsARing()
    {
        var game = TestKit.Compile(TestKit.WithSections(
            """ "boards": [ { "id": "ring", "label": "Ring", "generate": { "kind": "track", "count": 8, "loop": true } } ] """));
        var state = TestKit.Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var board = view.RootElement.GetProperty("boards")[0];
        Assert.True(board.GetProperty("loop").GetBoolean());
        var spaces = board.GetProperty("spaces").EnumerateArray()
            .Select(s => (X: s.GetProperty("x").GetDouble(), Y: s.GetProperty("y").GetDouble())).ToList();
        Assert.Equal(50, spaces[0].X);
        Assert.True(spaces[0].Y > 80, "the first space is at the bottom");
        Assert.True(spaces[2].X < 20 && spaces[4].Y < 20 && spaces[6].X > 80, "then clockwise");
    }
}

using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Format reference, section 41: looks of boards, places and values, and the line a move writes in the log.</summary>
public class LooksAndLogTests
{
    private const string Dressed = """
        "assets": [ { "name": "ring", "id": "a-ring" } ],
        "boards": [ { "id": "loop", "generate": { "kind": "track", "count": 6, "loop": true } } ],
        "vars": [
          { "id": "roll", "scope": "shared", "type": "number", "initial": 3, "show": true, "display": "die" },
          { "id": "score", "scope": "player", "type": "number", "initial": 2, "min": 0, "max": 12, "show": true, "display": "track" },
          { "id": "coins", "scope": "player", "type": "number", "initial": 4, "show": true, "display": "tokens" } ],
        "style": {
          "boards": { "loop": { "image": "ring", "shape": "round", "labelAt": "center", "area": [10, 12.5, 80, 75], "frame": false, "title": false } },
          "zones": { "box": { "frame": true, "title": false } } }
        """;

    [Fact]
    public void A_board_says_its_shape_where_its_words_go_and_where_its_spaces_lie_on_the_picture()
    {
        var game = Compile(WithSections(Dressed));
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var board = view.RootElement.GetProperty("style").GetProperty("boards").GetProperty("loop");
        Assert.Equal("round", board.GetProperty("shape").GetString());
        Assert.Equal("center", board.GetProperty("labelAt").GetString());
        Assert.Equal([10, 12.5, 80, 75], board.GetProperty("area").EnumerateArray().Select(n => n.GetDouble()).ToArray());
        Assert.False(board.GetProperty("frame").GetBoolean());
        Assert.False(board.GetProperty("title").GetBoolean());
        var zone = view.RootElement.GetProperty("style").GetProperty("zones").GetProperty("box");
        Assert.True(zone.GetProperty("frame").GetBoolean());
        Assert.False(zone.GetProperty("title").GetBoolean());
    }

    [Fact]
    public void The_usual_look_writes_none_of_it()
    {
        var game = Compile(WithSections("""
            "boards": [ { "id": "loop", "generate": { "kind": "track", "count": 6, "loop": true } } ],
            "style": { "boards": { "loop": { "shape": "filled", "labelAt": "below", "frame": true } } }
            """));
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var board = view.RootElement.GetProperty("style").GetProperty("boards").GetProperty("loop");
        foreach (var key in new[] { "shape", "labelAt", "area", "frame", "title" }) Assert.False(board.TryGetProperty(key, out _), key);
    }

    [Fact]
    public void A_space_can_be_written_with_less_than_it_says()
    {
        var game = Compile(WithSections("""
            "boards": [ { "id": "map", "spaces": [ { "id": "a", "label": "Harbour", "x": 20, "y": 50 }, { "id": "b", "label": "Mill", "x": 80, "y": 50 } ],
              "view": { "space": { "label": "space.label + \", prize 2\"", "name": "space.id == \"a\" ? space.label : space.label + \", prize 2\"" } } } ]
            """));
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var spaces = view.RootElement.GetProperty("boards")[0].GetProperty("spaces");
        Assert.Equal("Harbour, prize 2", spaces[0].GetProperty("label").GetString());
        Assert.Equal("Harbour", spaces[0].GetProperty("name").GetString());
        Assert.False(spaces[1].TryGetProperty("name", out _)); // the same as its label
    }

    [Theory]
    [InlineData("\"shape\": \"star\"", "shape")]
    [InlineData("\"labelAt\": \"left\"", "labelAt")]
    [InlineData("\"area\": [0, 0, 100]", "area")]
    [InlineData("\"area\": [0, 0, 2, 100]", "area")]
    public void A_look_the_engine_does_not_know_is_an_error(string look, string key)
    {
        var result = Validate(WithSections($$"""
            "boards": [ { "id": "loop", "generate": { "kind": "track", "count": 6, "loop": true } } ],
            "style": { "boards": { "loop": { {{look}} } } }
            """));
        Assert.Contains(result.Diagnostics, d => d.Severity == "error" && d.Path.EndsWith(key));
    }

    [Fact]
    public void A_value_says_how_it_is_drawn_and_a_track_how_long_it_is()
    {
        var game = Compile(WithSections(Dressed));
        using var state = Start(game);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        var roll = view.RootElement.GetProperty("globals").EnumerateArray().Single(v => v.GetProperty("id").GetString() == "roll");
        Assert.Equal("die", roll.GetProperty("display").GetString());
        Assert.False(roll.TryGetProperty("max", out _));
        var mine = view.RootElement.GetProperty("players")[0].GetProperty("vars").EnumerateArray().ToDictionary(v => v.GetProperty("id").GetString()!);
        Assert.Equal("track", mine["score"].GetProperty("display").GetString());
        Assert.Equal(12, mine["score"].GetProperty("max").GetInt32());
        Assert.Equal("tokens", mine["coins"].GetProperty("display").GetString());
        Assert.False(mine["coins"].TryGetProperty("max", out _));
    }

    private const string Moves = """
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "hand", "scope": "player", "visibility": "owner" }, { "id": "table", "scope": "shared", "visibility": "public" } ],
        "phases": [ { "id": "main", "actions": ["take", "show", "bid", "pass"] } ],
        "vars": [ { "id": "bid", "scope": "player", "type": "number", "initial": 0 } ],
        "actions": [
          { "id": "take", "label": "Take", "params": [ { "name": "c", "kind": "pick", "from": "box" } ], "effect": "move(c, me.hand);" },
          { "id": "show", "label": "Show", "params": [ { "name": "c", "kind": "pick", "from": "me.hand" } ], "effect": "move(c, table);" },
          { "id": "bid", "label": "Bid", "params": [ { "name": "n", "kind": "number", "min": 1, "max": 5 } ], "effect": "me.bid = n;" },
          { "id": "pass", "label": "Pass", "effect": "LOG" } ]
        """;

    private static string[] Log(JsonDocument state) => state.RootElement.GetProperty("log").EnumerateArray().Select(l => l.GetString()!).ToArray();

    [Fact]
    public void A_move_that_writes_nothing_is_logged_by_name_with_what_was_chosen_and_never_what_is_hidden()
    {
        var game = Compile(WithSections(Moves.Replace("LOG", "me.bid = 0;")));
        var state = Start(game);
        var card = Zone(state, "box")[0];
        var name = GameEngine.Project(game, state.RootElement, "p1").RootElement.GetProperty("zones").EnumerateArray()
            .Single(z => z.GetProperty("id").GetString() == "box").GetProperty("cards")[0].GetProperty("label").GetString();
        Assert.Null(Do(game, ref state, "p1", "take", new { c = card }).Rejection);
        Assert.Equal(["Player 1: Take"], Log(state)); // now in a hand only its owner sees
        Assert.Null(Do(game, ref state, "p1", "show", new { c = card }).Rejection);
        Assert.Equal($"Player 1: Show, {name}", Log(state)[^1]);
        Assert.Null(Do(game, ref state, "p1", "bid", new { n = 4 }).Rejection);
        Assert.Equal("Player 1: Bid", Log(state)[^1]); // a number may be a secret
    }

    [Fact]
    public void A_game_that_writes_its_own_log_is_left_to_it()
    {
        var game = Compile(WithSections(Moves.Replace("LOG", "log(\\\"passed\\\");")));
        var state = Start(game);
        Assert.Null(Do(game, ref state, "p1", "take", new { c = Zone(state, "box")[0] }).Rejection);
        Assert.Empty(Log(state));
        Assert.Null(Do(game, ref state, "p1", "pass").Rejection);
        Assert.Equal(["passed"], Log(state));
    }
}

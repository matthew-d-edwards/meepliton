using System.Text.Json;
using System.Text.Json.Nodes;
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
    public void A_move_that_writes_nothing_is_logged_for_the_mover_by_name_with_what_was_chosen()
    {
        var game = Compile(WithSections(Moves.Replace("LOG", "me.bid = 0;")));
        Assert.False(game.Open); // a hand only its owner sees
        var state = Start(game);
        var card = Zone(state, "box")[0];
        var name = Card(game, state, "p1", "box", card);
        Assert.Equal([$"Player 1: Take {name}"], AutoLogTests.Move(game, ref state, "p1", "take", new { c = card }));
        Assert.Equal([$"Player 1: {name} left box"], Log(state)); // what anyone else saw: it is in a hand now
        Assert.Equal([$"Player 1: Show {name}"], AutoLogTests.Move(game, ref state, "p1", "show", new { c = card }));
        Assert.Equal($"Player 1: {name} \u2192 table", Log(state)[^1]);
        Assert.Equal(["Player 1: Bid"], AutoLogTests.Move(game, ref state, "p1", "bid", new { n = 4 })); // a typed number is never written
        Assert.Equal("Player 1 acted", Log(state)[^1]); // a value nobody is shown: nothing to see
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

    // ---- in a game that hides anything, nobody but the mover reads the action's name or what was chosen ----

    private const string Secrets = """
        "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "table", "scope": "shared", "visibility": "public" },
                   { "id": "pile", "scope": "shared", "visibility": "hidden" }, { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "boards": [ { "id": "map", "spaces": [ { "id": "a", "label": "Harbour", "x": 20, "y": 50 }, { "id": "b", "label": "Mill", "x": 80, "y": 50 } ] } ],
        "phases": [ { "id": "main", "actions": ["choose", "mark", "like", "hide", "rock", "paper", "call", "down", "take", "both"] },
                    { "id": "all", "mode": "simultaneous", "active": "all", "actions": ["stay", "leave"] } ],
        "vars": [
          { "id": "secret", "scope": "player", "type": "text", "initial": "", "visibility": "owner", "show": true },
          { "id": "target", "scope": "player", "type": "player", "initial": null, "visibility": "owner", "show": true },
          { "id": "liked", "scope": "player", "type": "piece", "initial": null, "visibility": "owner", "show": true },
          { "id": "den", "scope": "player", "type": "place", "initial": null, "visibility": "owner", "show": true },
          { "id": "trump", "scope": "shared", "type": "text", "initial": "", "show": true },
          { "id": "turns", "scope": "shared", "type": "number", "initial": 0, "show": true } ],
        "setup": "move(take(box, 1), table);",
        "actions": [
          { "id": "choose", "label": "Choose", "params": [ { "name": "w", "kind": "pick", "from": "[\"walrus\", \"teapot\"]" } ], "effect": "me.secret = w;" },
          { "id": "mark", "label": "Mark", "params": [ { "name": "p", "kind": "pick", "from": "opponents(me)" } ], "effect": "me.target = p; turns = turns + 1;" },
          { "id": "like", "label": "Like", "params": [ { "name": "c", "kind": "pick", "from": "table" } ], "effect": "me.liked = c;" },
          { "id": "hide", "label": "Hide", "params": [ { "name": "s", "kind": "pick", "from": "spaces(map)" } ], "effect": "me.den = s;" },
          { "id": "rock", "label": "Rock", "effect": "me.secret = \"rock\";" },
          { "id": "paper", "label": "Paper", "effect": "me.secret = \"paper\";" },
          { "id": "call", "label": "Call", "params": [ { "name": "w", "kind": "pick", "from": "[\"walrus\", \"teapot\"]" } ], "effect": "trump = w;" },
          { "id": "down", "label": "Set down", "params": [ { "name": "c", "kind": "pick", "from": "me.hand" } ], "effect": "move(c, pile);" },
          { "id": "take", "label": "Take", "params": [ { "name": "c", "kind": "pick", "from": "box" } ], "effect": "move(c, me.hand);" },
          { "id": "both", "label": "Meet", "effect": "goto(\"all\");" },
          { "id": "stay", "label": "Stay", "effect": "me.secret = \"stay\";" },
          { "id": "leave", "label": "Leave", "effect": "me.secret = \"leave\";" } ]
        """;

    private static readonly string[] Seats = ["p1", "p2", "onlooker"];

    private static string LastLine(CompiledGame game, JsonDocument state, string viewer)
    {
        using var view = GameEngine.Project(game, state.RootElement, viewer);
        return view.RootElement.GetProperty("log").EnumerateArray().Last().GetString()!;
    }

    private static string Card(CompiledGame game, JsonDocument state, string viewer, string zone, string id)
    {
        using var view = GameEngine.Project(game, state.RootElement, viewer);
        return view.RootElement.GetProperty("zones").EnumerateArray().Single(z => z.GetProperty("key").GetString() == zone)
            .GetProperty("cards").EnumerateArray().Single(c => c.GetProperty("id").GetString() == id).GetProperty("label").GetString()!;
    }

    [Theory]
    [InlineData("choose", "w", "walrus", "Player 1: Choose walrus", "Player 1 acted")]
    [InlineData("mark", "p", "p2", "Player 1: Mark Player 2", "Player 1: turns 0 \u2192 1")]
    [InlineData("hide", "s", "map@a", "Player 1: Hide Harbour", "Player 1 acted")]
    [InlineData("rock", null, null, "Player 1: Rock", "Player 1 acted")]
    [InlineData("call", "w", "teapot", "Player 1: Call teapot", "Player 1: trump nothing \u2192 teapot")]
    public void The_mover_reads_the_move_and_everyone_else_only_what_they_saw_change(string action, string? name, string? value, string mine, string others)
    {
        var game = Compile(WithSections(Secrets));
        var state = Start(game);
        var args = name is null ? null : new Dictionary<string, string> { [name] = value! };
        Assert.Equal([mine], AutoLogTests.Move(game, ref state, "p1", action, args));
        foreach (var other in Seats.Skip(1)) Assert.Equal(others, LastLine(game, state, other));
    }

    [Fact]
    public void A_secret_chosen_again_is_still_a_secret()
    {
        var game = Compile(WithSections(Secrets));
        var state = Start(game);
        foreach (var _ in new[] { 1, 2 })
        {
            AutoLogTests.Move(game, ref state, "p1", "rock");
            Assert.Equal("Player 1 acted", LastLine(game, state, "p2"));
        }
    }

    [Fact]
    public void A_public_piece_remembered_in_secret_is_not_named_to_others()
    {
        var game = Compile(WithSections(Secrets));
        var state = Start(game);
        var card = Zone(state, "table")[0];
        var label = Card(game, state, "p1", "table", card);
        Assert.Equal([$"Player 1: Like {label}"], AutoLogTests.Move(game, ref state, "p1", "like", new { c = card }));
        foreach (var other in Seats.Skip(1)) Assert.Equal("Player 1 acted", LastLine(game, state, other));
    }

    [Fact]
    public void A_piece_moved_out_of_sight_is_named_only_as_far_as_each_reader_saw_it()
    {
        var game = Compile(WithSections(Secrets));
        var state = Start(game);
        var card = Zone(state, "box")[^1];
        var label = Card(game, state, "p1", "box", card);
        Assert.Equal([$"Player 1: Take {label}"], AutoLogTests.Move(game, ref state, "p1", "take", new { c = card }));
        foreach (var other in Seats.Skip(1)) Assert.Equal($"Player 1: {label} left box", LastLine(game, state, other));
        Assert.Equal(["Player 1: Set down (a hidden piece)"], AutoLogTests.Move(game, ref state, "p1", "down", new { c = card })); // face down: nobody sees it
        foreach (var other in Seats.Skip(1)) Assert.DoesNotContain(label, LastLine(game, state, other));
    }

    [Fact]
    public void In_a_game_with_nothing_hidden_everyone_reads_the_move()
    {
        var game = Compile(WithSections("""
            "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "table", "scope": "shared", "visibility": "public" } ],
            "phases": [ { "id": "main", "actions": ["put"] } ],
            "actions": [ { "id": "put", "label": "Put", "params": [ { "name": "c", "kind": "pick", "from": "box" } ], "effect": "move(c, table);" } ]
            """));
        Assert.True(game.Open);
        var state = Start(game);
        var card = Zone(state, "box")[0];
        var label = Card(game, state, "p2", "box", card);
        AutoLogTests.Move(game, ref state, "p1", "put", new { c = card });
        foreach (var seat in Seats) Assert.Equal($"Player 1: Put {label}", LastLine(game, state, seat));
    }

    [Theory]
    [InlineData("\"visibility\": \"public\" } ]", "\"visibility\": \"public\" }, { \"id\": \"hand\", \"scope\": \"player\", \"visibility\": \"owner\" } ]")] // a place not everyone sees into
    [InlineData("\"visibility\": \"public\" }, { \"id\": \"table\"", "\"visibility\": \"top\" }, { \"id\": \"table\"")]
    [InlineData("\"visibility\": \"public\" }, { \"id\": \"table\"", "\"visibility\": \"public\", \"counts\": \"hidden\" }, { \"id\": \"table\"")]
    [InlineData("\"phases\"", "\"vars\": [ { \"id\": \"s\", \"scope\": \"player\", \"initial\": 0, \"visibility\": \"owner\" } ], \"phases\"")]
    [InlineData("\"actions\": [\"put\"] }", "\"actions\": [\"put\"] }, { \"id\": \"all\", \"mode\": \"simultaneous\", \"active\": \"all\", \"actions\": [\"put\"] }")]
    [InlineData("move(c, table);", "move(c, table); reveal(c, me);")]
    [InlineData("move(c, table);", "if (canSee(me, c)) { move(c, table); }")]
    [InlineData("\"phases\"", "\"prompts\": [ { \"id\": \"q\", \"text\": \"\\\"?\\\"\", \"choices\": [ { \"id\": \"ok\", \"label\": \"OK\" } ] } ], \"phases\"")]
    [InlineData("\"phases\"", "\"components\": [ { \"id\": \"things\", \"zone\": \"box\", \"count\": 3, \"faceDown\": true } ], \"phases\"")]
    public void Anything_hidden_at_all_makes_a_game_not_open(string from, string to)
    {
        const string open = """
            "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "table", "scope": "shared", "visibility": "public" } ],
            "phases": [ { "id": "main", "actions": ["put"] } ],
            "actions": [ { "id": "put", "label": "Put", "params": [ { "name": "c", "kind": "pick", "from": "box" } ], "effect": "move(c, table);" } ]
            """;
        Assert.Contains(from, open);
        Assert.True(Compile(WithSections(open)).Open);
        Assert.False(Compile(WithSections(open.Replace(from, to))).Open);
    }

    [Fact]
    public void Where_everyone_chooses_at_once_nobody_else_reads_which_was_chosen()
    {
        var game = Compile(WithSections(Secrets));
        var state = Start(game);
        AutoLogTests.Move(game, ref state, "p1", "both");
        Assert.Equal(["Player 1: Leave"], AutoLogTests.Move(game, ref state, "p1", "leave"));
        foreach (var other in Seats.Skip(1)) Assert.Equal("Player 1 acted", LastLine(game, state, other));
        Assert.Equal(["Player 2: Stay"], AutoLogTests.Move(game, ref state, "p2", "stay"));
        Assert.Equal("Player 2: Player 1's secret nothing \u2192 leave", LastLine(game, state, "p1")); // their own, now carried out
        Assert.Equal("Player 2 acted", LastLine(game, state, "onlooker"));
    }

    [Fact]
    public void Rules_as_trees_leave_data_called_when_alone_and_a_very_long_rule_as_text()
    {
        var long70 = string.Join(" && ", Enumerable.Repeat("true", 70));
        var def = WithSections($$"""
            "components": [ { "id": "events", "items": [ { "id": "a", "when": "1 == 1", "props": { "when": "dawn", "if": "so", "do": "it" } } ] } ],
            "style": { "icons": { "when": "clock" } },
            "rules": [ { "id": "r", "on": "always", "if": "{{long70}}", "do": "r = 1;" } ]
            """);
        var trees = GameEngine.AsTrees(JsonSerializer.SerializeToElement(def));
        var item = trees.GetProperty("components")[0].GetProperty("items")[0];
        Assert.Equal("dawn", item.GetProperty("props").GetProperty("when").GetString());
        Assert.Equal("so", item.GetProperty("props").GetProperty("if").GetString());
        Assert.Equal("clock", trees.GetProperty("style").GetProperty("icons").GetProperty("when").GetString());
        Assert.Equal(JsonValueKind.Object, item.GetProperty("when").ValueKind); // the one that is a rule
        Assert.Equal(JsonValueKind.String, trees.GetProperty("rules")[0].GetProperty("if").ValueKind);
        using var again = JsonDocument.Parse(trees.GetRawText()); // what is stored can be read back
    }

    [Fact]
    public void A_full_log_still_says_how_many_lines_were_ever_written()
    {
        var def = WithSections("""
            "components": [],
            "actions": [ { "id": "say", "effect": "foreach (i in range(1, 30)) { log(\"again\"); }" } ]
            """);
        def["phases"]![0]!["actions"] = JsonNode.Parse("""["say"]""");
        var game = Compile(def);
        var state = Start(game);
        foreach (var _ in Enumerable.Range(0, 3)) Assert.Null(Do(game, ref state, "p1", "say").Rejection);
        using var view = GameEngine.Project(game, state.RootElement, "p2");
        Assert.Equal(50, view.RootElement.GetProperty("log").GetArrayLength());
        Assert.Equal(90, view.RootElement.GetProperty("logTotal").GetInt64());
    }
}

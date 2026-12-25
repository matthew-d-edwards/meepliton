using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Small requests from game designers: naming, new list helpers, race messages (round three, stage C).</summary>
public class AuthorRequestTests
{
    // ---- no components ----

    [Fact]
    public void A_game_with_no_pieces_at_all_is_fine()
    {
        var d = MinimalDefinition();
        d.Remove("components");
        Assert.DoesNotContain(Validate(d).Diagnostics, x => x.Message.Contains("no components"));
        Assert.True(Validate(d).IsValid);
    }

    [Fact]
    public void A_game_whose_only_sets_are_per_player_has_components()
    {
        var d = WithSections("""
            "components": [ { "id": "tokens", "zone": "hand", "scope": "player", "count": 2 } ],
            "zones": [ { "id": "hand", "scope": "player", "visibility": "owner" } ]
            """);
        Assert.DoesNotContain(Validate(d).Diagnostics, x => x.Message.Contains("no components"));
    }

    // ---- what the designer saves ----

    [Fact]
    public void Part_lambdas_and_counts_may_be_text_a_parsed_tree_or_a_plain_number()
    {
        var asText = WithSections(""" "view": { "card": { "parts": "[1, 2]", "partLabel": "s => str(s)" } } """);
        var asTree = WithSections("""
            "view": { "card": { "parts": { "op": "list", "items": [ { "op": "lit", "value": 1 }, 2 ] },
                                "partLabel": { "op": "lambda", "param": "s", "body": { "op": "call", "fn": "str", "args": [ { "op": "ref", "name": "s" } ] } } } }
            """);
        Assert.True(Validate(asText).IsValid);
        Assert.True(Validate(asTree).IsValid);
        // Both come out as the same normalized tree.
        Assert.Equal(
            Validate(asText).Normalized!.RootElement.GetProperty("view").GetRawText(),
            Validate(asTree).Normalized!.RootElement.GetProperty("view").GetRawText());

        var meld = Validate(WithSections(InputGames.Meld));
        Assert.True(meld.IsValid);  // pickMany min/max written as plain numbers
    }

    // ---- names that match built-in functions ----

    private const string Reused = """
        "zones": [ { "id": "box", "scope": "shared" }, { "id": "first", "scope": "shared" } ],
        "boards": [ { "id": "map", "generate": { "kind": "grid", "rows": 2, "cols": 2 } } ],
        "vars": [ { "id": "count", "initial": 0 }, { "id": "total", "initial": 0 } ],
        "functions": [ { "id": "take", "params": ["n"], "body": "n * 2" } ],
        "procedures": [ { "id": "range", "params": ["x"], "body": "count += x;" } ],
        "setup": "range(5); total = take(4) + count + count(range(1, 3)) + count(first) + count(spaces(map));"
        """;

    [Fact]
    public void An_id_may_share_a_name_with_a_built_in_function()
    {
        var result = Validate(WithSections(Reused));
        Assert.True(result.IsValid, string.Join("; ", result.Diagnostics.Select(d => d.Message)));
        using var state = Start(result.Game!);
        Assert.Equal(20, GlobalVar(state, "total").GetInt32());   // 8 + 5 + 3 + 0 + 4
    }

    [Fact]
    public void A_function_with_a_built_in_name_wins_over_the_built_in_and_says_so()
    {
        var result = Validate(WithSections(Reused));
        Assert.Contains(result.Diagnostics, d => d.Severity == "warning" && d.Path == "functions[0].id" && d.Message.Contains("replaces the built-in"));
        Assert.Equal(8, EvaluateWith(""" "functions": [ { "id": "sum", "params": ["n"], "body": "n * 2" } ] """, "sum(4)").GetInt32());
    }

    [Fact]
    public void Clashes_with_built_in_values_and_commands_and_between_designer_ids_are_still_errors()
    {
        Assert.Contains("already used by a built-in value", Diagnose(WithSections(""" "zones": [ { "id": "box" }, { "id": "me" } ] """))!);
        Assert.Contains("already used by a built-in command", Diagnose(WithSections(""" "vars": [ { "id": "r", "initial": 0 }, { "id": "move", "initial": 0 } ] """))!);
        Assert.Contains("already used by a shared variable", Diagnose(WithSections(
            """ "vars": [ { "id": "r", "initial": 0 }, { "id": "take", "initial": 0 } ], "functions": [ { "id": "take", "params": [], "body": "1" } ] """))!);
    }

    // ---- flatten, groups, allOn ----

    [Fact]
    public void Flatten_joins_a_list_of_lists_and_zones()
    {
        Assert.Equal("1;2;3;4", string.Join(";", Evaluate("flatten([[1, 2], [], [3], [4]])").EnumerateArray().Select(x => x.GetInt32())));
        Assert.Equal(6L, EvaluateWith(Grid, "count(flatten(map(range(0, 1), r => filter(spaces(g), s => s.row == r))))").GetInt64());
        Assert.NotEqual("", EvaluationErrorWith(Grid, "flatten(5)"));
    }

    private const string Grid = """ "boards": [ { "id": "g", "generate": { "kind": "grid", "rows": 3, "cols": 3 } } ] """;

    [Fact]
    public void Groups_splits_spaces_into_connected_groups_in_one_pass()
    {
        // Columns 0 and 2 pass; column 1 does not, so there are two groups of three.
        var result = EvaluateWith(Grid, "map(groups(spaces(g), s => s.col != 1), grp => map(grp, s => s.id))");
        var groups = result.EnumerateArray().Select(g => string.Join(" ", g.EnumerateArray().Select(x => x.GetString()))).ToList();
        Assert.Equal(["0,0 1,0 2,0", "0,2 1,2 2,2"], groups);

        // A diagonal-only pair is not connected by orthogonal links.
        Assert.Equal(2L, EvaluateWith(Grid, "count(groups(spaces(g), s => s.id == \"0,0\" or s.id == \"1,1\"))").GetInt64());
        Assert.Equal(0L, EvaluateWith(Grid, "count(groups(spaces(g), s => false))").GetInt64());
        Assert.Equal(1L, EvaluateWith(Grid, "count(groups(spaces(g), s => true))").GetInt64());
    }

    [Fact]
    public void Groups_joins_only_along_the_links_that_pass_the_second_test()
    {
        const string diagonal = "s => s.id == \"0,0\" or s.id == \"1,1\"";
        const string board = """ "boards": [ { "id": "g", "generate": { "kind": "grid", "rows": 3, "cols": 3, "diagonals": true } } ] """;
        Assert.Equal(1L, EvaluateWith(board, $"count(groups(spaces(g), {diagonal}))").GetInt64());
        Assert.Equal(2L, EvaluateWith(board, $"count(groups(spaces(g), {diagonal}, l => contains([\"n\", \"e\", \"s\", \"w\"], l.kind)))").GetInt64());
    }

    [Fact]
    public void Rows_and_cols_count_from_the_smallest_to_the_largest()
    {
        const string board = """ "boards": [ { "id": "g", "spaces": [ { "id": "a", "props": { "row": -2, "col": 0 } }, { "id": "b", "props": { "row": 1, "col": 0 } } ] } ] """;
        Assert.Equal(4L, EvaluateWith(board, "rows(g)").GetInt64());
        Assert.Equal(1L, EvaluateWith(board, "cols(g)").GetInt64());
    }

    [Fact]
    public void Groups_rejects_things_that_are_not_spaces()
    {
        Assert.Contains("needs a board space", EvaluationErrorWith(Grid, "groups([1, 2], s => true)"));
    }

    [Fact]
    public void AllOn_lists_everything_on_a_piece_at_any_depth()
    {
        const string stack = """
            "components": [ { "id": "crate", "zone": "box", "count": 4 } ],
            "vars": [ { "id": "all", "initial": null } ],
            "setup": "var cs = filter(box, c => true); move(at(cs, 1), on(at(cs, 0))); move(at(cs, 2), on(at(cs, 1))); move(at(cs, 3), on(at(cs, 0))); all = allOn(at(cs, 0));"
            """;
        // c1 carries c2 and c4; c2 carries c3. Each piece is followed by what it carries.
        var all = GlobalVar(Start(Compile(WithSections(stack))), "all").EnumerateArray().Select(x => x.GetString()).ToList();
        Assert.Equal(["c2", "c3", "c4"], all);
    }

    private static string EvaluationErrorWith(string sections, string expr)
    {
        var d = WithSections(sections);
        d["setup"] = $"r = {expr};";
        var result = Validate(d);
        if (!result.IsValid) return "invalid: " + string.Join("; ", result.Diagnostics.Select(x => x.Message));
        try
        {
            Start(result.Game!).Dispose();
            return "";
        }
        catch (InvalidOperationException e) { return e.Message; }
    }

    // ---- races and stale taps ----

    private const string Grab = """
        "components": [ { "id": "gems", "zone": "pool", "count": 3 } ],
        "zones": [ { "id": "pool", "scope": "shared" }, { "id": "bag", "scope": "shared" } ],
        "phases": [ { "id": "race", "active": "all", "actions": ["grab", "grabSure"] } ],
        "actions": [
          { "id": "grab", "params": [ { "name": "gem", "label": "Gem", "from": "pool" } ], "effect": "move(gem, bag);" },
          { "id": "grabSure", "stale": "Someone beat you to it.", "params": [ { "name": "gem", "label": "Gem", "from": "pool" } ], "effect": "move(gem, bag);" } ],
        "rules": [ { "id": "empty", "on": "always", "if": "count(pool) == 0", "do": "endGame(players);" } ]
        """;

    [Fact]
    public void A_pick_that_lost_a_race_gets_the_too_late_message_or_the_actions_own()
    {
        var game = Game(Grab, 2, 3);
        var state = Start(game, 3);
        Assert.True(Do(game, ref state, "p2", "grab", new { gem = "c1" }).Accepted);
        Assert.Equal("Too late — that is no longer available.", GameEngine.Apply(game, state.RootElement, "p1", Action("grab", new { gem = "c1" })).Rejection);
        Assert.Equal("Someone beat you to it.", GameEngine.Apply(game, state.RootElement, "p3", Action("grabSure", new { gem = "c1" })).Rejection);
        Assert.True(GameEngine.Apply(game, state.RootElement, "p1", Action("grab", new { gem = "c2" })).Accepted);
    }

    [Fact]
    public void Outside_a_race_a_stale_pick_is_just_not_a_valid_choice()
    {
        var game = Game(Grab.Replace("\"active\": \"all\"", "\"active\": \"current\""), 2, 3);
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "grab", new { gem = "c1" }).Accepted);
        Assert.Contains("not a valid choice", GameEngine.Apply(game, state.RootElement, "p1", Action("grab", new { gem = "c1" })).Rejection);
    }
}

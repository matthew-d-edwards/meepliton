using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Section 24: a list of moves that was cut short says so, and no rule outcome depends on how fast the machine is.</summary>
public class ListingCutTests
{
    /// <summary>A 30 by 30 choice of two numbers: 900 combinations, more than the 500 that are listed.</summary>
    private static JsonObject Wide(int side = 30, string require = "true")
    {
        var d = WithSections($$"""
            "boards": [ { "id": "grid", "generate": { "kind": "grid", "rows": 6, "cols": 6 } } ],
            "actions": [ { "id": "pair", "label": "Pair",
                "params": [ { "name": "a", "from": "range(1, {{side}})" }, { "name": "b", "from": "range(1, {{side}})" } ],
                "require": [ { "when": "{{require}}", "message": "no" } ],
                "effect": "r = a * 100 + b;" } ]
            """);
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "pair" ] } ]""");
        return d;
    }

    [Fact]
    public void A_list_cut_at_the_cap_says_so()
    {
        var game = Compile(Wide());
        using var state = Start(game);
        var list = GameEngine.ListLegalActions(game, state.RootElement, "p1");
        Assert.Equal(500, list.Actions.Count);
        Assert.Equal("count", list.Cut);
        Assert.Contains("500", list.Message);
    }

    [Fact]
    public void A_complete_list_is_not_marked()
    {
        var game = Compile(Wide(side: 20));
        using var state = Start(game);
        var list = GameEngine.ListLegalActions(game, state.RootElement, "p1");
        Assert.Equal(400, list.Actions.Count);
        Assert.Null(list.Cut);
        Assert.Null(list.Message);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        Assert.False(view.RootElement.TryGetProperty("legalActionsCut", out _));
    }

    [Fact]
    public void A_list_of_exactly_the_cap_is_not_marked()
    {
        // 25 x 20 = 500: everything was looked at, so nothing is missing.
        var d = Wide(side: 25, require: "b <= 20");
        var game = Compile(d);
        using var state = Start(game);
        var list = GameEngine.ListLegalActions(game, state.RootElement, "p1");
        Assert.Equal(500, list.Actions.Count);
        Assert.Null(list.Cut);
    }

    [Fact]
    public void The_view_carries_the_flag_only_for_the_player_whose_list_was_cut()
    {
        var game = Compile(Wide());
        using var state = Start(game);
        using var mine = GameEngine.Project(game, state.RootElement, "p1");
        Assert.Equal("count", mine.RootElement.GetProperty("legalActionsCut").GetString());
        Assert.Equal(500, mine.RootElement.GetProperty("legalActions").GetArrayLength());
        using var theirs = GameEngine.Project(game, state.RootElement, "p2");
        Assert.False(theirs.RootElement.TryGetProperty("legalActionsCut", out _));
    }

    [Fact]
    public void A_move_that_was_not_listed_is_still_accepted()
    {
        var game = Compile(Wide());
        var state = Start(game);
        var result = Do(game, ref state, "p1", "pair", new { a = 30, b = 30 });
        Assert.Null(result.Rejection);
        Assert.Equal(3030, GlobalVar(state, "r").GetInt32());
    }

    [Fact]
    public void A_list_that_ran_out_of_steps_says_so_and_keeps_what_it_found()
    {
        // Each combination costs well over 200 steps to check, so the 100,000 steps run out before 500 are listed.
        var d = Wide(require: "sum(range(1, 300), n => n) > a");
        var game = Compile(d);
        using var state = Start(game);
        var list = GameEngine.ListLegalActions(game, state.RootElement, "p1");
        Assert.Equal("steps", list.Cut);
        Assert.InRange(list.Actions.Count, 1, 499);
        // Same state, same answer: the cut depends on steps, never on time.
        var again = GameEngine.ListLegalActions(game, state.RootElement, "p1");
        Assert.Equal(list.Actions.Count, again.Actions.Count);
        using var view = GameEngine.Project(game, state.RootElement, "p1");
        Assert.Equal("steps", view.RootElement.GetProperty("legalActionsCut").GetString());
    }

    [Fact]
    public void The_simulator_counts_cut_lists_without_calling_them_failures()
    {
        var d = Wide();
        d["actions"]![0]!["effect"] = "r = a * 100 + b; endGame([me]);";
        var game = Compile(d);
        var report = GameEngine.Simulate(game, 2, 5, 3, CancellationToken.None);
        Assert.Equal(5, report.Completed);
        Assert.Equal(0, report.LimitHits);
        Assert.Equal(5, report.ListingCuts);
    }

    [Fact]
    public void The_validator_warns_about_an_action_that_cannot_be_listed_in_full()
    {
        var d = WithSections("""
            "boards": [ { "id": "grid", "generate": { "kind": "grid", "rows": 6, "cols": 6 } } ],
            "actions": [ { "id": "swap", "label": "Swap",
                "params": [ { "name": "a", "from": "spaces(grid)" }, { "name": "b", "from": "filter(spaces(grid), s => s != a)" } ],
                "effect": "log(\"x\");" } ]
            """);
        d["phases"] = JsonNode.Parse("""[ { "id": "main", "actions": [ "swap" ] } ]""");
        var warning = Validate(d).Diagnostics.Single(x => x.Severity == Diagnostic.Warning && x.Path == "actions[0].params");
        Assert.Contains("1,296", warning.Message);
        Assert.Contains("500", warning.Message);
    }

    [Fact]
    public void No_example_draws_the_listing_warning()
    {
        foreach (var (id, json) in ExampleDefinitions.Games)
            Assert.DoesNotContain(Validate(json).Diagnostics, x => x.Message.Contains("combinations"));
    }

    [Fact]
    public void A_heavy_action_is_rejected_by_steps_alone_and_always_the_same_way()
    {
        // 20 x 1,000 x 30 steps is far over 100,000: the limit is a count of steps, so the answer never depends on the machine.
        var d = WithSetup("");
        d["actions"]![0]!["effect"] = "foreach (i in range(1, 1000)) { foreach (j in range(1, 1000)) { r = i + j; } }";
        var game = Compile(d);
        var state = Start(game);
        var first = Do(game, ref state, "p1", "noop");
        var second = Do(game, ref state, "p1", "noop");
        Assert.Equal("Rule limit exceeded: more than 100,000 steps in one action.", first.Rejection);
        Assert.Equal(first.Rejection, second.Rejection);
    }

    [Fact]
    public void The_engine_has_no_wall_clock_limit()
    {
        Assert.Null(typeof(EngineLimits).GetProperty("MaxWallClock"));
        Assert.DoesNotContain(typeof(GameEngine).Assembly.GetTypes().Where(t => t.Name == "Budget").SelectMany(t => t.GetFields(
            System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic)), f => f.Name.Contains("Ticks", StringComparison.OrdinalIgnoreCase));
    }
}

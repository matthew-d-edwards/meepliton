using System.Text.Json;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>The builder's "Try it" insight: the trace of an action, Explain, and the seed.</summary>
public class InsightTests
{
    private static readonly DateTimeOffset Now = new(2030, 1, 1, 0, 0, 0, TimeSpan.Zero);

    /// <summary>go changes n; a triggered rule logs it; a standing rule moves to phase b, where another ends the game.</summary>
    private const string Journey = """
        "vars": [ { "id": "n", "initial": 0 } ],
        "phases": [ { "id": "a", "label": "Start", "actions": ["go"] }, { "id": "b", "label": "Finish", "actions": ["noop"] } ],
        "actions": [ { "id": "go", "label": "Go", "effect": "n = 1;" }, { "id": "noop", "effect": "log(\"x\");" } ],
        "rules": [
          { "id": "watch", "on": "changed", "var": "n", "do": "log(\"n changed\");" },
          { "id": "leave", "on": "always", "if": "n == 1", "do": "n = 2; goto(\"b\");" },
          { "id": "end", "on": "always", "if": "phase == \"b\"", "do": "endGame(players);" } ]
        """;

    private static ApplyResult Traced(CompiledGame game, JsonDocument state, string player, string type, object? args = null) =>
        GameEngine.Apply(game, state.RootElement, player, Action(type, args), Now, trace: true);

    // ---- trace ----

    [Fact]
    public void The_trace_lists_what_the_cycle_did_in_order_with_paths()
    {
        var game = Game(Journey, 1, 2);
        var result = Traced(game, Start(game), "p1", "go");
        Assert.True(result.Accepted, result.Rejection);
        var trace = result.Trace!;
        Assert.Equal(
            new[]
            {
                "check/accepted", "do/effect", "react/rule", "settle/rule", "react/rule", "advance/goto", "settle/rule", "finish/gameOver",
            },
            trace.Select(t => $"{t.Step}/{t.Kind}").ToArray());

        Assert.Equal("actions[0]", trace[0].Path);
        Assert.Equal("actions[0].effect", trace[1].Path);
        Assert.Equal(("watch", "rules[0]"), (trace[2].RuleId, trace[2].Path));
        Assert.Equal(("leave", "rules[1]"), (trace[3].RuleId, trace[3].Path));
        Assert.Equal("phases[1]", trace[5].Path);
        Assert.Equal(("end", "rules[2]"), (trace[6].RuleId, trace[6].Path));
        Assert.All(trace, t => Assert.False(string.IsNullOrWhiteSpace(t.Text)));
        Assert.Contains("changed from 0 to 1", trace[2].Text);
        Assert.Contains("Finish", trace[5].Text);
    }

    [Fact]
    public void The_trace_is_off_by_default_so_normal_play_pays_nothing()
    {
        var game = Game(Journey, 1, 2);
        var plain = GameEngine.Apply(game, Start(game).RootElement, "p1", Action("go"));
        Assert.Null(plain.Trace);
        var timed = GameEngine.Apply(game, Start(game).RootElement, "p1", Action("go"), Now);
        Assert.Null(timed.Trace);
        // asking for a trace changes nothing else
        var traced = Traced(game, Start(game), "p1", "go");
        Assert.Equal(plain.NewState!.RootElement.GetRawText(), traced.NewState!.RootElement.GetRawText());
    }

    [Fact]
    public void A_refused_action_has_a_trace_that_says_which_requirement_or_check_rule_refused_it()
    {
        var game = Game("""
            "vars": [ { "id": "gold", "initial": 1 } ],
            "phases": [ { "id": "shop", "actions": ["buy", "gift"] } ],
            "actions": [
              { "id": "buy", "params": [ { "name": "cost", "from": "[1, 2]" } ],
                "require": [ { "when": "cost <= gold", "message": "Too expensive." } ], "effect": "gold -= cost;" },
              { "id": "gift", "effect": "gold += 1;" } ],
            "rules": [ { "id": "nogifts", "on": "check", "action": "gift", "if": "true", "deny": "No gifts today." } ]
            """, 1, 2);
        var state = Start(game);

        var expensive = Traced(game, state, "p1", "buy", new { cost = 2 });
        Assert.False(expensive.Accepted);
        var t1 = Assert.Single(expensive.Trace!);
        Assert.Equal(("check", "require", "actions[0].require[0].when"), (t1.Step, t1.Kind, t1.Path));
        Assert.Contains("Too expensive.", t1.Text);

        var gift = Traced(game, state, "p1", "gift");
        var t2 = Assert.Single(gift.Trace!);
        Assert.Equal(("check", "denied", "nogifts", "rules[0].if"), (t2.Step, t2.Kind, t2.RuleId, t2.Path));

        var wrongPlayer = Traced(game, state, "stranger", "gift");
        Assert.Equal("refused", Assert.Single(wrongPlayer.Trace!).Kind);
    }

    [Fact]
    public void The_trace_covers_submissions_timers_and_a_rule_error()
    {
        var bids = Game(SealedBid, 2, 2);
        var state = Start(bids);
        var first = Traced(bids, state, "p1", "bid", new { amount = 3 });
        Assert.Equal(new[] { "check/accepted", "do/submission" }, first.Trace!.Select(t => $"{t.Step}/{t.Kind}").ToArray());
        Assert.Contains("1 still to choose", first.Trace![1].Text);
        state = first.NewState!;
        var second = Traced(bids, state, "p2", "bid", new { amount = 4 });
        Assert.Equal(
            new[] { "check/accepted", "do/submission", "do/resolve", "do/effect", "do/effect", "do/afterAll" },
            second.Trace!.Take(6).Select(t => $"{t.Step}/{t.Kind}").ToArray());

        var fuse = Game("""
            "setup": "startTimer(\"fuse\", 5);",
            "rules": [ { "id": "bang", "on": "timer", "timer": "fuse", "do": "log(\"bang\");" } ]
            """, 1, 2);
        var timed = GameEngine.CreateInitialState(fuse, Players(1), 1, Now);
        var tick = GameEngine.Apply(fuse, timed.RootElement, "p1", Action("$tick"), Now.AddSeconds(6), trace: true);
        Assert.Equal(new[] { "check/tick", "do/timer", "react/rule" }, tick.Trace!.Select(t => $"{t.Step}/{t.Kind}").ToArray());
        Assert.Contains("timer 'fuse' ran out", tick.Trace![2].Text);

        var broken = Game("""
            "vars": [ { "id": "n", "initial": 0 } ],
            "phases": [ { "id": "main", "actions": ["boom"] } ],
            "actions": [ { "id": "boom", "effect": "n = 1 / n;" } ]
            """, 1, 2);
        var bad = Traced(broken, Start(broken), "p1", "boom");
        Assert.False(bad.Accepted);
        Assert.Equal("finish/error", $"{bad.Trace![^1].Step}/{bad.Trace![^1].Kind}");
    }

    // ---- explain ----

    private const string Shop = """
        "vars": [ { "id": "gold", "scope": "player", "initial": 5, "show": true } ],
        "phases": [ { "id": "shop", "actions": ["buy", "rest", "gift", "sell"] } ],
        "actions": [
          { "id": "buy", "label": "Buy", "params": [ { "name": "item", "label": "Item", "from": "[1, 2, 3]" } ],
            "require": [ { "when": "item <= me.gold", "message": "Too expensive." } ],
            "effect": "me.gold -= item; current = next(me);" },
          { "id": "rest", "label": "Rest", "effect": "current = next(me);" },
          { "id": "gift", "label": "Gift", "effect": "current = next(me);" },
          { "id": "sell", "label": "Sell", "params": [ { "name": "thing", "label": "Thing to sell", "from": "[]" } ], "effect": "current = next(me);" } ],
        "rules": [ { "id": "broke", "on": "check", "if": "me.gold == 0 and action == \"gift\"", "deny": "You are broke; no gifts." } ]
        """;

    private static ActionExplanation Of(IReadOnlyList<ActionExplanation> list, string action) => list.Single(e => e.Action == action);

    [Fact]
    public void Explain_says_which_listed_actions_are_available_and_why_the_others_are_not()
    {
        var game = Game(Shop, 2, 2);
        var state = Start(game);
        var mine = GameEngine.Explain(game, state.RootElement, "p1");
        Assert.Equal(new[] { "buy", "rest", "gift", "sell" }, mine.Select(e => e.Action).ToArray());
        Assert.True(Of(mine, "buy").Available);
        Assert.True(Of(mine, "rest").Available);
        Assert.Null(Of(mine, "rest").Reason);

        var sell = Of(mine, "sell");
        Assert.False(sell.Available);
        Assert.Equal(("noCandidates", "Thing to sell"), (sell.Kind, sell.Param));

        var theirs = GameEngine.Explain(game, state.RootElement, "p2");
        Assert.All(theirs, e => Assert.Equal(("notActive", false), (e.Kind, e.Available)));
        Assert.Equal("It's not your turn.", theirs[0].Reason);
    }

    [Fact]
    public void Explain_gives_the_failing_requirement_with_its_message_and_path_or_the_denying_check_rule()
    {
        var game = Game(Shop, 2, 2);
        var broke = Edit(Start(game), s => SetPlayerVar(s, "p1", "gold", 0));
        var list = GameEngine.Explain(game, broke.RootElement, "p1");

        var buy = Of(list, "buy");
        Assert.False(buy.Available);
        Assert.Equal(("require", "Too expensive.", "actions[0].require[0].when"), (buy.Kind, buy.Reason, buy.Path));

        var gift = Of(list, "gift");
        Assert.Equal(("denied", "You are broke; no gifts.", "broke", "rules[0].if"), (gift.Kind, gift.Reason, gift.RuleId, gift.Path));
        Assert.True(Of(list, "rest").Available);
    }

    [Fact]
    public void Explain_can_name_one_action_even_when_the_phase_does_not_list_it_and_knows_when_the_game_is_over()
    {
        var game = Game(Journey, 1, 2);
        var state = Start(game);
        var notListed = Assert.Single(GameEngine.Explain(game, state.RootElement, "p1", "noop"));
        Assert.Equal("notInPhase", notListed.Kind);
        Assert.Contains("Start", notListed.Reason);
        Assert.Equal("notInPhase", Assert.Single(GameEngine.Explain(game, state.RootElement, "p1", "nothing")).Kind);

        var over = Do(game, ref state, "p1", "go");
        Assert.True(over.GameOver);
        Assert.All(GameEngine.Explain(game, state.RootElement, "p1"), e => Assert.Equal("over", e.Kind));
    }

    [Fact]
    public void Explain_agrees_with_the_legal_actions_for_every_example_start()
    {
        foreach (var (id, _) in ExampleDefinitions.Games)
        {
            var game = Example(id);
            using var state = GameEngine.CreateInitialState(game, Players(game.MinPlayers), 3, Now);
            for (var seat = 1; seat <= game.MinPlayers; seat++)
            {
                var legal = GameEngine.GetLegalActions(game, state.RootElement, $"p{seat}").Select(a => a.Type).ToHashSet();
                var explained = GameEngine.Explain(game, state.RootElement, $"p{seat}");
                foreach (var e in explained.Where(e => e.Kind != "error"))
                    Assert.True(e.Available == legal.Contains(e.Action), $"{id} p{seat} {e.Action}: {e.Kind} {e.Reason}");
            }
        }
    }

    // ---- seed ----

    [Fact]
    public void The_seed_is_given_when_the_game_is_made_and_can_be_read_back()
    {
        var game = Game(Race, 1, 2);
        using var a = GameEngine.CreateInitialState(game, Players(2), 123456789012UL);
        Assert.Equal(123456789012UL, GameEngine.ReadSeed(a.RootElement));
        using var b = GameEngine.CreateInitialState(game, Players(2), 123456789012UL);
        Assert.Equal(a.RootElement.GetRawText(), b.RootElement.GetRawText());
        using var c = GameEngine.CreateInitialState(game, Players(2), ulong.MaxValue);
        Assert.Equal(ulong.MaxValue, GameEngine.ReadSeed(c.RootElement));
        using var empty = JsonDocument.Parse("{}");
        Assert.Throws<ArgumentException>(() => GameEngine.ReadSeed(empty.RootElement));
    }

    [Fact]
    public void A_different_seed_shuffles_differently()
    {
        var game = Example("pig");
        using var a = GameEngine.CreateInitialState(game, Players(2), 1);
        using var b = GameEngine.CreateInitialState(game, Players(2), 2);
        Assert.NotEqual(GameEngine.ReadSeed(a.RootElement), GameEngine.ReadSeed(b.RootElement));
    }
}

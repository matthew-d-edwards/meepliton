using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Section 21.2: rules that watch an expression (<c>on: "changed"</c>, <c>of: "count(pile)"</c>).</summary>
public class WatchTests
{
    /// <summary>
    /// Three things, put on the pile by setup. Two rules watch <c>count(pile)</c>: <c>out</c> only acts when it reaches 0,
    /// <c>any</c> writes every change to <c>trail</c>.
    /// </summary>
    private const string Sections = """
        "zones": [ { "id": "box", "scope": "shared" }, { "id": "pile", "scope": "shared" },
                   { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "components": [ { "id": "things", "zone": "box", "count": 3 } ],
        "vars": [ { "id": "trail", "initial": "" }, { "id": "n", "initial": 0 } ],
        "setup": "foreach (c in box) { move(c, pile); }",
        "phases": [ { "id": "main", "actions": ["take", "bounce", "noop", "pass", "mix"] } ],
        "actions": [
          { "id": "noop", "effect": "n += 1;" },
          { "id": "take", "effect": "move(last(pile), me.hand);" },
          { "id": "bounce", "effect": "var c = last(pile); move(c, me.hand); move(c, pile);" },
          { "id": "pass", "effect": "move(last(pile), me.hand); current = next(current);" },
          { "id": "mix", "effect": "shuffle(pile); move(last(pile), me.hand);" } ],
        "rules": [
          { "id": "out", "on": "changed", "of": "count(pile)", "if": "new == 0", "do": "trail += \"out:\" + old + \">\" + new + \";\";" },
          { "id": "any", "on": "changed", "of": "count(pile)", "do": "trail += \"n:\" + old + \">\" + new + \";\";" } ]
        """;

    private static JsonObject Def(Action<JsonObject>? change = null)
    {
        var d = Definition(Sections);
        d["meta"]!["minPlayers"] = 2;
        d["meta"]!["maxPlayers"] = 2;
        change?.Invoke(d);
        return d;
    }

    private static CompiledGame GameOf(Action<JsonObject>? change = null) => Compile(Def(change));

    private static string Trail(JsonDocument state) => GlobalVar(state, "trail").GetString()!;

    private static JsonElement Watched(JsonDocument state) => state.RootElement.GetProperty("watched");

    /// <summary>The diagnostics of the pile game with other rules.</summary>
    private static string? Error(string rules, string severity = "error") => Diagnose(Def(d => d["rules"] = JsonNode.Parse(rules)), severity);

    // ---- when it fires ----

    [Fact]
    public void The_value_after_setup_is_the_baseline_and_fires_nothing()
    {
        var game = GameOf();
        var state = Start(game, 2);
        Assert.Equal("", Trail(state));
        Assert.Equal(3, Watched(state).GetProperty("out").GetInt32());
        Assert.Equal(3, Watched(state).GetProperty("any").GetInt32());
        Assert.Equal(["out", "any"], Watched(state).EnumerateObject().Select(p => p.Name));
    }

    [Fact]
    public void What_the_first_onEnter_changes_fires()
    {
        var game = GameOf(d => d["phases"]![0]!["rules"] = JsonNode.Parse("""[ { "on": "entered", "do": "move(last(pile), first(players).hand);" } ]"""));
        var state = Start(game, 2);
        Assert.Equal("n:3>2;", Trail(state));
    }

    [Fact]
    public void It_fires_for_each_change_and_the_condition_picks_the_moment()
    {
        var game = GameOf();
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.Equal("n:3>2;", Trail(state));
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.Equal("n:3>2;n:2>1;", Trail(state));
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.Equal("n:3>2;n:2>1;out:1>0;n:1>0;", Trail(state));   // 'out' fired once, when the pile ran out; rules in definition order
        Assert.True(Do(game, ref state, "p1", "noop").Accepted);
        Assert.Equal("n:3>2;n:2>1;out:1>0;n:1>0;", Trail(state));   // nothing changed: nothing fires again
    }

    [Fact]
    public void A_change_that_is_undone_within_the_action_fires_nothing()
    {
        var game = GameOf();
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "bounce").Accepted);
        Assert.Equal("", Trail(state));
        Assert.Equal(3, Watched(state).GetProperty("any").GetInt32());
    }

    [Fact]
    public void Watched_values_settle_before_standing_rules()
    {
        var game = GameOf(d => d["rules"]!.AsArray().Add(JsonNode.Parse("""{ "id": "end", "on": "always", "if": "count(pile) == 0", "do": "endGame(players);" }""")));
        var state = Start(game, 2);
        for (var i = 0; i < 3; i++) Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.Equal(JsonValueKind.Object, state.RootElement.GetProperty("result").ValueKind);   // the game is over...
        Assert.EndsWith("out:1>0;n:1>0;", Trail(state));                                             // ...and the watching rules ran first
    }

    [Fact]
    public void A_rule_that_keeps_changing_what_it_watches_hits_the_firing_limit()
    {
        var game = GameOf(d => d["rules"] = JsonNode.Parse("""[ { "id": "loop", "on": "changed", "of": "n + 0", "do": "n += 1;" } ]"""));
        var state = Start(game, 2);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("noop"));
        Assert.False(result.Accepted);
        Assert.Contains("more than 200 triggered rules", result.Rejection);
    }

    [Fact]
    public void A_state_without_a_stored_value_takes_the_first_one_it_sees_as_the_baseline()
    {
        var game = GameOf();
        var state = Edit(Start(game, 2), s => s.Remove("watched"));
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.Equal("", Trail(state));
        Assert.Equal(2, Watched(state).GetProperty("any").GetInt32());
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.Equal("n:2>1;", Trail(state));
    }

    // ---- undo, confirmations, determinism, the view ----

    [Fact]
    public void Taking_a_move_back_restores_the_value_and_fires_nothing()
    {
        var game = GameOf(d => d["meta"]!["undo"] = "step");
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.Equal("n:3>2;", Trail(state));
        Assert.Equal(2, Watched(state).GetProperty("any").GetInt32());

        var back = Do(game, ref state, "p1", "$undo");
        Assert.True(back.Accepted, back.Rejection);
        Assert.Equal("", Trail(state));
        Assert.Equal(3, Watched(state).GetProperty("any").GetInt32());
        Assert.Equal(3, Zone(state, "pile").Length);

        Assert.True(Do(game, ref state, "p1", "noop").Accepted);   // the next action sees nothing to react to
        Assert.Equal("", Trail(state));
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.Equal("n:3>2;", Trail(state));
    }

    [Fact]
    public void Trying_an_action_out_for_a_confirmation_leaves_the_real_state_alone()
    {
        var game = GameOf(d => d["meta"]!["confirm"] = "last");
        var state = Start(game, 2);
        var before = state.RootElement.GetRawText();
        Assert.True(Do(game, ref state, "p1", "pass").Accepted);   // it would end the turn: the game tries it on a copy, then asks
        Assert.Equal("", Trail(state));
        Assert.Equal(3, Watched(state).GetProperty("any").GetInt32());
        Assert.Equal(3, Zone(state, "pile").Length);
        Assert.Equal(Watched(JsonDocument.Parse(before)).GetRawText(), Watched(state).GetRawText());

        var id = PromptTests.OpenPromptId(game, state, "p1");
        Assert.True(Do(game, ref state, "p1", "$answer", new { prompt = id, choice = "yes" }).Accepted);
        Assert.Equal("n:3>2;", Trail(state));
        Assert.Equal(2, Watched(state).GetProperty("any").GetInt32());
    }

    [Fact]
    public void The_same_seed_and_moves_give_the_same_state()
    {
        static string Play()
        {
            var game = GameOf();
            var state = Start(game, 2, seed: 99);
            foreach (var action in new[] { "mix", "noop", "bounce", "mix", "take" })
                Assert.True(Do(game, ref state, "p1", action).Accepted);
            return state.RootElement.GetRawText();
        }
        var first = Play();
        Assert.Equal(first, Play());
        using var end = JsonDocument.Parse(first);
        Assert.Equal("n:3>2;n:2>1;out:1>0;n:1>0;", Trail(end));
    }

    [Fact]
    public void No_players_view_contains_the_watched_values()
    {
        var game = GameOf();
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        foreach (var player in new[] { "p1", "p2" })
        {
            using var view = GameEngine.Project(game, state.RootElement, player);
            Assert.False(view.RootElement.TryGetProperty("watched", out _));
            Assert.DoesNotContain("\"watched\"", view.RootElement.GetRawText());
        }
    }

    [Fact]
    public void A_game_that_watches_nothing_stores_nothing()
    {
        var game = GameOf(d => d["rules"] = new JsonArray());
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.False(state.RootElement.TryGetProperty("watched", out _));
    }

    // ---- limits and errors ----

    [Fact]
    public void At_most_forty_rules_may_watch_an_expression()
    {
        static string Rules(int n) =>
            "[" + string.Join(",", Enumerable.Range(0, n).Select(i => $$"""{ "id": "w{{i}}", "on": "changed", "of": "count(pile) + {{i}}", "do": "n += 0;" }""")) + "]";
        Assert.Null(Error(Rules(40)));
        Assert.Equal("rules: At most 40 rules may watch an expression.", Error(Rules(41)));
    }

    [Fact]
    public void A_watched_value_that_takes_too_long_ends_the_action_in_plain_words()
    {
        var game = GameOf(d => d["rules"] = JsonNode.Parse(
            """[ { "id": "slow", "on": "changed", "of": "n == 0 ? 0 : count(filter(range(1, 1000), a => a > 0))", "do": "log(\"x\");" } ]"""));
        var state = Start(game, 2);
        var before = state.RootElement.GetRawText();
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("noop"));
        Assert.False(result.Accepted);
        Assert.Equal("The watched value of rule 'slow' took more than 2,000 steps; watch something simpler.", result.Rejection);
        Assert.Equal(before, state.RootElement.GetRawText());
    }

    [Fact]
    public void A_watched_value_that_cannot_be_worked_out_rejects_the_action_and_names_the_rule()
    {
        var game = GameOf(d => d["rules"] = JsonNode.Parse("""[ { "id": "share", "on": "changed", "of": "6 / count(pile)", "do": "log(\"x\");" } ]"""));
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("take"));
        Assert.False(result.Accepted);
        Assert.Equal("Rule error: The watched value of rule 'share' could not be worked out: Division by zero.", result.Rejection);
    }

    [Fact]
    public void A_watched_value_must_be_something_that_can_be_kept()
    {
        var game = GameOf(d =>
        {
            d["boards"] = JsonNode.Parse("""[ { "id": "land", "spaces": [ { "id": "a" } ] } ]""");
            d["rules"] = JsonNode.Parse("""[ { "id": "odd", "on": "changed", "of": "land", "do": "log(\"x\");" } ]""");
        });
        var error = Assert.Throws<InvalidOperationException>(() => Start(game, 2));
        Assert.Contains("The watched value of rule 'odd' could not be worked out: it gives a board, which cannot be kept", error.Message);
    }

    [Fact]
    public void A_watched_expression_may_not_use_random_or_me_or_event_names()
    {
        Assert.Contains("random()", Error("""[ { "id": "r", "on": "changed", "of": "random(1, 6)", "do": "n += 0;" } ]"""));
        Assert.Contains("'me' cannot be used in a watched value", Error("""[ { "id": "r", "on": "changed", "of": "count(me.hand)", "do": "n += 0;" } ]"""));
        Assert.Contains("Unknown name 'old'", Error("""[ { "id": "r", "on": "changed", "of": "old + 1", "do": "n += 0;" } ]"""));
        // The rule itself sees old and new, and no thing.
        Assert.Null(Error("""[ { "id": "r", "on": "changed", "of": "count(current.hand)", "if": "new > old", "do": "n += 0;" } ]"""));
        Assert.Contains("Unknown name 'thing'", Error("""[ { "id": "r", "on": "changed", "of": "count(pile)", "do": "log(str(thing));" } ]"""));
    }

    [Fact]
    public void The_trace_says_the_watched_value_changed()
    {
        var game = GameOf();
        var state = Start(game, 2);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("take"), DateTimeOffset.UnixEpoch, trace: true);
        Assert.Contains(result.Trace!, t => t.RuleId == "any" && t.Text == "Rule 'any' ran because the value it watches changed from 3 to 2.");
    }

    // ---- a worked-out value, and a value of each player ----

    private const string Totals = """
        "zones": [ { "id": "box", "scope": "shared" }, { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "components": [ { "id": "things", "zone": "box", "product": { "n": [9, 8, 7, 6, 5] } } ],
        "vars": [ { "id": "trail", "initial": "" }, { "id": "out", "scope": "player", "initial": false },
                  { "id": "total", "scope": "player", "compute": "sum(player.hand, c => c.n)" },
                  { "id": "left", "compute": "count(box)" } ],
        "phases": [ { "id": "main", "actions": ["take", "give", "swap", "noop"] } ],
        "actions": [
          { "id": "noop", "effect": "log(\"x\");" },
          { "id": "take", "effect": "move(first(box), me.hand);" },
          { "id": "give", "effect": "foreach (p in players) { move(first(box), p.hand); }" },
          { "id": "swap", "effect": "var c = first(box); move(c, me.hand); move(c, box, \"bottom\");" } ],
        "rules": [
          { "id": "bust", "on": "changed", "of": "player.total", "if": "new > 16", "do": "player.out = true; trail += thing.name + \":\" + old + \">\" + new + \";\";" },
          { "id": "low", "on": "changed", "of": "left", "if": "new < 2", "do": "trail += \"low;\";" },
          { "id": "big", "on": "changed", "of": "count(player.hand) >= 2", "do": "trail += \"two:\" + player.name + \";\";" } ]
        """;

    [Fact]
    public void A_rule_can_watch_a_worked_out_value_of_each_player_and_fires_for_the_player_it_changed_for()
    {
        var game = Game(Totals, 2, 2);
        var state = Start(game, 2);
        Assert.Null(Do(game, ref state, "p1", "take").Rejection);   // 9: changed, but not over 16
        Assert.Equal("", Trail(state));
        Assert.Null(Do(game, ref state, "p1", "noop").Rejection);
        Assert.Null(Do(game, ref state, "p1", "take").Rejection);   // 17: over; fires once, for player 1 only
        Assert.Equal("Player 1:9>17;two:Player 1;", Trail(state));
        Assert.True(PlayerVar(state, "p1", "out").GetBoolean());
        Assert.False(PlayerVar(state, "p2", "out").GetBoolean());
        Assert.Null(Do(game, ref state, "p1", "noop").Rejection);   // still over: it does not fire again
        Assert.Equal("Player 1:9>17;two:Player 1;", Trail(state));
        Assert.Equal("[17,0]", Watched(state).GetProperty("bust").GetRawText()); // kept for each player, in seat order
    }

    [Fact]
    public void A_players_worked_out_value_may_be_named_bare_as_a_stored_one_may()
    {
        var game = Game(Totals.Replace("\"of\": \"player.total\", \"if\": \"new > 16\"", "\"of\": \"total\", \"if\": \"new > 0\""), 2, 2);
        var state = Start(game, 2);
        Assert.Null(Do(game, ref state, "p1", "take").Rejection);
        Assert.Equal("Player 1:0>9;", Trail(state));
    }

    [Fact]
    public void One_move_that_changes_it_for_two_players_fires_for_each_in_seat_order()
    {
        var game = Game(Totals.Replace("new > 16", "new > 0"), 2, 2);
        var state = Start(game, 2);
        Assert.Null(Do(game, ref state, "p1", "give").Rejection);
        Assert.Equal("Player 1:0>9;Player 2:0>8;", Trail(state));
    }

    [Fact]
    public void A_worked_out_value_of_the_game_is_watched_by_its_name_and_a_change_undone_in_the_move_fires_nothing()
    {
        var game = Game(Totals, 2, 2);
        var state = Start(game, 2);
        Assert.Null(Do(game, ref state, "p1", "swap").Rejection);   // the total went 0 > 9 > 0 inside one move
        Assert.Equal("", Trail(state));
        foreach (var _ in Enumerable.Range(0, 4)) Assert.Null(Do(game, ref state, "p1", "take").Rejection);
        Assert.Contains("low;", Trail(state));
        Assert.Equal(2, Trail(state).Split("low;").Length); // once, when it first went under 2
    }

    [Fact]
    public void Me_is_still_refused_in_a_watched_value_and_the_message_points_at_player()
    {
        var d = Definition(Totals);
        d["rules"]![0]!["of"] = "me.total";
        Assert.Contains("Write 'player' to watch it for each player", Diagnose(d));
    }
}

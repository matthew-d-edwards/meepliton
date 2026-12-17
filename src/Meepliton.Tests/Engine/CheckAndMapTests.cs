using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Standing prohibitions (<c>on: "check"</c>, section 15.5) and map values (15.6).</summary>
public class CheckAndMapTests
{
    private const string Shop = """
        "vars": [ { "id": "spent", "initial": 0 }, { "id": "turns", "initial": 0 }, { "id": "gold", "scope": "player", "initial": 5, "show": true } ],
        "phases": [ { "id": "shop", "actions": ["buy", "rest", "gift"] } ],
        "actions": [
          { "id": "buy", "label": "Buy", "params": [ { "name": "item", "label": "Item", "from": "[1, 2, 3]" } ],
            "require": [ { "when": "item <= me.gold", "message": "Too expensive." } ],
            "effect": "me.gold -= item; spent += item; turns += 1; current = next(me);" },
          { "id": "rest", "effect": "turns += 1; current = next(me);" },
          { "id": "gift", "effect": "turns += 1; current = next(me);" } ],
        "rules": [
          { "id": "nothree", "on": "check", "action": "buy", "if": "item == 3", "deny": "Three is not for sale." },
          { "id": "broke", "on": "check", "if": "me.gold == 0 and action != \"rest\"", "deny": "You are broke; rest." },
          { "id": "end", "on": "always", "if": "turns >= 8", "do": "endGame([]);" } ]
        """;

    [Fact]
    public void A_check_rule_denies_an_action_with_its_own_message()
    {
        var game = Game(Shop, 1, 4);
        var state = Start(game, 2);
        var denied = Do(game, ref state, "p1", "buy", new { item = 3 });
        Assert.Equal("Three is not for sale.", denied.Rejection);
        Assert.True(Do(game, ref state, "p1", "buy", new { item = 2 }).Accepted);
    }

    [Fact]
    public void A_check_rule_without_an_action_covers_every_action_and_requirements_are_checked_first()
    {
        var game = Game(Shop, 1, 4);
        var broke = Edit(Start(game, 2), s => SetPlayerVar(s, "p1", "gold", 0));
        Assert.Equal("Too expensive.", Do(game, ref broke, "p1", "buy", new { item = 1 }).Rejection);
        Assert.Equal("You are broke; rest.", Do(game, ref broke, "p1", "gift").Rejection);
        Assert.True(Do(game, ref broke, "p1", "rest").Accepted);

        var tight = Edit(Start(game, 2), s => SetPlayerVar(s, "p1", "gold", 1));
        Assert.True(Do(game, ref tight, "p1", "buy", new { item = 1 }).Accepted);
        Assert.Equal(0, PlayerVar(tight, "p1", "gold").GetInt32());
    }

    [Fact]
    public void Denied_actions_are_not_listed()
    {
        var game = Game(Shop, 1, 4);
        var state = Start(game, 2);
        var buys = GameEngine.GetLegalActions(game, state.RootElement, "p1").Where(a => a.Type == "buy").Select(a => a.Params["item"].GetInt32());
        Assert.Equal([1, 2], buys);

        var broke = Edit(state, s => SetPlayerVar(s, "p1", "gold", 0));
        Assert.Equal(["rest"], GameEngine.GetLegalActions(game, broke.RootElement, "p1").Select(a => a.Type));
        Assert.Equal(["buy", "buy", "rest", "gift"], GameEngine.GetLegalActions(game, state.RootElement, "p1").Select(a => a.Type));
    }

    [Fact]
    public void A_check_rule_that_names_no_action_sees_the_action_but_not_its_parameters()
    {
        var d = Definition(Shop);
        d["rules"]!.AsArray().Add(JsonNode.Parse("""{ "id": "bad", "on": "check", "if": "item == 1", "deny": "no" }"""));
        Assert.Contains("Unknown name 'item'", Diagnose(d));
    }

    [Fact]
    public void Check_rules_are_validated()
    {
        static JsonObject With(string rule)
        {
            var d = Definition(Shop);
            d["rules"]!.AsArray().Add(JsonNode.Parse(rule));
            return d;
        }
        Assert.Contains("does nothing itself", Diagnose(With("""{ "id": "x", "on": "check", "if": "true", "do": "log(\"x\");" }""")));
        Assert.Contains("needs an 'if'", Diagnose(With("""{ "id": "x", "on": "check", "deny": "no" }""")));
        Assert.Contains("belongs to 'check'", Diagnose(With("""{ "id": "x", "on": "moved", "do": "log(\"x\");", "deny": "no" }""")));
        Assert.Contains("Unknown action", Diagnose(With("""{ "id": "x", "on": "check", "action": "nope", "if": "true" }""")));
        Assert.Null(Diagnose(With("""{ "id": "x", "on": "check", "action": "rest", "if": "me.gold > 100" }""")));
    }

    [Fact]
    public void A_check_rule_also_stops_a_simultaneous_submission_when_it_resolves()
    {
        var game = Game(Skip + ", \"rules\": [ { \"id\": \"nope\", \"on\": \"check\", \"action\": \"take\", \"if\": \"me.took > 0\", \"deny\": \"Only one each.\" } ]", 1, 4);
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "take").Accepted);
        Assert.True(Do(game, ref state, "p2", "take").Accepted);
        Assert.Equal(1, PlayerVar(state, "p1", "took").GetInt32() + PlayerVar(state, "p2", "took").GetInt32());
    }

    [Fact]
    public void Random_play_finishes_the_shop()
    {
        var report = GameEngine.Simulate(Game(Shop, 1, 4), 3, 60, 4, CancellationToken.None);
        Assert.True(report is { Completed: 60, DeadEnds: 0, LimitHits: 0 } && report.RuleErrors.Count == 0, string.Join("; ", report.RuleErrors));
    }

    // ---- maps ----

    private const string Ledger = """
        "vars": [ { "id": "stock", "initial": null }, { "id": "turns", "initial": 0 },
                  { "id": "tally", "scope": "player", "initial": null, "show": true } ],
        "setup": "stock = put(map(), \"wood\", 2); foreach (p in players) { p.tally = map(); }",
        "phases": [ { "id": "main", "actions": ["add"] } ],
        "actions": [ { "id": "add", "params": [ { "name": "res", "from": "[\"wood\", \"stone\"]" } ],
          "effect": "stock = put(stock, res, (has(stock, res) ? stock[res] : 0) + 1); me.tally = put(me.tally, turns, res); turns += 1; current = next(me);" } ],
        "rules": [ { "id": "end", "on": "always", "if": "turns >= 4", "do": "endGame([]);" } ]
        """;

    private static JsonElement Run(string script)
    {
        var d = WithSetup(script);
        using var state = Start(Compile(d));
        return GlobalVar(state, "r").Clone();
    }

    [Fact]
    public void Maps_are_built_read_and_replaced_without_changing_the_original()
    {
        Assert.Equal(1, Evaluate("count(keys(put(map(), \"a\", 1)))").GetInt32());
        Assert.Equal(2, Evaluate("put(put(map(), \"a\", 1), \"b\", 2)[\"b\"]").GetInt32());
        Assert.Equal(JsonValueKind.Null, Evaluate("map()[\"missing\"]").ValueKind);
        Assert.True(Evaluate("has(put(map(), 3, \"x\"), 3) and not has(map(), 3)").GetBoolean());
        Assert.Equal(12, Run("var a = put(map(), \"k\", 1); var b = put(a, \"k\", 2); r = a[\"k\"] * 10 + b[\"k\"];").GetInt32());
    }

    [Fact]
    public void Keys_come_out_numbers_first_then_text_whatever_order_they_went_in()
    {
        var keys = Evaluate("keys(put(put(put(map(), \"b\", 1), 10, 2), \"a\", 3))");
        Assert.Equal(["10", "a", "b"], keys.EnumerateArray().Select(x => x.ToString()));
        Assert.Equal(Evaluate("str(put(put(map(), \"a\", 1), \"b\", 2))").GetString(), Evaluate("str(put(put(map(), \"b\", 2), \"a\", 1))").GetString());
        Assert.True(Evaluate("put(put(map(), \"a\", 1), \"b\", 2) == put(put(map(), \"b\", 2), \"a\", 1)").GetBoolean());
        Assert.False(Evaluate("put(map(), \"a\", 1) == put(map(), \"a\", 2)").GetBoolean());
        Assert.Equal([3, 1, 2], Evaluate("values(put(put(put(map(), \"b\", 1), \"c\", 2), 5, 3))").EnumerateArray().Select(x => x.GetInt32()));
    }

    [Fact]
    public void Players_pieces_and_places_work_as_keys()
    {
        Assert.Equal("first", Evaluate("put(map(), first(players), \"first\")[first(players)]").GetString());
        Assert.Equal("thing", Evaluate("put(map(), first(box), \"thing\")[first(box)]").GetString());
        Assert.Equal("here", Evaluate("put(map(), box, \"here\")[box]").GetString());
        Assert.Contains("map key", EvaluationError("put(map(), [1], 2)"));
        Assert.Contains("needs a map", EvaluationError("get(5, 1)"));
    }

    [Fact]
    public void Variables_may_hold_maps_and_they_survive_storage_and_projection()
    {
        var game = Game(Ledger, 1, 4);
        var state = Start(game, 2);
        Assert.Equal(2, GlobalVar(state, "stock").GetProperty("$map")[0][1].GetInt32());
        Assert.True(Do(game, ref state, "p1", "add", new { res = "wood" }).Accepted);
        Assert.True(Do(game, ref state, "p2", "add", new { res = "stone" }).Accepted);
        Assert.Equal(3, GlobalVar(state, "stock").GetProperty("$map")[1][1].GetInt32()); // stone, then wood
        Assert.Equal("stone", PlayerVar(state, "p2", "tally").GetProperty("$map")[0][1].GetString());
        Assert.Equal(1, PlayerVar(state, "p2", "tally").GetProperty("$map")[0][0].GetInt32());

        // read, write, read gives the same bytes
        var reloaded = GameEngine.LoadFromState(state.RootElement);
        var again = GameEngine.Apply(reloaded, state.RootElement, "p1", Action("add", new { res = "wood" })).NewState!;
        using var projection = GameEngine.Project(reloaded, again.RootElement, "p1");
        Assert.Equal(2, projection.RootElement.GetProperty("players")[0].GetProperty("vars")[0].GetProperty("value").GetProperty("$map").GetArrayLength());
    }

    [Fact]
    public void Index_text_round_trips_and_a_map_can_hold_at_most_a_thousand_entries()
    {
        var parsed = GameEngine.ParseText("m[\"a\"][1]", "expr");
        Assert.True(parsed.IsValid);
        Assert.Equal("get(get(m, \"a\"), 1)", GameEngine.FormatText(parsed.Node!.RootElement, "expr"));
        Assert.Equal(1000, Run("var m = map(); foreach (i in range(0, 999)) { m = put(m, i, i); } r = count(keys(m));").GetInt32());
        var d = WithSetup("var m = map(); foreach (i in range(0, 999)) { m = put(m, i, i); } m = put(m, \"one more\", 1); r = 1;");
        Assert.Contains("at most 1,000", Assert.Throws<InvalidOperationException>(() => Start(Compile(d))).Message);
    }

    [Fact]
    public void Random_bots_finish_the_ledger()
    {
        var report = GameEngine.Simulate(Game(Ledger, 1, 4), 2, 40, 4, CancellationToken.None);
        Assert.True(report is { Completed: 40, DeadEnds: 0 } && report.RuleErrors.Count == 0, string.Join("; ", report.RuleErrors));
    }
}

using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;
using static Meepliton.Tests.Engine.TestGames;

namespace Meepliton.Tests.Engine;

/// <summary>Section 21.2: rules that run when a value of anything changes (<c>on: "changed"</c> with <c>of</c>).</summary>
public class ChangeRuleTests
{
    /// <summary>
    /// Three units: c1 and c2 are put on the table (the only live place) by setup, c3 stays in the box. Every rule writes what it
    /// saw to <c>trail</c>, so a test reads the order things fired in.
    /// </summary>
    private const string Sections = """
        "zones": [ { "id": "box", "scope": "shared" },
                   { "id": "table", "scope": "shared", "live": true },
                   { "id": "market", "scope": "shared", "vars": [ { "id": "open", "type": "toggle" } ] },
                   { "id": "hand", "scope": "player", "vars": [ { "id": "tapped", "type": "toggle" } ] } ],
        "boards": [ { "id": "map", "vars": [ { "id": "level", "type": "number", "min": 0, "max": 5, "initial": 1 } ],
                      "spaces": [ { "id": "a" }, { "id": "b" } ] } ],
        "components": [ { "id": "units", "zone": "box", "count": 3,
            "vars": [ { "id": "wounded", "type": "toggle" }, { "id": "hp", "initial": 3 } ],
            "rules": [ { "on": "changed", "of": "hp", "do": "trail += \"own:\" + self + \":\" + old + \">\" + new + \";\";" } ] } ],
        "vars": [ { "id": "trail", "initial": "" },
                  { "id": "weather", "type": "choice", "values": ["sun", "rain"] },
                  { "id": "morale", "scope": "player", "type": "number", "min": 0, "max": 9, "initial": 5 } ],
        "setup": "weather = \"rain\"; first(players).morale = 6; move(last(box), table); move(last(box), table); first(table).hp = 3; first(box).wounded = true;",
        "phases": [ { "id": "main", "rules": [ { "on": "entered", "do": "first(players).morale = 4;" } ],
                      "actions": ["wound", "same", "moveThenWound", "twice", "boxed", "morale", "weather", "open", "tap", "level", "sink", "noop"] } ],
        "actions": [
          { "id": "noop", "effect": "log(\"x\");" },
          { "id": "wound", "effect": "var u = last(table); u.wounded = true;" },
          { "id": "same", "effect": "var u = last(table); u.wounded = false; weather = \"rain\"; me.morale = 4; market.open = false;" },
          { "id": "moveThenWound", "effect": "var u = last(table); move(u, box); u.wounded = true;" },
          { "id": "twice", "effect": "var u = last(table); u.hp = 2; u.hp = 1;" },
          { "id": "boxed", "effect": "var u = last(box); u.hp = 0; u.wounded = false;" },
          { "id": "morale", "effect": "me.morale = 2;" },
          { "id": "weather", "effect": "weather = \"sun\";" },
          { "id": "open", "effect": "market.open = true;" },
          { "id": "tap", "effect": "me.hand.tapped = true;" },
          { "id": "level", "effect": "space(map, \"a\").level = 4;" },
          { "id": "sink", "effect": "var s = space(map, \"b\"); s.level = 2; removeSpace(s);" } ],
        "rules": [
          { "id": "w", "on": "changed", "of": "units.wounded", "do": "trail += \"w:\" + thing + \":\" + old + \">\" + new + \";\";" },
          { "id": "m", "on": "changed", "of": "player.morale", "do": "trail += \"m:\" + thing + \"=\" + player + \":\" + old + \">\" + new + \";\";" },
          { "id": "g", "on": "changed", "of": "game.weather", "do": "trail += \"g:\" + (thing == null) + \":\" + old + \">\" + new + \";\";" },
          { "id": "z", "on": "changed", "of": "market.state.open", "do": "trail += \"z:\" + thing.id + \":\" + old + \">\" + new + \";\";" },
          { "id": "h", "on": "changed", "of": "hand.tapped", "do": "trail += \"h:\" + thing.id + \":\" + count(thing) + \":\" + old + \">\" + new + \";\";" },
          { "id": "s", "on": "changed", "of": "map.level", "do": "trail += \"s:\" + thing.id + \":\" + old + \">\" + new + \";\";" },
          { "id": "mv", "on": "moved", "do": "trail += \"moved:\" + piece + \";\";" } ]
        """;

    private static CompiledGame GameOf() => Game(Sections, 2, 2);

    private static string Trail(JsonDocument state) => GlobalVar(state, "trail").GetString()!;

    /// <summary>What an action added to the trail.</summary>
    private static string After(string action)
    {
        var game = GameOf();
        var state = Start(game, 2);
        var before = Trail(state);
        var result = Do(game, ref state, "p1", action);
        Assert.True(result.Accepted, result.Rejection);
        return Trail(state)[before.Length..];
    }

    private static string? Error(string rule, string extra = "") => Diagnose(Definition($$"""
        "zones": [ { "id": "box", "scope": "shared" }, { "id": "market", "scope": "shared", "vars": [ { "id": "open", "type": "toggle" } ] } ],
        "components": [ { "id": "units", "zone": "box", "count": 2, "vars": [ { "id": "wounded", "type": "toggle" } ] {{extra}} } ],
        "vars": [ { "id": "n", "initial": 0 }, { "id": "double", "compute": "n * 2" }, { "id": "morale", "scope": "player", "initial": 5 } ],
        "rules": [ {{rule}} ]
        """));

    // ---- what fires, and what it sees ----

    [Fact]
    public void Setup_changes_fire_nothing_but_its_moves_and_the_first_onEnter_do()
    {
        var game = GameOf();
        var state = Start(game, 2);
        // Setup set weather, morale, hp and wounded: none of those fired. Its two moves did, and so did onEnter's change of morale
        // (from the value setup left).
        Assert.Equal("moved:c3;moved:c2;m:p1=p1:6>4;", Trail(state));
        Assert.Equal("rain", GlobalVar(state, "weather").GetString());
    }

    [Fact]
    public void A_piece_value_fires_with_the_piece_as_thing() => Assert.Equal("w:c2:false>true;", After("wound"));

    [Fact]
    public void A_player_variable_fires_with_the_player_as_thing() => Assert.Equal("m:p1=p1:4>2;", After("morale"));

    [Fact]
    public void A_global_variable_fires_with_nothing_as_thing() => Assert.Equal("g:true:rain>sun;", After("weather"));

    [Fact]
    public void A_zone_value_fires_with_the_zone_as_thing() => Assert.Equal("z:market:false>true;", After("open"));

    [Fact]
    public void A_player_zone_value_fires_for_that_players_copy() => Assert.Equal("h:hand:0:false>true;", After("tap"));

    [Fact]
    public void A_space_value_fires_with_the_space_as_thing() => Assert.Equal("s:a:1>4;", After("level"));

    [Fact]
    public void Assigning_the_value_it_already_has_is_not_a_change() => Assert.Equal("", After("same"));

    [Fact]
    public void Changes_fire_in_the_order_they_happened() => Assert.Equal("moved:c2;w:c2:false>true;", After("moveThenWound"));

    [Fact]
    public void Each_change_fires_with_its_own_old_and_new() => Assert.Equal("own:c2:3>2;own:c2:2>1;", After("twice"));

    [Fact]
    public void A_pieces_own_rule_hears_only_its_own_piece_and_only_in_a_live_place()
    {
        // c1 is in the box, which is not live: its own rule stays silent (and c2's and c3's never hear about another piece).
        // The game's rule on units.wounded still fires: c1 was wounded by setup and is healed here.
        Assert.Equal("w:c1:true>false;", After("boxed"));
    }

    [Fact]
    public void A_change_to_a_space_that_is_then_removed_fires_nothing() => Assert.Equal("", After("sink"));

    [Fact]
    public void Two_rules_that_set_each_other_off_hit_the_limit_and_the_action_is_rejected()
    {
        var game = Game("""
            "vars": [ { "id": "x", "initial": 0 }, { "id": "y", "initial": 0 } ],
            "actions": [ { "id": "noop", "effect": "x = 1;" } ],
            "rules": [ { "id": "ping", "on": "changed", "of": "game.x", "do": "y = y + 1;" },
                       { "id": "pong", "on": "changed", "of": "y", "do": "x = x + 1;" } ]
            """);
        var state = Start(game, 2);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("noop"));
        Assert.False(result.Accepted);
        Assert.Contains("more than 200 triggered rules", result.Rejection);
        Assert.Equal(0, GlobalVar(state, "x").GetInt32());
    }

    [Fact]
    public void The_trace_says_what_changed()
    {
        var game = GameOf();
        var state = Start(game, 2);
        var result = GameEngine.Apply(game, state.RootElement, "p1", Action("wound"), DateTimeOffset.UnixEpoch, trace: true);
        Assert.Contains(result.Trace!, t => t.RuleId == "w" && t.Text.Contains("units c2's wounded changed from false to true"));
    }

    // ---- a rule that watches a variable by its bare name ----

    [Fact]
    public void A_rule_told_to_bind_no_thing_sees_old_new_and_player_and_the_games_own_thing()
    {
        var game = Game("""
            "vars": [ { "id": "thing", "initial": "mine" }, { "id": "seen", "initial": "" }, { "id": "coins", "scope": "player", "initial": 0 } ],
            "actions": [ { "id": "noop", "effect": "me.coins = 3;" } ],
            "rules": [ { "id": "c", "on": "changed", "of": "coins", "thing": false, "do": "seen = thing + \":\" + player + \":\" + old + \">\" + new;" } ]
            """);
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "noop").Accepted);
        Assert.Equal("mine:p1:0>3", GlobalVar(state, "seen").GetString());   // 'thing' is still the game's own variable
    }

    [Fact]
    public void A_bare_name_in_of_is_a_variable_like_var()
    {
        var game = Game("""
            "vars": [ { "id": "seen", "initial": "" }, { "id": "coins", "scope": "player", "initial": 0 } ],
            "actions": [ { "id": "noop", "effect": "me.coins = 3;" } ],
            "rules": [ { "id": "c", "on": "changed", "of": "coins", "do": "seen = thing + \":\" + old + \">\" + new;" } ]
            """);
        var state = Start(game, 2);
        Assert.True(Do(game, ref state, "p1", "noop").Accepted);
        Assert.Equal("p1:0>3", GlobalVar(state, "seen").GetString());
    }

    // ---- games that watch nothing pay nothing ----

    [Fact]
    public void A_value_nothing_watches_raises_no_event()
    {
        const string Common = """
            "zones": [ { "id": "box", "scope": "shared" } ],
            "components": [ { "id": "units", "zone": "box", "count": 2, "vars": [ { "id": "wounded", "initial": false }, { "id": "hp", "initial": 3 } ] } ],
            "actions": [ { "id": "noop", "effect": "last(box).wounded = true; last(box).hp = 2;" } ]
            """;
        var plain = Game(Common);
        var watching = Game(Common + """, "rules": [ { "id": "w", "on": "changed", "of": "units.wounded", "do": "log(\"hit\");" } ]""");

        // Every event costs one step when it is reacted to, so the fewest steps the action needs tells how many there were.
        static int FewestSteps(CompiledGame game)
        {
            using var state = Start(game, 2);
            for (var steps = 1; steps < 200; steps++)
                if (GameEngine.Apply(game, state.RootElement, "p1", Action("noop"), new EngineLimits { MaxSteps = steps }).Accepted) return steps;
            return -1;
        }
        var baseline = FewestSteps(plain);
        Assert.True(baseline > 0);
        // Watching 'wounded' adds its one event and the rule's work; 'hp' is still not reported.
        var withRule = FewestSteps(watching);
        Assert.True(withRule > baseline);

        using var start = Start(plain, 2);
        var trace = GameEngine.Apply(plain, start.RootElement, "p1", Action("noop"), DateTimeOffset.UnixEpoch, trace: true).Trace!;
        Assert.DoesNotContain(trace, t => t.Step == "react");
    }

    // ---- what the validator says ----

    [Fact]
    public void A_changed_rule_needs_of()
    {
        Assert.Contains("names the variable or property it watches in 'of'", Error("""{ "id": "r", "on": "changed", "do": "log(\"x\");" }"""));
        Assert.Contains("'of' belongs to 'changed' rules.", Error("""{ "id": "r", "on": "moved", "of": "n", "do": "log(\"x\");" }"""));
    }

    [Fact]
    public void A_kind_word_must_have_the_property()
    {
        Assert.Equal("rules[0].of: 'units' has no changeable property 'hp'; add it under its 'vars'.",
            Error("""{ "id": "r", "on": "changed", "of": "units.hp", "do": "log(\"x\");" }"""));
        Assert.Contains("'market' has no changeable property 'shut'", Error("""{ "id": "r", "on": "changed", "of": "market.state.shut", "do": "log(\"x\");" }"""));
        Assert.Contains("There is no player variable 'luck'.", Error("""{ "id": "r", "on": "changed", "of": "player.luck", "do": "log(\"x\");" }"""));
        Assert.Contains("There is no global variable 'morale'.", Error("""{ "id": "r", "on": "changed", "of": "game.morale", "do": "log(\"x\");" }"""));
    }

    [Fact]
    public void A_derived_variable_cannot_be_watched_by_name()
    {
        Assert.Contains("'double' is a derived variable", Error("""{ "id": "r", "on": "changed", "of": "double", "do": "log(\"x\");" }"""));
        Assert.Contains("'double' is a derived variable", Error("""{ "id": "r", "on": "changed", "of": "game.double", "do": "log(\"x\");" }"""));
    }

    [Fact]
    public void A_piece_rule_cannot_watch_an_expression()
    {
        var message = Error("""{ "id": "r", "on": "always", "if": "false", "do": "log(\"x\");" }""",
            """, "rules": [ { "on": "changed", "of": "count(box)", "do": "log(\"x\");" } ]""");
        Assert.Equal("components[0].rules[0].of: A rule on a piece can watch its own properties or a named property, not an expression; put watched expressions in the game's rules.", message);
    }

    [Fact]
    public void The_names_a_rule_sees_follow_what_it_watches()
    {
        // A property rule has thing, old and new; it has no 'player'.
        Assert.Null(Error("""{ "id": "r", "on": "changed", "of": "units.wounded", "if": "new && !old", "do": "log(str(thing));" }"""));
        Assert.Contains("Unknown name 'player'", Error("""{ "id": "r", "on": "changed", "of": "units.wounded", "do": "log(str(player));" }"""));
        // A rule that says "thing": false has no 'thing'.
        Assert.Contains("Unknown name 'thing'", Error("""{ "id": "r", "on": "changed", "of": "n", "thing": false, "do": "log(str(thing));" }"""));
        Assert.Null(Error("""{ "id": "r", "on": "changed", "of": "player.morale", "do": "log(str(thing == player));" }"""));
    }

    [Fact]
    public void Of_survives_normalizing_and_normalizing_again_changes_nothing()
    {
        var definition = Definition(Sections);
        definition["meta"]!["minPlayers"] = 2;
        var first = Validate(definition);
        Assert.True(first.IsValid, string.Join("; ", first.Diagnostics.Select(d => d.Message)));
        var once = first.Normalized!.RootElement.GetRawText();
        Assert.Contains("\"of\":", once);
        var second = Validate(once);
        Assert.True(second.IsValid);
        Assert.Equal(once, second.Normalized!.RootElement.GetRawText());
    }

    [Fact]
    public void The_catalog_lists_thing_among_the_names_of_changed()
    {
        using var catalog = GameEngine.Catalog();
        var changed = catalog.RootElement.GetProperty("events").EnumerateArray().Single(e => e.GetProperty("on").GetString() == "changed");
        Assert.Equal(["thing", "player", "old", "new"], changed.GetProperty("names").EnumerateArray().Select(n => n.GetString()));
    }
}

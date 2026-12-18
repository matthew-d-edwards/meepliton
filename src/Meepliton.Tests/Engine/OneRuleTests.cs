using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// schemaVersion 5 (format reference, 35): what a phase does when something happens to it is a rule, a changed rule names what
/// it watches in one way, a direction is a link kind that can be turned, and a board can be counted like any place.
/// </summary>
public class OneRuleTests
{
    private static JsonObject Game(int version, string phases, string rules = "[]", string more = "")
    {
        var d = JsonNode.Parse($$"""
            {
              "schemaVersion": {{version}},
              "meta": { "name": "Test", "minPlayers": 1, "maxPlayers": 4 },
              "components": [ { "id": "things", "zone": "box", "product": { "n": [1, 2, 3] } } ],
              "zones": [ { "id": "box", "scope": "shared", "visibility": "public" } ],
              "vars": [ { "id": "r", "scope": "shared", "initial": [] }, { "id": "n", "scope": "shared", "initial": 0 } ],
              "phases": {{phases}},
              "rules": {{rules}},
              "actions": [ { "id": "on", "effect": "goto(\"b\");" }, { "id": "back", "effect": "goto(\"a\");" }, { "id": "bump", "effect": "n = n + 1;" } ]
              {{more}}
            }
            """)!.AsObject();
        return d;
    }

    private const string Hooks = """
        [ { "id": "a", "actions": ["on", "bump"], "onEnter": "r = flatten([r, [\"in a\"]]);", "onExit": "r = flatten([r, [\"out a\"]]);" },
          { "id": "b", "actions": ["back"], "onEnter": "r = flatten([r, [\"in b\"]]);" } ]
        """;

    private const string Rules = """
        [ { "id": "a", "actions": ["on", "bump"], "rules": [ { "on": "entered", "do": "r = flatten([r, [\"in a\"]]);" }, { "on": "left", "do": "r = flatten([r, [\"out a\"]]);" } ] },
          { "id": "b", "actions": ["back"], "rules": [ { "on": "entered", "do": "r = flatten([r, [\"in b\"]]);" } ] } ]
        """;

    private static string Said(JsonDocument state) => string.Join(", ", GlobalVar(state, "r").EnumerateArray().Select(x => x.GetString()));

    [Fact]
    public void A_version_4_phase_script_is_the_rule_written_on_the_phase_now()
    {
        var four = Validate(Game(4, Hooks));
        var five = Validate(Game(5, Rules));
        Assert.True(four.IsValid, Diagnose(Game(4, Hooks)));
        Assert.True(five.IsValid, Diagnose(Game(5, Rules)));
        Assert.Equal(five.Normalized!.RootElement.GetRawText(), four.Normalized!.RootElement.GetRawText());
        Assert.Equal(five.Game!.ContentHash, four.Game!.ContentHash);

        var state = Start(four.Game);
        Do(four.Game, ref state, "p1", "on");
        Do(four.Game, ref state, "p1", "back");
        Assert.Equal("in a, out a, in b, in a", Said(state));
        state.Dispose();
    }

    [Theory]
    [InlineData("onEnter", "entered")]
    [InlineData("onExit", "left")]
    [InlineData("onResume", "resumed")]
    [InlineData("afterAll", "resolved")]
    [InlineData("onTimeout", "timeout")]
    public void A_phase_script_in_a_current_definition_is_an_error_that_names_the_rule(string hook, string on)
    {
        var d = Game(5, Rules);
        d["phases"]![0]![hook] = "n = 1;";
        Assert.Equal($"phases[0].{hook}: \"{hook}\" is how schemaVersion 4 wrote this. Write a rule in the phase's \"rules\": {{ \"on\": \"{on}\", \"do\": … }}, or set schemaVersion back to 4.",
            Diagnose(d));
    }

    [Fact]
    public void A_rule_of_the_definition_or_of_a_piece_hears_a_phase_too()
    {
        var d = Game(5, Rules, """
            [ { "id": "anyEntered", "on": "entered", "do": "r = flatten([r, [\"any\"]]);" },
              { "id": "bLeft", "on": "left", "phase": "b", "do": "r = flatten([r, [\"bye b\"]]);" } ]
            """);
        d["zones"]![0]!["live"] = true;
        d["components"]![0]!["rules"] = JsonNode.Parse("""[ { "id": "piece", "on": "entered", "phase": "b", "if": "self.n == 3", "do": "r = flatten([r, [str(self.n)]]);" } ]""");
        var game = Compile(d);
        var state = Start(game);
        Do(game, ref state, "p1", "on");
        Do(game, ref state, "p1", "back");
        Assert.Equal("in a, any, out a, in b, any, 3, bye b, in a, any", Said(state));
        state.Dispose();

        d["rules"]![1]!["phase"] = "zzz";
        Assert.Contains("zzz", Diagnose(d));
    }

    [Fact]
    public void A_changed_rule_written_with_var_is_the_same_rule_written_with_of()
    {
        const string old = """[ { "id": "seen", "on": "changed", "var": "n", "do": "r = flatten([r, [str(old) + \">\" + str(new)]]);" } ]""";
        var four = Validate(Game(4, Hooks, old));
        var five = Validate(Game(5, Rules, old.Replace("\"var\"", "\"of\"")));
        Assert.True(four.IsValid, Diagnose(Game(4, Hooks, old)));
        Assert.Equal(five.Game!.ContentHash, four.Game!.ContentHash);
        var state = Start(four.Game);
        Do(four.Game, ref state, "p1", "bump");
        Assert.Equal("in a, 0>1", Said(state));
        state.Dispose();
        Assert.Equal("rules[0].var: \"var\" is how schemaVersion 4 wrote this. Write \"of\", or set schemaVersion back to 4.", Diagnose(Game(5, Rules, old)));
    }

    [Fact]
    public void A_var_rule_that_had_a_thing_of_its_own_keeps_it()
    {
        // In version 4 a 'var' rule bound no 'thing', so a game could have a value of that name; 'of' binds one, unless told not to.
        const string rule = """[ { "id": "seen", "on": "changed", "var": "n", "do": "r = flatten([r, [thing]]);" } ]""";
        var d = Game(4, Hooks, rule);
        d["vars"]!.AsArray().Add(JsonNode.Parse("""{ "id": "thing", "scope": "shared", "initial": "mine" }"""));
        var game = Compile(d);
        var state = Start(game);
        Do(game, ref state, "p1", "bump");
        Assert.Equal("in a, mine", Said(state));
        state.Dispose();

        using var written = GameEngine.UpgradeDefinition(JsonSerializer.SerializeToElement(d)).Definition!;
        var now = written.RootElement.GetProperty("rules")[0];
        Assert.Equal("n", now.GetProperty("of").GetString());
        Assert.False(now.GetProperty("thing").GetBoolean());
        Assert.False(now.TryGetProperty("var", out _));
    }

    [Fact]
    public void Upgrading_puts_each_phase_script_where_it_stood_and_leaves_a_label_that_looks_like_a_rule_alone()
    {
        var d = Game(4, Hooks);
        d["actions"]![0]!["label"] = "isEmpty(box)";
        d["phases"]![0]!["prompt"] = "isEmpty(box)"; // words for the players, not a rule
        d["phases"]![0]!["active"] = "isEmpty(box) ? [] : players";
        using var written = GameEngine.UpgradeDefinition(JsonSerializer.SerializeToElement(d)).Definition!;
        var root = written.RootElement;
        Assert.Equal(5, root.GetProperty("schemaVersion").GetInt32());
        Assert.Equal("isEmpty(box)", root.GetProperty("actions")[0].GetProperty("label").GetString());
        Assert.Equal("isEmpty(box)", root.GetProperty("phases")[0].GetProperty("prompt").GetString());
        Assert.Equal("(count(box) == 0) ? [] : players", root.GetProperty("phases")[0].GetProperty("active").GetString());
        var phase = root.GetProperty("phases")[0];
        Assert.Equal(["id", "actions", "rules", "prompt", "active"], phase.EnumerateObject().Select(p => p.Name));
        Assert.Equal(["entered", "left"], phase.GetProperty("rules").EnumerateArray().Select(r => r.GetProperty("on").GetString()));
        Assert.Equal(Validate(d).Game!.ContentHash, Validate(JsonNode.Parse(root.GetRawText())!).Game!.ContentHash);
    }

    [Theory]
    [InlineData("""{ "kind": "grid", "rows": 3, "cols": 3 }""", "n, e, s, w")]
    [InlineData("""{ "kind": "grid", "rows": 3, "cols": 3, "diagonals": true }""", "n, ne, e, se, s, sw, w, nw")]
    [InlineData("""{ "kind": "hex", "rows": 3, "cols": 3 }""", "ne, e, se, sw, w, nw")]
    [InlineData("""{ "kind": "track", "count": 5 }""", "next, prev")]
    public void A_generated_board_has_its_directions_in_the_order_they_turn(string generate, string ring)
    {
        var sections = $$"""  "boards": [ { "id": "b", "generate": {{generate}} } ] """;
        Assert.Equal(ring, string.Join(", ", EvaluateWith(sections, "directions(b)").EnumerateArray().Select(x => x.GetString())));
        var names = ring.Split(", ");
        Assert.Equal(names[1], EvaluateWith(sections, $"turn(b, \"{names[0]}\", 1)").GetString());
        Assert.Equal(names[^1], EvaluateWith(sections, $"turn(b, \"{names[0]}\", -1)").GetString());
        Assert.Equal(names[0], EvaluateWith(sections, $"turn(b, \"{names[0]}\", {names.Length * 3})").GetString());
    }

    [Fact]
    public void A_piece_faces_a_direction_turns_and_goes_that_way()
    {
        const string sections = """
            "boards": [ { "id": "b", "generate": { "kind": "grid", "rows": 3, "cols": 3 } } ]
            """;
        Assert.Equal("1,2", EvaluateWith(sections, "go(space(b, 1, 1), turn(b, \"n\", 1)).id").GetString());
        Assert.Equal("2,1", EvaluateWith(sections, "go(space(b, 1, 1), turn(b, \"n\", 2)).id").GetString());
        Assert.Equal(2, EvaluateWith(sections, "count(ray(space(b, 0, 0), turn(b, \"w\", -1)))").GetInt64());
    }

    [Fact]
    public void A_board_built_by_hand_says_its_own_directions()
    {
        const string sections = """
            "boards": [ { "id": "b", "directions": ["up", "down"],
              "spaces": [ { "id": "p" }, { "id": "q" } ], "links": [ { "from": "p", "to": "q", "kind": "up" }, { "from": "q", "to": "p", "kind": "down" } ] } ]
            """;
        Assert.Equal("down", EvaluateWith(sections, "turn(b, \"up\", 1)").GetString());
        Assert.Equal("q", EvaluateWith(sections, "go(space(b, \"p\"), turn(b, \"down\", 1)).id").GetString());
        Assert.Contains("is not one of the board's directions", BoardError(sections, "turn(b, \"left\", 1)"));
    }

    [Fact]
    public void A_board_is_counted_and_filtered_like_any_place()
    {
        var d = WithSections("""  "boards": [ { "id": "b", "generate": { "kind": "grid", "rows": 2, "cols": 2 } } ] """);
        d["setup"] = "move(last(box), space(b, 0, 0)); move(last(box), space(b, 1, 1)); r = [count(b), count(b, c => c.n == 3), map(filter(b, c => c.n > 1), c => c.n), space(b, 1, 1).board == b];";
        using var state = Start(Compile(d));
        Assert.Equal("[2,1,[3,2],true]", GlobalVar(state, "r").GetRawText());
    }

    private static string BoardError(string sections, string expr)
    {
        var d = WithSections(sections);
        d["setup"] = $"r = {expr};";
        var game = Compile(d);
        return Assert.Throws<InvalidOperationException>(() => GameEngine.CreateInitialState(game, Players(2), 1)).Message;
    }
}

using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>Validator behaviour for phases, rules, procedures and derived values, with the JSON path of each diagnostic.</summary>
public class FlowValidationTests
{
    private static JsonObject Definition(string sections) => TestGames.Definition(sections);

    private static string Message(JsonObject d, string severity = "error") => Diagnose(d, severity) ?? "(no diagnostic)";

    [Fact]
    public void An_unknown_name_in_a_rule_condition_is_reported_at_the_rule()
    {
        var d = Definition("""
            "rules": [ { "id": "r1", "on": "always", "if": "nope > 1", "do": "log(\"x\");" } ]
            """);
        var m = Message(d);
        Assert.StartsWith("rules[0].if:", m);
        Assert.Contains("Unknown name 'nope'", m);
    }

    [Theory]
    [InlineData("moved", "from", true)]
    [InlineData("moved", "to", true)]
    [InlineData("moved", "piece", true)]
    [InlineData("changed", "old", true)]
    [InlineData("changed", "new", true)]
    [InlineData("acted", "action", true)]
    [InlineData("acted", "old", false)]
    [InlineData("moved", "old", false)]
    public void Event_names_are_only_available_to_rules_for_that_event(string on, string name, bool known)
    {
        var rule = on == "changed"
            ? $$"""{ "id": "r1", "on": "changed", "of": "r", "do": "log(str({{name}}));" }"""
            : $$"""{ "id": "r1", "on": "{{on}}", "do": "log(str({{name}}));" }""";
        var d = Definition($"\"rules\": [ {rule} ]");
        var diagnostics = Validate(d).Diagnostics.Where(x => x.Severity == "error").ToList();
        Assert.Equal(known, diagnostics.Count == 0);
        if (!known) Assert.Contains("Unknown name", diagnostics[0].Message);
    }

    [Fact]
    public void Procedures_cannot_share_a_name_with_commands_variables_or_boards_but_may_with_built_in_functions()
    {
        Assert.True(Validate(Definition("""
            "procedures": [ { "id": "count", "body": "log(\"x\");" } ]
            """)).IsValid);
        Assert.Contains("already used", Message(Definition("""
            "procedures": [ { "id": "r", "body": "log(\"x\");" } ]
            """)));
        Assert.Contains("already used", Message(Definition("""
            "procedures": [ { "id": "move", "body": "log(\"x\");" } ]
            """)));
        Assert.Contains("already used", Message(Definition("""
            "boards": [ { "id": "b", "generate": { "kind": "track", "count": 3 } } ],
            "procedures": [ { "id": "b", "body": "log(\"x\");" } ]
            """)));
    }

    [Theory]
    [InlineData("""{ "id": "r1", "on": "always", "if": "random(1, 2) == 1", "do": "log(\"x\");" }""", "rules[0].if")]
    public void Random_is_banned_where_answers_must_repeat(string rule, string path)
    {
        var m = Message(Definition($"\"rules\": [ {rule} ]"));
        Assert.StartsWith(path + ":", m);
        Assert.Contains("random() cannot", m);
    }

    [Fact]
    public void Random_is_banned_in_active_compute_resolve_order_and_score_but_allowed_in_rule_actions()
    {
        Assert.Contains("random() cannot", Message(Definition("""
            "phases": [ { "id": "main", "actions": ["noop"], "active": "at(players, random(1, 2))" } ]
            """)));
        Assert.Contains("random() cannot", Message(Definition("""
            "vars": [ { "id": "r", "initial": null }, { "id": "d", "compute": "random(1, 3)", "visibility": "public" } ]
            """)));
        Assert.Contains("random() cannot", Message(Definition("""
            "phases": [ { "id": "main", "mode": "simultaneous", "active": "all", "actions": ["noop"],
                          "resolveOrder": "[at(players, random(1, 2))]", "rules": [ { "on": "resolved", "do": "goto(\"main\");" } ] } ]
            """)));
        Assert.Contains("random() cannot", Message(Definition("""
            "result": { "score": "random(1, 5)" }
            """)));
        var ok = Validate(Definition("""
            "rules": [ { "id": "r1", "on": "acted", "do": "r = random(1, 5);" } ]
            """));
        Assert.True(ok.IsValid, string.Join("; ", ok.Diagnostics.Select(x => x.Message)));
    }

    [Fact]
    public void A_simultaneous_phase_that_can_never_end_is_a_warning_unless_a_rule_can_leave_it()
    {
        const string phase = """
            "phases": [ { "id": "main", "mode": "simultaneous", "active": "all", "actions": ["noop"] } ]
            """;
        Assert.Contains("simultaneous", Message(Definition(phase), "warning"), StringComparison.OrdinalIgnoreCase);

        var withAfterAll = Definition("""
            "phases": [ { "id": "main", "mode": "simultaneous", "active": "all", "actions": ["noop"], "rules": [ { "on": "resolved", "do": "endGame([]);" } ] } ]
            """);
        Assert.Empty(Validate(withAfterAll).Diagnostics);

        var withRule = Definition(phase + ""","rules": [ { "id": "stop", "on": "acted", "do": "endGame([]);" } ]""");
        Assert.DoesNotContain(Validate(withRule).Diagnostics, x => x.Message.Contains("simultaneous", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void Derived_variables_properties_and_owner_cannot_be_assigned()
    {
        var derived = Definition("""
            "vars": [ { "id": "r", "initial": null }, { "id": "d", "compute": "1", "visibility": "public" } ],
            "setup": "d = 3;"
            """);
        Assert.Contains("derived variable", Message(derived));
        var owner = Definition("""
            "components": [ { "id": "c", "zone": "box", "scope": "player", "product": {} } ],
            "setup": "first(box).owner = me;"
            """);
        Assert.NotEqual("(no diagnostic)", Message(owner));
    }

    [Fact]
    public void Procedures_cannot_recurse_take_wrong_arguments_or_be_used_as_values()
    {
        Assert.Contains("recursion", Message(Definition("""
            "procedures": [ { "id": "a", "body": "b();" }, { "id": "b", "body": "a();" } ]
            """)));
        Assert.Contains("takes 1 argument", Message(Definition("""
            "procedures": [ { "id": "p", "params": ["x"], "body": "log(str(x));" } ],
            "setup": "p();"
            """)));
        var asValue = Message(Definition("""
            "procedures": [ { "id": "p", "body": "log(\"x\");" } ],
            "setup": "r = p();"
            """));
        Assert.Contains("is a procedure", asValue);
        Assert.Contains("statement", asValue);
    }

    [Fact]
    public void Rule_fields_are_checked()
    {
        Assert.Equal("rules[0].on: 'on' is required: one of moved, changed, acted, turn, always.".Substring(0, 18),
            Message(Definition("""{ "rules": [ { "id": "r1", "do": "log(\"x\");" } ] }""".Trim('{', '}'))).Substring(0, 18));
        Assert.Contains("names the variable", Message(Definition("""
            "rules": [ { "id": "r1", "on": "changed", "do": "log(\"x\");" } ]
            """)));
        Assert.Contains("Unknown name 'zzz'", Message(Definition("""
            "rules": [ { "id": "r1", "on": "changed", "of": "zzz", "do": "log(\"x\");" } ]
            """)));
        Assert.Contains("Unknown action", Message(Definition("""
            "rules": [ { "id": "r1", "on": "acted", "action": "zzz", "do": "log(\"x\");" } ]
            """)));
        Assert.Contains("needs an 'if'", Message(Definition("""
            "rules": [ { "id": "r1", "on": "always", "do": "log(\"x\");" } ]
            """)));
    }

    [Fact]
    public void Simultaneous_only_fields_on_a_turns_phase_and_unknown_phase_targets_are_errors()
    {
        var m = Message(Definition("""
            "phases": [ { "id": "main", "actions": ["noop"], "rules": [ { "on": "resolved", "do": "log(\"x\");" } ] } ]
            """));
        Assert.StartsWith("phases[0]:", m);
        Assert.Contains("simultaneous", m);
        Assert.Contains("there is no phase 'nowhere'", Message(Definition("""
            "setup": "goto(\"nowhere\");"
            """)));
        Assert.Contains("there is no phase 'nowhere'", Message(Definition("""
            "actions": [ { "id": "noop", "effect": "enter(\"nowhere\");" } ]
            """)));
    }

    [Fact]
    public void Catalog_describes_boards_flow_and_the_new_entry_shapes()
    {
        using var catalog = GameEngine.Catalog();
        var root = catalog.RootElement;
        var functions = root.GetProperty("functions").EnumerateArray().ToList();
        string[] names = ["distance", "route", "reachable", "longestTrail", "seatColor", "setAt", "sum", "linksAt", "turn", "directions", "on", "holder", "intersect", "union", "count"];
        foreach (var n in names) Assert.Contains(functions, f => f.GetProperty("name").GetString() == n);
        var categories = functions.Select(f => f.GetProperty("category").GetString()).Distinct().ToList();
        Assert.Contains("Boards", categories);
        var commandNames = root.GetProperty("commands").EnumerateArray().Select(c => c.GetProperty("name").GetString()).ToList();
        Assert.Contains("create", commandNames);
        Assert.Contains("destroy", commandNames);
        Assert.Contains("Flow", root.GetProperty("commands").EnumerateArray().Select(c => c.GetProperty("category").GetString()));
        var events = root.GetProperty("events").EnumerateArray().Select(e => e.GetProperty("on").GetString()).ToList();
        Assert.Contains("moved", events);
        var space = functions.Single(f => f.GetProperty("name").GetString() == "space");
        Assert.True(space.GetProperty("params").EnumerateArray().Last().GetProperty("optional").GetBoolean());
    }

    [Fact]
    public void Normalizing_every_test_definition_twice_changes_nothing()
    {
        foreach (var (name, sections, _) in TestGames.Finishable)
        {
            var first = Validate(Definition(sections)).Normalized!.RootElement.GetRawText();
            var second = Validate(first).Normalized!.RootElement.GetRawText();
            Assert.True(first == second, $"{name} changed when normalized again");
        }
    }
}

using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

public class ValidationTests
{
    private static ValidationResult Check(Action<JsonObject> mutate)
    {
        var d = MinimalDefinition();
        mutate(d);
        return Validate(d);
    }

    private static void AssertError(ValidationResult r, string pathPart, string messagePart)
    {
        Assert.False(r.IsValid);
        Assert.Null(r.Game);
        Assert.Null(r.Normalized);
        Assert.Contains(r.Diagnostics, d => d.Severity == "error" && d.Path.Contains(pathPart) && d.Message.Contains(messagePart, StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void The_minimal_definition_is_valid()
    {
        var r = Validate(MinimalDefinition());
        Assert.True(r.IsValid, string.Join("; ", r.Diagnostics.Select(d => d.Message)));
        Assert.NotNull(r.Normalized);
    }

    [Theory]
    [InlineData("[]")]
    [InlineData("\"text\"")]
    [InlineData("42")]
    [InlineData("null")]
    [InlineData("{}")]
    public void Garbage_never_throws(string json)
    {
        var r = Validate(json);
        Assert.False(r.IsValid);
        Assert.NotEmpty(r.Diagnostics);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(3)]
    [InlineData(4)]
    public void A_game_in_an_older_format_gets_the_one_clear_error(int version)
    {
        var d = TestKit.MinimalDefinition();
        d["schemaVersion"] = version;
        d["vars"]![0]!["scope"] = "global"; // would be a second error if the file were read at all
        var errors = Validate(d).Diagnostics.Where(x => x.Severity == Diagnostic.Error).ToList();
        var only = Assert.Single(errors);
        Assert.Equal("schemaVersion", only.Path);
        Assert.Equal($"This game was written in an older format (schemaVersion {version}). This build reads schemaVersion 5 only.", only.Message);
    }

    [Fact]
    public void An_expansion_in_an_older_format_gets_the_same_error()
    {
        var baseGame = TestKit.MinimalDefinition();
        baseGame["meta"]!["id"] = "base";
        var expansion = JsonNode.Parse("""{ "schemaVersion": 4, "extends": "base", "meta": { "name": "More" } }""")!;
        using var b = JsonDocument.Parse(baseGame.ToJsonString());
        using var x = JsonDocument.Parse(expansion.ToJsonString());
        var r = GameEngine.Validate(b.RootElement, [x.RootElement.Clone()], null);
        Assert.Contains(r.Diagnostics, e => e.Severity == Diagnostic.Error && e.Path == "expansions[0].schemaVersion" && e.Message.Contains("older format (schemaVersion 4)"));
    }

    [Fact]
    public void Structure_errors_carry_json_paths()
    {
        AssertError(Check(d => d["schemaVersion"] = 6), "schemaVersion", "must be 5");
        AssertError(Check(d => d["meta"]!["maxPlayers"] = 0), "meta", "player counts");
        AssertError(Check(d => d["meta"]!["teams"] = "royal"), "meta.teams", "one of");
        AssertError(Check(d => d["zones"]![0]!["visibility"] = "owner"), "zones[0].visibility", "player zones");
        AssertError(Check(d => d["zones"]![0]!["visibility"] = "secret"), "zones[0].visibility", "one of");
        AssertError(Check(d => d["components"]![0]!["zone"] = "nowhere"), "components[0].zone", "Unknown zone");
        AssertError(Check(d => d["actions"]![0]!["effect"] = null), "actions[0].effect", "required");
        AssertError(Check(d => d["phases"]![0]!["actions"] = new JsonArray("ghost")), "phases[0].actions", "Unknown action");
        AssertError(Check(d => d["components"]![0]!["product"]!["n"] = new JsonArray()), "components[0]", "non-empty");
    }

    [Fact]
    public void Ids_must_be_unique_and_names_must_not_collide()
    {
        AssertError(Check(d => d["zones"]!.AsArray().Add(JsonNode.Parse("""{ "id": "box" }"""))), "zones[1].id", "Duplicate");
        AssertError(Check(d => d["vars"]!.AsArray().Add(JsonNode.Parse("""{ "id": "box", "initial": 0 }"""))), "vars[1].id", "already used");
        AssertError(Check(d => d["vars"]![0]!["id"] = "me"), "vars[0].id", "already used");
        AssertError(Check(d => d["vars"]![0]!["id"] = "move"), "vars[0].id", "already used"); // a built-in command
        Assert.True(Check(d => d["vars"]![0]!["id"] = "count").IsValid);                     // a built-in function: only used with brackets
        AssertError(Check(d => d["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "noop", "effect": "log(\"y\");" }"""))), "actions[1].id", "Duplicate");
        AssertError(Check(d =>
        {
            d["functions"] = JsonNode.Parse("""[ { "id": "r", "params": [], "body": "1" } ]""");
        }), "functions[0].id", "already used");
        AssertError(Check(d => d["vars"]![0]!["id"] = "has space"), "vars[0].id", "not a valid");
    }

    [Fact]
    public void Component_limits_are_enforced()
    {
        AssertError(Check(d => d["components"]![0]!["count"] = 5000), "components", "more than");
        AssertError(Check(d => d["components"]![0]!["product"] = JsonNode.Parse("""{ "a": [1,2,3,4,5,6,7,8,9,10], "b": [1,2,3,4,5,6,7,8,9,10], "c": [1,2,3,4,5,6,7,8,9,10], "d": [1,2,3,4,5,6,7,8,9,10] }""")), "components", "more than");
    }

    [Fact]
    public void Definition_size_is_limited()
    {
        var d = MinimalDefinition();
        d["meta"]!["description"] = new string('x', 300 * 1024);
        AssertError(Validate(d), "", "larger than");
    }

    [Fact]
    public void A_phase_without_actions_must_leave_in_onEnter()
    {
        AssertError(Check(d => { d["phases"] = JsonNode.Parse("""[ { "id": "a" } ]"""); }), "phases[0]", "no actions");
        AssertError(Check(d => { d["phases"] = JsonNode.Parse("""[ { "id": "a", "rules": [ { "on": "entered", "do": "log(\"hi\");" } ] } ]"""); }), "phases[0]", "no actions");
        Assert.True(Check(d => { d["phases"] = JsonNode.Parse("""[ { "id": "a", "rules": [ { "on": "entered", "do": "if (true) { endGame([]); }" } ] } ]"""); }).IsValid);
    }

    [Fact]
    public void Unreferenced_actions_are_warnings_and_a_game_may_have_no_pieces()
    {
        var r = Check(d => d["actions"]!.AsArray().Add(JsonNode.Parse("""{ "id": "orphan", "effect": "log(\"y\");" }""")));
        Assert.True(r.IsValid);
        Assert.Contains(r.Diagnostics, x => x.Severity == "warning" && x.Message.Contains("never be played"));
        var r2 = Check(d => d["components"] = new JsonArray());
        Assert.True(r2.IsValid);
        Assert.DoesNotContain(r2.Diagnostics, x => x.Message.Contains("no components"));
        var r3 = Check(d => d["flavour"] = "x");
        Assert.Contains(r3.Diagnostics, x => x.Severity == "warning" && x.Path == "flavour");
    }

    [Fact]
    public void Player_zones_need_a_player_and_owner_visibility_needs_a_player_zone()
    {
        var r = Check(d =>
        {
            d["zones"]!.AsArray().Add(JsonNode.Parse("""{ "id": "hand", "scope": "player", "visibility": "owner" }"""));
            d["components"]![0]!["zone"] = "hand";
        });
        AssertError(r, "components[0].zone", "shared zone");
    }

    // ---- rule checks (sandbox) ----

    [Theory]
    [InlineData("r = nope;", "Unknown name")]
    [InlineData("r = nope(1);", "Unknown function")]
    [InlineData("r = System.IO.File.ReadAllText(\"/etc/passwd\");", "Expected")]
    [InlineData("r = typeof(string);", "Unknown")]
    [InlineData("r = new List();", "Expected")]
    [InlineData("nope(1);", "Unknown command")]
    [InlineData("count([1]);", "function")]
    [InlineData("r = move(first(box), box);", "command")]
    [InlineData("r = count(1, 2);", "needs a lambda")]
    [InlineData("r = first(1, 2);", "takes 1 argument")]
    [InlineData("move(first(box));", "takes 2-3 argument")]
    [InlineData("r = filter(box, 5);", "needs a lambda")]
    [InlineData("r = count(x => x);", "does not take a lambda")]
    [InlineData("r = (x => x);", "Expected")]
    [InlineData("log(x => x);", "lambda")]
    [InlineData("r = [x => x];", "lambda")]
    [InlineData("count = 3;", "Cannot assign")]
    [InlineData("box = 3;", "Cannot assign")]
    [InlineData("me.name = \"x\";", "not a player variable")]
    [InlineData("goto(\"nowhere\");", "no phase")]
    [InlineData("var a = 1; var a = 2;", "already declared")]
    [InlineData("foreach (i in range(1, 2)) { i = 5; }", "")]
    public void Rules_are_checked_before_they_can_run(string setup, string expected)
    {
        var r = Validate(WithSetup(setup));
        if (expected == "")
        {
            Assert.True(r.IsValid);   // loop variables are ordinary locals, so this is allowed
            return;
        }
        AssertError(r, "setup", expected);
    }

    [Fact]
    public void Static_errors_in_text_slots_carry_line_and_column()
    {
        var r = Validate(WithSetup("var a = 1;\nvar b = nope(a);\n"));
        var d = Assert.Single(r.Diagnostics, x => x.Severity == "error");
        Assert.Equal("setup", d.Path);
        Assert.Equal(2, d.Line);
        Assert.Equal(9, d.Column);
    }

    [Fact]
    public void Random_is_not_allowed_where_answers_must_repeat()
    {
        AssertError(Check(d => d["actions"]![0]!["require"] = JsonNode.Parse("""[ { "when": "random(1, 2) == 1", "message": "no" } ]""")), "actions[0].require[0].when", "random");
        AssertError(Check(d => d["actions"]![0]!["params"] = JsonNode.Parse("""[ { "name": "x", "from": "[random(1, 2)]" } ]""")), "actions[0].params[0].from", "random");
        AssertError(Check(d => d["view"] = JsonNode.Parse("""{ "status": "str(random(1, 2))" }""")), "view.status", "random");
        AssertError(Check(d => d["functions"] = JsonNode.Parse("""[ { "id": "f", "params": [], "body": "random(1, 2)" } ]""")), "functions[0].body", "random");
        Assert.True(Check(d => d["actions"]![0]!["effect"] = "r = random(1, 2);").IsValid);
    }

    [Fact]
    public void Function_recursion_is_rejected()
    {
        AssertError(Check(d => d["functions"] = JsonNode.Parse("""[ { "id": "f", "params": ["a"], "body": "f(a)" } ]""")), "functions[0].body", "recursion");
        AssertError(Check(d => d["functions"] = JsonNode.Parse("""
            [ { "id": "f", "params": [], "body": "g()" }, { "id": "g", "params": [], "body": "h()" }, { "id": "h", "params": [], "body": "f()" } ]
            """)), "functions", "recursion");
        Assert.True(Check(d => d["functions"] = JsonNode.Parse("""
            [ { "id": "f", "params": [], "body": "g() + g()" }, { "id": "g", "params": [], "body": "1" } ]
            """)).IsValid);
    }

    [Fact]
    public void Functions_see_only_their_parameters_not_the_callers_locals()
    {
        AssertError(Check(d =>
        {
            d["functions"] = JsonNode.Parse("""[ { "id": "f", "params": [], "body": "secret" } ]""");
            d["setup"] = "var secret = 1; r = f();";
        }), "functions[0].body", "Unknown name");
    }

    [Fact]
    public void Player_variables_and_zones_must_be_reached_through_a_player()
    {
        var r = Check(d =>
        {
            d["zones"]!.AsArray().Add(JsonNode.Parse("""{ "id": "hand", "scope": "player", "visibility": "owner" }"""));
            d["vars"]!.AsArray().Add(JsonNode.Parse("""{ "id": "score", "scope": "player", "initial": 0 }"""));
            d["setup"] = "r = count(hand) + score;";
        });
        Assert.Contains(r.Diagnostics, x => x.Message.Contains("player zone"));
        Assert.Contains(r.Diagnostics, x => x.Message.Contains("player variable"));
    }

    [Fact]
    public void Action_parameters_are_limited_and_may_refer_to_earlier_ones()
    {
        AssertError(Check(d => d["actions"]![0]!["params"] = JsonNode.Parse("""
            [ { "name": "a", "from": "[1]" }, { "name": "b", "from": "[1]" }, { "name": "c", "from": "[1]" },
              { "name": "d", "from": "[1]" }, { "name": "e", "from": "[1]" }, { "name": "f", "from": "[1]" }, { "name": "g", "from": "[1]" } ]
            """)), "actions[0].params", "at most 6");
        Assert.True(Check(d => d["actions"]![0]!["params"] = JsonNode.Parse("""
            [ { "name": "a", "from": "[1, 2]" }, { "name": "b", "from": "filter([1, 2, 3], x => x > a)" } ]
            """)).IsValid);
        AssertError(Check(d => d["actions"]![0]!["params"] = JsonNode.Parse("""
            [ { "name": "a", "from": "b" }, { "name": "b", "from": "[1]" } ]
            """)), "actions[0].params[0].from", "Unknown name");
    }

    [Fact]
    public void Shadowing_a_global_name_warns()
    {
        var r = Check(d => d["setup"] = "foreach (box in range(1, 2)) { log(\"x\"); }");
        Assert.Contains(r.Diagnostics, x => x.Severity == "warning" && x.Message.Contains("hides"));
    }

    [Fact]
    public void The_examples_validate_with_no_errors_or_warnings()
    {
        foreach (var (id, json) in ExampleDefinitions.Games)
        {
            var r = Validate(json);
            Assert.True(r.IsValid, id + ": " + string.Join("; ", r.Diagnostics.Select(d => $"{d.Path} {d.Message}")));
            Assert.Empty(r.Diagnostics);
        }
    }

    [Fact]
    public void Compile_throws_a_DefinitionException_with_the_diagnostics()
    {
        using var doc = JsonDocument.Parse("{}");
        var e = Assert.Throws<DefinitionException>(() => GameEngine.Compile(doc.RootElement));
        Assert.NotEmpty(e.Diagnostics);
    }

    [Fact]
    public void Catalog_lists_every_function_and_command_the_validator_knows()
    {
        using var catalog = GameEngine.Catalog();
        var root = catalog.RootElement;
        var functions = root.GetProperty("functions").EnumerateArray().Select(f => f.GetProperty("name").GetString()).ToList();
        foreach (var name in new[] { "count", "filter", "maxBy", "next", "random", "str", "last", "zoneOf" }) Assert.Contains(name, functions);
        var commands = root.GetProperty("commands").EnumerateArray().Select(f => f.GetProperty("name").GetString()).ToList();
        Assert.Equal(new[] { "move", "reveal", "create", "destroy", "run", "shuffle", "goto", "enter", "leave", "stop", "finishTurn", "log", "endGame", "eliminate", "addSpace", "addLink", "removeSpace", "removeLink", "startTimer", "cancelTimer", "prompt", "hold", "resume", "cancel", "endTurnNow", "moveAmounts" }, commands);
        var filter = root.GetProperty("functions").EnumerateArray().Single(f => f.GetProperty("name").GetString() == "filter");
        Assert.Equal("lambda", filter.GetProperty("params")[1].GetProperty("kind").GetString());
        Assert.Equal(new[] { "values", "operators", "events", "functions", "commands" }, root.EnumerateObject().Select(p => p.Name).ToArray());
        Assert.All(root.GetProperty("functions").EnumerateArray(), f => Assert.False(string.IsNullOrEmpty(f.GetProperty("doc").GetString())));
    }
}

/// <summary>A name is the whole text: one with a line break after it is not the same name.</summary>
public class NamesWithALineBreakTests
{
    [Theory]
    [InlineData("vars", """[ { "id": "x\n", "scope": "shared", "initial": 0 } ]""")]
    [InlineData("assets", """[ { "name": "mat\n", "id": "a1" } ]""")]
    [InlineData("style", """{ "theme": { "accent": "#fff\n" } }""")]
    public void It_is_complained_about(string section, string value)
    {
        var definition = TestKit.MinimalDefinition();
        var said = TestKit.Validate(definition).Diagnostics.Count;
        definition[section] = System.Text.Json.Nodes.JsonNode.Parse(value);
        Assert.True(TestKit.Validate(definition).Diagnostics.Count > said);
    }
}

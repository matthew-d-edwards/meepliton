using System.Runtime.CompilerServices;
using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// <see cref="GameEngine.UpgradeDefinition"/> (format reference, 34.4): an older definition as its author would write it today.
/// It is the same game (the same content hash), text is still text, and what is already current is left alone.
/// </summary>
public class UpgradeDefinitionTests
{
    private static string Dir([CallerFilePath] string here = "") => Path.Combine(Path.GetDirectoryName(here)!, "Fixtures");

    public static IEnumerable<object[]> Fixtures() =>
        from version in new[] { 1, 2, 3, 4 }
        from file in Directory.GetFiles(Path.Combine(Dir(), "v" + version), "*.json").Order()
        select new object[] { Path.GetFileNameWithoutExtension(file), version };

    private static JsonElement Read(string id, int version) =>
        JsonDocument.Parse(File.ReadAllText(Path.Combine(Dir(), "v" + version, id + ".json"))).RootElement;

    /// <summary>An expansion is checked on the base game of the same version, as it would be stored.</summary>
    private static ValidationResult Check(JsonElement definition, int version) =>
        definition.TryGetProperty("extends", out _)
            ? GameEngine.Validate(Read("pig", version), [definition], "example-pig")
            : GameEngine.Validate(definition);

    private static JsonElement Upgraded(JsonElement definition)
    {
        var result = GameEngine.UpgradeDefinition(definition);
        Assert.True(result.Definition is not null, string.Join("; ", result.Diagnostics.Select(d => $"{d.Path}: {d.Message}")));
        Assert.Equal(5, result.To);
        return result.Definition!.RootElement;
    }

    [Theory]
    [MemberData(nameof(Fixtures))]
    public void An_upgraded_fixture_is_the_same_game_and_upgrading_again_changes_nothing(string id, int version)
    {
        var old = Read(id, version);
        var now = Upgraded(old);
        Assert.Equal(5, now.GetProperty("schemaVersion").GetInt32());
        Assert.Equal(version, GameEngine.UpgradeDefinition(old).From);

        var before = Check(old, version);
        var after = Check(now, version);
        Assert.True(before.IsValid);
        Assert.True(after.IsValid, string.Join("; ", after.Diagnostics.Select(d => $"{d.Path}: {d.Message}")));
        Assert.Equal(before.Game!.ContentHash, after.Game!.ContentHash);

        // a current definition comes back byte for byte
        Assert.Equal(now.GetRawText(), Upgraded(now).GetRawText());
        // the author's order is kept and nothing is filled in: the same top-level keys, in the same order
        Assert.Equal(old.EnumerateObject().Select(p => p.Name), now.EnumerateObject().Select(p => p.Name));
        // and no rule changed its form: text is still text, so there are exactly as many tree nodes as before
        Assert.Equal(Trees(old), Trees(now));
    }

    private static int Trees(JsonElement el) => el.ValueKind switch
    {
        JsonValueKind.Object => (el.TryGetProperty("op", out _) ? 1 : 0) + el.EnumerateObject().Sum(p => Trees(p.Value)),
        JsonValueKind.Array => el.EnumerateArray().Sum(Trees),
        _ => 0,
    };

    private static JsonObject Game(string setup, string functions = "[]")
    {
        var d = WithSections($$"""
            "schemaVersion": 3,
            "vars": [ { "id": "r", "scope": "shared", "initial": null } ],
            "zones": [ { "id": "box", "scope": "shared", "visibility": "public" }, { "id": "bin", "scope": "shared" } ],
            "boards": [ { "id": "grid", "generate": { "kind": "grid", "rows": 3, "cols": 3 } } ],
            "functions": {{functions}}
            """);
        d["setup"] = setup;
        return d;
    }

    private static JsonElement Up(JsonNode d) => Upgraded(JsonSerializer.SerializeToElement(d));

    [Fact]
    public void Text_keeps_its_comments_and_layout_and_only_the_old_calls_change()
    {
        const string text = "// deal\nr = top( box ).n;   // the top one\nif (countWhere(box, c => c.n > 1) > 0) {\n    move(bottom(box),\n         bin);\n}";
        Assert.Equal("// deal\nr = last( box ).n;   // the top one\nif (count(box, c => c.n > 1) > 0) {\n    move(first(box),\n         bin);\n}",
            Up(Game(text)).GetProperty("setup").GetString());
    }

    [Fact]
    public void A_call_that_changes_shape_is_printed_afresh_and_the_text_around_it_stays()
    {
        Assert.Equal("r = [space(grid, 1, 2).row,   last(box).n];  // both\nmove(last(box), bin, \"bottom\");",
            Up(Game("r = [row( cell(grid, 1, 2) ),   top(box).n];  // both\nmoveToBottom( top(box),  bin );")).GetProperty("setup").GetString());
        Assert.Equal("r = count(reachable(space(grid, 0, 0), null, s => s.row == 0));",
            Up(Game("r = count(spread(cell(grid, 0, 0), s => row(s) == 0));")).GetProperty("setup").GetString());
    }

    [Fact]
    public void A_rule_stored_as_a_tree_stays_a_tree_with_its_ids_and_notes()
    {
        var d = Game("");
        d["setup"] = JsonNode.Parse("""
            [ { "op": "assign", "id": "s1", "note": "deal", "target": { "op": "ref", "name": "r" },
                "value": { "op": "call", "id": "c1", "fn": "top", "args": [ { "op": "ref", "name": "box" } ] } },
              { "op": "do", "fn": "log", "args": [ { "op": "lit", "value": "top(box)" } ] } ]
            """);
        var setup = Up(d).GetProperty("setup");
        Assert.Equal(JsonValueKind.Array, setup.ValueKind);
        Assert.Equal("deal", setup[0].GetProperty("note").GetString());
        Assert.Equal("last", setup[0].GetProperty("value").GetProperty("fn").GetString());
        Assert.Equal("c1", setup[0].GetProperty("value").GetProperty("id").GetString());
        Assert.Equal("top(box)", setup[1].GetProperty("args")[0].GetProperty("value").GetString()); // a text value is not a rule
    }

    [Fact]
    public void Old_keys_are_written_in_todays_spelling_and_editor_data_is_carried_byte_for_byte()
    {
        var d = MinimalDefinition(); // version 1, "scope": "global"
        d["setup"] = "r = top(box).n;";
        const string builder = """{ "v": 1,  "blocks": [ "top(box)" ] }""";
        var raw = d.ToJsonString().TrimEnd('}') + ",\"builder\":" + builder + "}";
        using var doc = JsonDocument.Parse(raw);
        var now = Upgraded(doc.RootElement);
        Assert.Equal("shared", now.GetProperty("vars")[0].GetProperty("scope").GetString());
        Assert.Equal("r = last(box).n;", now.GetProperty("setup").GetString());
        Assert.Equal(builder, now.GetProperty("builder").GetRawText());
        Assert.False(now.GetProperty("meta").TryGetProperty("teams", out _)); // nothing is filled in
    }

    [Fact]
    public void A_games_own_function_is_left_alone_and_a_clash_is_the_error_validation_gives()
    {
        const string own = """[ { "id": "top", "params": [ "z" ], "body": "count(z) * 10" } ]""";
        Assert.Equal("r = top(box);", Up(Game("r = top(box);", own)).GetProperty("setup").GetString());

        const string clash = """[ { "id": "last", "params": [ "z" ], "body": "count(z)" } ]""";
        var result = GameEngine.UpgradeDefinition(JsonSerializer.SerializeToElement(Game("r = top(box);", clash)));
        Assert.Null(result.Definition);
        Assert.Equal(3, result.From);
        var e = Assert.Single(result.Diagnostics);
        Assert.Equal("setup: top() is now written last(...), but this game has its own 'last'. Give that another name.", $"{e.Path}: {e.Message}");
    }

    [Fact]
    public void What_cannot_be_read_comes_back_as_problems()
    {
        foreach (var bad in new[] { "[]", "{}", """{ "schemaVersion": 6 }""", """{ "schemaVersion": "3" }""" })
        {
            using var doc = JsonDocument.Parse(bad);
            var result = GameEngine.UpgradeDefinition(doc.RootElement);
            Assert.Null(result.Definition);
            Assert.NotEmpty(result.Diagnostics);
        }
        // an old key in a definition that claims a newer version, as validation says
        var d = Game("r = 1;");
        d["vars"]![0]!["scope"] = "global";
        Assert.Contains(GameEngine.UpgradeDefinition(JsonSerializer.SerializeToElement(d)).Diagnostics, x => x.Path == "vars[0].scope");
    }

    // ---- 'when' is rule text too ----

    [Fact]
    public void A_when_is_respelled_when_it_is_evaluated_and_when_the_definition_is_upgraded()
    {
        var d = Game("r = 1;");
        d["options"] = JsonNode.Parse("""[ { "id": "sizes", "label": "Sizes", "kind": "number", "min": 1, "max": 9, "default": 3 } ]""");
        d["zones"]!.AsArray().Add(JsonNode.Parse("""{ "id": "dock", "when": "maxOf([option.sizes, 2]) == 3" }"""));
        var three = Validate(d);
        Assert.True(three.IsValid, string.Join("; ", three.Diagnostics.Select(x => $"{x.Path}: {x.Message}")));
        Assert.Equal(3, three.Normalized!.RootElement.GetProperty("zones").GetArrayLength());

        var now = Up(d);
        Assert.Equal("max([option.sizes, 2]) == 3", now.GetProperty("zones")[2].GetProperty("when").GetString());
        Assert.Equal(three.Game!.ContentHash, GameEngine.Validate(now).Game!.ContentHash);

        d["schemaVersion"] = 5;
        Assert.Contains(Validate(d).Diagnostics, x => x.Path == "zones[2].when" && x.Message.Contains("maxOf() is how schemaVersion 3 wrote this."));
    }

    [Fact]
    public void A_when_does_not_take_a_games_own_function_for_the_old_built_in()
    {
        var d = Game("r = 1;", """[ { "id": "maxOf", "params": [ "l" ], "body": "0" } ]""");
        d["zones"]!.AsArray().Add(JsonNode.Parse("""{ "id": "dock", "when": "maxOf([1, 2]) == 2" }"""));
        // Left as the game's own name, which a 'when' cannot call: it is not quietly read as the built-in max().
        Assert.Contains(Validate(d).Diagnostics, x => x.Path == "zones[2].when" && x.Message.Contains("could not be worked out"));
        Assert.Equal("maxOf([1, 2]) == 2", Up(d).GetProperty("zones")[2].GetProperty("when").GetString());
    }

    /// <summary>34.4: a definition that says it is current is not passed through unread. An old key in it is the validator's error, at its path.</summary>
    [Fact]
    public void A_current_definition_with_an_old_key_is_an_error_not_an_upgrade()
    {
        var d = MinimalDefinition();
        d["schemaVersion"] = GameEngine.SchemaVersion;
        d["vars"]![0]!["scope"] = "shared";
        d["phases"]![0]!["onEnter"] = "log(\"x\");";
        using var doc = JsonDocument.Parse(d.ToJsonString());
        var result = GameEngine.UpgradeDefinition(doc.RootElement);
        Assert.Null(result.Definition);
        var said = Assert.Single(result.Diagnostics);
        Assert.Equal(("phases[0].onEnter", Diagnose(d)), (said.Path, $"{said.Path}: {said.Message}"));
        Assert.Contains("is how schemaVersion 4 wrote this", said.Message);
    }
}

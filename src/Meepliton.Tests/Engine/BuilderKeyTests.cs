using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>The root <c>builder</c> key: editor data the engine keeps out of play (format reference, 22).</summary>
public class BuilderKeyTests
{
    private const string Meta = """{ "v": 1, "facing": { "grid": ["n", "s"] }, "blocks": [ { "id": "b1", "kind": "mech.drawup", "set": { "n": 5 }, "owns": { "stmts": ["bld:b1:0"] }, "sig": "5e1c90aa" } ] }""";

    private static JsonObject WithBuilder(JsonNode? builder)
    {
        var d = WithSetup("r = 1;");
        d["builder"] = builder;
        return d;
    }

    private static JsonNode Parsed(string json) => JsonNode.Parse(json)!;

    [Fact]
    public void A_builder_object_is_accepted_without_any_diagnostic()
    {
        var result = Validate(WithBuilder(Parsed(Meta)));
        Assert.True(result.IsValid);
        Assert.Empty(result.Diagnostics);
    }

    [Fact]
    public void Builder_must_be_an_object()
    {
        foreach (var bad in new[] { "[]", "\"x\"", "5", "true" })
        {
            var result = Validate(WithBuilder(Parsed(bad)));
            Assert.False(result.IsValid, bad);
            Assert.Contains(result.Diagnostics, d => d.Path == "builder" && d.Severity == Diagnostic.Error);
        }
        Assert.False(Validate(WithBuilder(null)).IsValid);
    }

    [Fact]
    public void An_oversize_builder_is_an_error_in_plain_words()
    {
        var big = new JsonObject { ["v"] = 1, ["blob"] = new string('x', 130 * 1024) };
        var result = Validate(WithBuilder(big));
        Assert.False(result.IsValid);
        Assert.Contains(result.Diagnostics, d => d.Path == "builder" && d.Message.Contains("128 KB"));
    }

    [Fact]
    public void A_builder_nested_too_deeply_is_an_error()
    {
        // Built by hand (JsonDocument itself refuses very deep text, so this checks the engine's own guard on a shallower limit).
        var inner = "{}";
        for (var i = 0; i < 125; i++) inner = "{\"a\":" + inner + "}";
        JsonDocument doc;
        try { doc = JsonDocument.Parse(inner, new JsonDocumentOptions { MaxDepth = 200 }); }
        catch (JsonException) { return; }
        using (doc)
        {
            var root = JsonNode.Parse(MinimalDefinition().ToJsonString(), documentOptions: new JsonDocumentOptions { MaxDepth = 400 })!.AsObject();
            root["builder"] = JsonNode.Parse(inner, documentOptions: new JsonDocumentOptions { MaxDepth = 200 });
            using var def = JsonDocument.Parse(root.ToJsonString(), new JsonDocumentOptions { MaxDepth = 400 });
            var result = GameEngine.Validate(def.RootElement);
            Assert.False(result.IsValid);
            Assert.Contains(result.Diagnostics, d => d.Path == "builder" && d.Message.Contains("deeply"));
        }
    }

    [Fact]
    public void Builder_never_reaches_the_stored_definition_the_hash_the_state_or_the_views()
    {
        var without = Validate(WithSetup("r = 1;"));
        var with = Validate(WithBuilder(Parsed(Meta)));
        Assert.Equal(without.Normalized!.RootElement.GetRawText(), with.Normalized!.RootElement.GetRawText());
        Assert.DoesNotContain("builder", with.Normalized.RootElement.GetRawText());
        Assert.Equal(without.Game!.ContentHash, with.Game!.ContentHash);

        using var a = Start(without.Game, 2, 7);
        using var b = Start(with.Game, 2, 7);
        Assert.Equal(a.RootElement.GetRawText(), b.RootElement.GetRawText());
        foreach (var p in new[] { "p1", "p2" })
        {
            using var va = GameEngine.Project(without.Game, a.RootElement, p);
            using var vb = GameEngine.Project(with.Game, b.RootElement, p);
            Assert.Equal(va.RootElement.GetRawText(), vb.RootElement.GetRawText());
            Assert.DoesNotContain("builder", vb.RootElement.GetRawText());
        }
    }

    [Fact]
    public void A_builder_holding_when_and_options_words_changes_nothing()
    {
        var odd = Parsed("""
            { "v": 1, "blocks": [ { "when": "playerCount > 2", "options": [ { "id": "x" } ], "extends": "y" } ] }
            """);
        var with = Validate(WithBuilder(odd));
        Assert.True(with.IsValid, string.Join("; ", with.Diagnostics.Select(d => d.Message)));
        Assert.Equal(Validate(WithSetup("r = 1;")).Game!.ContentHash, with.Game!.ContentHash);
    }

    [Fact]
    public void Merging_drops_builder_from_the_base_and_from_expansions()
    {
        var baseDef = WithBuilder(Parsed(Meta));
        var exp = Parsed("""
            { "schemaVersion": 5, "extends": "base", "meta": { "name": "Exp" }, "builder": { "v": 1, "blocks": [] },
              "zones": [ { "id": "extra", "scope": "shared" } ] }
            """);
        using var b = JsonDocument.Parse(baseDef.ToJsonString());
        using var e = JsonDocument.Parse(exp.ToJsonString());
        var merged = GameEngine.Merge(b.RootElement, [e.RootElement], default, "base");
        Assert.DoesNotContain(merged.Diagnostics, d => d.Severity == Diagnostic.Error);
        var text = merged.Definition!.RootElement.GetRawText();
        Assert.DoesNotContain("builder", text);
        Assert.Contains("extra", text);
        merged.Definition.Dispose();

        using var plain = JsonDocument.Parse(WithSetup("r = 1;").ToJsonString());
        var resolved = GameEngine.Resolve(b.RootElement, [], default, 2);
        Assert.True(resolved.IsValid);
        Assert.Equal(Validate(WithSetup("r = 1;")).Game!.ContentHash, resolved.Game!.ContentHash);
    }

    // ---- the AST id field ----

    [Fact]
    public void Ids_on_setup_statements_survive_the_normalizer_and_do_not_change_play()
    {
        var tagged = MinimalDefinition();
        tagged["setup"] = JsonNode.Parse("""
            [ { "op": "assign", "id": "bld:b3:0", "target": { "op": "ref", "name": "r" }, "value": { "op": "lit", "value": 4 } },
              { "op": "do", "id": "bld:b3:1", "fn": "log", "args": [ { "op": "lit", "value": "hi" } ] } ]
            """);
        var plain = MinimalDefinition();
        plain["setup"] = JsonNode.Parse("""
            [ { "op": "assign", "target": { "op": "ref", "name": "r" }, "value": { "op": "lit", "value": 4 } },
              { "op": "do", "fn": "log", "args": [ { "op": "lit", "value": "hi" } ] } ]
            """);
        var t = Validate(tagged);
        Assert.True(t.IsValid, string.Join("; ", t.Diagnostics.Select(d => d.Message)));
        var setup = t.Normalized!.RootElement.GetProperty("setup");
        Assert.Equal("bld:b3:0", setup[0].GetProperty("id").GetString());
        Assert.Equal("bld:b3:1", setup[1].GetProperty("id").GetString());

        using var a = Start(t.Game!, 2, 3);
        using var b = Start(Compile(plain), 2, 3);
        Assert.Equal(4, a.RootElement.GetProperty("vars").GetProperty("g").GetProperty("r").GetInt64());
        Assert.Equal(b.RootElement.GetProperty("vars").GetRawText(), a.RootElement.GetProperty("vars").GetRawText());

        // The normalized form loads again with the ids still on.
        var again = GameEngine.Validate(t.Normalized.RootElement);
        Assert.Equal("bld:b3:0", again.Normalized!.RootElement.GetProperty("setup")[0].GetProperty("id").GetString());
    }

    [Fact]
    public void Format_accepts_nodes_that_carry_ids_and_parse_gives_none()
    {
        using var node = JsonDocument.Parse("""
            [ { "op": "assign", "id": "bld:b3:0", "target": { "op": "ref", "name": "r" }, "value": { "op": "lit", "value": 4 } } ]
            """);
        var text = GameEngine.FormatText(node.RootElement, "script");
        Assert.Equal("r = 4;", text.Trim());
        var parsed = GameEngine.ParseText(text, "script");
        Assert.DoesNotContain("\"id\"", parsed.Node!.RootElement.GetRawText());
    }
}

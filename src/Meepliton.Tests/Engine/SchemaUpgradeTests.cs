using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// The upgrade pass (format reference, 32): a definition of an older schemaVersion is brought up to date in memory, one tested
/// step per change of shape, and an old spelling in a current definition is an error rather than something quietly ignored.
/// </summary>
public class SchemaUpgradeTests
{
    private static JsonObject V1() => MinimalDefinitionV1(); // schemaVersion 1, a "global" value

    private static JsonObject V2()
    {
        var d = MinimalDefinition();
        d["schemaVersion"] = 2;
        d["vars"]![0]!["scope"] = "shared";
        return d;
    }

    private static JsonObject WithPlayerPieces(JsonObject d, string key, JsonNode value)
    {
        d["zones"]!.AsArray().Add(JsonNode.Parse("""{ "id": "hand", "scope": "player" }"""));
        d["components"]!.AsArray().Add(new JsonObject { ["id"] = "pawns", ["zone"] = "hand", [key] = value });
        return d;
    }

    [Fact]
    public void Version_1_and_2_are_both_read_and_normalize_to_the_same_current_version()
    {
        var one = Validate(V1());
        var two = Validate(V2());
        Assert.True(one.IsValid);
        Assert.True(two.IsValid);
        Assert.Equal(two.Normalized!.RootElement.GetRawText(), one.Normalized!.RootElement.GetRawText());
        Assert.Equal(5, one.Normalized.RootElement.GetProperty("schemaVersion").GetInt32());
        Assert.Equal(one.Game!.ContentHash, two.Game!.ContentHash);
    }

    [Fact]
    public void A_version_the_engine_does_not_know_is_an_error()
    {
        foreach (var version in new[] { 0, 6 })
        {
            var d = V2();
            d["schemaVersion"] = version;
            Assert.Contains(Validate(d).Diagnostics, x => x.Severity == Diagnostic.Error && x.Path == "schemaVersion");
        }
    }

    // ---- step 1 to 2: one word for whose a thing is ----

    [Fact]
    public void Step_1_a_global_value_becomes_shared()
    {
        var normalized = Validate(V1()).Normalized!.RootElement;
        Assert.Equal("shared", normalized.GetProperty("vars")[0].GetProperty("scope").GetString());
    }

    [Fact]
    public void Step_1_per_player_pieces_become_scope_player()
    {
        var normalized = Validate(WithPlayerPieces(V1(), "perPlayer", true)).Normalized!.RootElement;
        var pawns = normalized.GetProperty("components")[1];
        Assert.Equal("player", pawns.GetProperty("scope").GetString());
        Assert.False(pawns.TryGetProperty("perPlayer", out _));

        var shared = Validate(WithPlayerPieces(V1(), "perPlayer", false));
        Assert.Contains(shared.Diagnostics, x => x.Path == "components[1].zone" && x.Message.Contains("shared zone")); // false means shared, as before
    }

    [Fact]
    public void An_old_spelling_in_a_version_2_definition_is_an_error_that_names_the_new_one()
    {
        var global = V2();
        global["vars"]![0]!["scope"] = "global";
        var e = Assert.Single(Validate(global).Diagnostics, x => x.Severity == Diagnostic.Error);
        Assert.Equal("vars[0].scope", e.Path);
        Assert.Contains("\"shared\"", e.Message);

        var each = Validate(WithPlayerPieces(V2(), "perPlayer", true));
        var p = Assert.Single(each.Diagnostics, x => x.Severity == Diagnostic.Error);
        Assert.Equal("components[1].perPlayer", p.Path);
        Assert.Contains("\"scope\": \"player\"", p.Message);
    }

    [Fact]
    public void The_new_spelling_is_what_version_2_reads()
    {
        Assert.True(Validate(WithPlayerPieces(V2(), "scope", "player")).IsValid);
    }

    // ---- what is stored is never rewritten ----

    [Fact]
    public void A_saved_version_1_game_keeps_its_definition_byte_for_byte()
    {
        // A state as an engine before version 2 wrote it: today's state with the version 1 definition put back in.
        var game = Compile(V2());
        using var started = Start(game);
        var state = JsonNode.Parse(started.RootElement.GetRawText())!.AsObject();
        var v1 = state["definition"]!.AsObject();
        v1["schemaVersion"] = 1;
        v1["vars"]![0]!["scope"] = "global";
        using var saved = JsonDocument.Parse(state.ToJsonString());
        var stored = saved.RootElement.GetProperty("definition").GetRawText();

        var loaded = GameEngine.LoadFromState(saved.RootElement);
        using var action = JsonDocument.Parse("""{ "type": "noop" }""");
        var result = GameEngine.Apply(loaded, saved.RootElement, "p1", action.RootElement);
        Assert.Null(result.Rejection);
        Assert.Equal(stored, result.NewState!.RootElement.GetProperty("definition").GetRawText());
        Assert.Same(loaded, GameEngine.LoadFromState(result.NewState.RootElement));
    }

    [Fact]
    public void Builder_notes_are_carried_through_an_upgrade_untouched()
    {
        var d = V1();
        d["builder"] = JsonNode.Parse("""{ "v": 1, "blocks": [ { "scope": "global", "perPlayer": true } ] }""");
        var result = Validate(d);
        Assert.True(result.IsValid);
        Assert.Equal(Validate(V1()).Game!.ContentHash, result.Game!.ContentHash);
    }

    // ---- expansions ----

    [Fact]
    public void A_base_and_an_expansion_of_different_versions_merge()
    {
        const string expansion1 = """{ "schemaVersion": 1, "extends": "g", "meta": { "name": "More" }, "vars": [ { "id": "extra", "scope": "global", "initial": 0 } ] }""";
        const string expansion2 = """{ "schemaVersion": 2, "extends": "g", "meta": { "name": "More" }, "vars": [ { "id": "extra", "scope": "shared", "initial": 0 } ] }""";
        foreach (var (baseGame, expansion) in new[] { (V1(), expansion2), (V2(), expansion1), (V1(), expansion1) })
        {
            using var b = JsonDocument.Parse(baseGame.ToJsonString());
            using var x = JsonDocument.Parse(expansion);
            var result = GameEngine.Validate(b.RootElement, [x.RootElement], "g");
            Assert.True(result.IsValid, string.Join("; ", result.Diagnostics.Select(d => $"{d.Path}: {d.Message}")));
            Assert.Equal("shared", result.Normalized!.RootElement.GetProperty("vars")[1].GetProperty("scope").GetString());
        }
    }

    [Fact]
    public void An_old_spelling_in_a_version_2_expansion_is_an_error_at_the_expansion()
    {
        using var b = JsonDocument.Parse(V2().ToJsonString());
        using var x = JsonDocument.Parse("""{ "schemaVersion": 2, "extends": "g", "meta": { "name": "More" }, "vars": [ { "id": "extra", "scope": "global", "initial": 0 } ] }""");
        var result = GameEngine.Validate(b.RootElement, [x.RootElement], "g");
        Assert.Contains(result.Diagnostics, d => d.Severity == Diagnostic.Error && d.Path == "expansions[0].vars[0].scope");
    }
}

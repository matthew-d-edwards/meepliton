using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Meepliton.Engine;
using Xunit;
using static Meepliton.Tests.Engine.TestKit;

namespace Meepliton.Tests.Engine;

/// <summary>
/// Boundary and cross-cutting checks for the format reference sections 22 (builder) and 23 (free table widgets)
/// that the focused test classes do not pin down.
/// </summary>
public class BuilderAndWidgetLimitTests
{
    private const string Sections = """
        "zones": [
          { "id": "box", "scope": "shared", "visibility": "public" },
          { "id": "hand", "scope": "player", "visibility": "owner" } ],
        "components": [ { "id": "things", "zone": "box", "product": { "n": [1, 2, 3] } } ],
        "boards": [ { "id": "map", "generate": { "kind": "grid", "rows": 2, "cols": 2 } } ],
        "vars": [ { "id": "round", "scope": "shared", "initial": 1, "show": true } ],
        "options": [ { "id": "extras", "label": "Extras", "kind": "toggle", "default": false } ],
        "phases": [ { "id": "main", "actions": ["noop"] } ],
        "actions": [ { "id": "noop", "effect": "log(\"x\");" } ]
        """;

    private static JsonObject Def(string widgets)
    {
        var d = WithSections(Sections);
        d["table"] = new JsonObject { ["widgets"] = JsonNode.Parse(widgets) };
        return d;
    }

    private static JsonObject One(string widget) => Def($"[ {widget} ]");

    private static string[] Warnings(JsonNode def) =>
        Validate(def).Diagnostics.Where(d => d.Severity == "warning").Select(d => $"{d.Path}: {d.Message}").ToArray();

    private static JsonElement Widgets(JsonNode def)
    {
        var game = Compile(def);
        using var state = Start(game);
        return GameEngine.Project(game, state.RootElement, "p1").RootElement.Clone().GetProperty("table").GetProperty("widgets");
    }

    // ---------------- builder (section 22) ----------------

    private static JsonObject WithBuilderText(string builderJson)
    {
        var d = WithSetup("r = 1;");
        d["builder"] = JsonNode.Parse(builderJson, documentOptions: new JsonDocumentOptions { MaxDepth = 400 });
        return d;
    }

    /// <summary>A builder object whose raw text is exactly <paramref name="bytes"/> UTF-8 bytes.</summary>
    private static string BuilderOfSize(int bytes)
    {
        const string head = "{\"p\":\"", tail = "\"}";
        return head + new string('x', bytes - head.Length - tail.Length) + tail;
    }

    [Fact]
    public void Builder_at_exactly_the_size_limit_is_accepted_and_one_byte_over_is_an_error()
    {
        var limit = EngineLimits.Default.MaxBuilderBytes;
        Assert.Equal(128 * 1024, limit);
        Assert.Equal(limit, Encoding.UTF8.GetByteCount(BuilderOfSize(limit)));

        var ok = Validate(WithBuilderText(BuilderOfSize(limit)));
        Assert.DoesNotContain(ok.Diagnostics, d => d.Path == "builder");
        Assert.True(ok.IsValid, string.Join("; ", ok.Diagnostics.Select(d => d.Message)));

        var over = Validate(WithBuilderText(BuilderOfSize(limit + 1)));
        Assert.False(over.IsValid);
        Assert.Contains(over.Diagnostics, d => d.Path == "builder" && d.Severity == Diagnostic.Error && d.Message.Contains("128 KB"));
    }

    [Fact]
    public void Builder_size_is_counted_in_bytes_not_characters()
    {
        // 44,000 three-byte characters: 132,000 bytes of text but only 44,000 characters.
        var text = "{\"p\":\"" + string.Concat(Enumerable.Repeat("\u20AC", 44000)) + "\"}";
        Assert.True(Encoding.UTF8.GetByteCount(text) > EngineLimits.Default.MaxBuilderBytes);
        // Written without \u escapes so the bytes on the wire are what the limit sees.
        var json = WithBuilderText(text).ToJsonString(new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
        using var doc = JsonDocument.Parse(json);
        var result = GameEngine.Validate(doc.RootElement);
        Assert.Contains(result.Diagnostics, d => d.Path == "builder" && d.Severity == Diagnostic.Error);
    }

    private static string NestedBuilder(int levels)
    {
        // levels = nesting depth of the builder value itself (the root object is level 1).
        var inner = "{}";
        for (var i = 1; i < levels; i++) inner = "{\"a\":" + inner + "}";
        return inner;
    }

    [Fact]
    public void Builder_nested_120_levels_is_accepted_and_121_is_an_error()
    {
        static ValidationResult Deep(string builder)
        {
            using var doc = JsonDocument.Parse(WithBuilderText(builder).ToJsonString(), new JsonDocumentOptions { MaxDepth = 400 });
            return GameEngine.Validate(doc.RootElement);
        }
        var ok = Deep(NestedBuilder(120));
        Assert.DoesNotContain(ok.Diagnostics, d => d.Path == "builder");

        var over = Deep(NestedBuilder(121));
        Assert.False(over.IsValid);
        Assert.Contains(over.Diagnostics, d => d.Path == "builder" && d.Severity == Diagnostic.Error && d.Message.Contains("120"));
    }

    [Fact]
    public void Builder_still_counts_towards_the_whole_definition_limit()
    {
        var limits = EngineLimits.Default;
        // A builder well under its own limit, plus other content that together pass the 256 KB definition limit.
        var d = WithSetup("r = 1;");
        d["builder"] = JsonNode.Parse(BuilderOfSize(limits.MaxBuilderBytes - 1024));
        d["meta"]!.AsObject()["description"] = new string('d', limits.MaxDefinitionBytes - limits.MaxBuilderBytes + 4096);
        var result = Validate(d);
        Assert.False(result.IsValid);
        Assert.DoesNotContain(result.Diagnostics, x => x.Path == "builder");

        // Without the builder the same definition is not over the whole-definition limit.
        d.Remove("builder");
        Assert.DoesNotContain(Validate(d).Diagnostics, x => x.Message.Contains("KB") && x.Severity == Diagnostic.Error && x.Path != "meta.description");
    }

    [Fact]
    public void Builder_is_absent_from_the_resolved_definition_the_table_state_and_every_view()
    {
        var baseDef = WithSetup("r = 1;");
        baseDef["id"] = "base";
        baseDef["builder"] = JsonNode.Parse("""{ "v": 1, "blocks": [ { "id": "b1" } ] }""");
        var expansion = JsonNode.Parse("""
            { "schemaVersion": 5, "extends": "base", "meta": { "name": "Exp" }, "builder": { "v": 1, "secret": "expansion-notes" } }
            """)!;
        using var b = JsonDocument.Parse(baseDef.ToJsonString());
        using var e = JsonDocument.Parse(expansion.ToJsonString());

        var resolved = GameEngine.Resolve(b.RootElement, [e.RootElement], default, 2);
        Assert.True(resolved.IsValid, string.Join("; ", resolved.Diagnostics.Select(x => x.Message)));
        Assert.DoesNotContain("builder", resolved.Normalized!.RootElement.GetRawText());
        Assert.DoesNotContain("expansion-notes", resolved.Normalized.RootElement.GetRawText());

        using var state = Start(resolved.Game!, 2, 5);
        Assert.DoesNotContain("builder", state.RootElement.GetRawText());
        Assert.DoesNotContain("b1", state.RootElement.GetProperty("definition").GetRawText());
        foreach (var viewer in new[] { "p1", "p2", "nobody" })
        {
            using var view = GameEngine.Project(resolved.Game!, state.RootElement, viewer);
            Assert.DoesNotContain("builder", view.RootElement.GetRawText());
            Assert.DoesNotContain("expansion-notes", view.RootElement.GetRawText());
        }
    }

    [Fact]
    public void An_empty_builder_object_is_valid_and_changes_nothing()
    {
        var with = Validate(WithBuilderText("{}"));
        Assert.True(with.IsValid);
        Assert.Empty(with.Diagnostics);
        Assert.Equal(Validate(WithSetup("r = 1;")).Game!.ContentHash, with.Game!.ContentHash);
    }

    [Fact]
    public void Widgets_are_in_the_content_hash_while_builder_is_not()
    {
        var plain = Validate(Def("""[ { "id": "log", "type": "log", "wide": { "x": 1, "y": 1, "w": 4, "h": 4 } } ]""")).Game!.ContentHash;

        var moved = Validate(Def("""[ { "id": "log", "type": "log", "wide": { "x": 2, "y": 1, "w": 4, "h": 4 } } ]""")).Game!.ContentHash;
        Assert.NotEqual(plain, moved);

        var renamed = Validate(Def("""[ { "id": "log2", "type": "log", "wide": { "x": 1, "y": 1, "w": 4, "h": 4 } } ]""")).Game!.ContentHash;
        Assert.NotEqual(plain, renamed);

        var withBuilder = Def("""[ { "id": "log", "type": "log", "wide": { "x": 1, "y": 1, "w": 4, "h": 4 } } ]""");
        withBuilder["builder"] = JsonNode.Parse("""{ "v": 1, "note": "different" }""");
        Assert.Equal(plain, Validate(withBuilder).Game!.ContentHash);
    }

    // ---------------- widgets (section 23) ----------------

    private static string Repeat(char c, int n) => new(c, n);

    [Fact]
    public void Widget_id_of_40_characters_is_kept_and_41_is_dropped()
    {
        var ok = One($$"""{ "id": "{{Repeat('a', 40)}}", "type": "log" }""");
        Assert.Equal(1, Widgets(ok).GetArrayLength());
        Assert.Empty(Warnings(ok));

        var over = One($$"""{ "id": "{{Repeat('a', 41)}}", "type": "log" }""");
        Assert.Equal(0, Widgets(over).GetArrayLength());
        Assert.Contains(Warnings(over), w => w.StartsWith("table.widgets[0].id:"));

        var empty = One("""{ "id": "", "type": "log" }""");
        Assert.Equal(0, Widgets(empty).GetArrayLength());
    }

    [Fact]
    public void Widget_id_allows_letters_digits_underscore_and_hyphen_only()
    {
        var ok = One("""{ "id": "Az09_-", "type": "log" }""");
        Assert.Equal(1, Widgets(ok).GetArrayLength());
        foreach (var bad in new[] { "a b", "a.b", "a/b", "a#b", "\u00E9" })
        {
            var d = One($$"""{ "id": "{{bad}}", "type": "log" }""");
            Assert.Equal(0, Widgets(d).GetArrayLength());
            Assert.Contains(Warnings(d), w => w.StartsWith("table.widgets[0].id:"));
        }
    }

    [Fact]
    public void Widget_text_of_exactly_1000_characters_is_kept_whole_and_1001_is_cut_with_a_warning()
    {
        var ok = One($$"""{ "id": "t", "type": "text", "text": "{{Repeat('a', 1000)}}" }""");
        Assert.Equal(1000, Widgets(ok)[0].GetProperty("text").GetString()!.Length);
        Assert.Empty(Warnings(ok));

        var over = One($$"""{ "id": "t", "type": "text", "text": "{{Repeat('a', 1001)}}" }""");
        Assert.Equal(1000, Widgets(over)[0].GetProperty("text").GetString()!.Length);
        Assert.Contains(Warnings(over), w => w.StartsWith("table.widgets[0].text:"));
    }

    [Fact]
    public void Exactly_150_widgets_load_and_all_are_kept()
    {
        string Many(int n) => "[" + string.Join(",", Enumerable.Range(0, n).Select(i => $"{{ \"id\": \"w{i}\", \"type\": \"log\", \"layer\": \"back\" }}")) + "]";
        Assert.Equal(150, Widgets(Def(Many(150))).GetArrayLength());
        Assert.Contains(Validate(Def(Many(151))).Diagnostics, d => d.Severity == "error" && d.Path == "table.widgets");
    }

    public static IEnumerable<object[]> WideBoundaries() =>
    [
        // rect, expected (null = unchanged and no warning)
        ["""{ "x": 1, "y": 1, "w": 24, "h": 80 }""", null!],
        ["""{ "x": 24, "y": 400, "w": 1, "h": 1 }""", null!],
        ["""{ "x": 1, "y": 1, "w": 25, "h": 1 }""", """{"x":1,"y":1,"w":24,"h":1}"""],
        ["""{ "x": 25, "y": 1, "w": 1, "h": 1 }""", """{"x":24,"y":1,"w":1,"h":1}"""],
        ["""{ "x": 24, "y": 1, "w": 2, "h": 1 }""", """{"x":23,"y":1,"w":2,"h":1}"""],
        ["""{ "x": 1, "y": 401, "w": 1, "h": 1 }""", """{"x":1,"y":400,"w":1,"h":1}"""],
        ["""{ "x": 1, "y": 1, "w": 1, "h": 81 }""", """{"x":1,"y":1,"w":1,"h":80}"""],
        ["""{ "x": 0, "y": 0, "w": 1, "h": 1 }""", """{"x":1,"y":1,"w":1,"h":1}"""],
    ];

    [Theory]
    [MemberData(nameof(WideBoundaries))]
    public void Wide_rectangle_is_clamped_into_the_24_column_grid_at_the_boundary(string rect, string? expected)
    {
        var d = One($$"""{ "id": "a", "type": "log", "wide": {{rect}} }""");
        var wide = Widgets(d)[0].GetProperty("wide").GetRawText();
        var warned = Warnings(d).Any(w => w.StartsWith("table.widgets[0].wide"));
        if (expected is null)
        {
            Assert.Equal(JsonNode.Parse(rect)!.ToJsonString(), wide.Replace(" ", ""));
            Assert.False(warned);
        }
        else
        {
            Assert.Equal(expected, wide);
            Assert.True(warned);
        }
    }

    public static IEnumerable<object[]> PhoneBoundaries() =>
    [
        ["""{ "x": 1, "y": 1, "w": 8, "h": 80 }""", null!],
        ["""{ "x": 8, "y": 600, "w": 1, "h": 1 }""", null!],
        ["""{ "x": 1, "y": 1, "w": 9, "h": 1 }""", """{"x":1,"y":1,"w":8,"h":1}"""],
        ["""{ "x": 9, "y": 1, "w": 1, "h": 1 }""", """{"x":8,"y":1,"w":1,"h":1}"""],
        ["""{ "x": 8, "y": 1, "w": 2, "h": 1 }""", """{"x":7,"y":1,"w":2,"h":1}"""],
        ["""{ "x": 1, "y": 601, "w": 1, "h": 1 }""", """{"x":1,"y":600,"w":1,"h":1}"""],
        ["""{ "x": 1, "y": 1, "w": 1, "h": 81 }""", """{"x":1,"y":1,"w":1,"h":80}"""],
    ];

    [Theory]
    [MemberData(nameof(PhoneBoundaries))]
    public void Phone_rectangle_is_clamped_into_the_8_column_grid_at_the_boundary(string rect, string? expected)
    {
        var d = One($$"""{ "id": "a", "type": "log", "phone": {{rect}} }""");
        var phone = Widgets(d)[0].GetProperty("phone").GetRawText();
        var warned = Warnings(d).Any(w => w.StartsWith("table.widgets[0].phone"));
        if (expected is null)
        {
            Assert.Equal(JsonNode.Parse(rect)!.ToJsonString(), phone.Replace(" ", ""));
            Assert.False(warned);
        }
        else
        {
            Assert.Equal(expected, phone);
            Assert.True(warned);
        }
    }

    [Fact]
    public void Wide_and_phone_hide_stay_hide_in_the_view_and_are_independent_per_layout()
    {
        var d = One("""{ "id": "a", "type": "log", "wide": "hide", "phone": { "x": 1, "y": 1, "w": 4, "h": 4 } }""");
        var w = Widgets(d)[0];
        Assert.Equal(JsonValueKind.String, w.GetProperty("wide").ValueKind);
        Assert.Equal("hide", w.GetProperty("wide").GetString());
        Assert.Equal(JsonValueKind.Object, w.GetProperty("phone").ValueKind);

        var d2 = One("""{ "id": "a", "type": "log", "wide": { "x": 1, "y": 1, "w": 4, "h": 4 }, "phone": "hide" }""");
        var w2 = Widgets(d2)[0];
        Assert.Equal("hide", w2.GetProperty("phone").GetString());
        Assert.Equal(JsonValueKind.Object, w2.GetProperty("wide").ValueKind);
        Assert.Empty(Warnings(d));
        Assert.Empty(Warnings(d2));

        // "hide" survives normalizing again.
        var normalized = Validate(d).Normalized!.RootElement.GetRawText();
        Assert.Equal(normalized, Validate(normalized).Normalized!.RootElement.GetRawText());
    }

    [Fact]
    public void A_hidden_widget_does_not_overlap_anything_in_that_layout()
    {
        var d = Def("""
            [ { "id": "a", "type": "log", "wide": { "x": 1, "y": 1, "w": 4, "h": 4 }, "phone": "hide" },
              { "id": "b", "type": "turn", "wide": "hide", "phone": { "x": 1, "y": 1, "w": 4, "h": 4 } } ]
            """);
        Assert.DoesNotContain(Warnings(d), w => w.Contains("overlaps"));
    }

    [Fact]
    public void Every_listed_widget_type_is_known_and_any_other_type_warns_but_is_kept()
    {
        var types = new[] { "board", "zone", "tabs", "me", "players", "value", "values", "turn", "title", "clock", "log", "actions", "button", "text", "picture" };
        foreach (var t in types)
        {
            var d = One($$"""{ "id": "w", "type": "{{t}}" }""");
            Assert.DoesNotContain(Warnings(d), w => w.StartsWith("table.widgets[0].type:"));
            Assert.Equal(t, Widgets(d)[0].GetProperty("type").GetString());
        }
        foreach (var t in new[] { "Log", "LOG", "gizmo", "" })
        {
            var d = One($$"""{ "id": "w", "type": "{{t}}" }""");
            if (t == "")
            {
                // An empty type is as good as missing: dropped with a warning.
                Assert.Equal(0, Widgets(d).GetArrayLength());
                continue;
            }
            Assert.Contains(Warnings(d), w => w.StartsWith("table.widgets[0].type:"));
            Assert.Equal(t, Widgets(d)[0].GetProperty("type").GetString());
        }
    }

    [Fact]
    public void A_null_widgets_value_means_no_widgets_and_the_key_is_not_written()
    {
        var d = WithSections(Sections);
        d["table"] = JsonNode.Parse("""{ "widgets": null }""");
        var result = Validate(d);
        Assert.True(result.IsValid);
        Assert.DoesNotContain("widgets", result.Normalized!.RootElement.GetRawText());
        using var state = Start(result.Game!);
        var view = GameEngine.Project(result.Game!, state.RootElement, "p1").RootElement;
        Assert.False(view.GetProperty("table").TryGetProperty("widgets", out _));
    }

    [Fact]
    public void Button_of_may_be_an_action_or_either_builtin_and_anything_else_warns()
    {
        foreach (var ok in new[] { "noop", "$undo", "$endTurn" })
            Assert.Empty(Warnings(One($$"""{ "id": "b", "type": "button", "of": "{{ok}}" }""")));
        Assert.Contains(Warnings(One("""{ "id": "b", "type": "button", "of": "$nothing" }""")), w => w.StartsWith("table.widgets[0].of:"));
        Assert.Contains(Warnings(One("""{ "id": "b", "type": "button" }""")), w => w.StartsWith("table.widgets[0].of:"));
    }

    [Fact]
    public void When_gates_a_widget_at_the_player_count_boundary_and_a_false_when_everywhere_leaves_an_empty_list()
    {
        var d = Def("""
            [ { "id": "four", "type": "log", "when": "playerCount >= 4" },
              { "id": "never", "type": "turn", "when": "playerCount > 99" } ]
            """);
        using var doc = JsonDocument.Parse(d.ToJsonString());
        string[] Ids(int players)
        {
            var r = GameEngine.Resolve(doc.RootElement, [], default, players);
            Assert.True(r.IsValid, string.Join("; ", r.Diagnostics.Select(x => x.Message)));
            using var state = Start(r.Game!, players);
            return GameEngine.Project(r.Game!, state.RootElement, "p1").RootElement.GetProperty("table").GetProperty("widgets")
                .EnumerateArray().Select(w => w.GetProperty("id").GetString()!).ToArray();
        }
        Assert.Empty(Ids(3));
        Assert.Equal(["four"], Ids(4));
    }

    [Fact]
    public void A_widget_when_is_a_game_time_choice_so_validating_alone_keeps_every_widget_valid()
    {
        var d = Def("""[ { "id": "x", "type": "log", "when": "option.extras" } ]""");
        Assert.True(Validate(d).IsValid);
    }

    [Fact]
    public void An_expansion_cannot_add_a_widget_by_name_without_repeating_the_list_and_never_appends()
    {
        const string BaseJson = """
            { "schemaVersion": 5, "id": "base", "meta": { "name": "Base", "minPlayers": 1, "maxPlayers": 4 },
              "zones": [ { "id": "box", "scope": "shared", "visibility": "public" } ],
              "components": [ { "id": "things", "zone": "box", "product": { "n": [1, 2] } } ],
              "vars": [ { "id": "r", "scope": "shared", "initial": null } ],
              "phases": [ { "id": "main", "actions": ["noop"] } ],
              "actions": [ { "id": "noop", "effect": "log(\"x\");" } ],
              "table": { "widgets": [ { "id": "a", "type": "log" }, { "id": "b", "type": "turn" } ] } }
            """;
        const string Adds = """{ "extends": "base", "table": { "widgets": [ { "id": "c", "type": "clock" } ] } }""";
        using var b = JsonDocument.Parse(BaseJson);
        using var e = JsonDocument.Parse(Adds);
        var r = GameEngine.Resolve(b.RootElement, [e.RootElement], default, 1);
        Assert.True(r.IsValid, string.Join("; ", r.Diagnostics.Select(x => x.Message)));
        using var state = Start(r.Game!, 1);
        var ids = GameEngine.Project(r.Game!, state.RootElement, "p1").RootElement.GetProperty("table").GetProperty("widgets")
            .EnumerateArray().Select(w => w.GetProperty("id").GetString()).ToArray();
        Assert.Equal(["c"], ids);
    }
}
